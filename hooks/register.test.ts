// `claude plugin test office` loads the real register.tsx for each case. Only
// the engine beneath it is mocked; state, hook dispatch and scene logic are real.
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On, ProcessRunResult, ToolCallInput, ToolCallResult } from 'claude-code'
import type { OfficeIntent, OfficeScene, OfficeWorker } from '../types'
import { desiredAct, emptyIntent, ensureMain, spawned, toolStarted, turnStarted } from './office/world'
import { TEST_CHARACTER_PNG } from './office/test-sheet'
import { nextCharacterFrameAt, renderOffice } from './office/scene'

const INTENT = { plugin: 'pixel-office-codex', key: 'intent' } as const

const setup = (on: On, persisted?: OfficeIntent, persistedScene?: OfficeScene) => {
  const clock = mock.clock(on, { now: 1000 })
  mock.session(on)
  let intent: OfficeIntent = persisted ?? { workers: {} }
  let scene: OfficeScene = persistedScene ?? { walkers: [] }
  let folder: 'missing' | 'empty' | 'unreadable' | 'characters' = 'empty'
  let cast: string | undefined
  let preference: string | undefined
  let themeReads = 0
  let writable = true
  let extraThemes: Record<string, string> = {}
  const calls: ToolCallInput[] = []
  let reply: (e: ToolCallInput) => ToolCallResult | Promise<ToolCallResult> = () => ({ result: {} })
  let scan: Pick<ProcessRunResult, 'exitCode' | 'stdout' | 'stderr'> = { exitCode: 0, stdout: '[]', stderr: '' }
  let scans = 0
  on('state.get', INTENT, async (_, e, next) => {
    const got = await next(e)
    return persisted !== undefined && got.value?.version === 0
      ? { value: { value: { shape: 'intent-1', value: persisted }, version: 0 } }
      : got
  })
  on('state.set', INTENT, async (_, e, next) => {
    const saved = await next(e)
    if (saved.value?.isSet) intent = e.value.value
    return saved
  })
  on('session.model', () => ({ value: 'claude-sonnet-4-6' }))
  on('state.get', { plugin: 'pixel-office-codex', key: 'scene' }, async (_, e, next) => {
    const got = await next(e)
    return persistedScene !== undefined && got.value?.version === 0
      ? { value: { value: { shape: 'scene-8', value: persistedScene }, version: 0 } }
      : got
  })
  on('state.set', { plugin: 'pixel-office-codex', key: 'scene' }, async (_, e, next) => {
    const saved = await next(e)
    if (saved.value?.isSet) scene = e.value.value
    return saved
  })
  on('tool.call', (_, e) => { calls.push(e); return reply(e) })
  on('process.run', () => { scans += 1; return { value: { ...scan, isStdoutTruncated: false, isStderrTruncated: false } } })
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('env.get', () => ({ value: 'C:/office-test' }))
  on('fs.list', (_, e) => {
    if (e.path.replaceAll('\\', '/').endsWith('/hooks/office/themes')) {
      return { value: Object.keys(extraThemes).map(name => ({ name, kind: 'file' as const, isLink: false, size: 128, mtimeMs: 0 })) }
    }
    if (folder === 'missing') throw new Error('ENOENT: no such file')
    return { value: folder === 'empty' ? [] : [{ name: 'custom.png', kind: 'file' as const, isLink: false, size: 512, mtimeMs: 0 }] }
  })
  on('fs.read', (_, e) => {
    if (e.path.endsWith('.theme.json')) return { value: extraThemes[e.path.split(/[\\/]/).pop()!] ?? '' }
    if (e.path.replaceAll('\\', '/').endsWith('/.claude/pixel-office/theme.txt')) {
      themeReads++
      if (preference === undefined) throw new Error('ENOENT: no such file')
      return { value: preference }
    }
    if (e.path.endsWith('cast.json')) {
      if (cast === undefined) throw new Error('ENOENT: no such file')
      return { value: { base64: btoa(cast) } }
    }
    return { value: { base64: folder === 'characters' ? TEST_CHARACTER_PNG : '' } }
  })
  on('fs.write', (_, e) => {
    if (!writable || !e.path.replaceAll('\\', '/').endsWith('/.claude/pixel-office/theme.txt')) throw new Error('write failed')
    preference = e.text
    return { value: undefined }
  })
  on('ui.log', () => ({ value: undefined }))
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'backdrop' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000 }, rateLimits: [] } }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('agent.spawn', () => ({ agentId: 'helper', model: 'claude-haiku-4-5' }))
  on('agent.report', (_, e) => ({ text: e.text }))
  return {
    clock, calls, intent: () => intent, scene: () => scene, scans: () => scans,
    reply: (answer: typeof reply) => { reply = answer },
    scan: (answer: typeof scan) => { scan = answer },
    folder: (value: typeof folder) => { folder = value },
    cast: (value: string | undefined) => { cast = value },
    preference: () => preference, themeReads: () => themeReads,
    setPreference: (value: string | undefined) => { preference = value },
    denyWrites: () => { writable = false },
    themes: (files: Record<string, string>) => { extraThemes = files },
  }
}

type Harness = ReturnType<typeof setup>
const messages = [{ role: 'user' as const, text: 'work', toolUses: [] }]
const shellResult = { stdout: '', stderr: '', interrupted: false }
const backgroundResult = (task = 'bk9tjrem8'): ToolCallResult => ({ result: { ...shellResult, backgroundTaskId: task } })
const backgroundText = (task = 'bk9tjrem8') => `Command running in background with ID: ${task}. Output is being written to: C:\\tmp\\task.output`
const workerOf = (h: Harness, callId: string) => h.intent().workers[`codex-${callId}`]
const expectWorking = (worker: OfficeWorker | undefined) => {
  expect(worker).toBeDefined()
  expect(worker?.doneAt).toBeUndefined()
  expect(worker?.isTurnActive).toBe(true)
  expect(Object.keys(worker?.running ?? {})).toHaveLength(1)
}
const expectEnded = (worker: OfficeWorker | undefined) => {
  expect(worker).toBeDefined()
  expect(worker?.doneAt).toBeDefined()
  expect(worker?.isTurnActive).toBe(false)
  expect(worker?.running).toEqual({})
}
const start = ($: Engine, turnId = 'turn-1', agentId?: string) => $.turn.start({ text: 'work', turnId, ...(agentId ? { agentId } : {}) })
const complete = ($: Engine, turnId = 'turn-1', reason: 'answer' | 'aborted' | 'error' = 'answer', agentId?: string) =>
  $.turn.complete({ turnId, answer: '', durationMs: 100, isAborted: reason === 'aborted', reason, ...(agentId ? { agentId } : {}) })
const sessionStart = ($: Engine) => $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
const background = async ($: Engine, h: Harness, result = backgroundResult(), tool: 'Bash' | 'PowerShell' = 'Bash') => {
  h.reply(() => result)
  await $.tool.call({ tool, command: 'codex.exe exec work', run_in_background: true })
  await h.clock.settle()
  const id = h.calls[h.calls.length - 1]?.tool_use_id ?? ''
  expect(id).not.toBe('')
  expectWorking(workerOf(h, id))
  return id
}
const append = ($: Engine, text: string, agentId?: string) => $.session.append({
  door: 'delivery', origin: { kind: 'engine' }, uuid: 'notification',
  message: { type: 'user', role: 'user', isMeta: true, content: [{ type: 'text', text }] },
  ...(agentId ? { agentId } : {}),
})
const notification = (id: string, status: string) => `<task-notification>\n<task-id>bk9tjrem8</task-id>\n<tool-use-id>${id}</tool-use-id>\n<status>${status}</status>\n</task-notification>`
const spawnHelper = async ($: Engine) => {
  await $.agent.spawn({ tool_use_id: 'spawn-helper', prompt: 'review', description: 'Helper', subagentType: 'general-purpose',
    provider: { plugin: 'engine', tier: 'core' }, parentModel: 'claude-sonnet-4-6', background: true, fork: false })
  await start($, 'helper-turn', 'helper')
}
const staleIntent = () => {
  let intent = ensureMain(emptyIntent(), 0)
  for (const id of ['codex-stale', 'codex-pid-42', 'helper']) {
    intent = toolStarted(turnStarted(spawned(intent, id, id, 0, id.startsWith('codex-') ? 'codex' : 'haiku'), id, 0), id, id, 'type', 0)
  }
  return intent
}

test('one bundled theme file extends the registry on start without replacing builtins', async ($, on) => {
  const h = setup(on)
  const spring = { id: 'spring', name: '봄', description: '봄 온실', room: '<use href="#petal"/>',
    defs: '<circle id="petal" r="1"/>', css: '.petal{fill:pink}', nightLights: '<path d="M20 30h1"/>' }
  h.themes({
    'bad.theme.json': '{',
    'spring.theme.json': JSON.stringify(spring),
    'duplicate.theme.json': JSON.stringify({ ...spring, id: 'christmas' }),
  })
  h.setPreference('spring')
  await sessionStart($)
  await h.clock.settle()
  expect(h.scene().themeId).toBe('spring')
  const ui = await $.ui.mount({ plugin: 'pixel-office-codex', surface: 'desktop', component: 'Backdrop', props: { scene: 'office', plugin: 'pixel-office-codex', glass: false } })
  const svg = JSON.stringify(await ui.drawn())
  expect(svg).toContain('#petal')
  expect(svg).toContain('M20 30h1')
  await ui.unmount()
  h.themes({})
  await sessionStart($)
  expect(h.scene().themeId).toBe('greenhouse')
})

test('office-theme lists, saves, reloads and redraws without polling the file', async ($, on) => {
  const h = setup(on)
  const run = async (args = '') => (await $.command.run({
    command: 'office-theme', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 },
  })).text
  await sessionStart($)
  await h.clock.settle()
  const ui = await $.ui.mount({ plugin: 'pixel-office-codex', surface: 'desktop', component: 'Backdrop', props: { scene: 'office', plugin: 'pixel-office-codex', glass: false } })
  const snowy = async () => JSON.stringify(await ui.drawn()).includes('@keyframes xf')
  expect(await snowy()).toBe(false)
  expect(await run()).toContain('온실 (greenhouse) [현재]')
  expect(h.preference()).toBeUndefined()
  expect(await run(' 크리스마스 ')).toContain('변경하고 저장함')
  await h.clock.settle()
  expect(await snowy()).toBe(true)
  expect(h.preference()).toBe('christmas\n')
  expect(await run('unknown')).toContain('알 수 없는 테마')
  expect(await run()).toContain('크리스마스 (christmas) [현재]')
  const reads = h.themeReads()
  h.setPreference('greenhouse\n')
  await h.clock.advance(5000)
  expect(h.themeReads()).toBe(reads)
  expect(await snowy()).toBe(true)
  await run()
  await h.clock.settle()
  expect(await snowy()).toBe(false)
  await ui.unmount()
  h.setPreference('christmas')
  await sessionStart($)
  expect(h.scene().themeId).toBe('christmas')
  await run('온실')
  expect(h.preference()).toBe('greenhouse\n')
  h.denyWrites()
  expect(await run('christmas')).toContain('저장하지 못해')
  expect(h.scene().themeId).toBe('greenhouse')
})

for (const surface of ['desktop', 'mobile'] as const) test(`real ${surface} backdrop keeps a complete override timeline across motion boundaries`, async ($, on) => {
  const h = setup(on)
  h.folder('characters')
  await sessionStart($)
  await h.clock.settle()
  await start($)
  await $.tool.call({ tool: 'Read', file_path: 'sample.ts' })
  await h.clock.settle()
  const ui = await $.ui.mount({ plugin: 'pixel-office-codex', surface, component: 'Backdrop', props: { scene: 'office', plugin: 'pixel-office-codex', glass: false } })
  const before = JSON.stringify(await ui.drawn())
  expect(before.includes('data-character-quality')).toBe(true)
  const now = h.clock.now(), boundary = nextCharacterFrameAt(h.scene(), now)
  expect(boundary).toBeUndefined()
  await h.clock.advance(250)
  expect(JSON.stringify(await ui.drawn())).toBe(before)
  await ui.unmount()
})

test('one minute in a settled override cafe does not reload the backdrop', async ($, on) => {
  const h = setup(on)
  h.folder('characters')
  await sessionStart($)
  await h.clock.advance(120_000)
  const ui = await $.ui.mount({ plugin: 'pixel-office-codex', surface: 'desktop', component: 'Backdrop', props: { scene: 'office', plugin: 'pixel-office-codex', glass: false } })
  const first = JSON.stringify(await ui.drawn())
  let changes = 0
  for (let second = 0; second < 60; second += 1) {
    await h.clock.advance(1000)
    if (JSON.stringify(await ui.drawn()) !== first) changes += 1
  }
  expect(changes).toBe(0)
  await ui.unmount()
})

for (const folder of ['missing', 'empty', 'unreadable'] as const) {
  test(`override ${folder} folder starts with normal bunnies and valid SVG references`, async ($, on) => {
    const h = setup(on)
    h.folder(folder)
    await sessionStart($)
    await h.clock.settle()
    expect(h.scene().walkers).toHaveLength(1)
    expect(h.scene().walkers[0]?.appearance).toBeUndefined()
    expect(h.scene().rotation).toBeUndefined()
    const svg = renderOffice(h.scene(), 1000)
    const ids = new Set([...svg.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]))
    expect([...svg.matchAll(/(?:href="#|url\(#)([\w-]+)/g)].every(m => ids.has(m[1]))).toBe(true)
  })
}

test('saved override appearances are cleared before the reload backdrop, and adding the folder switches back', async ($, on) => {
  const intent = ensureMain(emptyIntent(), 0)
  const persisted: OfficeScene = {
    walkers: [
      { id: 'main', kind: 'main', cast: 'plain', look: 0, title: 'Claude', appearance: 'gone', act: 'idle', from: [323, 196], route: ['sa'], seat: 'sa', departAt: 0, arriveAt: 0 },
      { id: 'old-visitor', kind: 'sub', cast: 'plain', look: 0, title: 'Visitor', appearance: 'gone-too', act: 'idle', from: [321, 97], route: ['ta'], seat: 'ta', departAt: 0, arriveAt: 0, visitUntil: 500_000 },
    ], rotation: { order: ['gone', 'gone-too'], nextVisitAt: 400_000, cadence: 2 },
  }
  const h = setup(on, intent, persisted)
  h.cast('{"bunnies":0}')
  h.folder('missing')
  await sessionStart($)
  expect(h.scene().walkers).toHaveLength(1)
  expect(h.scene().walkers[0]?.appearance).toBeUndefined()
  expect(h.scene().rotation).toBeUndefined()
  h.folder('characters')
  await sessionStart($)
  expect(h.scene().walkers[0]?.appearance).toBe('custom')
  h.folder('missing')
  await sessionStart($)
  expect(h.scene().walkers[0]?.appearance).toBeUndefined()
  expect(h.scene().rotation).toBeUndefined()
  expect(renderOffice(h.scene(), 1000).includes('href="#cs')).toBe(false)
})

test('a loaded one-character folder uses that cast first and a bunny for simultaneous overflow', async ($, on) => {
  const h = setup(on)
  h.cast('{"bunnies":0}')
  h.folder('characters')
  await sessionStart($)
  await h.clock.settle()
  expect(h.scene().walkers[0]?.appearance).toBe('custom')
  await spawnHelper($)
  await h.clock.settle()
  expect(h.scene().walkers.filter(w => w.appearance === 'custom')).toHaveLength(1)
  expect(h.scene().walkers.find(w => w.id === 'helper')?.appearance).toBeUndefined()
})

test('with a custom folder the main is a character and helpers are bunnies', async ($, on) => {
  const h = setup(on)
  h.folder('characters')
  await sessionStart($)
  await h.clock.settle()
  expect(h.scene().walkers.find(w => w.id === 'main')?.appearance).toBe('custom')
  await spawnHelper($)
  await h.clock.settle()
  expect(h.scene().walkers.find(w => w.id === 'helper')?.appearance).toBeUndefined()
})

for (const tool of ['Bash', 'PowerShell', 'mcp__codex__codex'] as const) {
  test(`sync ${tool}: appears before result, ends after result, leaves the scene`, async ($, on) => {
    const h = setup(on)
    await sessionStart($)
    await h.clock.settle()
    await start($)
    await h.clock.settle()
    h.reply(async () => { await h.clock.sleep(100); return { result: shellResult } })
    const pending = $.tool.call({ tool, command: 'codex.exe exec work' })
    await h.clock.settle()
    const id = h.calls[0]?.tool_use_id ?? ''
    expectWorking(workerOf(h, id))
    expect(h.scene().walkers.find(w => w.id === `codex-${id}`)?.cast).toBe('codex')
    await h.clock.advance(100)
    await pending
    await h.clock.settle()
    expectEnded(workerOf(h, id))
    expect(h.intent().workers.main?.isTurnActive).toBe(true)
    expect(h.intent().workers.main?.running).toEqual({})
    await h.clock.advance(150000)
    expect(workerOf(h, id)).toBeUndefined()
    expect(h.scene().walkers.some(w => w.id === `codex-${id}`)).toBe(false)
    expect(h.scene().walkers.some(w => w.id === 'main')).toBe(true)
  })
}

for (const status of ['completed', 'failed', 'killed', 'stopped']) {
  test(`background notification ${status} ends its Codex worker`, async ($, on) => {
    const h = setup(on)
    await start($)
    await h.clock.settle()
    const id = await background($, h)
    await complete($)
    await h.clock.settle()
    expectWorking(workerOf(h, id))
    await append($, notification(id, status))
    await h.clock.settle()
    expectEnded(workerOf(h, id))
  })
}

for (const form of ['field', 'text', 'stdout'] as const) {
  for (const key of ['task_id', 'shell_id'] as const) {
    test(`TaskStop ${key} ends ${form} background immediately and preserves other workers`, async ($, on) => {
      const h = setup(on)
      await start($)
      await h.clock.settle()
      await spawnHelper($)
      await h.clock.settle()
      const result = form === 'field' ? backgroundResult()
        : form === 'text' ? { result: shellResult, text: backgroundText() }
        : { result: { ...shellResult, stdout: backgroundText() } }
      const id = await background($, h, result)
      const helper = h.intent().workers.helper
      h.reply(async () => { await h.clock.sleep(100); return { result: { message: 'Stopped', task_id: 'bk9tjrem8', task_type: 'local_bash' } } })
      const stop = $.tool.call({ tool: 'TaskStop', [key]: 'bk9tjrem8' })
      await h.clock.settle()
      expectEnded(workerOf(h, id))
      expect(h.intent().workers.helper).toEqual(helper)
      expect(h.intent().workers.main?.isTurnActive).toBe(true)
      await h.clock.advance(100)
      await stop
      await h.clock.settle()
    })
  }
}

test('several Codex runs: unrelated TaskStop changes none, a matching stop changes only one', async ($, on) => {
  const h = setup(on)
  await start($)
  await h.clock.settle()
  const a = await background($, h, backgroundResult('task-a'))
  const b = await background($, h, backgroundResult('task-b'), 'PowerShell')
  h.reply(() => ({ result: {} }))
  await $.tool.call({ tool: 'TaskStop', task_id: 'unrelated' })
  await h.clock.settle()
  expectWorking(workerOf(h, a))
  expectWorking(workerOf(h, b))
  await $.tool.call({ tool: 'TaskStop', task_id: 'task-a' })
  await h.clock.settle()
  expectEnded(workerOf(h, a))
  expectWorking(workerOf(h, b))
  await append($, notification(b, 'completed'))
  await h.clock.settle()
  expectEnded(workerOf(h, b))
})

test('TaskStop task_id takes precedence over deprecated shell_id', async ($, on) => {
  const h = setup(on)
  const a = await background($, h, backgroundResult('task-a'))
  const b = await background($, h, backgroundResult('task-b'))
  await $.tool.call({ tool: 'TaskStop', task_id: 'task-a', shell_id: 'task-b' })
  await h.clock.settle()
  expectEnded(workerOf(h, a))
  expectWorking(workerOf(h, b))
})

test('session restart ends stale tool Codex, leaves live PID and helper workers to their own lifecycle', async ($, on) => {
  const persisted = staleIntent()
  const h = setup(on, persisted)
  h.scan({ exitCode: 0, stdout: '[{"pid":42,"parent":1,"started":"2026-12-01"},{"pid":43,"parent":1,"started":"2026-12-01"}]', stderr: '' })
  await sessionStart($)
  await h.clock.settle()
  expectEnded(h.intent().workers['codex-stale'])
  expectWorking(h.intent().workers['codex-pid-42'])
  expectWorking(h.intent().workers['codex-pid-43'])
  expect(h.intent().workers.helper).toEqual(persisted.workers.helper)
  expect(h.intent().workers.main?.running).toEqual({})
  h.scan({ exitCode: 0, stdout: '[]', stderr: '' })
  await h.clock.advance(60000)
  expectEnded(h.intent().workers['codex-pid-42'])
  expectEnded(h.intent().workers['codex-pid-43'])
})

test('failed startup PID scan preserves PID workers and schedules a recovery scan', async ($, on) => {
  const h = setup(on, staleIntent())
  h.scan({ exitCode: 1, stdout: '', stderr: 'scan unavailable' })
  await sessionStart($)
  await h.clock.settle()
  expectEnded(h.intent().workers['codex-stale'])
  expectWorking(h.intent().workers['codex-pid-42'])
  h.scan({ exitCode: 0, stdout: '[]', stderr: '' })
  await h.clock.advance(60000)
  expect(h.scans()).toBe(2)
  expectEnded(h.intent().workers['codex-pid-42'])
})

test('normal Claude and subagent tools never create Codex workers', async ($, on) => {
  const h = setup(on)
  await start($)
  await h.clock.settle()
  await spawnHelper($)
  await h.clock.settle()
  h.reply(async () => { await h.clock.sleep(100); return { result: shellResult } })
  const main = $.tool.call({ tool: 'Bash', command: 'npm test' })
  const sub = $.tool.call({ tool: 'Bash', command: 'codex.exe exec work', agentId: 'helper' })
  await h.clock.settle()
  expectWorking(h.intent().workers.main)
  expectWorking(h.intent().workers.helper)
  expect(Object.keys(h.intent().workers).sort()).toEqual(['helper', 'main'])
  await h.clock.advance(100)
  await Promise.all([main, sub])
  expect(h.intent().workers.main?.running).toEqual({})
  expect(h.intent().workers.helper?.running).toEqual({})
  await complete($)
  await h.clock.settle()
  expect(h.intent().workers.helper?.isTurnActive).toBe(true)
  await complete($, 'helper-turn', 'answer', 'helper')
  await h.clock.settle()
  expectEnded(h.intent().workers.helper)
  expect(h.intent().workers.main?.doneAt).toBeUndefined()
})

test('nonterminal, unrelated and subagent notifications leave a main Codex run working', async ($, on) => {
  const h = setup(on)
  const id = await background($, h)
  await append($, notification(id, 'running'))
  await h.clock.settle()
  await append($, notification('unknown', 'completed'))
  await h.clock.settle()
  await append($, notification(id, 'completed'), 'helper')
  await h.clock.settle()
  expectWorking(workerOf(h, id))
})

test('terminal notifications are scoped per block, not all tool ids in the row', async ($, on) => {
  const h = setup(on)
  const a = await background($, h, backgroundResult('task-a'))
  const b = await background($, h, backgroundResult('task-b'))
  await append($, `${notification(a, 'completed')}\n${notification(b, 'running')}`)
  await h.clock.settle()
  expectEnded(workerOf(h, a))
  expectWorking(workerOf(h, b))
})

for (const result of [
  { result: { ...shellResult, stdout: 'no backgroundTaskId; not running in background' } },
  { result: { content: [{ type: 'text', text: backgroundText() }] } },
  { result: 'failed while running in background', text: backgroundText(), isError: true },
  { deny: 'Denied: running in background' },
] satisfies ToolCallResult[]) {
  test(`finished/error result is not a background launch: ${JSON.stringify(result)}`, async ($, on) => {
    const h = setup(on)
    h.reply(() => result)
    await $.tool.call({ tool: 'mcp__codex__codex', prompt: 'work' })
    await h.clock.settle()
    expectEnded(workerOf(h, h.calls[0]?.tool_use_id ?? ''))
  })
}

test('errored Bash background-shaped result still ends the worker', async ($, on) => {
  const h = setup(on)
  h.reply(() => ({ result: { ...shellResult, backgroundTaskId: 'bk9tjrem8' }, text: backgroundText(), isError: true }))
  await $.tool.call({ tool: 'Bash', command: 'codex.exe exec work' })
  await h.clock.settle()
  expectEnded(workerOf(h, h.calls[0]?.tool_use_id ?? ''))
})

test('tool.call throwing unwinds both the Claude tool and Codex worker', async ($, on) => {
  const h = setup(on)
  h.reply(() => { throw new Error('simulated tool failure') })
  await start($)
  await h.clock.settle()
  // The kit has no real tool bottom: a skipped throwing test hook rejects.
  await $.tool.call({ tool: 'Bash', command: 'codex.exe exec work' }).catch(() => undefined)
  await h.clock.settle()
  expectEnded(workerOf(h, h.calls[0]?.tool_use_id ?? ''))
  expect(h.intent().workers.main?.running).toEqual({})
  expect(h.calls).toHaveLength(1)
})

for (const reason of ['answer', 'aborted', 'error'] as const) {
  test(`turn.complete ${reason} clears unfinished foreground Codex, preserves background and subagents`, async ($, on) => {
    const h = setup(on)
    await start($)
    await h.clock.settle()
    await spawnHelper($)
    await h.clock.settle()
    const bg = await background($, h)
    h.reply(async () => { await h.clock.sleep(200); return { result: shellResult } })
    const pending = $.tool.call({ tool: 'Bash', command: 'codex.exe exec work' })
    await h.clock.settle()
    const fg = h.calls[h.calls.length - 1]?.tool_use_id ?? ''
    expectWorking(workerOf(h, fg))
    await complete($, 'turn-1', reason)
    await h.clock.settle()
    expectEnded(workerOf(h, fg))
    expectWorking(workerOf(h, bg))
    expect(h.intent().workers.main?.running).toEqual({})
    expect(h.intent().workers.helper?.isTurnActive).toBe(true)
    await h.clock.advance(200)
    await pending
    await h.clock.settle()
    expectEnded(workerOf(h, fg))
  })
}

test('late completion of an older turn cannot end the newer turn or its Codex call', async ($, on) => {
  const h = setup(on)
  await start($, 'old')
  await h.clock.settle()
  await start($, 'new')
  await h.clock.settle()
  h.reply(async () => { await h.clock.sleep(100); return { result: shellResult } })
  const pending = $.tool.call({ tool: 'Bash', command: 'codex.exe exec work' })
  await h.clock.settle()
  const id = h.calls[0]?.tool_use_id ?? ''
  await complete($, 'old', 'aborted')
  await h.clock.settle()
  expectWorking(workerOf(h, id))
  expectWorking(h.intent().workers.main)
  await h.clock.advance(100)
  await pending
  await h.clock.settle()
})

for (const status of ['completed', 'failed', 'stopped'] as const) {
  test(`agent.report ${status} ends a known subagent when turn.complete was missed`, async ($, on) => {
    const h = setup(on)
    await start($)
    await h.clock.settle()
    await spawnHelper($)
    await h.clock.settle()
    const id = await background($, h)
    await $.agent.report({ agentId: 'helper', subagentType: 'general-purpose', provider: { plugin: 'engine', tier: 'core' }, status, text: 'done' })
    await h.clock.settle()
    expectEnded(h.intent().workers.helper)
    expectWorking(workerOf(h, id))
    expect(h.intent().workers.main?.isTurnActive).toBe(true)
    await $.agent.report({ agentId: 'unknown-fork', subagentType: 'fork', provider: { plugin: 'engine', tier: 'core' }, status, text: '' })
    await h.clock.settle()
    expect(h.intent().workers['unknown-fork']).toBeUndefined()
  })
}

for (const outcome of ['success', 'skip', 'throw'] as const) {
  test(`compaction ${outcome} clears the compaction flag and preserves active workers`, async ($, on) => {
    const h = setup(on)
    on('session.compact', async () => {
      await h.clock.sleep(100)
      if (outcome === 'throw') throw new Error('compaction failed')
      return outcome === 'skip' ? { skip: 'skipped' } : { messages }
    })
    await start($)
    await h.clock.settle()
    await spawnHelper($)
    await h.clock.settle()
    const id = await background($, h)
    const pending = $.session.compact({ trigger: 'manual', messages }).catch(() => undefined)
    await h.clock.settle()
    expect(h.intent().isCompacting).toBe(true)
    await h.clock.advance(100)
    await pending
    await h.clock.settle()
    expect(h.intent().isCompacting).toBeUndefined()
    expectWorking(workerOf(h, id))
    expect(h.intent().workers.helper?.isTurnActive).toBe(true)
    expect(h.intent().workers.main?.isTurnActive).toBe(true)
    await append($, notification(id, 'completed'))
    await h.clock.settle()
    expectEnded(workerOf(h, id))
  })
}

test('subagent and precomputed compactions never start the main janitor', async ($, on) => {
  const h = setup(on)
  on('session.compact', () => ({ messages }))
  await $.session.compact({ trigger: 'auto', messages, agentId: 'helper' })
  await h.clock.settle()
  await $.session.compact({ trigger: 'precompute', messages })
  await h.clock.settle()
  expect(h.intent().compactAt).toBeUndefined()
})

test('a duplicate completion does not postpone the Codex departure', async ($, on) => {
  const h = setup(on)
  const id = await background($, h)
  await append($, notification(id, 'completed'))
  await h.clock.settle()
  const endedAt = workerOf(h, id)?.doneAt
  await h.clock.advance(1000)
  await append($, notification(id, 'completed'))
  await h.clock.settle()
  expect(workerOf(h, id)?.doneAt).toBe(endedAt)
  expect(desiredAct(workerOf(h, id)!, 121000)).toBe('leave')
})

test('TaskStop immediately after the launch result needs no state-queue settling', async ($, on) => {
  const h = setup(on)
  h.reply(e => e.tool === 'TaskStop' ? { result: {} } : backgroundResult())
  await $.tool.call({ tool: 'Bash', command: 'codex.exe exec work', run_in_background: true })
  const id = h.calls[0]?.tool_use_id ?? ''
  await $.tool.call({ tool: 'TaskStop', task_id: 'bk9tjrem8' })
  await h.clock.settle()
  expectEnded(workerOf(h, id))
})

test('a notification before the background launch result cannot resurrect the worker', async ($, on) => {
  const h = setup(on)
  h.reply(async () => { await h.clock.sleep(100); return backgroundResult() })
  const pending = $.tool.call({ tool: 'Bash', command: 'codex.exe exec work', run_in_background: true })
  await h.clock.settle()
  const id = h.calls[0]?.tool_use_id ?? ''
  expectWorking(workerOf(h, id))
  await append($, notification(id, 'completed'))
  await h.clock.settle()
  expectEnded(workerOf(h, id))
  const endedAt = workerOf(h, id)?.doneAt
  await h.clock.advance(100)
  await pending
  await h.clock.settle()
  expectEnded(workerOf(h, id))
  expect(workerOf(h, id)?.doneAt).toBe(endedAt)
  expect(h.intent().workers.main?.running).toEqual({})
})

test('a task-id-only terminal notification resolves the stored task link', async ($, on) => {
  const h = setup(on)
  const id = await background($, h)
  await append($, '<task-notification><task-id>bk9tjrem8</task-id><status> completed </status></task-notification>')
  await h.clock.settle()
  expectEnded(workerOf(h, id))
  const endedAt = workerOf(h, id)?.doneAt
  await h.clock.advance(100)
  await $.tool.call({ tool: 'TaskStop', task_id: 'bk9tjrem8' })
  await h.clock.settle()
  expect(workerOf(h, id)?.doneAt).toBe(endedAt)
})

test('Bash text-only result preserves the actual task id for TaskStop', async ($, on) => {
  const h = setup(on)
  const id = await background($, h, { result: backgroundText('text-only_123') })
  await $.tool.call({ tool: 'TaskStop', task_id: 'text-only_123' })
  await h.clock.settle()
  expectEnded(workerOf(h, id))
})

test('requesting background does not keep a completed Bash result working', async ($, on) => {
  const h = setup(on)
  h.reply(() => ({ result: { ...shellResult, stdout: 'backgroundTaskId is absent; not running in background' } }))
  await $.tool.call({ tool: 'Bash', command: 'codex.exe exec work', run_in_background: true })
  await h.clock.settle()
  expectEnded(workerOf(h, h.calls[0]?.tool_use_id ?? ''))
})
