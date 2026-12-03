import { expect, test } from 'claude-code/testing'
import type { OfficeIntent, OfficeScene, OfficeWalker } from '../../types'
import { advance, destOf, emptyIntent, ensureMain, MIN_REST_MS, REST_MS, placeOf, spawned, toolStarted, turnEnded } from './world'
import { pointOf, REST_SEATS, routeBetween, STANDING_REST_SPOTS } from './layout'
import { motionsForPose } from './rest-motion'

const at = (id: string, spot: string, extra: Partial<OfficeWalker> = {}): OfficeWalker => ({
  id, kind: 'sub', cast: 'plain', look: 0, title: id, act: 'idle',
  ...(extra.act !== undefined && extra.act !== 'idle' ? {} : { seat: spot }),
  from: [...pointOf(spot)], route: [spot], departAt: 0, arriveAt: 0, ...extra,
})
const full = (): { scene: OfficeScene; intent: OfficeIntent } => {
  let intent = emptyIntent()
  const walkers = [...REST_SEATS, 'cof'].map((spot, i) => {
    const id = 'sitter-' + i
    intent = turnEnded(spawned(intent, id, id, 0), id, 10_000)
    return at(id, spot)
  })
  return { scene: { walkers }, intent }
}

test('a finishing subagent takes a standing break when every chair is occupied', () => {
  const { scene, intent } = full()
  const done = turnEnded(spawned(intent, 'finisher', 'Worker', 0), 'finisher', 10_000)
  scene.walkers.push(at('finisher', 'd1', { act: 'type', desk: 1 }))
  const next = advance(scene, done, 10_000).scene.walkers.find(w => w.id === 'finisher')!
  expect(next.act).toBe('idle')
  expect(STANDING_REST_SPOTS.includes(destOf(next))).toBe(true)
  expect(placeOf(next, 10_000)).toEqual(placeOf(scene.walkers.at(-1)!, 10_000))
})

test('a new worker whose first event is completion walks inside for a real break', () => {
  const { scene, intent } = full()
  const done = turnEnded(spawned(intent, 'late', 'Worker', 9900), 'late', 10_000)
  const result = advance(scene, done, 10_000)
  const walker = result.scene.walkers.find(w => w.id === 'late')!
  expect(walker.act).toBe('idle')
  expect(destOf(walker)).not.toBe('din')
  expect(walker.arriveAt > walker.departAt).toBe(true)
  expect(result.departed).toEqual([])
})

test('the longest seated visitor yields calmly to a finishing worker or main', () => {
  for (const main of [false, true]) {
    const { scene, intent: occupied } = full()
    const roster = ['visitor-old', 'visitor-new', 'worker']
    for (const [index, arrived] of [[0, 100], [1, 2000]] as const) {
      delete occupied.workers['sitter-' + index]
      scene.walkers[index] = at('visitor-' + index, REST_SEATS[index]!, { appearance: roster[index], visitUntil: 600_000, arriveAt: arrived })
    }
    const id = main ? 'main' : 'finisher'
    let intent = main ? ensureMain(occupied, 0) : spawned(occupied, id, id, 0)
    intent = turnEnded(intent, id, 0)
    const current = at(id, 'd1', { kind: main ? 'main' : 'sub', appearance: 'worker', act: 'type', desk: 1 })
    scene.walkers.push(current)
    const result = advance(scene, intent, 10_000, roster)
    const old = result.scene.walkers.find(w => w.id === 'visitor-0')!
    const younger = result.scene.walkers.find(w => w.id === 'visitor-1')!
    const resting = result.scene.walkers.find(w => w.id === id)!
    expect(old.act).toBe('leave')
    expect(old.arriveAt > 10_000).toBe(true)
    expect(placeOf(old, 10_000)).toEqual(placeOf(scene.walkers[0]!, 10_000))
    expect(younger.act).toBe('idle')
    expect(destOf(result.scene.walkers.find(w => w.id === 'sitter-8')!)).toBe('cof')
    expect(destOf(resting)).toBe(REST_SEATS[0])
    expect(result.departed).toEqual([])
  }
})

test('visitor groups leave seats for all currently working people', () => {
  const roster = Array.from({ length: 12 }, (_, i) => 'custom-' + i)
  let intent = ensureMain(emptyIntent(), 0)
  for (let i = 0; i < 6; i += 1) intent = toolStarted(spawned(intent, 'worker-' + i, '', 0), 'worker-' + i, 'tool', 'type', 0)
  let scene = advance({ walkers: [] }, intent, 0, roster).scene
  scene = advance(scene, intent, scene.rotation!.nextVisitAt, roster).scene
  const visitors = scene.walkers.filter(w => w.visitUntil !== undefined)
  const pending = scene.walkers.filter(w => w.visitUntil === undefined && !REST_SEATS.includes(destOf(w))).length
  expect(visitors.length <= REST_SEATS.length - pending - 1).toBe(true)
})

test('a partially removed appearance does not turn an entering visitor back at the door', () => {
  const visitor = at('visitor', 'ta', { appearance: 'missing', visitUntil: 400_000, from: [...pointOf('din')], route: routeBetween('din', 'ta'), departAt: 0, arriveAt: 8000 })
  const scene: OfficeScene = { walkers: [visitor, at('occupied', 'td', { appearance: 'remaining', visitUntil: 600_000 })] }
  const next = advance(scene, emptyIntent(), 1000, ['remaining']).scene.walkers.find(w => w.id === 'visitor')!
  expect(next).toBeDefined()
  expect(next.appearance).toBeUndefined()
  expect(next.act).toBe('idle')
  expect(destOf(next)).toBe('ta')
  expect(placeOf(next, 1000)).toEqual(placeOf(visitor, 1000))
  expect(advance({ walkers: [next] }, emptyIntent(), 9000, ['remaining']).scene.walkers[0]?.act).toBe('idle')
})

test('a new tool arriving exactly at the exit retains its worker and walks back inside', () => {
  const leaving = at('worker', 'din', { act: 'leave', from: [66, 70], route: ['din'], departAt: 0, arriveAt: 10_000 })
  const intent = toolStarted(turnEnded(spawned(emptyIntent(), 'worker', '', 0), 'worker', 0), 'worker', 'new', 'type', 10_000)
  const result = advance({ walkers: [leaving] }, intent, 10_000)
  expect(result.departed).toEqual([])
  expect(result.scene.walkers[0]?.act).toBe('type')
  expect(placeOf(result.scene.walkers[0]!, 10_000)).toEqual(placeOf(leaving, 10_000))
})

test('standing breaks use reachable graph branches and only standing-safe activities', () => {
  for (const spot of STANDING_REST_SPOTS) {
    const path = routeBetween('din', spot)
    expect(path[0]).toBe('din')
    expect(path.at(-1)).toBe(spot)
    expect(path.length > 2).toBe(true)
  }
  expect(motionsForPose(['read', 'phone', 'sip', 'stretch', 'chat', 'doze'], 'fS')).toEqual(['phone', 'sip', 'stretch', 'chat'])
})

test('a late completed worker finishes entering and rests before its old deadline can send it back', () => {
  const intent = turnEnded(spawned(emptyIntent(), 'late', '', 0), 'late', 0)
  const entering = advance({ walkers: [] }, intent, REST_MS - 1000).scene
  const person = entering.walkers[0]!
  const expired = advance(entering, intent, REST_MS).scene.walkers[0]!
  expect(expired.act).toBe('idle')
  expect(destOf(expired)).toBe(destOf(person))
  expect(placeOf(expired, REST_MS)).toEqual(placeOf(person, REST_MS))
  expect(advance(entering, intent, person.arriveAt + MIN_REST_MS - 1).scene.walkers[0]?.act).toBe('idle')
  expect(advance(entering, intent, person.arriveAt + MIN_REST_MS).scene.walkers[0]?.act).toBe('leave')
})

test('a stale visitor deadline cannot turn an incoming visitor around at the door', () => {
  const visitor = at('visitor', 'ta', { appearance: 'custom', visitUntil: 500, from: [...pointOf('din')], route: routeBetween('din', 'ta'), departAt: 0, arriveAt: 8000 })
  const scene: OfficeScene = { walkers: [visitor] }
  expect(advance(scene, emptyIntent(), 1000, ['custom']).scene.walkers[0]?.act).toBe('idle')
  expect(advance(scene, emptyIntent(), 8000 + MIN_REST_MS - 1, ['custom']).scene.walkers[0]?.act).toBe('idle')
  expect(advance(scene, emptyIntent(), 8000 + MIN_REST_MS, ['custom']).scene.walkers[0]?.act).toBe('leave')
})
