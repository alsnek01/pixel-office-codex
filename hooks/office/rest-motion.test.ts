import { expect, test } from 'claude-code/testing'
import type { OfficeWalker } from '../../types'
import { REST_MOTIONS } from './cast-config'
import { REST_POSES, motionsForPose, restFrame, restTiming } from './rest-motion'
import { snackProgram, snackStyle, SNACK_CYCLE_MIN_MS } from './snack'
import { atTable } from './art'
import { pointOf, TABLE_SEATS } from './layout'
import { renderOffice } from './scene'
import { advance, emptyIntent, ensureMain, toolStarted } from './world'
import type { CharacterSheet } from './characters'

const sitter = (spot: string, appearance?: string): OfficeWalker => ({
  id: 'main', kind: 'main', cast: 'plain', look: 0, title: 'Claude', act: 'idle',
  from: [...pointOf(spot)], route: [spot], seat: spot, departAt: 0, arriveAt: 0,
  ...(appearance === undefined ? {} : { appearance }),
})
const sheet: CharacterSheet = {
  keys: ['custom'], roster: ['custom'], columns: [{ status: 'custom', pose: () => '<path d="M20 20h30v60H20z"/>' }],
}

test('every rest motion has explicit poses and a long personal activity followed by an empty pause', () => {
  for (const motion of REST_MOTIONS) {
    expect(REST_POSES[motion].length > 0).toBe(true)
    for (let i = 0; i < 300; i += 1) {
      const { active, pause } = restTiming(motion, 'person-' + i)
      expect(active >= 20_000 && active <= 60_000).toBe(true)
      expect(pause >= 12_000).toBe(true)
    }
  }
  expect(SNACK_CYCLE_MIN_MS * .64 >= 30_000).toBe(true)
  expect(snackStyle(snackProgram('main', 0), 0)).not.toBe(snackStyle(snackProgram('helper', 0), 0))
})

test('front-only gestures are filtered at both mirrored cafe seats, but shelf reading stays', () => {
  expect(motionsForPose(REST_MOTIONS, 'kS')).toEqual(REST_MOTIONS.filter(m => !['read', 'camera', 'craft', 'review', 'sulk'].includes(m)))
  const castConfig = { motions: new Map([['custom', ['read', 'camera', 'craft', 'review'] as const]]) }
  for (const spot of ['ta', 'tc']) {
    const svg = renderOffice({ walkers: [sitter(spot, 'custom')] }, 20_000, { characters: sheet, castConfig, customRestMotions: true })
    expect(svg.includes('data-rest-motion=')).toBe(false)
    expect(svg.includes('id="cs0kS"')).toBe(true)
  }
  const front = renderOffice({ walkers: [sitter('sa', 'custom')] }, 20_000, { characters: sheet, castConfig, customRestMotions: true })
  expect(front.includes('data-rest-motion="read"')).toBe(true)
  const shelf = renderOffice({ walkers: [{ ...sitter('shA', 'custom'), act: 'read' }] }, 20_000, { characters: sheet })
  expect(shelf.includes('href="#cs0rd"')).toBe(true)
})

test('empty cafe seats and sofa rest have no default used cup, steam or phone', () => {
  for (const seat of Object.values(TABLE_SEATS)) {
    const pose = atTable(seat, true)
    expect(pose.front).toBe('')
    expect((pose.body + pose.snack).includes('mugS')).toBe(false)
    expect((pose.body + pose.snack).includes('stm')).toBe(false)
  }
  const sofa = renderOffice({ walkers: [sitter('sa')] }, 20_000)
  expect(sofa.includes('href="#phone"')).toBe(false)
})

test('one shared CSS timeline drives all details, with no short repeating sub-cycle', () => {
  const frame = restFrame()
  const rest = frame.gesture(sitter('sa'), 20_000, ['sip', 'snack', 'phone', 'read'], 'kF')!
  const markup = rest.props(false), css = frame.css()
  expect(markup.includes('--rest-clock:')).toBe(true)
  expect(markup.includes('--rest-detail:')).toBe(false)
  expect(css.includes('restProgram0s0lift var(--rest-clock)')).toBe(true)
  expect(css.includes('restProgram0s1bite var(--rest-clock)')).toBe(true)
  expect(Number(markup.match(/--rest-clock:(\d+)ms/)?.[1]) >= 4 * 20_000).toBe(true)
})

test('work immediately interrupts a resting bunny or override, even during the arrival dwell', () => {
  for (const custom of [false, true]) for (const spot of ['sa', 'ta', 'tc']) for (const now of [500, 20_000]) {
    const walker = sitter(spot, custom ? 'custom' : undefined)
    const idle = ensureMain(emptyIntent(), 0)
    const intent = toolStarted(idle, 'main', 'work', 'type', now)
    const { scene } = advance({ walkers: [walker] }, intent, now, custom ? ['custom'] : [])
    expect(scene.walkers[0]?.act).toBe('type')
    expect(scene.walkers[0]?.departAt).toBe(now)
    expect((scene.walkers[0]?.arriveAt ?? 0) > now).toBe(true)
    const svg = renderOffice(scene, now, custom ? { characters: sheet } : {})
    expect(svg.includes('data-rest-motion=')).toBe(false)
    expect(svg.includes('href="#snackFront"') || svg.includes('href="#snackSide"')).toBe(false)
    expect(svg.includes('href="#phone"')).toBe(false)
  }
})
