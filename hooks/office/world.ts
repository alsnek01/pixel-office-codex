// What the office does. Hooks note what Claude and its subagents are doing
// (the intent); a tick turns that into walks across the room (the scene).
// Everything here is pure: same input, same output.

import type { OfficeAct, OfficeCast, OfficeIntent, OfficeScene, OfficeWalker, OfficeWorker } from '../../types'
import { LOOK_COUNT, castOf } from './casts'
import {
  DESKS,
  JANITOR_ROUTE,
  JANITOR_SPEED,
  MAIN_SEATS,
  SPARE_SPOTS,
  SPEED,
  STATIONS,
  SUB_SEATS,
  REST_SEATS,
  STANDING_REST_SPOTS,
  lengthOf,
  pointOf,
  positionOn,
  routeBetween,
} from './layout'
import type { Pt } from './layout'
import { hashOf } from './pixel'
import { motionOf, positionAt, walkingPoints } from './motion'
import type { MovingWalker } from './motion'

export const MAIN = 'main'

/** How long a finished subagent sits in the kitchen before it goes home. */
export const REST_MS = 120_000
/** A delayed/reloaded arrival still gets a visible break before its old timer expires. */
export const MIN_REST_MS = 20_000
/** How long a worker stays at a station after its tool returned. */
const LINGER_MS = 2500
/** How long Claude waits after a turn before it goes for coffee. */
const IDLE_MS = 8000
/** The shortest stay after arriving, so a burst of quick tools doesn't jitter. */
const DWELL_MS = 1200
/** The shortest stay at a station: long enough to see the drawer open. */
const STATION_DWELL_MS = 2000
/** Arrival opportunities, including the first: five to ten minutes apart. */
export const VISIT_INTERVAL_MIN_MS = 300_000
export const VISIT_INTERVAL_MAX_MS = 600_000
/** Each visitor's stay starts on arrival at its seat. */
export const VISIT_STAY_MIN_MS = 300_000
export const VISIT_STAY_MAX_MS = 600_000
export const VISIT_GROUP_MAX = 1
/** Capacity casting: the body that walks out while its role re-enters in another look. */
export const SWAP_PREFIX = 'swap-'
/** A walk counts as finished once the arrival settle (520 ms) is over. */
export const ARRIVAL_SETTLE_MS = 600
/**
 * Someone is still walking (or settling). The app may restart or pause a frame's animations
 * (remount, idle window), which puts walkers back at the frame's own moment. Redrawing every
 * tick while anyone walks keeps that moment within a second of now.
 */
export const anyoneWalking = (scene: OfficeScene, now: number): boolean =>
  scene.walkers.some(w => now < w.arriveAt + ARRIVAL_SETTLE_MS) ||
  (scene.janitor !== undefined && now < scene.janitor.arriveAt + ARRIVAL_SETTLE_MS)
/** After a swapped-out person is through the door, it closes and the room rests this long before the next one walks in. */
export const SWAP_GAP_MS = 3_000
const CAPACITY_CHECK_MS = 10_000
/** A main person hands over to another every 15–25 minutes in a quiet chat. */
const TURN_MIN_MS = 15 * 60_000
const TURN_MAX_MS = 25 * 60_000
const turnInterval = (seed: string): number => TURN_MIN_MS + hashOf(seed) % (TURN_MAX_MS - TURN_MIN_MS + 1)
const CAPACITY_QUIET_MS = 20_000
/** A swap asked for by the user waits only until everyone has sat down (no walk-outs in progress). */
const TURN_NOW_SETTLE_MS = 1_000

/**
 * The user asks for the main character to change now: the same walk-out as the timed turn,
 * done at the next moment when nobody is walking. Undefined when there is no rotation (no vector cast).
 */
export const requestTurn = (scene: OfficeScene, now: number): OfficeScene | undefined =>
  scene.rotation === undefined ? undefined : { ...scene, rotation: { ...scene.rotation, turnNow: true, nextTurnAt: now } }
/** Spare characters kept free before a bunny is swapped back to a person. */
const CAPACITY_MARGIN = 30_000
/** A person leaves once fewer than this many characters remain, so its walk out still fits. */
const CAPACITY_KEEP = 15_000
const visitInterval = (seed: string): number =>
  VISIT_INTERVAL_MIN_MS + hashOf(seed) % (VISIT_INTERVAL_MAX_MS - VISIT_INTERVAL_MIN_MS + 1)

export const emptyIntent = (): OfficeIntent => ({ workers: {} })
export const emptyScene = (): OfficeScene => ({ walkers: [] })

// ---------------------------------------------------------------- intent

/** `o` without `key`: state values are JSON, so a field is left out, never undefined. */
const without = <T extends object, K extends keyof T>(o: T, key: K): Omit<T, K> => {
  const copy = { ...o }
  delete copy[key]

  return copy
}

const newWorker = (id: string, now: number): OfficeWorker => ({
  kind: id === MAIN ? 'main' : 'sub',
  title: id === MAIN ? 'Claude' : 'Subagent',
  createdAt: now,
  running: {},
  isTurnActive: false,
})

const withWorker = (
  intent: OfficeIntent,
  id: string,
  now: number,
  change: (worker: OfficeWorker) => OfficeWorker,
): OfficeIntent => ({
  ...intent,
  workers: { ...intent.workers, [id]: change(intent.workers[id] ?? newWorker(id, now)) },
})

export const ensureMain = (intent: OfficeIntent, now: number): OfficeIntent =>
  intent.workers[MAIN] === undefined ? withWorker(intent, MAIN, now, worker => worker) : intent

export const toolStarted = (intent: OfficeIntent, id: string, callId: string, act: OfficeAct, now: number): OfficeIntent =>
  withWorker(intent, id, now, worker => ({ ...without(worker, 'doneAt'), running: { ...worker.running, [callId]: { act, at: now } } }))

export const toolFinished = (intent: OfficeIntent, id: string, callId: string, now: number): OfficeIntent => {
  const worker = intent.workers[id]
  const run = worker?.running[callId]

  if (worker === undefined || run === undefined) {
    return intent
  }

  return {
    ...intent,
    workers: { ...intent.workers, [id]: { ...worker, running: without(worker.running, callId), lastAct: { act: run.act, at: now } } },
  }
}

export const turnStarted = (intent: OfficeIntent, id: string, now: number): OfficeIntent =>
  withWorker(intent, id, now, worker => ({ ...without(worker, 'doneAt'), isTurnActive: true }))

export const turnEnded = (intent: OfficeIntent, id: string, now: number): OfficeIntent => {
  if (id !== MAIN && intent.workers[id] === undefined) {
    return intent
  }

  return withWorker(intent, id, now, worker => ({
    ...worker,
    running: {},
    isTurnActive: false,
    turnEndedAt: now,
    ...(worker.kind === 'sub' ? { doneAt: now } : {}),
  }))
}

/** A subagent started: its task's short description is its name, and its model its looks. */
export const spawned = (intent: OfficeIntent, id: string, title: string, now: number, model?: string): OfficeIntent =>
  withWorker(intent, id, now, worker => ({
    ...worker,
    title: title.trim() === '' ? worker.title : title.trim(),
    ...(model === undefined ? {} : { model }),
  }))

/** The model a worker runs on now: Claude's changes with `/model`. */
export const setModel = (intent: OfficeIntent, id: string, model: string, now: number): OfficeIntent =>
  intent.workers[id]?.model === model ? intent : withWorker(intent, id, now, worker => ({ ...worker, model }))

export const compactStarted = (intent: OfficeIntent, now: number): OfficeIntent => ({
  ...without(intent, 'percent'),
  compactAt: now,
  compactLevel: intent.percent ?? 0,
  isCompacting: true,
})

export const compactEnded = (intent: OfficeIntent): OfficeIntent => without(without(intent, 'percent'), 'isCompacting')

/** The context window's fill, held still while a compaction runs. */
export const setPercent = (intent: OfficeIntent, percent: number | undefined): OfficeIntent => {
  if (intent.isCompacting === true) {
    return intent
  }
  const value = percent === undefined ? undefined : Math.max(0, Math.min(100, Math.round(percent)))

  if (value === intent.percent) {
    return intent
  }

  return value === undefined ? without(intent, 'percent') : { ...intent, percent: value }
}

export const dropWorkers = (intent: OfficeIntent, ids: readonly string[]): OfficeIntent => {
  const gone = ids.filter(id => id !== MAIN && intent.workers[id] !== undefined)

  if (gone.length === 0) {
    return intent
  }
  const workers = { ...intent.workers }

  for (const id of gone) {
    delete workers[id]
  }

  return { ...intent, workers }
}

// ---------------------------------------------------------------- tools

const SEARCH_CMD = /^(rg|grep|egrep|fgrep|ag|ack|find|fd|ls|tree|locate)\b|^git\s+(grep|ls-files)\b/
const READ_CMD = /^(cat|head|tail|less|more|bat|wc|jq|yq|nl|xxd|stat|file|sed\s+-n)\b/

/**
 * A shell line cut at `&&`, `||`, `;`, `|` and newlines, except inside quotes.
 * With `blankQuotes`, the text inside quotes is dropped: what is left is what
 * the shell itself reads as commands and redirects.
 */
const shellParts = (line: string, blankQuotes = false): string[] => {
  const parts: string[] = []
  let part = ''
  let quote = ''

  for (let i = 0; i < line.length; i += 1) {
    const ch = line.charAt(i)

    if (quote !== '') {
      if (ch === '\\' && quote === '"') {
        i += 1
        part += blankQuotes ? '' : ch + line.charAt(i)
      } else if (ch === quote) {
        quote = ''
        part += ch
      } else if (!blankQuotes) {
        part += ch
      }
    } else if (ch === '\\') {
      i += 1
      part += ch + line.charAt(i)
    } else if (ch === '"' || ch === "'") {
      quote = ch
      part += ch
    } else if (ch === '|' || ch === ';' || ch === '\n' || (ch === '&' && line.charAt(i + 1) === '&')) {
      parts.push(part)
      part = ''
      i += ch === '&' || (ch === '|' && line.charAt(i + 1) === '|') ? 1 : 0
    } else {
      part += ch
    }
  }
  parts.push(part)

  return parts
}

/** The command a shell line runs first, past `cd`, variables and `sudo`. */
const firstCommand = (line: string): string => {
  for (const part of shellParts(line)) {
    const words = part
      .trim()
      .replace(/^(\w+=\S*\s+)+/, '')
      .replace(/^(sudo|time|env|command|exec)\s+/, '')

    if (words !== '' && !/^(cd|pushd|export|set|source|\.)\b/.test(words)) {
      return words
    }
  }

  return ''
}

/** The auto-memory: a project's memory folder, or an agent's own. */
const MEMORY_PATH = /\.claude\/(?:projects\/[^/\s]+\/memory|agent-memory(?:-local)?)\//

const SAVE_TOOLS: ReadonlySet<string> = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit'])

/** Words in an MCP tool's name that mean it writes. */
const WRITE_WORDS = /create|update|save|publish|send|write|edit|delete/

/** An MCP tool of a memory server: a server or tool named for memory. */
const isMemoryTool = (tool: string): boolean => tool.startsWith('mcp__') && tool.toLowerCase().includes('memory')

/**
 * Whether a memory call writes: a file tool, an MCP memory tool that says so in
 * its name, or a shell line that redirects, copies or moves (quoted text does not count).
 */
export const isMemorySave = (tool: string, command?: string): boolean =>
  SAVE_TOOLS.has(tool) ||
  (isMemoryTool(tool) && WRITE_WORDS.test(tool.toLowerCase())) ||
  (tool === 'Bash' && /[^2&]>|\btee\b|\bmv\b|\bcp\b/.test(shellParts(command ?? '', true).join(';')))

/** One more memory saved: one more sticky note on the fridge. */
export const memorySaved = (intent: OfficeIntent): OfficeIntent => ({ ...intent, notes: (intent.notes ?? 0) + 1 })

/** Which station a tool sends its caller to: `paths` are the files or folders it touches. */
export const actForTool = (tool: string, command?: string, paths: readonly (string | undefined)[] = []): OfficeAct => {
  if ([command, ...paths].some(one => one !== undefined && MEMORY_PATH.test(one))) {
    return 'memory'
  }
  if (isMemoryTool(tool)) {
    return 'memory'
  }
  switch (tool) {
    case 'Grep':
    case 'Glob':
    case 'LS':
    case 'ToolSearch':
      return 'search'
    case 'Read':
    case 'NotebookRead':
    case 'Skill':
      return 'read'
    case 'WebFetch':
    case 'WebSearch':
      return 'web'
    case 'Edit':
    case 'Write':
    case 'MultiEdit':
    case 'NotebookEdit':
    case 'TodoWrite':
    case 'TaskCreate':
    case 'TaskUpdate':
      return 'type'
    case 'TaskGet':
    case 'TaskList':
      return 'read'
    case 'Agent':
    case 'Task':
    case 'SendMessage':
      return 'think'
    case 'AskUserQuestion':
      return 'ask'
    case 'Bash': {
      const first = firstCommand(command ?? '')

      return SEARCH_CMD.test(first) ? 'search' : READ_CMD.test(first) ? 'read' : 'bash'
    }
  }
  if (tool.startsWith('mcp__')) {
    const name = tool.toLowerCase()

    // A browser's tools always go to the globe, whatever they are called;
    // for other apps writing comes first: `notion-create-pages` is not browsing.
    if (/browser|chrome|navigate/.test(name)) {
      return 'web'
    }
    if (WRITE_WORDS.test(name)) {
      return 'type'
    }
    if (/docs?\b|read|get_|list|view/.test(name)) {
      return 'read'
    }
    if (/search|query|find|grep/.test(name)) {
      return 'search'
    }
    if (/web|fetch|http|url|page|tab/.test(name)) {
      return 'web'
    }

    return 'type'
  }

  return 'think'
}

/** What a worker wants to be doing now. */
export const desiredAct = (worker: OfficeWorker, now: number): OfficeAct => {
  if (worker.kind === 'sub' && worker.doneAt !== undefined) {
    return now - worker.doneAt < REST_MS ? 'idle' : 'leave'
  }
  const runs = Object.values(worker.running)

  if (runs.length > 0) {
    return runs.reduce((a, b) => (b.at >= a.at ? b : a)).act
  }
  if (worker.lastAct !== undefined && now - worker.lastAct.at < LINGER_MS) {
    return worker.lastAct.act
  }
  if (worker.isTurnActive) {
    return 'think'
  }
  if (worker.kind === 'main') {
    return worker.turnEndedAt !== undefined && now - worker.turnEndedAt < IDLE_MS ? 'think' : 'idle'
  }

  return 'rest'
}

// ---------------------------------------------------------------- spots

const DESK_ACTS: ReadonlySet<OfficeAct> = new Set<OfficeAct>(['type', 'think', 'ask', 'rest'])
const STATION_ACTS: ReadonlySet<OfficeAct> = new Set<OfficeAct>(['search', 'read', 'bash', 'web', 'memory'])

const STATION_OF: Partial<Record<OfficeAct, readonly string[]>> = {
  search: STATIONS.cabinet,
  read: STATIONS.shelf,
  bash: STATIONS.rack,
  web: STATIONS.globe,
  memory: STATIONS.fridge,
}

export const destOf = (walker: Pick<OfficeWalker, 'route'>): string => walker.route[walker.route.length - 1] ?? 'din'

type Spot = { spot: string; act: OfficeAct; desk?: number; seat?: string }

const pickSpot = (walker: Pick<OfficeWalker, 'kind' | 'desk' | 'seat' | 'route'>, act: OfficeAct, others: readonly OfficeWalker[]): Spot => {
  const own = walker.route.length > 0 ? destOf(walker) : undefined
  const isTaken = (spot: string): boolean => spot !== own && others.some(other => destOf(other) === spot)
  const isMain = walker.kind === 'main'

  if (act === 'leave') {
    return { spot: 'din', act }
  }
  if (act === 'idle') {
    const seats = (isMain ? MAIN_SEATS : SUB_SEATS).filter(spot => spot !== 'cof')
    const seat = walker.seat !== undefined && seats.includes(walker.seat) && !isTaken(walker.seat) ? walker.seat : seats.find(one => !isTaken(one))

    if (seat !== undefined) {
      return { spot: seat, act, seat }
    }

    const standing = walker.seat !== undefined && STANDING_REST_SPOTS.includes(walker.seat) && !isTaken(walker.seat) ? walker.seat
      : STANDING_REST_SPOTS.find(one => !isTaken(one)) ?? SPARE_SPOTS.find(one => !isTaken(one)) ?? 'kw'
    return { spot: standing, act, seat: standing }
  }
  const desk = isMain
    ? 0
    : (walker.desk ?? DESKS.findIndex((_, i) => i > 0 && !others.some(other => other.desk === i)))
  const hasDesk = desk !== undefined && desk >= 0
  const deskPart = hasDesk ? { desk } : {}
  const station = STATION_OF[act]

  if (station !== undefined) {
    return { spot: station.find(one => !isTaken(one)) ?? station[1] ?? station[0] ?? 'm160', act, ...deskPart }
  }
  if (hasDesk) {
    return { spot: DESKS[desk]?.spot ?? 'd0', act: DESK_ACTS.has(act) ? act : 'think', desk }
  }

  return { spot: SPARE_SPOTS.find(one => !isTaken(one)) ?? SPARE_SPOTS[0] ?? 'm160', act }
}

// ---------------------------------------------------------------- walks

type Walk = Pick<OfficeWalker, 'from' | 'route' | 'departAt' | 'arriveAt'>

const same = (a: Pt, b: Pt): boolean => a[0] === b[0] && a[1] === b[1]

/** A walk from a point along vertices; a first vertex at the start is dropped. */
const walk = (from: Pt, route: readonly string[], now: number, speed: number, act: OfficeAct = 'leave'): Walk => {
  const first = route[0]
  const path = route.length > 1 && first !== undefined && same(pointOf(first), from) ? route.slice(1) : [...route]
  const ms = Math.round((lengthOf(walkingPoints({ from: [from[0], from[1]], route: path, act })) / speed) * 1000)

  return { from: [from[0], from[1]], route: path, departAt: now, arriveAt: now + ms }
}

const speedOf = (walker: Pick<OfficeWalker, 'kind'>): number => (walker.kind === 'janitor' ? JANITOR_SPEED : SPEED)

/** Turns a walker toward `to` from wherever it is, staying on the paths. */
const reroute = (walker: OfficeWalker, to: string, now: number, act: OfficeAct): Walk => {
  const points = walkingPoints(walker)
  // Use the stored duration, exactly as CSS does; rounded pixels or the nominal
  // speed accumulate a different starting point when a route is interrupted.
  const span = walker.arriveAt - walker.departAt
  const pathSpeed = span > 0 ? lengthOf(points) / span * 1000 : speedOf(walker)
  const { next } = positionOn(points, now - walker.departAt, pathSpeed)
  const at = placeOf(walker, now)

  const speed = speedOf(walker)

  if (next >= points.length) {
    return walk(at, routeBetween(destOf(walker), to), now, speed, act)
  }
  const ahead = walker.route[next - 1] ?? destOf(walker)
  const behind = next >= 2 ? walker.route[next - 2] : undefined
  const onward = routeBetween(ahead, to)

  // Heading back the way it came: turn around on the spot.
  if (behind !== undefined && onward[1] === behind) {
    return walk(at, routeBetween(behind, to), now, speed, act)
  }

  return walk(at, onward, now, speed, act)
}

/** Where a walker is now. */
export const placeOf = (walker: OfficeWalker, now: number): Pt =>
  positionAt(motionOf(walker), now)

/**
 * Which look of its cast a person wears: Claude the first, a subagent one no
 * one else of its cast wears while there is one free.
 */
const lookOf = (id: string, cast: OfficeCast, others: readonly OfficeWalker[]): number => {
  if (id === MAIN) {
    return 0
  }
  const taken = new Set(others.filter(other => other.kind === 'sub' && other.cast === cast).map(other => other.look))
  const start = hashOf(id) % LOOK_COUNT

  for (let i = 0; i < LOOK_COUNT; i += 1) {
    const look = (start + i) % LOOK_COUNT

    if (!taken.has(look)) {
      return look
    }
  }

  return start
}

const optional = <K extends string, V>(key: K, value: V | undefined): Partial<Record<K, V>> =>
  value === undefined ? {} : ({ [key]: value } as Record<K, V>)

/** A walker of `id` with its walk and what it does when it gets there. */
const settle = (walker: OfficeWalker, spot: Spot, walkPart: Walk): OfficeWalker => ({
  ...without(without(without(walker, 'desk'), 'seat'), 'route'),
  ...walkPart,
  act: spot.act,
  ...optional('desk', spot.desk),
  ...optional('seat', spot.seat),
})

const walkOf = (walker: OfficeWalker): Walk => ({
  from: walker.from,
  route: walker.route,
  departAt: walker.departAt,
  arriveAt: walker.arriveAt,
})

const sameWalker = (a: OfficeWalker, b: OfficeWalker): boolean => {
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()

  return JSON.stringify(a, keys) === JSON.stringify(b, keys)
}

/** Rotation slot that renders as an ordinary bunny; never a sheet key. */
export const BUNNY_SLOT = '~bunny'

const rotationOf = (
  previous: OfficeScene['rotation'], roster: ReadonlySet<string>, now: number,
): OfficeScene['rotation'] => {
  if (roster.size === 0) return undefined
  if (previous?.cadence === 2 && previous.order.length === roster.size && previous.order.every(key => roster.has(key))) return previous
  const known = previous?.order.filter(key => roster.has(key)) ?? []
  const newKeys = [...roster].filter(key => !known.includes(key))
  newKeys.sort((a, b) => hashOf(a + now) - hashOf(b + now))
  const firstVisit = now + visitInterval('first:' + now)
  return { order: [...newKeys, ...known], nextVisitAt: previous?.cadence === 2 ? previous.nextVisitAt : firstVisit, cadence: 2 }
}

/**
 * One step of the office: workers that want elsewhere set off, arrivals at the
 * door leave, the janitor comes and goes. Returns the scene itself when nothing
 * moved, and the ids of the workers who went home.
 */
export const advance = (scene: OfficeScene, intent: OfficeIntent, now: number, roster: readonly string[] = [], bunnySlots = 0, maxCustom = Infinity, mainOnly = false,
  fits?: (walkers: readonly OfficeWalker[], margin: number) => boolean): { scene: OfficeScene; departed: string[] } => {
  // Capacity casting: custom art is used while the single-SVG frame has room; when
  // it runs short a person strolls out and its role comes back as a bunny.
  const capacity = fits !== undefined
  const returning = new Set<string>(), promoted = new Set<string>(), handedOver = new Set<string>()
  const departed: string[] = []
  let isChanged = false
  let walkers: OfficeWalker[] = []
  let { janitor, cleanedAt } = scene
  // Plain bunnies can take turns with custom art through rotation-only slots.
  const availableCast = new Set(roster.length ? [...roster, ...Array.from({ length: bunnySlots }, (_, i) => BUNNY_SLOT + i)] : [])
  let rotation = rotationOf(scene.rotation, availableCast, now)
  const takeAppearance = (customOnly = false): string | undefined => {
    if (rotation === undefined) return undefined
    const inUse = new Set(walkers.map(walker => walker.appearance))
    // At most maxCustom custom characters share the room; the rest start as bunnies.
    const full = [...inUse].filter(key => key !== undefined && !key.startsWith(BUNNY_SLOT)).length >= maxCustom
    const choice = rotation.order.find(key => !inUse.has(key) && !handedOver.has(key) && (key.startsWith(BUNNY_SLOT) ? !customOnly : !full))
    if (choice !== undefined) rotation = { ...rotation, order: [...rotation.order.filter(key => key !== choice), choice] }
    return choice
  }
  // With custom characters on, bunnies never take a lounge break: helpers go home.
  const actOf = (worker: OfficeWorker, walker: OfficeWalker | undefined): OfficeAct => {
    const act = desiredAct(worker, now)
    const bunny = walker?.appearance === undefined || walker.appearance.startsWith(BUNNY_SLOT)
    if (act !== 'idle' || rotation === undefined || !bunny) return act
    // A bunny main waits at its desk; the lounge belongs to custom characters.
    if (worker.kind === 'main') return 'rest'
    return worker.kind === 'sub' && worker.doneAt !== undefined ? 'leave' : act
  }
  const swapOut = (one: OfficeWalker): OfficeWalker => {
    const leaving: MovingWalker = settle({ ...one, id: SWAP_PREFIX + one.id, kind: 'sub', visitUntil: now }, { spot: 'din', act: 'leave' }, reroute(one, 'din', now, 'leave'))
    if (now >= one.arriveAt) leaving.previousPose = { spot: destOf(one), act: one.act }
    return leaving
  }
  // A role born this tick, recast with another look: it heads where that look belongs
  // (a person main to the lounge, a bunny main to its desk) from where it was born.
  const recast = (one: OfficeWalker, look: string | undefined): OfficeWalker => {
    const plain = look === undefined ? without(one, 'appearance') : { ...one, appearance: look }
    const worker = intent.workers[one.id]
    if (worker === undefined) return plain
    const act = actOf(worker, plain)
    if (act === one.act) return plain
    const spot = pickSpot({ kind: one.kind, route: [] }, act, walkers.filter(w => w.id !== one.id && w.kind !== 'janitor'))
    const door = pointOf('din'), fromDoor = one.from[0] === door[0] && one.from[1] === door[1]
    return settle(plain, spot, walk(one.from, fromDoor ? routeBetween('din', spot.spot) : [spot.spot], one.departAt, SPEED, spot.act))
  }
  const canReassign = (one: OfficeWalker): boolean => one.appearance !== undefined && (
    one.visitUntil !== undefined || (one.act === 'idle' && intent.workers[one.id]?.doneAt !== undefined)
  )

  for (let walker of scene.walkers) {
    const isHome = walker.act === 'leave' && destOf(walker) === 'din' && now >= walker.arriveAt
    const worker = intent.workers[walker.id]
    const recalled = worker !== undefined && actOf(worker, walker) !== 'leave'

    if (walker.kind === 'janitor' && now >= walker.arriveAt) {
      janitor = undefined
      cleanedAt = now
      isChanged = true
    } else if (walker.visitUntil !== undefined && walker.id.startsWith(SWAP_PREFIX) && isHome && now < walker.arriveAt + SWAP_GAP_MS) {
      // Gone through the door: the role waits outside a moment before anyone comes back in.
      walkers.push(walker)
    } else if (walker.visitUntil !== undefined && (isHome || availableCast.size === 0)) {
      // A person who left for room returns as a bunny; a bunny who stepped out returns as a person.
      if (walker.id.startsWith(SWAP_PREFIX)) {
        const role = walker.id.slice(SWAP_PREFIX.length)
        // A main handing over its turn comes back as another person.
        const turn = rotation?.turning === role
        if (turn && rotation !== undefined) { const { turning: _, ...rest } = rotation; rotation = rest; if (walker.appearance !== undefined) handedOver.add(walker.appearance) }
        ;(walker.appearance === undefined || turn ? promoted : returning).add(role)
      }
      isChanged = true
    } else if (walker.kind !== 'janitor' && isHome && !recalled) {
      departed.push(walker.id)
      isChanged = true
    } else {
      // Main-only casting: helpers and the janitor are bunnies, the main is never a bunny turn.
      const offRole = mainOnly && walker.appearance !== undefined && (walker.appearance.startsWith(BUNNY_SLOT) || walker.kind !== 'main' && walker.visitUntil === undefined)
      if (walker.appearance !== undefined && (offRole || !availableCast.has(walker.appearance))) {
        walker = without(walker, 'appearance')
        isChanged = true
      }
      // A missing individual appearance becomes an ordinary bunny until a free
      // replacement is available. Finish entering and resting before departure.
      // Main-only casting: a visitor waits to leave until nobody else is walking (one walking character fits the frame).
      const othersMoving = mainOnly && scene.walkers.some(one => one.id !== walker.id && now < one.arriveAt)
      if (walker.visitUntil !== undefined && now >= Math.max(walker.visitUntil, walker.arriveAt + MIN_REST_MS) && walker.act !== 'leave' && !othersMoving) {
        const next: MovingWalker = settle(walker, { spot: 'din', act: 'leave' }, reroute(walker, 'din', now, 'leave'))
        next.previousPose = { spot: destOf(walker), act: walker.act }
        walker = next
        isChanged = true
      }
      walkers.push(walker)
    }
  }

  if (rotation !== undefined) {
    // Fill old bunny fallbacks as soon as an appearance becomes free again.
    for (const [i, walker] of walkers.entries()) {
      if (walker.appearance !== undefined || capacity || mainOnly && walker.kind !== 'main') continue
      const appearance = takeAppearance(mainOnly)
      if (appearance !== undefined) { walkers[i] = { ...walker, appearance }; isChanged = true }
    }
  }

  const ids = Object.keys(intent.workers).sort((a, b) => {
    const wa = intent.workers[a]
    const wb = intent.workers[b]

    return Number(b === MAIN) - Number(a === MAIN) || (wa?.createdAt ?? 0) - (wb?.createdAt ?? 0)
  })
  const stray = walkers.filter(walker => walker.kind !== 'janitor' && walker.visitUntil === undefined && intent.workers[walker.id] === undefined)
  const reassigned = new Set<string>()

  const makeRoom = (id: string, act: OfficeAct): void => {
    if (act !== 'idle') return
    const own = walkers.find(w => w.id === id)
    if (own !== undefined && REST_SEATS.includes(destOf(own))) return
    // Someone already enjoying a standing break needs no eviction on a tick.
    // Only a new rest request takes priority over a seated visitor.
    if (own?.act === 'idle' && STANDING_REST_SPOTS.includes(destOf(own))) return
    const occupied = new Set(walkers.filter(w => w.id !== id).map(destOf))
    if (REST_SEATS.some(spot => !occupied.has(spot))) return
    const visitor = walkers.filter(w => w.visitUntil !== undefined && w.act === 'idle' && w.arriveAt <= now && REST_SEATS.includes(destOf(w)))
      .sort((a, b) => a.arriveAt - b.arriveAt || a.id.localeCompare(b.id))[0]
    if (visitor === undefined) return
    const leaving: MovingWalker = settle(visitor, { spot: 'din', act: 'leave' }, reroute(visitor, 'din', now, 'leave'))
    leaving.previousPose = { spot: destOf(visitor), act: visitor.act }
    walkers = walkers.map(w => w.id === visitor.id ? leaving : w)
    isChanged = true
  }

  for (const id of [...ids, ...stray.map(walker => walker.id)]) {
    if (reassigned.has(id)) continue
    const worker = intent.workers[id]
    const current = walkers.find(walker => walker.id === id)
    const requested: OfficeAct = worker === undefined ? 'leave' : actOf(worker, current)
    const finishingEntry = requested === 'leave' && worker?.doneAt !== undefined && current?.act === 'idle' && now < current.arriveAt + MIN_REST_MS
    const act = finishingEntry ? 'idle' : requested
    makeRoom(id, act)
    let others = walkers.filter(walker => walker.id !== id && walker.kind !== 'janitor')

    if (current === undefined) {
      if (worker === undefined || act === 'leave') {
        departed.push(id)
        continue
      }
      // Capacity casting: wait while this role's previous body is still walking out.
      if (capacity && walkers.some(one => one.id === SWAP_PREFIX + id)) continue
      // A role that just walked out to make room comes back as a bunny.
      const free = capacity ? returning.has(id) || walkers.some(one => one.id.startsWith(SWAP_PREFIX) && one.appearance !== undefined) ? undefined : takeAppearance(true) : mainOnly ? worker.kind === 'main' ? takeAppearance(true) : undefined : takeAppearance()
      const resting = rotation !== undefined && free === undefined && !mainOnly && !capacity
        ? others.find(canReassign)
        : undefined
      if (resting !== undefined) {
        walkers = walkers.filter(one => one.id !== resting.id)
        others = others.filter(one => one.id !== resting.id)
        if (resting.visitUntil === undefined) {
          reassigned.add(resting.id)
          departed.push(resting.id)
        }
      }
      // actOf could not know the look before it was cast: a person main heads straight for the lounge,
      // not first to its desk and then, a tick later, turning around mid-walk.
      const look = free ?? resting?.appearance
      const bornAct = act === 'rest' && look !== undefined ? actOf(worker, { appearance: look } as OfficeWalker) : act
      if (bornAct !== act) makeRoom(id, bornAct)
      const spot = pickSpot({ kind: worker.kind, route: [] }, bornAct, others)
      const isMain = worker.kind === 'main'
      const fromDoor = !isMain || returning.has(id) || promoted.has(id)
      const start = fromDoor ? pointOf('din') : pointOf(spot.spot)
      const born: MovingWalker = settle(
        {
          id,
          kind: worker.kind,
          cast: castOf(worker.model),
          look: lookOf(id, castOf(worker.model), others),
          title: worker.title,
          act: spot.act,
          from: [start[0], start[1]],
          route: [],
          departAt: now,
          arriveAt: now,
          ...optional('appearance', free ?? resting?.appearance),
          ...optional('bornAt', resting === undefined ? now : undefined),
        },
        spot,
        resting === undefined
          ? walk(start, fromDoor ? routeBetween('din', spot.spot) : [spot.spot], now, SPEED, spot.act)
          : reroute(resting, spot.spot, now, spot.act),
      )
      if (resting !== undefined && now >= resting.arriveAt) born.previousPose = { spot: destOf(resting), act: resting.act }
      walkers = [...walkers, born]
      isChanged = true
      continue
    }
    const isAtStation = STATION_ACTS.has(current.act)
    const dwell = isAtStation ? STATION_DWELL_MS : DWELL_MS
    const isDwelling = destOf(current) !== 'din' && now >= current.arriveAt && now < current.arriveAt + dwell
    // A quick tool is over before its caller reaches the station: it still goes.
    const isFinishingErrand =
      now < current.arriveAt && isAtStation && worker !== undefined && Object.keys(worker.running).length === 0

    // A main walking in through the door after a hand-over finishes its entrance first; work
    // that came in meanwhile is taken up once it has arrived (no turning around mid-walk).
    const door = pointOf('din')
    if (capacity && current.kind === 'main' && current.bornAt !== undefined && now < current.arriveAt &&
      current.from[0] === door[0] && current.from[1] === door[1] && act !== 'leave') continue
    const calledFromRest = (current.act === 'idle' || current.act === 'rest') && act !== 'idle' && act !== 'rest'
    if ((isDwelling || isFinishingErrand) && act !== current.act && !calledFromRest) {
      continue
    }
    const spot = pickSpot(current, act, others)
    let next: MovingWalker = settle(current, spot, spot.spot === destOf(current) ? walkOf(current) : reroute(current, spot.spot, now, spot.act))
    if (spot.spot !== destOf(current)) {
      if (now >= current.arriveAt) next = { ...next, previousPose: { spot: destOf(current), act: current.act } }
      else delete next.previousPose
    }
    const title = worker?.title ?? current.title
    const cast = worker === undefined ? current.cast : castOf(worker.model)

    if (title !== next.title) {
      next = { ...next, title }
    }
    if (cast !== next.cast) {
      next = { ...next, cast, look: lookOf(id, cast, others) }
    }
    if (!sameWalker(current, next)) {
      walkers = walkers.map(walker => (walker.id === id ? next : walker))
      isChanged = true
    }
  }

  const hasJanitor = walkers.some(walker => walker.kind === 'janitor')

  if (!hasJanitor && janitor === undefined && intent.compactAt !== undefined && intent.compactAt > (cleanedAt ?? 0)) {
    const door = pointOf('din')
    const free = mainOnly || capacity ? undefined : takeAppearance()
    const resting = rotation !== undefined && free === undefined && !mainOnly && !capacity ? walkers.find(canReassign) : undefined
    // A visitor can answer a cleaning call too; keep its physical starting point.
    const entry = resting === undefined ? undefined : reroute(resting, 'din', now, 'leave')
    const round = entry === undefined ? walk(door, JANITOR_ROUTE, now, JANITOR_SPEED)
      : walk(entry.from, [...entry.route, ...JANITOR_ROUTE.slice(1)], now, JANITOR_SPEED)
    if (resting !== undefined) {
      walkers = walkers.filter(one => one.id !== resting.id)
      if (resting.visitUntil === undefined) departed.push(resting.id)
    }
    const cleaner: MovingWalker = {
      id: 'janitor', kind: 'janitor', cast: 'plain', look: 0, title: 'Janitor', act: 'leave', ...round,
      ...optional('appearance', free ?? resting?.appearance),
      ...optional('bornAt', resting === undefined ? now : undefined),
    }
    if (resting !== undefined && now >= resting.arriveAt) cleaner.previousPose = { spot: destOf(resting), act: resting.act }
    walkers = [
      ...walkers,
      cleaner,
    ]
    janitor = { startedAt: now, level: intent.compactLevel ?? 0, arriveAt: round.arriveAt }
    isChanged = true
  }

  // Main-only casting: hold a due visit until nobody is walking.
  if (rotation !== undefined && now >= rotation.nextVisitAt && !((mainOnly || capacity) && walkers.some(one => now < one.arriveAt))) {
    rotation = { ...rotation, nextVisitAt: now + visitInterval('arrival:' + now) }
    const seats = REST_SEATS.filter(one => !walkers.some(walker => destOf(walker) === one))
    // Working people will need a break too. Leave capacity for each of them,
    // with at least one spare seat even while the room is currently quiet.
    const pending = Object.entries(intent.workers).filter(([id, worker]) => desiredAct(worker, now) !== 'leave' && !walkers.some(w => w.id === id && REST_SEATS.includes(destOf(w)))).length
    // One spare character visits at a time; an occupied turn skips this opportunity.
    const capacity = walkers.some(w => w.visitUntil !== undefined) ? 0 : Math.max(0, seats.length - Math.max(1, pending))
    const groupSize = 1 + hashOf('group:' + now) % VISIT_GROUP_MAX
    for (const [i, seat] of seats.slice(0, Math.min(groupSize, capacity)).entries()) {
      // Bunny turns are for work only; idle cafe visits are custom characters.
      const appearance = takeAppearance(true)
      if (appearance !== undefined) {
        const route = walk(pointOf('din'), routeBetween('din', seat), now, SPEED, 'idle')
        const visitUntil = route.arriveAt + VISIT_STAY_MIN_MS + hashOf(appearance + now) % (VISIT_STAY_MAX_MS - VISIT_STAY_MIN_MS + 1)
        walkers.push({
          id: `cast-visitor-${now}-${i}`, kind: 'sub', cast: 'plain', look: 0, title: 'Visitor', act: 'idle',
          seat, bornAt: now, appearance, visitUntil, ...route,
        })
      }
    }
  }

  // Priority: a hand-over the user asked for comes first, even over work (the work waits until the
  // new main is in); the timed hand-over only happens while the main is resting.
  const mainAtRest = walkers.some(w => w.kind === 'main' && (w.act === 'idle' || w.act === 'rest'))
  const turnAsked = rotation?.turnNow === true
  if (capacity && rotation !== undefined && (isChanged || rotation !== scene.rotation || turnAsked || now % CAPACITY_CHECK_MS < 1000)) {
    const human = (w: OfficeWalker): boolean => w.appearance !== undefined && !w.appearance.startsWith(BUNNY_SLOT)
    const isDecoy = (w: OfficeWalker): boolean => w.id.startsWith(SWAP_PREFIX)
    const newcomers = new Set(walkers.filter(w => w.bornAt === now && human(w)).map(w => w.id))
    // 1. A person joins only with room to spare for everyone else to walk; otherwise a bunny comes (a guest stays away).
    // The main's long walk from the door to the lounge only needs the walk-out threshold:
    // once it sits down the room frees up again, so it never forces anyone out.
    const newcomerMargin = walkers.every(w => !newcomers.has(w.id) || w.kind === 'main') ? CAPACITY_KEEP : CAPACITY_MARGIN
    if (newcomers.size && !fits!(walkers, newcomerMargin)) {
      walkers = walkers.flatMap(w => !newcomers.has(w.id) ? [w] : w.visitUntil !== undefined ? [] : [recast(w, undefined)])
      isChanged = true
    }
    // 2. Short of room: the least busy person strolls out (one per tick); a bunny takes the role after it has gone.
    const settled = walkers.filter(w => !isDecoy(w))
    if (!fits!(settled, CAPACITY_KEEP)) {
      const order = (w: OfficeWalker): number => w.visitUntil !== undefined ? 0 : w.act === 'idle' || w.act === 'rest' ? 1 : w.kind === 'main' ? 3 : 2
      const person = settled.filter(w => human(w) && w.act !== 'leave').sort((a, b) => order(a) - order(b))[0]
      if (person !== undefined) {
        walkers = walkers.map(w => w.id === person.id ? swapOut(w) : w)
        // Bunnies arriving this tick wait at the door until the person has left.
        walkers = walkers.filter(w => !(w.bornAt === now && !human(w) && w.visitUntil === undefined && intent.workers[w.id] !== undefined && w.id !== person.id))
        isChanged = true
      }
    } else if ((now % CAPACITY_CHECK_MS < 1000 || turnAsked) &&
      (turnAsked
        ? walkers.every(w => !isDecoy(w) && (w.kind !== 'main' || now >= w.arriveAt + TURN_NOW_SETTLE_MS))
        : walkers.every(w => now >= w.arriveAt + CAPACITY_QUIET_MS && !isDecoy(w)))) {
      const main = walkers.find(w => w.kind === 'main')
      if (turnAsked) { const { turnNow: _, ...rest } = rotation; rotation = rest }
      if (rotation.nextTurnAt === undefined) rotation = { ...rotation, nextTurnAt: now + turnInterval('turn:' + now) }
      const another = rotation.order.some(key => !key.startsWith(BUNNY_SLOT) && !walkers.some(w => w.appearance === key))
      if (main !== undefined && human(main) && (turnAsked || mainAtRest) && another && now >= rotation.nextTurnAt!) {
        // Quiet chat: the main person walks out after a while and another one comes in.
        walkers = walkers.map(w => w === main ? swapOut(w) : w)
        rotation = { ...rotation, turning: main.id, nextTurnAt: now + turnInterval('turn:' + now) }
        isChanged = true
      } else {
        // 3. Quiet with room to spare: a working bunny steps out so a person can take its place.
        // A bunny main at work keeps its desk until it rests, unless the user asked for the hand-over.
        const bunny = walkers.filter(w => !human(w) && w.kind !== 'janitor' && w.visitUntil === undefined && w.act !== 'leave' && (w.kind !== 'main' || mainAtRest || turnAsked))
          .sort((a, b) => Number(b.kind === 'main') - Number(a.kind === 'main'))[0]
        const next = bunny === undefined ? undefined : rotation.order.find(key => !key.startsWith(BUNNY_SLOT) && !walkers.some(w => w.appearance === key))
        if (bunny !== undefined && next !== undefined) {
          const trial = walkers.map(w => w.id === bunny.id ? recast({ ...w, ...walk(pointOf('din'), routeBetween('din', destOf(w)), now, SPEED, w.act) }, next) : w)
          if (fits!(trial, bunny.kind === 'main' ? CAPACITY_KEEP : CAPACITY_MARGIN)) { walkers = walkers.map(w => w.id === bunny.id ? swapOut(w) : w); isChanged = true }
        }
      }
    }
  }

  // Guarantee: a tick never makes the frame overflow. Changes that would are held back one by one
  // (they retry next tick): late arrivals wait at the door, a walk-out or a move starts a moment later.
  if (capacity && isChanged && !fits!(walkers, 0)) {
    const before = new Map(scene.walkers.map(w => [w.id, w]))
    const human = (w: OfficeWalker): boolean => w.appearance !== undefined && !w.appearance.startsWith(BUNNY_SLOT)
    // A person already walking out keeps going; the move that needs its room waits instead.
    const rank = (w: OfficeWalker): number => w.kind === 'janitor' ? 5 : !before.has(w.id) ? w.id.startsWith(SWAP_PREFIX) ? 2 : 0 : human(w) ? 1 : 3
    for (const w of walkers.filter(one => before.get(one.id) !== one).sort((a, b) => rank(a) - rank(b))) {
      if (fits!(walkers, 0)) break
      const role = w.id.startsWith(SWAP_PREFIX) ? before.get(w.id.slice(SWAP_PREFIX.length)) : undefined
      if (w.kind === 'janitor' && !before.has(w.id)) janitor = scene.janitor
      if (role !== undefined && rotation?.turning === role.id) { const { turning: _, ...rest } = rotation; rotation = { ...rest, nextTurnAt: now } }
      walkers = role !== undefined ? walkers.map(one => one === w ? role : one)
        : before.has(w.id) ? walkers.map(one => one === w ? before.get(w.id)! : one)
        : walkers.filter(one => one !== w)
    }
  }

  const level = intent.percent

  if (level !== scene.level || intent.notes !== scene.notes || rotation !== scene.rotation) {
    isChanged = true
  }
  if (!isChanged) {
    return { scene, departed }
  }

  return {
    scene: {
      walkers,
      ...optional('level', level),
      ...optional('janitor', janitor),
      ...optional('cleanedAt', cleanedAt),
      ...optional('notes', intent.notes),
      ...optional('rotation', rotation),
    },
    departed,
  }
}
