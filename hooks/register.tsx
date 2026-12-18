// Pixel office: a backdrop where Claude and its subagents walk to the
// station of each tool they run, and paper piles up as the context fills.

import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, SessionContextUsage, Timer } from 'claude-code'

import type { OfficeIntent, OfficeWalker } from '../types'
import { describeOffice, renderOfficeLayers, vectorSceneFits } from './office/scene'
import { officeBackdrop, retimeOfficeLayers } from './office/backdrop'
import { loadCastConfig } from './office/cast-config'
import type { CastConfig } from './office/cast-config'
import { loadCharacterSheet } from './office/characters'
import type { CharacterSheet } from './office/characters'
import { OVERRIDE_DIR } from './office/sheet-layout'
import { defaultTheme, findTheme, loadThemes, themeFor, themeList } from './office/themes/index'
import {
  BUNNY_SLOT,
  MAIN,
  actForTool,
  advance,
  compactEnded,
  compactStarted,
  dropWorkers,
  emptyIntent,
  emptyScene,
  ensureMain,
  isMemorySave,
  memorySaved,
  requestTurn,
  anyoneWalking,
  setModel,
  setPercent,
  spawned,
  toolFinished,
  toolStarted,
  turnEnded,
  turnStarted,
} from './office/world'

const SCENE = 'office'
let characterSheet: CharacterSheet | undefined
let castConfig: CastConfig | undefined

// Custom-character frames take a moment to load in the host after a render.
const MOUNT_LEAD_MS = 200

async function overrideDirectory($: EngineInterface): Promise<string | undefined> {
  try {
    const home = (await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME'))
    return home ? `${home.replace(/\\/g, '/')}/${OVERRIDE_DIR}` : undefined
  } catch {
    return undefined
  }
}

const themeFile = (directory: string): string => directory.replace(/override-characters$/, 'theme.txt')

// Only session start and /office-theme read the preference. The scene carries
// the selected id so capacity planning and the subscribed backdrop agree.
async function readTheme($: EngineInterface, directory: string | undefined) {
  if (directory === undefined) return defaultTheme
  try {
    return themeFor(await $.fs.read(themeFile(directory)))
  } catch (error) {
    if (!/ENOENT|not found|no such file/i.test(error instanceof Error ? error.message : String(error))) {
      $.ui.log('pixel-office-codex: theme.txt 읽기 실패')
      return themeFor((await read($, sceneAtom)).themeId)
    }
    return defaultTheme
  }
}

/** A string field of a tool call's input, whichever tool it is. */
const fieldOf = (input: object, key: string): string | undefined => {
  const value: unknown = Reflect.get(input, key)

  return typeof value === 'string' ? value : undefined
}

// Change a tag when that value's fields change: it declines what an earlier
// version stored, which outlives a reload.
const intentAtom = atom({ plugin: 'pixel-office-codex', key: 'intent' } as const, emptyIntent(), { shape: 'intent-1' })
/** The last frames handed to the app, kept in memory only for /office-debug. */
const RECENT_FRAMES = 40
/** Set by /office-swap: the frames around the swap are saved on their own 30 s later. */
let swapCaptureAt: number | undefined
const recentFrames: { at: number; finishedAt: number; shift: number; scene: unknown; sources: string[] }[] = []

/** Keep in step with .claude-plugin/plugin.json. */
const OFFICE_VERSION = '0.20.10'
const sceneAtom = atom({ plugin: 'pixel-office-codex', key: 'scene' } as const, emptyScene(), { shape: 'scene-8' })

// One change at a time: each job reads, changes and writes the state, and the
// next starts only when it is done, so events and the tick never race.
let queue: Promise<void> = Promise.resolve()

const serial = ($: EngineInterface, job: () => Promise<void>): Promise<void> => {
  const run = queue.then(job).catch((error: unknown) => {
    $.ui.log(`pixel-office-codex: ${error instanceof Error ? error.message : String(error)}`)
  })
  queue = run

  return run
}

/** Seconds since local midnight on this computer's clock (drives sunrise and sunset). */
const localDaySeconds = (now: number): number => {
  const d = new Date(now)
  return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()
}

/** Moves the office on to now and writes the scene if anyone moved. */
const step = async ($: EngineInterface, selectedId?: string): Promise<void> => {
  const now = await $.clock.now()
  const intent = await read($, intentAtom)
  const scene = await read($, sceneAtom)
  const themeId = selectedId ?? scene.themeId
  const sheet = characterSheet
  // Capacity casting for vector characters: people work while the frame has room.
  const fits = sheet?.columns.some(c => c.status === 'custom' && c.vector !== undefined)
    ? (walkers: readonly OfficeWalker[], margin: number): boolean => vectorSceneFits({ ...scene, themeId, walkers: [...walkers] }, { characters: sheet, castConfig, activeCodex: new Set(connectedCodex(intent)), daySeconds: localDaySeconds(now) }, margin)
    : undefined
  const moved = advance(scene, intent, now, sheet?.roster, 0, Infinity, false, fits)
  const activeCodex = connectedCodex(intent)
  const sameCodex = JSON.stringify(activeCodex) === JSON.stringify(scene.activeCodex ?? [])
  let nextScene = moved.scene === scene && sameCodex && themeId === scene.themeId ? scene : { ...moved.scene, activeCodex, themeId }
  if (nextScene === scene && anyoneWalking(scene, now)) nextScene = { ...scene, redrawAt: now }

  if (nextScene !== scene) {
    await update($, sceneAtom, () => nextScene)
  }
  if (moved.departed.length > 0) {
    await update($, intentAtom, current => dropWorkers(current, moved.departed))
  }
}

/** Notes an event in the intent, then moves the office at once. */
const note = ($: EngineInterface, change: (intent: OfficeIntent, now: number) => OfficeIntent): void => {
  void serial($, async () => {
    const now = await $.clock.now()
    await update($, intentAtom, intent => change(intent, now))
    await step($)
  })
}

// The app's context meter measures against the compaction window (the
// auto-compact setting), not the model's whole window. Working that window out
// estimates every category, so it is re-read twice a minute, not every tick.
const WINDOW_EVERY_MS = 30_000
let compactWindow: { tokens: number; readAt: number } | undefined

/** The context fill as the app's meter shows it; undefined before the first response. */
const fillOf = async ($: EngineInterface, context: SessionContextUsage): Promise<number | undefined> => {
  if (context.tokens === undefined) {
    return undefined
  }
  const now = await $.clock.now()

  if (compactWindow === undefined || now - compactWindow.readAt >= WINDOW_EVERY_MS) {
    let tokens = context.window

    try {
      tokens = (await $.session.usage({ breakdown: 'summary' })).context.breakdown?.rawMaxTokens ?? context.window
    } catch {
      // no breakdown here: measure against the model's window rather than stop the board
    }
    compactWindow = { tokens, readAt: now }
  }

  return compactWindow.tokens > 0 ? (context.tokens / compactWindow.tokens) * 100 : context.percent
}

/** Claude's model, read again at each of its turns: `/model` changes it between them. */
const noteModel = ($: EngineInterface): void => {
  void serial($, async () => {
    const model = await $.session.model()
    const now = await $.clock.now()
    const intent = await read($, intentAtom)

    if (setModel(intent, MAIN, model, now) !== intent) {
      await update($, intentAtom, current => setModel(current, MAIN, model, now))
      await step($)
    }
  })
}

let isTicking = false

/** Once a second: the context window's fill, then a step. */
const tick = ($: EngineInterface): void => {
  if (isTicking) {
    return
  }
  isTicking = true
  void serial($, async () => {
    try {
      const { context } = await $.session.usage()
      const percent = await fillOf($, context)
      const intent = await read($, intentAtom)

      if (setPercent(intent, percent) !== intent) {
        await update($, intentAtom, current => setPercent(current, percent))
      }
      await step($)
    } finally {
      isTicking = false
    }
  })
}

// Codex at work: a call of the Codex MCP tool, or `codex.exe exec` run from a
// shell. Either becomes a person of its own who walks in, works at a desk and
// leaves when the run ends; a run started in the background leaves when its
// task notification arrives.
const CODEX_TOOL = /^mcp__codex__/
const CODEX_EXEC = /codex(\.exe)?["']?\s+exec\b/i
const codexIdOf = (callId: string): string => `codex-${callId}`

const codexStarted = (intent: OfficeIntent, callId: string, now: number, title = 'Codex'): OfficeIntent => {
  const id = codexIdOf(callId)

  return toolStarted(turnStarted(spawned(intent, id, title, now, 'codex'), id, now), id, callId, 'type', now)
}

// Codex runs this session did not start through a tool call (another session's,
// or one already running when the theme loaded) are found by their process:
// once when the theme starts, and while any such person is in the office, at
// this session's events and every 60 seconds, never on the 1-second tick.
const PID_PREFIX = 'codex-pid-'
const SWEEP_MS = 60_000
const SCAN_ARGV = [
  'powershell.exe',
  '-NoProfile',
  '-NonInteractive',
  '-Command',
  "ConvertTo-Json -Compress -InputObject @(Get-CimInstance Win32_Process -Filter \"Name='codex.exe'\" | Where-Object { $_.CommandLine -match '\\sexec(\\s|$)' } | ForEach-Object { @{ pid = [int]$_.ProcessId; parent = [int]$_.ParentProcessId; started = $_.CreationDate.ToString('o') } })",
] as const

type CodexProcess = { pid: number; parent: number; started: string }

/** The `codex.exe exec` runs on this computer, outermost only; undefined when the scan failed. */
const scanCodex = async ($: EngineInterface): Promise<CodexProcess[] | undefined> => {
  try {
    const { exitCode, stdout } = await $.process.run(SCAN_ARGV, { timeoutMs: 15_000 })

    if (exitCode !== 0) {
      return undefined
    }
    const parsed: unknown = JSON.parse(stdout.trim() === '' ? '[]' : stdout)
    const list = (Array.isArray(parsed) ? parsed : [parsed]).filter(
      (one): one is CodexProcess => typeof one === 'object' && one !== null && typeof Reflect.get(one, 'pid') === 'number',
    )
    const pids = new Set(list.map(one => one.pid))

    return list.filter(one => !pids.has(one.parent))
  } catch {
    return undefined
  }
}

const foundIds = (intent: OfficeIntent): string[] =>
  Object.entries(intent.workers)
    .filter(([id, worker]) => id.startsWith(PID_PREFIX) && worker.doneAt === undefined)
    .map(([id]) => id)

/** Found runs that ended leave; with `admit`, runs not yet in the office come in. */
const applyScan = (intent: OfficeIntent, found: readonly CodexProcess[], now: number, admit: boolean): OfficeIntent => {
  const alive = new Set(found.map(one => `${PID_PREFIX}${one.pid}`))
  let next = foundIds(intent)
    .filter(id => !alive.has(id))
    .reduce((current, id) => turnEnded(current, id, now), intent)

  if (!admit) {
    return next
  }
  // Runs this session started by a tool call are already in, under their call:
  // the newest that many processes are theirs, so they are not let in twice.
  const ownRunning = Object.entries(next.workers).filter(
    ([id, worker]) => id.startsWith('codex-') && !id.startsWith(PID_PREFIX) && worker.doneAt === undefined,
  ).length
  const fresh = [...found]
    .sort((a, b) => b.started.localeCompare(a.started))
    .slice(ownRunning)
    .filter(one => next.workers[`${PID_PREFIX}${one.pid}`] === undefined)

  for (const one of fresh) {
    next = codexStarted(next, `pid-${one.pid}`, now, `Codex (PID ${one.pid})`)
  }

  return next
}

let sweepTimer: Timer | undefined
let isSweeping = false

/** Scans once and applies it; keeps the 60-second sweep on while found runs are in. */
const sweep = ($: EngineInterface, admit: boolean): void => {
  if (isSweeping) {
    return
  }
  isSweeping = true
  void (async () => {
    try {
      const found = await scanCodex($)

      if (found !== undefined) {
        note($, (intent, now) => applyScan(intent, found, now, admit))
      }
      // A failed startup scan must still retry persisted PID workers.
      await serial($, async () => {
        const hasFound = foundIds(await read($, intentAtom)).length > 0

        if (hasFound && sweepTimer === undefined) {
          sweepTimer = $.clock.every(SWEEP_MS, () => sweep($, false))
        } else if (!hasFound && sweepTimer !== undefined) {
          sweepTimer.cancel()
          sweepTimer = undefined
        }
      })
    } finally {
      isSweeping = false
    }
  })()
}

/** At an event: only when a found run is in the office is the process list read. */
const sweepIfFound = ($: EngineInterface): void => {
  void serial($, async () => {
    if (foundIds(await read($, intentAtom)).length > 0) {
      sweep($, false)
    }
  })
}

const codexEnded = (intent: OfficeIntent, callId: string, now: number): OfficeIntent =>
  intent.workers[codexIdOf(callId)] === undefined || intent.workers[codexIdOf(callId)]?.doneAt !== undefined
    ? intent : turnEnded(intent, codexIdOf(callId), now)

/** A successful shell launch: the structured record or the engine's rendered sentence. */
const backgroundTaskOf = (ran: unknown): string | undefined => {
  if (typeof ran !== 'object' || ran === null || Reflect.get(ran, 'isError') === true || fieldOf(ran, 'deny') !== undefined) {
    return undefined
  }
  const result: unknown = Reflect.get(ran, 'result')
  const record = typeof result === 'object' && result !== null ? result : undefined
  const task = record === undefined ? undefined : fieldOf(record, 'backgroundTaskId')

  if (task !== undefined && /^[A-Za-z0-9_-]+$/.test(task)) {
    return task
  }
  const text = fieldOf(ran, 'text') ?? (typeof result === 'string' ? result : record === undefined ? '' : fieldOf(record, 'stdout') ?? '')

  return /(?:^|\n)Command running in background with ID:\s*([A-Za-z0-9_-]+)\./i.exec(text)?.[1]
}

/** Live Codex workers launched by this session's tool calls. */
const connectedCodex = (intent: OfficeIntent): string[] =>
  Object.entries(intent.workers)
    .filter(([id, worker]) => id.startsWith('codex-') && !id.startsWith(PID_PREFIX) && worker.doneAt === undefined)
    .map(([id]) => id)

const endToolCodex = (intent: OfficeIntent, now: number): OfficeIntent =>
  connectedCodex(intent).reduce((current, id) => turnEnded(current, id, now), intent)

/** The text of a row's blocks, for spotting a background task's notification. */
const textOf = (content: readonly unknown[]): string =>
  content
    .map(block => {
      const text: unknown = typeof block === 'object' && block !== null ? Reflect.get(block, 'text') : undefined

      return typeof text === 'string' ? text : ''
    })
    .join(' ')

const finishCodex = ($: EngineInterface, codexByTask: Map<string, string>, ids: readonly string[]): void => {
  const ended = new Set(ids)
  for (const [task, callId] of codexByTask) {
    if (ended.has(callId)) codexByTask.delete(task)
  }
  note($, (intent, now) => ids.reduce((current, callId) => codexEnded(current, callId, now), intent))
}

export const register: Register = on => {
  // TaskStop sends no notification. Keep only live task links, and track the
  // owning turn separately so an interrupt never ends confirmed background runs.
  const codexByTask = new Map<string, string>()
  const pendingCodex = new Map<string, string | undefined>()
  const turns = new Map<string, string>()
  let tickTimer: Timer | undefined
  let reportedBudgetFallback = false

  on('session.start', async ($, e, next) => {
    tickTimer?.cancel()
    reportedBudgetFallback = false
    codexByTask.clear()
    pendingCodex.clear()
    turns.clear()
    // Reconcile persisted appearances before exposing the backdrop on every start/reload.
    await serial($, async () => {
      const directory = await overrideDirectory($)
      await loadThemes($)
      characterSheet = directory === undefined ? undefined : await loadCharacterSheet($, directory)
      castConfig = directory === undefined || characterSheet === undefined ? undefined : await loadCastConfig($, directory)
      const now = await $.clock.now()
      await update($, intentAtom, intent => endToolCodex(ensureMain(intent, now), now))
      await step($, (await readTheme($, directory)).id)
    })
    // Glass behind the chat: a bit darker and softer than before so the text reads
    // easily, while the office still shows through at the sides.
    await $.theme.set({ backdrop: { scene: SCENE, glass: { blur: 4, opacity: 0.8 } } })
    // In-memory task links do not survive a restart: drop tool-started Codex
    // workers; the PID scan brings back any run that is really still going.
    noteModel($)
    tickTimer = $.clock.every(1000, () => tick($))
    sweep($, true)
    await $.command.register({ name: 'office-theme', description: '배경 테마 목록 확인 또는 이름으로 전환' })
    await $.command.register({ name: 'office-swap', description: '메인 캐릭터를 지금 다른 캐릭터로 교대' })
    await $.command.register({ name: 'office-debug', description: '최근 사무실 프레임을 진단 파일로 저장 (내 PC에만)' })

    return next(e)
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'office-theme' }, async ($, e) => {
    let text = '배경 테마를 적용하지 못함'
    await serial($, async () => {
      const directory = await overrideDirectory($)
      const saved = await readTheme($, directory)
      const name = e.args.trim()
      const selected = findTheme(name)
      if (selected === undefined) {
        if ((await read($, sceneAtom)).themeId !== saved.id) await step($, saved.id)
        text = (name ? '알 수 없는 테마임\n' : '') + themeList(saved)
        return
      }
      if (directory === undefined) {
        text = '홈 폴더를 찾지 못해 테마를 저장하지 못함'
        return
      }
      try {
        await $.fs.write(themeFile(directory), selected.id + '\n')
      } catch {
        text = 'theme.txt에 저장하지 못해 기존 테마를 유지함'
        return
      }
      await step($, selected.id)
      text = `${selected.name} (${selected.id}) 테마로 변경하고 저장함`
    })
    return { text }
  })

  // /office-swap: the main character walks out and another one comes in, as the timed turn does.
  // The reply names the running version, so a stale (not yet restarted) install is easy to spot.
  on('command.run', { command: 'office-swap' }, async $ => {
    let text = ''
    await serial($, async () => {
      const [scene, now] = await Promise.all([read($, sceneAtom), $.clock.now()])
      const asked = requestTurn(scene, now)
      const free = scene.rotation?.order.some(key => !key.startsWith(BUNNY_SLOT) && !scene.walkers.some(w => w.appearance === key)) === true
      if (asked === undefined) {
        text = '교대할 캐릭터 없음: 벡터 캐릭터 폴더가 있을 때만 교대함'
      } else if (!free) {
        text = '지금 나와 있지 않은 캐릭터가 없어 교대할 수 없음'
      } else {
        await update($, sceneAtom, () => asked)
        swapCaptureAt = now + 30_000
        text = `곧 교대함 (v${OFFICE_VERSION}): 메인이 문으로 나가고, 문이 닫히고 3초 뒤 다른 캐릭터가 들어옴 (그 사이 작업은 도착 후 처리)`
      }
    })
    return { text }
  })

  // /office-debug: writes the last frames the app drew (scene + exact SVG) to a local file for diagnosis.
  on('command.run', { command: 'office-debug' }, async $ => {
    const directory = await overrideDirectory($)
    if (directory === undefined) return { text: '홈 폴더를 찾지 못해 저장하지 못함' }
    const path = directory.replace(/override-characters$/, 'debug-frames.json')
    await $.fs.write(path, JSON.stringify({ version: OFFICE_VERSION, savedAt: await $.clock.now(), frames: recentFrames }))
    return { text: `최근 프레임 ${recentFrames.length}장 저장함 (v${OFFICE_VERSION}): ${path}` }
  })

  on('tool.call', async ($, e, next) => {
    const who = e.agentId ?? MAIN
    const id = e.tool_use_id
    const paths = ['file_path', 'path', 'notebook_path'].map(key => fieldOf(e, key))
    const act = actForTool(e.tool, e.tool === 'Bash' ? e.command : undefined, paths)

    // Only Claude and the subagents it started: engine forks stay off the floor.
    // The engine's memory fork saves for Claude, so Claude goes to the fridge.
    const isSave = act === 'memory' && isMemorySave(e.tool, e.tool === 'Bash' ? e.command : undefined)
    const command = fieldOf(e, 'command')
    const isCodex =
      who === MAIN &&
      (CODEX_TOOL.test(e.tool) ||
        ((e.tool === 'Bash' || e.tool === 'PowerShell') && command !== undefined && CODEX_EXEC.test(command)))

    if (isCodex) {
      pendingCodex.set(id, turns.get(MAIN))
      note($, (intent, now) => codexStarted(intent, id, now))
    }
    if (who === MAIN && e.tool === 'TaskStop') {
      const task = fieldOf(e, 'task_id') ?? fieldOf(e, 'shell_id')
      const callId = task === undefined ? undefined : codexByTask.get(task)

      if (callId !== undefined) {
        finishCodex($, codexByTask, [callId])
      }
    }

    note($, (intent, now) => {
      const noted = isSave ? memorySaved(intent) : intent

      if (who === MAIN || intent.workers[who] !== undefined) {
        return toolStarted(noted, who, id, act, now)
      }

      return act === 'memory' ? toolStarted(noted, MAIN, id, act, now) : intent
    })
    let ran: unknown

    try {
      ran = await next(e)

      return ran as Awaited<ReturnType<typeof next>>
    } finally {
      note($, (intent, now) => toolFinished(toolFinished(intent, who, id, now), MAIN, id, now))
      if (isCodex) {
        pendingCodex.delete(id)
        const task = e.tool === 'Bash' || e.tool === 'PowerShell' ? backgroundTaskOf(ran) : undefined

        if (task === undefined) {
          finishCodex($, codexByTask, [id])
        } else {
          codexByTask.set(task, id)
          // A notification can arrive before the launch result. Do not restore
          // its task link after that worker has already ended.
          note($, intent => {
            const worker = intent.workers[codexIdOf(id)]
            if ((worker === undefined || worker.doneAt !== undefined) && codexByTask.get(task) === id) codexByTask.delete(task)
            return intent
          })
        }
      }
    }
  }).catch(($, e, next) => next(e))

  on('agent.spawn', async ($, e, next) => {
    const started = await next(e)
    const id = 'agentId' in started ? started.agentId : undefined

    if (id !== undefined) {
      note($, (intent, now) => spawned(intent, id, e.description, now, started.model))
    }

    return started
  }).catch(($, e, next) => next(e))

  on('turn.start', ($, e, next) => {
    turns.set(e.agentId ?? MAIN, e.turnId)
    note($, (intent, now) => turnStarted(intent, e.agentId ?? MAIN, now))
    if (e.agentId === undefined) {
      noteModel($)
    }

    return next(e)
  }).catch(($, e, next) => next(e))

  on('turn.complete', ($, e, next) => {
    const who = e.agentId ?? MAIN
    const currentTurn = turns.get(who)
    // A late completion may belong to the turn before a resumed run.
    if (currentTurn === undefined || currentTurn === e.turnId) {
      note($, (intent, now) => turnEnded(intent, who, now))
    }
    if (e.agentId === undefined) {
      const unfinished = [...pendingCodex].filter(([, turnId]) => turnId === undefined || turnId === e.turnId).map(([id]) => id)
      for (const id of unfinished) pendingCodex.delete(id)
      finishCodex($, codexByTask, unfinished)
      sweepIfFound($)
    }

    return next(e)
  }).catch(($, e, next) => next(e))

  // Reports are terminal even when the subagent's turn.complete was missed.
  on('agent.report', ($, e, next) => {
    note($, (intent, now) => {
      const worker = intent.workers[e.agentId]
      return worker?.kind === 'sub' && worker.doneAt === undefined ? turnEnded(intent, e.agentId, now) : intent
    })
    return next(e)
  }).catch(($, e, next) => next(e))

  on('session.compact', async ($, e, next) => {
    if (e.agentId !== undefined || e.trigger === 'precompute') {
      return next(e)
    }
    note($, (intent, now) => compactStarted(intent, now))
    try {
      return await next(e)
    } finally {
      note($, intent => compactEnded(intent))
    }
  }).catch(($, e, next) => next(e))

  // A background run reports back in a task notification naming its call.
  on('session.append', async ($, e, next) => {
    const kept = await next(e)

    if (e.agentId === undefined) {
      const text = textOf(e.message.content)

      const ids: string[] = []
      for (const match of text.matchAll(/<task-notification>([\s\S]*?)<\/task-notification>/g)) {
        const notification = match[1] ?? ''
        if (!/<status>\s*(completed|failed|killed|stopped)\s*<\/status>/.test(notification)) continue
        const task = /<task-id>([^<]+)<\/task-id>/.exec(notification)?.[1]?.trim()
        const id = /<tool-use-id>([^<]+)<\/tool-use-id>/.exec(notification)?.[1]?.trim() ?? (task === undefined ? undefined : codexByTask.get(task))
        if (id !== undefined) ids.push(id)
      }

      if (ids.length > 0) {
        finishCodex($, codexByTask, ids)
        sweepIfFound($)
      }
    }

    return kept
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    const isOurs = e.props.plugin === $.plugin.name && e.props.scene === SCENE

    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || !isOurs) {
      return next(e)
    }
    // Intent changes that do not change the visible scene must not reload an
    // interactive SVG iframe. step publishes the display-relevant Codex ids.
    const [scene, now] = await Promise.all([read($, sceneAtom), $.clock.now()])
    const activeCodex = new Set(scene.activeCodex ?? [])

    const sources = renderOfficeLayers(scene, now, { characters: characterSheet, castConfig, activeCodex, daySeconds: localDaySeconds(now) })
    if (!reportedBudgetFallback && scene.walkers.some(walker => characterSheet?.roster.includes(walker.appearance ?? '')) &&
      !sources.some(source => /id="cs\d/.test(source))) {
      $.ui.log('pixel-office-codex: character art exceeds the bounded SVG budget; built-in characters retained. Use a clean flat-color sheet with fewer small regions.')
      reportedBudgetFallback = true
    }
    const finishedAt = characterSheet === undefined ? now : await $.clock.now()
    // The host still has to load the new frame after this returns; start the
    // animations slightly ahead so a re-render never pulls walkers backwards.
    const shift = finishedAt - now + (characterSheet === undefined ? 0 : MOUNT_LEAD_MS)
    const timed = retimeOfficeLayers(sources, shift)
    recentFrames.push({ at: now, finishedAt, shift, scene, sources: timed })
    if (recentFrames.length > RECENT_FRAMES) recentFrames.shift()
    if (swapCaptureAt !== undefined && now >= swapCaptureAt) {
      swapCaptureAt = undefined
      const directory = await overrideDirectory($)
      if (directory !== undefined) await $.fs.write(directory.replace(/override-characters$/, 'debug-frames.json'), JSON.stringify({ version: OFFICE_VERSION, savedAt: now, auto: true, frames: recentFrames }))
    }
    return officeBackdrop(timed, describeOffice(scene))
  }).catch(($, e, next) => next(e))
}
