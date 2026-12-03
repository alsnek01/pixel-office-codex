import { expect, mock, test } from 'claude-code/testing'
import { advance, emptyScene, emptyIntent, ensureMain, spawned, toolStarted, destOf, compactStarted, placeOf,
  VISIT_INTERVAL_MIN_MS, VISIT_INTERVAL_MAX_MS, VISIT_STAY_MIN_MS, VISIT_STAY_MAX_MS, VISIT_GROUP_MAX } from './world'
import { SUB_SEATS } from './layout'
import { renderOffice } from './scene'

test('fake clock: arrivals and individual seated stays are five to ten minutes, with small groups', async (_, on) => {
  const clock = mock.clock(on, { now: 0 })
  const roster = Array.from({ length: 12 }, (_, i) => 'cast-' + i)
  const intent = ensureMain(emptyIntent(), 0)
  let scene = advance(emptyScene(), intent, 0, roster).scene
  let priorArrival = 0, largestGroup = 0, now = 0
  const stays = new Set<number>(), intervals = new Set<number>()
  for (let cycle = 0; cycle < 16; cycle += 1) {
    const due = scene.rotation!.nextVisitAt
    expect(due - priorArrival >= VISIT_INTERVAL_MIN_MS && due - priorArrival <= VISIT_INTERVAL_MAX_MS).toBe(true)
    intervals.add(due - priorArrival)
    await clock.advance(due - 1 - now)
    now = due - 1
    scene = advance(scene, intent, now, roster).scene
    expect(scene.walkers.some(w => w.bornAt === due - 1)).toBe(false)
    await clock.advance(1)
    now += 1
    scene = advance(scene, intent, now, roster).scene
    const arrived = scene.walkers.filter(w => w.bornAt === due)
    largestGroup = Math.max(largestGroup, arrived.length)
    expect(arrived.length <= VISIT_GROUP_MAX).toBe(true)
    for (const person of arrived) {
      const stay = person.visitUntil! - person.arriveAt
      stays.add(stay)
      expect(stay >= VISIT_STAY_MIN_MS && stay <= VISIT_STAY_MAX_MS).toBe(true)
      expect(advance(scene, intent, person.visitUntil! - 1, roster).scene.walkers.find(w => w.id === person.id)?.act).toBe('idle')
      expect(advance(scene, intent, person.visitUntil!, roster).scene.walkers.find(w => w.id === person.id)?.act).toBe('leave')
    }
    const occupied = scene.walkers.filter(w => w.act === 'idle').map(destOf)
    expect(new Set(occupied).size).toBe(occupied.length)
    expect(scene.walkers.filter(w => w.visitUntil !== undefined).every(w => w.appearance !== undefined)).toBe(true)
    priorArrival = due
  }
  expect(largestGroup > 1).toBe(true)
  expect(stays.size > 1 && intervals.size > 1).toBe(true)
})

test('full seats skip an arrival opportunity and old cadence is migrated once', () => {
  const roster = ['one', 'two', 'three']
  const intent = ensureMain(emptyIntent(), 0)
  let scene = advance(emptyScene(), intent, 0, roster).scene
  const migrated = advance({ ...scene, rotation: { order: [...roster], nextVisitAt: 3 } }, intent, 100, roster).scene
  expect(migrated.rotation!.nextVisitAt >= 100 + VISIT_INTERVAL_MIN_MS).toBe(true)
  scene.walkers = SUB_SEATS.filter(seat => seat !== 'cof').map((seat, i) => ({ ...scene.walkers[0]!, id: 'seat-' + i, route: [seat], seat }))
  // Supply matching active intent so the occupants keep their reservations.
  let occupied = emptyIntent()
  for (const person of scene.walkers) occupied = { ...occupied, workers: { ...occupied.workers, [person.id]: { kind: 'sub', title: person.id, createdAt: 0, running: {}, isTurnActive: false, doneAt: scene.rotation!.nextVisitAt } } }
  const now = scene.rotation!.nextVisitAt
  const next = advance(scene, occupied, now, roster).scene
  expect(next.walkers.some(w => w.visitUntil !== undefined)).toBe(false)
  expect(next.rotation!.nextVisitAt - now >= VISIT_INTERVAL_MIN_MS).toBe(true)
})

test('fewer characters than workers uses bunnies only for overflow; freed appearances are reused', () => {
  let intent = ensureMain(emptyIntent(), 0)
  for (const id of ['a', 'b']) intent = toolStarted(spawned(intent, id, id, 0), id, id, 'type', 0)
  let scene = advance(emptyScene(), intent, 0, ['one', 'two']).scene
  expect(scene.walkers.filter(w => w.appearance !== undefined)).toHaveLength(2)
  expect(scene.walkers.filter(w => w.appearance === undefined)).toHaveLength(1)
  const owner = scene.walkers.find(w => w.id === 'a')!.appearance
  scene.walkers = scene.walkers.filter(w => w.id !== 'a')
  delete intent.workers.a
  scene = advance(scene, intent, 100, ['one', 'two']).scene
  expect(scene.walkers.find(w => w.id === 'b')?.appearance).toBe(owner)
  expect(new Set(scene.walkers.map(w => w.appearance)).size).toBe(2)
})

test('a cleaning call reuses a visitor without a bunny fallback or a position jump', () => {
  const roster = ['one', 'two'], intent = ensureMain(emptyIntent(), 0)
  let scene = advance(emptyScene(), intent, 0, roster).scene
  scene = advance(scene, intent, scene.rotation!.nextVisitAt, roster).scene
  const visitor = scene.walkers.find(w => w.visitUntil !== undefined)!
  const now = visitor.arriveAt + 20_000
  const next = advance(scene, compactStarted(intent, now), now, roster).scene
  const janitor = next.walkers.find(w => w.kind === 'janitor')!
  expect(janitor.appearance).toBe(visitor.appearance)
  expect(next.walkers.some(w => w.id === visitor.id)).toBe(false)
  expect(placeOf(janitor, now)).toEqual(placeOf(visitor, now))
  expect(renderOffice(next, now).includes('href="#snackSide"')).toBe(false)
})
