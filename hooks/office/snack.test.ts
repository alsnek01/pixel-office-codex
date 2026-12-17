import { expect, test } from 'claude-code/testing'
import { CHEW_PULSE_MS, CRUMB_MS, HEAD_DIP_MS, DEFAULT_SNACK_PERSONALITY, SNACK_PLANS, SNACK_PERSONALITIES, chewWindows, snackStages, snackCss, snackStyle, snackEmotes, snackProgram, foodCss, SNACK_TEMPO_MIN, SNACK_TEMPO_MAX, SNACK_SETTLE_MIN_MS, SNACK_SETTLE_MAX_MS, snackHappyWindows } from './snack'
import { renderOfficeLayers } from './scene'
import { pointOf } from './layout'
import { hashOf } from './pixel'
import { socialFrame } from './social'
import { SNACK_CSS } from './snack'
import { FEEL_CSS } from './game-feel'
import type { OfficeWalker } from '../../types'

const sitter = (id: string, spot: string): OfficeWalker => ({ id, kind: 'sub', cast: 'plain', look: 0, title: '', act: 'idle', from: [...pointOf(spot)], route: [spot], departAt: 0, arriveAt: 0 })

test('long snacks retain real-time quick chewing, bite dips and falling crumbs', () => {
  expect(CHEW_PULSE_MS >= 400 && CHEW_PULSE_MS <= 900).toBe(true)
  expect(HEAD_DIP_MS).toBe(650)
  expect(CRUMB_MS).toBe(390)
  const plan = SNACK_PLANS[DEFAULT_SNACK_PERSONALITY]
  expect(plan.finish - plan.start >= 30_000).toBe(true)
  for (const kind of SNACK_PERSONALITIES) {
    const windows = chewWindows(kind)
    expect(windows.every(([a, b]) => b - a >= 3 * CHEW_PULSE_MS)).toBe(true)
    // Chewing never stalls between bites of the same food: only the bite itself pauses it.
    const { bites, second } = SNACK_PLANS[kind]
    windows.slice(1).forEach(([a], i) => { if (second === undefined || bites[i + 1]! < second || bites[i]! >= second) expect(a - windows[i]![1] <= 600).toBe(true) })
    expect(snackCss(kind).includes('sn' + kind + 'Chewing')).toBe(true)
    const last = SNACK_PLANS[kind].bites.slice(-1)[0]!
    expect(snackHappyWindows(kind).some(([a]) => a >= last && a - last < 1000)).toBe(true)
  }
})

test('every personality keeps at most one food and one emote across its complete cycle', () => {
  // One expect per personality: the 2.5-3 minute spans make per-step expects slow on CI.
  for (const kind of SNACK_PERSONALITIES) {
    const stages = snackStages(kind).flat(), events = snackEmotes(kind)
    const overlaps: number[] = []
    for (let t = 0; t <= SNACK_PLANS[kind].span; t += 25) {
      if (stages.filter(([a, b]) => t >= a && t < b).length > 1 || events.filter(e => t >= e.at && t < e.at + (e.duration ?? 1300)).length > 1) overlaps.push(t)
    }
    expect(overlaps).toEqual([])
  }
  expect(snackStages('lively').flat().length).toBe(2)
  expect(snackStages('calm').flat().length).toBe(6)
  expect(SNACK_PLANS.glutton.second).toBe(20_000)
  expect(SNACK_PLANS.glutton.span < SNACK_PLANS.calm.span).toBe(true)
})

test('six personalities render at front, side and mirrored seats within each layer budget', () => {
  const ids = SNACK_PERSONALITIES.map(kind => {
    for (let n = 0; ; n += 1) if (snackProgram('snack-test-' + n, 0).kind === kind) return 'snack-test-' + n
  })
  for (const spot of ['sa', 'ta', 'tc']) for (const [i, id] of ids.entries()) {
    const layers = renderOfficeLayers({ walkers: [sitter(id, spot)] }, 6000)
    expect(layers.every(svg => svg.length <= 122_000)).toBe(true)
    expect(layers.join('').includes('sn-' + SNACK_PERSONALITIES[i])).toBe(true)
  }
  expect(snackStyle(snackProgram('a', 0), 1200)).not.toBe(snackStyle(snackProgram('b', 0), 1200))
  expect(snackStyle(snackProgram('a', 0), 1200)).toBe(snackStyle(snackProgram('a', 0), 1200))
})

test('each sit rolls its own snack: personality, tempo, foods and a fresh start after sitting', () => {
  const kinds = new Set<string>(), foods = new Set<number>()
  for (let at = 0; at < 400; at += 1) {
    const program = snackProgram('main', at * 1000)
    kinds.add(program.kind); foods.add(program.foods)
    expect(program.tempo >= SNACK_TEMPO_MIN && program.tempo <= SNACK_TEMPO_MAX).toBe(true)
    expect(program.settle >= SNACK_SETTLE_MIN_MS && program.settle <= SNACK_SETTLE_MAX_MS).toBe(true)
    expect(snackProgram('main', at * 1000)).toEqual(program)
  }
  expect(kinds.size).toBe(SNACK_PERSONALITIES.length)
  expect(foods.size >= 12).toBe(true)
  // Sitting down again restarts the cycle: the delay waits for the settle time.
  const program = snackProgram('main', 50_000)
  expect(snackStyle(program, 50_000).includes(`--snack-delay:${program.settle}ms`)).toBe(true)
  expect(snackStyle(program, 50_000 + program.settle + 1000).includes('--snack-delay:-1000ms')).toBe(true)
  // Every food pattern shows exactly one food at any moment of the four cycles.
  for (let bits = 0; bits < 16; bits += 1) expect(foodCss(bits).match(/opacity:1/g)?.length).toBe(5)
})

test('social exchanges require two settled neighbours and stop on a work interruption', () => {
  const first = sitter('a', 'ta'), second = sitter('b', 'tc')
  expect(socialFrame([first], 5000).css()).toBe('')
  expect(socialFrame([first, second], 5000).css().includes('social0Together')).toBe(true)
  expect(socialFrame([first, { ...second, act: 'type' }], 5000).css()).toBe('')
  expect(socialFrame([first, { ...second, arriveAt: 6000 }], 5000).css()).toBe('')
  expect(socialFrame([first, sitter('b', 'sa')], 5000).css()).toBe('')
})

test('reduced motion suppresses chewing, props, faces, emotes and transition motion', () => {
  expect(SNACK_CSS.includes('@media(prefers-reduced-motion:reduce)')).toBe(true)
  expect(SNACK_CSS.includes('.snack,.crumbs,.chew-gate,.snack-happy{animation:none!important;opacity:0!important}')).toBe(true)
  expect(FEEL_CSS.includes('.emote,.work-dust{animation:none!important;opacity:0!important}')).toBe(true)
  expect(FEEL_CSS.includes('.feel-motion,.social-lean{animation:none!important}')).toBe(true)
})
