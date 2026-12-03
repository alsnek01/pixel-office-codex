import { expect, test } from 'claude-code/testing'
import type { EngineInterface } from 'claude-code'
import type { OfficeWalker } from '../../types'
import { characterFrame, loadCharacterSheet, readCharacterPng } from './characters'
import { NEUTRAL, EXPRESSIVE, PARTIAL } from './expression-fixtures'
import { expressionFrames, EVENT_MOMENTS, restEvents } from './expressions'
import { restFrame } from './rest-motion'
import { renderOfficeLayers } from './scene'

const bytes = (data: string): Uint8Array => Uint8Array.from(atob(data), c => c.charCodeAt(0))
const walker: OfficeWalker = { id: 'expression', kind: 'main', cast: 'plain', look: 0, title: '', appearance: 'custom', act: 'idle', from: [323,196], route: ['sa'], departAt: 0, arriveAt: 0 }
const host = (base64: string): EngineInterface => ({ fs: {
  list: async () => [{ name: 'custom.png', kind: 'file', isLink: false }],
  read: async () => ({ base64 }),
}, ui: { log: () => {} } }) as unknown as EngineInterface

test('12 rows retain exact neutral behaviour while 15 rows parse optional expressions', async () => {
  for (const [png, height] of [[NEUTRAL, 1152], [EXPRESSIVE, 1440]] as const) {
    expect(readCharacterPng(bytes(png), 72).height).toBe(height)
    const sheet = (await loadCharacterSheet(host(png), 'fixtures'))!
    const frame = characterFrame(sheet)
    const drawn = frame.draw('<use href="#kF"/>', walker, true, true)
    expect(drawn.includes('expression-happy')).toBe(height === 1440)
    expect(frame.defs(122_000).includes('kFHappy')).toBe(height === 1440)
  }
})

test('happy cells are allocated only for event poses and an absent happy row falls back', async () => {
  const sheet = (await loadCharacterSheet(host(PARTIAL), 'fixtures'))!
  const frame = characterFrame(sheet)
  expect(frame.draw('<use href="#kS"/>', walker, true, true)).not.toContain('expression-happy')
  expect(frame.draw('<use href="#fA"/>', walker, false, true)).not.toContain('expression-happy')
  expect(frame.draw('<use href="#kF"/>', walker, true, false)).not.toContain('expression-happy')
  expect(frame.defs(122_000).includes('Happy')).toBe(false)
  const standing = frame.draw('<use href="#fS"/>', walker, false, true)
  expect(standing.includes('expression-base')).toBe(true)
  expect(standing.includes('expression-happy')).toBe(true)
})

test('rest events use complementary opacity windows shared with bunny eyes', () => {
  for (const motion of ['snack', 'selfie', 'bounce', 'share', 'chat'] as const) {
    const windows = restEvents(motion, 0, 40_000)
    expect(windows.length > 0).toBe(true)
    const css = expressionFrames('shared', 60_000, windows)
    expect(css.includes('sharedHappy{0%,100%{opacity:0}')).toBe(true)
    expect(css.includes('sharedEyes{0%,100%{opacity:1}')).toBe(true)
    const rest = restFrame().gesture(walker, 5000, [motion])!
    expect(rest.draw('<use href="#kF"/>').includes('--snack-happy:')).toBe(true)
  }
  expect(EVENT_MOMENTS.stand[1] < 1500).toBe(true)
})

test('happy rows share the same pure RGBA layered renderer and work start removes rest expressions', async () => {
  const sheet = (await loadCharacterSheet(host(EXPRESSIVE), 'fixtures'))!
  const config = { motions: new Map([['custom', ['selfie', 'snack'] as const]]) }
  const sources = renderOfficeLayers({ walkers: [walker] }, 9000, { characters: sheet, castConfig: config, customRestMotions: true })
  expect(sources.every(svg => svg.length <= 122_000 && svg.includes('data-character-quality="0"'))).toBe(true)
  expect(sources.join('').includes('kFHappy')).toBe(true)
  const working = renderOfficeLayers({ walkers: [{ ...walker, act: 'type', route: ['d0'], desk: 0 }] }, 9000, { characters: sheet, castConfig: config, customRestMotions: true }).join('')
  expect(working.includes('kFHappy')).toBe(false)
  const completed = { ...walker, from: [244, 72] as [number, number], departAt: 1000, arriveAt: 6000, previousPose: { spot: 'shA', act: 'read' as const } }
  const standing = renderOfficeLayers({ walkers: [completed] }, 1100, { characters: sheet, castConfig: config, customRestMotions: true }).join('')
  expect(standing.includes('fSHappy')).toBe(true)
  const walking = renderOfficeLayers({ walkers: [completed] }, 1600, { characters: sheet, castConfig: config, customRestMotions: true }).join('')
  expect(walking.includes('fSHappy')).toBe(false)
})
