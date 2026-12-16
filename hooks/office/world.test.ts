// The original 27 Deno cases, adapted to run with `claude plugin test office`.

import { expect, test } from 'claude-code/testing'

const Deno = { test }
const assert = {
  equal: (actual: unknown, expected: unknown) => expect(actual).toBe(expected),
  deepEqual: (actual: unknown, expected: unknown) => expect(actual).toEqual(expected),
  ok: (value: unknown) => expect(value).toBeTruthy(),
}

import type { OfficeIntent, OfficeScene, OfficeWalker, OfficeWorker } from '../../types'
import {
  MAIN,
  REST_MS,
  actForTool,
  advance,
  desiredAct,
  destOf,
  dropWorkers,
  emptyIntent,
  emptyScene,
  ensureMain,
  isMemorySave,
  memorySaved,
  setPercent,
  spawned,
  toolFinished,
  toolStarted,
  turnEnded,
  turnStarted,
  ARRIVAL_SETTLE_MS,
  SWAP_GAP_MS,
  SWAP_PREFIX,
  requestTurn,
  walkEndedBetween,
} from './world'
import { STATIONS } from './layout'

const MEMORY = '/Users/me/.claude/projects/-Users-me-app/memory/notes.md'

Deno.test('the override cast rotates its cafe visitors while the office is quiet', () => {
  const roster = Array.from({ length: 9 }, (_, i) => 'cast-' + i)
  const intent = ensureMain(emptyIntent(), 0)
  let scene = emptyScene()
  const seen = new Set<string>()
  for (let now = 0; now < 7_200_000; now += 1000) {
    scene = advance(scene, intent, now, roster).scene
    assert.ok(scene.walkers.filter(one => one.visitUntil !== undefined).length <= 7)
    const appearances = scene.walkers.map(one => one.appearance)
    assert.equal(new Set(appearances).size, appearances.length)
    for (const one of scene.walkers) {
      assert.ok(one.appearance)
      if (one.appearance !== undefined) seen.add(one.appearance)
    }
  }
  assert.equal(seen.size, roster.length)
  const plain = advance(scene, intent, 7_200_000).scene
  assert.equal(plain.rotation, undefined)
  assert.equal(plain.walkers.length, 1)
  assert.equal(plain.walkers[0]?.appearance, undefined)
})

Deno.test('bunny slots never arrive as idle cafe visitors', () => {
  const roster = ['one', 'two']
  const intent = ensureMain(emptyIntent(), 0)
  let scene = emptyScene()
  const visitors = new Map<string, string>()
  for (let now = 0; now < 7_200_000; now += 1000) {
    scene = advance(scene, intent, now, roster, 2).scene
    const appearances = scene.walkers.map(one => one.appearance)
    assert.equal(new Set(appearances).size, appearances.length)
    for (const one of scene.walkers) if (one.visitUntil !== undefined && one.appearance) visitors.set(one.id, one.appearance)
  }
  const kinds = [...visitors.values()]
  assert.ok(kinds.length > 0)
  assert.ok(kinds.every(a => !a.startsWith('~bunny')))
  assert.ok(kinds.every(a => roster.includes(a)))
  assert.equal(advance(emptyScene(), intent, 0, [], 2).scene.rotation, undefined)
})

Deno.test('a custom cap keeps at most two characters on screen while nine rotate', () => {
  const roster = Array.from({ length: 9 }, (_, i) => 'cast-' + i)
  let intent = ensureMain(emptyIntent(), 0)
  let scene = emptyScene()
  const seen = new Set<string>()
  for (let now = 0; now < 3_600_000; now += 2000) {
    if (now % 600_000 === 300_000) for (let k = 0; k < 3; k += 1) intent = toolStarted(spawned(intent, `a${now}-${k}`, 'A', now), `a${now}-${k}`, `c${now}-${k}`, 'type', now)
    const step = advance(scene, intent, now, roster, 9, 2)
    scene = step.scene
    intent = dropWorkers(intent, step.departed)
    const custom = scene.walkers.map(one => one.appearance).filter(a => a !== undefined && !a.startsWith('~bunny'))
    assert.ok(custom.length <= 2)
    assert.equal(new Set(custom).size, custom.length)
    custom.forEach(a => seen.add(a!))
  }
  assert.ok(seen.size >= 4)
})

Deno.test('with custom art, finished bunny helpers leave instead of resting; one visitor at a time', () => {
  const roster = ['one', 'two']
  let intent = ensureMain(emptyIntent(), 0)
  let scene = emptyScene()
  intent = toolStarted(spawned(intent, 'h1', 'H', 0), 'h1', 'c1', 'type', 0)
  for (let now = 0; now < 1_800_000; now += 1000) {
    if (now === 60_000) intent = toolFinished(intent, 'h1', 'c1', now)
    if (now === 61_000) intent = { ...intent, workers: { ...intent.workers, h1: { ...intent.workers.h1!, doneAt: now } } }
    const step = advance(scene, intent, now, roster, 2, 2)
    scene = step.scene
    intent = dropWorkers(intent, step.departed)
    assert.ok(scene.walkers.filter(w => w.visitUntil !== undefined).length <= 1)
    const h = scene.walkers.find(w => w.id === 'h1')
    if (h && now > 61_000 && (h.appearance === undefined || h.appearance.startsWith('~bunny'))) assert.ok(h.act !== 'idle')
  }
})

Deno.test('main-only casting: main is always custom, helpers bunnies, at most one visitor', () => {
  const roster = Array.from({ length: 9 }, (_, i) => 'cast-' + i)
  let intent = ensureMain(emptyIntent(), 0)
  let scene = emptyScene()
  let visits = 0
  for (let now = 0; now < 3_600_000; now += 2000) {
    if (now % 900_000 === 450_000) for (let k = 0; k < 2; k += 1) intent = toolStarted(spawned(intent, `a${now}-${k}`, 'A', now), `a${now}-${k}`, `c${now}-${k}`, 'type', now)
    const step = advance(scene, intent, now, roster, 0, 2, true)
    scene = step.scene
    intent = dropWorkers(intent, step.departed)
    const main = scene.walkers.find(w => w.kind === 'main')
    assert.ok(main?.appearance !== undefined && roster.includes(main.appearance))
    assert.ok(scene.walkers.filter(w => w.kind !== 'main' && w.visitUntil === undefined).every(w => w.appearance === undefined))
    assert.ok(scene.walkers.filter(w => w.visitUntil !== undefined).length <= 1)
    visits = Math.max(visits, scene.walkers.filter(w => w.visitUntil !== undefined).length)
  }
  assert.equal(visits, 1)
})

Deno.test('capacity casting: in a quiet chat the main person hands over to another every 15-25 minutes', () => {
  let scene = emptyScene()
  const intent = ensureMain(emptyIntent(), 0)
  const looks: string[] = []
  let walkedOut = false
  for (let now = 0; now < 60 * 60_000; now += 1000) {
    scene = advance(scene, intent, now, ['one', 'two', 'three'], 0, Infinity, false, () => true).scene
    const main = scene.walkers.find(w => w.id === 'main')
    if (scene.walkers.some(w => w.id === SWAP_PREFIX + 'main' && w.appearance !== undefined)) { walkedOut = true; assert.equal(main, undefined) }
    if (main?.appearance !== undefined && looks.at(-1) !== main.appearance) looks.push(main.appearance)
  }
  assert.ok(walkedOut)
  assert.ok(looks.length >= 3 && looks.length <= 5)
  for (const [i, look] of looks.entries()) if (i) assert.ok(look !== looks[i - 1])
})

Deno.test('capacity casting: a requested swap hands the main over within seconds, not minutes', () => {
  let scene = emptyScene()
  const intent = ensureMain(emptyIntent(), 0)
  const step = (now: number): void => { scene = advance(scene, intent, now, ['one', 'two', 'three'], 0, Infinity, false, () => true).scene }
  for (let now = 0; now < 60_000; now += 1000) step(now)
  const first = scene.walkers.find(w => w.id === 'main')!.appearance!
  assert.equal(requestTurn(emptyScene(), 60_000), undefined)
  scene = requestTurn(scene, 60_000)!
  let swappedAt: number | undefined, next: string | undefined, outAt = Infinity
  for (let now = 60_000; now < 180_000; now += 1000) {
    step(now)
    if (swappedAt === undefined && scene.walkers.some(w => w.id === SWAP_PREFIX + 'main')) swappedAt = now
    const decoy = scene.walkers.find(w => w.id === SWAP_PREFIX + 'main')
    if (decoy !== undefined) outAt = decoy.arriveAt
    // Nobody walks back in until the door has closed and the gap has passed.
    if (swappedAt !== undefined && scene.walkers.some(w => w.id === 'main')) assert.ok(now >= outAt + SWAP_GAP_MS)
    const look = scene.walkers.find(w => w.id === 'main')?.appearance
    if (swappedAt !== undefined && look !== undefined && look !== first) { next = look; break }
  }
  assert.ok(swappedAt !== undefined && swappedAt - 60_000 <= 2000)
  assert.ok(next !== undefined)
  // The newcomer walks straight to its seat: no turn-around a tick after it enters.
  const entered = scene.walkers.find(w => w.id === 'main')!
  for (let now = entered.bornAt! + 1000; now <= entered.arriveAt; now += 1000) {
    step(now)
    const main = scene.walkers.find(w => w.id === 'main')!
    assert.equal(main.route.join('>'), entered.route.join('>'))
    assert.equal(main.departAt, entered.departAt)
  }
  assert.equal(scene.rotation?.turnNow, undefined)
})

Deno.test('capacity casting: a requested swap comes first and work waits until the new main is in', () => {
  let scene = emptyScene()
  let intent = ensureMain(emptyIntent(), 0)
  const step = (now: number): void => { scene = advance(scene, intent, now, ['one', 'two', 'three'], 0, Infinity, false, () => true).scene }
  for (let now = 0; now < 60_000; now += 1000) step(now)
  intent = toolStarted(turnStarted(intent, 'main', 60_000), 'main', 'c1', 'type', 60_000)
  for (let now = 60_000; now < 70_000; now += 1000) step(now)
  scene = requestTurn(scene, 70_000)!
  let outAt: number | undefined, entered: OfficeWalker | undefined
  for (let now = 70_000; now < 200_000; now += 1000) {
    step(now)
    if (outAt === undefined && scene.walkers.some(w => w.id === SWAP_PREFIX + 'main')) outAt = now
    const main = scene.walkers.find(w => w.id === 'main')
    if (main !== undefined && entered === undefined && main.bornAt !== undefined && outAt !== undefined) entered = main
    // The entrance is never turned around midway, even though work is waiting.
    if (entered !== undefined && main !== undefined && now < entered.arriveAt) assert.equal(main.route.join('>'), entered.route.join('>'))
  }
  // The swap starts while the main is still working, not after the work is done.
  assert.ok(outAt !== undefined && outAt <= 72_000)
  assert.ok(entered !== undefined)
  // Once in, the new main goes to its desk for the waiting work.
  assert.equal(scene.walkers.find(w => w.id === 'main')?.act, 'type')
})

Deno.test('a finished walk asks for one redraw once the walker has settled', () => {
  let scene = emptyScene()
  const intent = toolStarted(spawned(ensureMain(emptyIntent(), 0), 'a1', 'a1', 0), 'a1', 'c', 'type', 0)
  scene = advance(scene, intent, 0).scene
  const walker = scene.walkers.find(w => w.id === 'a1')!
  const end = walker.arriveAt + ARRIVAL_SETTLE_MS
  assert.ok(walker.arriveAt > 0)
  assert.equal(walkEndedBetween(scene, end - 1000, end - 1), false)
  assert.equal(walkEndedBetween(scene, end - 1000, end), true)
  assert.equal(walkEndedBetween(scene, end, end + 1000), false)
})

Deno.test('capacity casting: a person walks out when room runs short and comes back when it is quiet', () => {
  const roster = ['one', 'two', 'three']
  // Fake frame: map 38k, a person 44k walking / 23k still, a bunny 9k; budget 120k.
  const fits = (walkers: readonly OfficeWalker[], margin: number, at: number): boolean => 38_000 + walkers.reduce((sum, w) =>
    sum + (w.appearance === undefined ? 16_000 : at < w.arriveAt ? 44_000 : 23_000), 0) + margin <= 120_000
  let intent = ensureMain(emptyIntent(), 0)
  let scene = emptyScene()
  const seen = { decoy: false, bunnyReturn: false, backToPerson: false }
  let decoyRole: string | undefined
  for (let now = 0; now < 900_000; now += 1000) {
    if (now === 60_000) for (const a of ['a1', 'a2', 'a3']) intent = toolStarted(spawned(intent, a, a, now), a, 'c' + a, 'type', now)
    if (now === 400_000) for (const a of ['a1', 'a2', 'a3']) intent = { ...intent, workers: { ...intent.workers, [a]: { ...toolFinished(intent, a, 'c' + a, now).workers[a]!, doneAt: now } } }
    const step = advance(scene, intent, now, roster, 0, Infinity, false, (ws, m) => fits(ws, m, now))
    scene = step.scene
    intent = dropWorkers(intent, step.departed)
    // The frame never overflows.
    assert.ok(fits(scene.walkers, 0, now))
    const looks = scene.walkers.map(w => w.appearance).filter(a => a !== undefined)
    assert.equal(new Set(looks).size, looks.length)
    const decoy = scene.walkers.find(w => w.id.startsWith(SWAP_PREFIX) && w.appearance !== undefined)
    if (decoy) { seen.decoy = true; decoyRole = decoy.id.slice(SWAP_PREFIX.length); assert.equal(decoy.act, 'leave') }
    const role = decoyRole === undefined ? undefined : scene.walkers.find(w => w.id === decoyRole)
    if (role && !decoy && role.appearance === undefined) seen.bunnyReturn = true
    if (now > 500_000 && scene.walkers.find(w => w.id === 'main')?.appearance !== undefined) seen.backToPerson = true
  }
  assert.ok(seen.decoy && seen.bunnyReturn && seen.backToPerson)
})

Deno.test('an arriving worker takes over a seated visitor before using a fallback bunny', () => {
  const roster = ['one', 'two']
  let intent = ensureMain(emptyIntent(), 0)
  let scene = advance(emptyScene(), intent, 0, roster).scene
  scene = advance(scene, intent, scene.rotation?.nextVisitAt ?? 0, roster).scene
  const visitor = scene.walkers.find(one => one.visitUntil !== undefined)
  assert.ok(visitor?.appearance)
  const now = (visitor?.arriveAt ?? 0) + 500
  intent = toolStarted(spawned(intent, 'agent-1', 'Agent 1', now), 'agent-1', 'call-1', 'type', now)
  scene = advance(scene, intent, now, roster).scene
  const assigned = scene.walkers.find(one => one.id === 'agent-1')
  assert.equal(assigned?.appearance, visitor?.appearance)
  assert.equal(scene.walkers.some(one => one.id === visitor?.id), false)
  intent = toolStarted(spawned(intent, 'agent-2', 'Agent 2', now), 'agent-2', 'call-2', 'type', now)
  scene = advance(scene, intent, now, roster).scene
  assert.equal(scene.walkers.find(one => one.id === 'agent-2')?.appearance, undefined)
  assert.equal(scene.walkers.find(one => one.id === 'agent-1')?.appearance, assigned?.appearance)
})

const worker = (change: Partial<OfficeWorker> = {}): OfficeWorker => ({
  kind: 'main',
  title: 'Claude',
  createdAt: 0,
  running: {},
  isTurnActive: false,
  ...change,
})

Deno.test('actForTool: built-in tools go to their station', () => {
  assert.equal(actForTool('Grep'), 'search')
  assert.equal(actForTool('Glob'), 'search')
  assert.equal(actForTool('Read'), 'read')
  assert.equal(actForTool('Skill'), 'read')
  assert.equal(actForTool('WebFetch'), 'web')
  assert.equal(actForTool('WebSearch'), 'web')
  assert.equal(actForTool('Edit'), 'type')
  assert.equal(actForTool('Write'), 'type')
  assert.equal(actForTool('TodoWrite'), 'type')
  assert.equal(actForTool('AskUserQuestion'), 'ask')
})

Deno.test('actForTool: an unknown tool makes Claude think', () => {
  assert.equal(actForTool('SomethingNew'), 'think')
})

Deno.test('actForTool: Bash goes by the first real command', () => {
  assert.equal(actForTool('Bash', 'rg foo src'), 'search')
  assert.equal(actForTool('Bash', 'cd app && grep -rn foo .'), 'search')
  assert.equal(actForTool('Bash', 'git grep foo'), 'search')
  assert.equal(actForTool('Bash', 'cat README.md'), 'read')
  assert.equal(actForTool('Bash', 'FOO=1 sudo head -5 file'), 'read')
  assert.equal(actForTool('Bash', 'npm test'), 'bash')
  assert.equal(actForTool('Bash', 'cd app && npm test'), 'bash')
  assert.equal(actForTool('Bash'), 'bash')
})

Deno.test('actForTool: the auto-memory folder is the fridge, whatever the tool', () => {
  assert.equal(actForTool('Read', undefined, [MEMORY]), 'memory')
  assert.equal(actForTool('Write', undefined, [MEMORY]), 'memory')
  assert.equal(actForTool('Bash', `cat ${MEMORY}`), 'memory')
  assert.equal(actForTool('Read', undefined, ['/Users/me/.claude/agent-memory/reviewer/a.md']), 'memory')
  assert.equal(actForTool('Read', undefined, ['/Users/me/app/src/memory.ts']), 'read')
})

Deno.test('actForTool: MCP tools go by their name', () => {
  assert.equal(actForTool('mcp__chrome__navigate'), 'web')
  assert.equal(actForTool('mcp__docs__get_page'), 'read')
  assert.equal(actForTool('mcp__jira__jira_get_issue'), 'read')
  assert.equal(actForTool('mcp__jira__jira_list_components'), 'read')
  assert.equal(actForTool('mcp__jira__jira_search'), 'search')
  assert.equal(actForTool('mcp__jira__jira_create_issue'), 'type')
})

Deno.test('actForTool: an app tool that writes a page is typing, not browsing', () => {
  assert.equal(actForTool('mcp__notion__notion-create-pages'), 'type')
  assert.equal(actForTool('mcp__notion__notion-update-page'), 'type')
  assert.equal(actForTool('mcp__confluence__publish_page'), 'type')
  assert.equal(actForTool('mcp__slack__send_message'), 'type')
  assert.equal(actForTool('mcp__notion__notion-fetch'), 'web')
  assert.equal(actForTool('mcp__tabs__tabs_context'), 'web')
})

Deno.test('actForTool: browser tools stay at the globe even when they write', () => {
  assert.equal(actForTool('mcp__claude-in-chrome__form_input'), 'web')
  assert.equal(actForTool('mcp__browser__create_tab'), 'web')
})

Deno.test('actForTool: any MCP memory tool is the fridge', () => {
  assert.equal(actForTool('mcp__memory__memory_read'), 'memory')
  assert.equal(actForTool('mcp__memory__create_entities'), 'memory')
  assert.equal(actForTool('mcp__agents__agents_get_memory'), 'memory')
})

Deno.test('actForTool: agents, messages and task lists have their own places', () => {
  assert.equal(actForTool('Agent'), 'think')
  assert.equal(actForTool('SendMessage'), 'think')
  assert.equal(actForTool('TaskCreate'), 'type')
  assert.equal(actForTool('TaskUpdate'), 'type')
  assert.equal(actForTool('TaskList'), 'read')
  assert.equal(actForTool('TaskGet'), 'read')
})

Deno.test('actForTool: quotes hide pipes, semicolons and && from the command splitter', () => {
  assert.equal(actForTool('Bash', 'rg "a|b" src'), 'search')
  assert.equal(actForTool('Bash', "echo 'x; y' | wc -l"), 'bash')
  assert.equal(actForTool('Bash', 'cat "a && b.txt"'), 'read')
  assert.equal(actForTool('Bash', 'cd "my dir; x" && grep foo .'), 'search')
  assert.equal(actForTool('Bash', 'echo \\| | rg x'), 'bash')
})

Deno.test('isMemorySave: file tools write, shell lines write only when they redirect, copy or move', () => {
  assert.equal(isMemorySave('Write'), true)
  assert.equal(isMemorySave('Edit'), true)
  assert.equal(isMemorySave('Read'), false)
  assert.equal(isMemorySave('Bash', `echo hi > ${MEMORY}`), true)
  assert.equal(isMemorySave('Bash', `echo hi >> ${MEMORY}`), true)
  assert.equal(isMemorySave('Bash', `echo hi | tee ${MEMORY}`), true)
  assert.equal(isMemorySave('Bash', `cp a.md ${MEMORY}`), true)
  assert.equal(isMemorySave('Bash', `cat ${MEMORY}`), false)
  assert.equal(isMemorySave('Bash', `cat ${MEMORY} 2>/dev/null`), false)
  assert.equal(isMemorySave('Bash', `cat ${MEMORY} 2>&1`), false)
  assert.equal(isMemorySave('Bash'), false)
})

Deno.test('isMemorySave: a > or a tee inside quotes is not a save', () => {
  assert.equal(isMemorySave('Bash', `grep "=>" ${MEMORY}`), false)
  assert.equal(isMemorySave('Bash', `grep 'a > b' ${MEMORY}`), false)
  assert.equal(isMemorySave('Bash', `rg "tee|mv" ${MEMORY}`), false)
  assert.equal(isMemorySave('Bash', `echo "x" > "${MEMORY}"`), true)
  assert.equal(isMemorySave('Bash', `grep "a" ${MEMORY} | tee out.txt`), true)
})

Deno.test('isMemorySave: an MCP memory tool saves when its name says it writes', () => {
  assert.equal(isMemorySave('mcp__memory__create_entities'), true)
  assert.equal(isMemorySave('mcp__memory__memory_save'), true)
  assert.equal(isMemorySave('mcp__memory__memory_read'), false)
  assert.equal(isMemorySave('mcp__notion__notion-create-pages'), false)
})

Deno.test('memorySaved: each save is one more note', () => {
  const once = memorySaved(emptyIntent())
  assert.equal(once.notes, 1)
  assert.equal(memorySaved(once).notes, 2)
})

Deno.test('intent: a tool call is tracked from start to finish', () => {
  let intent = ensureMain(emptyIntent(), 0)
  intent = toolStarted(intent, MAIN, 'c1', 'read', 100)
  assert.deepEqual(intent.workers[MAIN]?.running, { c1: { act: 'read', at: 100 } })

  intent = toolFinished(intent, MAIN, 'c1', 200)
  assert.deepEqual(intent.workers[MAIN]?.running, {})
  assert.deepEqual(intent.workers[MAIN]?.lastAct, { act: 'read', at: 200 })
})

Deno.test('intent: finishing an unknown call changes nothing', () => {
  const intent = ensureMain(emptyIntent(), 0)
  assert.equal(toolFinished(intent, MAIN, 'nope', 5), intent)
  assert.equal(toolFinished(intent, 'ghost', 'c1', 5), intent)
})

Deno.test('intent: a subagent is named by its task and done when its turn ends', () => {
  let intent = spawned(emptyIntent(), 'a1', '  Review the diff  ', 0, 'claude-opus-5-5')
  assert.equal(intent.workers.a1?.title, 'Review the diff')
  assert.equal(intent.workers.a1?.model, 'claude-opus-5-5')

  intent = turnStarted(intent, 'a1', 10)
  assert.equal(intent.workers.a1?.isTurnActive, true)
  intent = turnEnded(intent, 'a1', 20)
  assert.equal(intent.workers.a1?.isTurnActive, false)
  assert.equal(intent.workers.a1?.doneAt, 20)
})

Deno.test('intent: a turn end for an unknown subagent is ignored, Claude always gets one', () => {
  const intent = emptyIntent()
  assert.equal(turnEnded(intent, 'ghost', 5), intent)
  assert.equal(turnEnded(intent, MAIN, 5).workers[MAIN]?.turnEndedAt, 5)
})

Deno.test('setPercent: rounds, clamps, and holds still during a compaction', () => {
  const intent = emptyIntent()
  assert.equal(setPercent(intent, 41.6).percent, 42)
  assert.equal(setPercent(intent, 140).percent, 100)
  assert.equal(setPercent(intent, -5).percent, 0)
  assert.equal('percent' in setPercent({ ...intent, percent: 10 }, undefined), false)

  const same = { ...intent, percent: 42 }
  assert.equal(setPercent(same, 42), same)

  const compacting = { ...intent, percent: 80, isCompacting: true }
  assert.equal(setPercent(compacting, 5), compacting)
})

Deno.test('dropWorkers: removes subagents, never Claude', () => {
  let intent = ensureMain(spawned(emptyIntent(), 'a1', 'Task', 0), 0)
  intent = dropWorkers(intent, ['a1', MAIN, 'ghost'])
  assert.deepEqual(Object.keys(intent.workers), [MAIN])

  const nothing = dropWorkers(intent, ['ghost'])
  assert.equal(nothing, intent)
})

Deno.test('desiredAct: a running tool wins, the latest one if several', () => {
  const now = 10_000
  const running = { a: { act: 'read', at: 100 }, b: { act: 'bash', at: 200 } } as const

  assert.equal(desiredAct(worker({ running: { ...running }, isTurnActive: true }), now), 'bash')
})

Deno.test('desiredAct: a station is kept briefly after the tool returned, then Claude thinks or rests', () => {
  const lastAct = { act: 'search', at: 10_000 } as const

  assert.equal(desiredAct(worker({ lastAct, isTurnActive: true }), 11_000), 'search')
  assert.equal(desiredAct(worker({ lastAct, isTurnActive: true }), 13_000), 'think')
  assert.equal(desiredAct(worker({ lastAct, isTurnActive: false, turnEndedAt: 12_000 }), 14_000), 'think')
  assert.equal(desiredAct(worker({ turnEndedAt: 1000 }), 20_000), 'idle')
  assert.equal(desiredAct(worker(), 1000), 'idle')
})

Deno.test('desiredAct: a finished subagent rests in the kitchen, then leaves', () => {
  const done = worker({ kind: 'sub', doneAt: 1000 })

  assert.equal(desiredAct(done, 1000 + REST_MS - 1), 'idle')
  assert.equal(desiredAct(done, 1000 + REST_MS), 'leave')
  assert.equal(desiredAct(worker({ kind: 'sub' }), 1000), 'rest')
})

const read = (intent: OfficeIntent, now: number): OfficeIntent =>
  toolStarted(turnStarted(ensureMain(intent, now), MAIN, now), MAIN, 'c1', 'read', now)

Deno.test('advance: Claude sits down, then walks to the shelf for a read', () => {
  let scene: OfficeScene = emptyScene()
  const idle = ensureMain(emptyIntent(), 0)

  scene = advance(scene, idle, 0).scene
  assert.equal(scene.walkers.length, 1)
  assert.equal(scene.walkers[0]?.id, MAIN)

  scene = advance(scene, read(idle, 5000), 5000).scene
  const claude = scene.walkers[0]
  assert.equal(claude?.act, 'read')
  assert.ok(claude !== undefined && (STATIONS.shelf as readonly string[]).includes(destOf(claude)))
})

Deno.test('advance: same input, same output, and the scene itself when nothing moved', () => {
  const intent = ensureMain(emptyIntent(), 0)
  const first = advance(emptyScene(), intent, 0)
  const again = advance(emptyScene(), intent, 0)
  assert.deepEqual(first, again)

  const quiet = advance(first.scene, intent, 1)
  assert.equal(quiet.scene, first.scene)
  assert.deepEqual(quiet.departed, [])
})

Deno.test('advance: a subagent walks in, rests, goes home, and is reported as departed', () => {
  let intent = ensureMain(spawned(emptyIntent(), 'a1', 'Task', 0), 0)
  intent = turnStarted(intent, 'a1', 0)
  let { scene } = advance(emptyScene(), intent, 0)
  assert.deepEqual(scene.walkers.map(one => one.id).sort(), ['a1', MAIN])

  intent = turnEnded(intent, 'a1', 1000)
  scene = advance(scene, intent, 1000).scene

  const leaving = advance(scene, intent, 1000 + REST_MS + 1)
  assert.equal(leaving.scene.walkers.find(one => one.id === 'a1')?.act, 'leave')

  const gone = advance(leaving.scene, intent, 1000 + REST_MS + 60_000)
  // The id may be reported twice (arrival at the door, then the intent still lists it): dropWorkers is idempotent.
  assert.deepEqual([...new Set(gone.departed)], ['a1'])
  assert.equal(gone.scene.walkers.some(one => one.id === 'a1'), false)
})

Deno.test('advance: a compaction sends the janitor round once', () => {
  const base = ensureMain(emptyIntent(), 0)
  const intent: OfficeIntent = { ...base, compactAt: 100, compactLevel: 80 }
  const { scene } = advance(emptyScene(), intent, 100)

  assert.equal(scene.walkers.filter(one => one.kind === 'janitor').length, 1)
  assert.equal(scene.janitor?.level, 80)

  const again = advance(scene, intent, 200)
  assert.equal(again.scene.walkers.filter(one => one.kind === 'janitor').length, 1)
})
