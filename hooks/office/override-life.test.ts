import { expect, test } from 'claude-code/testing'
import type { OfficeWalker } from '../../types'
import type { CharacterSheet } from './characters'
import { renderOfficeLayers } from './scene'
import { lifeEnvelope, livingPose, NECK_ROW } from './override-life'
import { restFrame } from './rest-motion'
import { retimeOfficeLayers } from './backdrop'

const walker: OfficeWalker = { id: 'test', kind: 'sub', cast: 'plain', look: 0, title: '', appearance: 'custom', act: 'idle', from: [321, 97], route: ['ta'], departAt: 0, arriveAt: 0 }
const sheet: CharacterSheet = { keys: ['custom'], roster: ['custom'], columns: [{ status: 'custom', pose: () => '<path fill="#abcdef" d="M20 20h30v60H20z"/>' }] }

test('a side sitter with all configured activities filtered out still breathes and looks around', () => {
  const sources = renderOfficeLayers({ walkers: [walker] }, 20_000, { characters: sheet, castConfig: { motions: new Map([['custom', ['camera', 'review']]]) } })
  const source = sources.find(s => s.includes('data-life-pose="kS"'))!
  expect(source).toBeDefined()
  expect(source.includes('data-rest-motion=')).toBe(false)
  for (const name of ['overrideBreath', 'overrideSide', 'overrideLook']) expect(source.includes('@keyframes ' + name)).toBe(true)
  // One whole, uncut copy of the drawing: no neck split, no tilting.
  expect((source.match(/id="cs0kS"/g) ?? []).length).toBe(1)
  expect((source.match(/href="#cs0kS"/g) ?? []).length).toBe(1)
  expect(source.includes('clip-path="url(#lifeHead')).toBe(false)
  expect(source.includes('prefers-reduced-motion:reduce')).toBe(true)
})

test('all stationary pose rows have a neck and absolute id-staggered phases', () => {
  expect(Object.keys(NECK_ROW)).toEqual(['fS', 'bS', 'sS', 'kB', 'kF', 'kS', 'rd'])
  const first = lifeEnvelope('sprite', walker, 10_000)
  expect(retimeOfficeLayers([first], 127)[0]).toBe(lifeEnvelope('sprite', walker, 10_127))
  expect(lifeEnvelope('sprite', { ...walker, id: 'other' }, 10_000)).not.toBe(first)
  const head = livingPose('<use href="#cs0kS"/>', 'kS', walker, 10_000)
  expect(retimeOfficeLayers([head], 127)[0]).toBe(livingPose('<use href="#cs0kS"/>', 'kS', walker, 10_127))
})

test('a snack uses one shared head and held-prop nod clock, including fast chewing', () => {
  const frame = restFrame(), gesture = frame.gesture(walker, 20_000, ['snack', 'sip'], 'kS')!
  for (const body of [gesture.draw('sprite'), gesture.props(true)]) expect(body.includes('--override-nod:restProgram0Nod')).toBe(true)
  expect(gesture.props(true).includes('class="override-nod"')).toBe(true)
  expect(frame.css().includes('@keyframes restProgram0Nod')).toBe(true)
  const nod = frame.css().match(/@keyframes restProgram0Nod\{[^@]*/)?.[0] ?? ''
  expect((nod.match(/translateY\(\.14px\)/g) ?? []).length).toBe(16)
  expect(nod.includes('rotate(')).toBe(false)
})
