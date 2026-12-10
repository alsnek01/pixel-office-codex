import { expect, test } from 'claude-code/testing'
import { compactMotionCss } from './svg'
import { vectorDefinitions } from './vector-character'
import type { VectorPose } from './vector-character'
import { SNACK_DEFS, snackDefinitions } from './snack'
import { SNACK_PERSONALITIES, SNACK_PLANS, snackCss, snackProgram, snackStages } from './snack-program'
import { percent } from './expressions'
import { vectorSnackCss } from './vector-motion'

test('equal keyframe declarations share offsets while duplicate stops retain cascade order', () => {
  const css = '@keyframes bite{0%,100%{opacity:0}20%{opacity:1}30%{opacity:0}40%{opacity:1}}'
  expect(compactMotionCss(css)).toBe('@keyframes bite{0%,100%,30%{opacity:0}20%,40%{opacity:1}}')
  const duplicate = '@keyframes bite{0%{opacity:0}20%{opacity:1}20%{opacity:.5}}'
  expect(compactMotionCss(duplicate)).toBe(duplicate)
  const equivalent = '@keyframes bite{from{opacity:0}0.0%{opacity:1}}'
  expect(compactMotionCss(equivalent)).toBe(equivalent)
})

test('one variable-driven bite timeline matches all six original stage windows at every boundary', () => {
  for (const kind of SNACK_PERSONALITIES) {
    const css = snackCss(kind), span = SNACK_PLANS[kind].span, stages = snackStages(kind)
    expect((css.match(new RegExp('@keyframes sn' + kind + 'Bites\\{', 'g')) ?? []).length).toBe(1)
    expect(css.includes('Bite0')).toBe(false)
    const body = css.match(new RegExp('@keyframes sn' + kind + 'Bites\\{((?:[^{}]+\\{[^{}]*\\})+)\\}'))![1]!
    const stops = [...body.matchAll(/([\d.]+)%\{opacity:([^}]+)\}/g)].map(m => ({ at: Number(m[1]), stage: m[2] === '0' ? -1 : Number(m[2]!.match(/--sn(\d)/)![1]) }))
    const p = (at: number): number => Number.parseFloat(percent(at, span))
    const samples = [0, 99.999, ...stages.flat().flatMap(([a, b]) => [p(a) - .00001, p(a), p(a) + .00001, p(b) - .00001, p(b), p(b) + .00001])]
    for (const at of samples) {
      const actual = stops.filter(stop => stop.at <= at).at(-1)?.stage ?? -1
      const expected = stages.findIndex(windows => windows.some(([a, b]) => p(a) <= at && at < p(b)))
      expect(actual).toBe(expected)
    }
  }
})

test('vector head uses the personality timeline with a local dip variable', () => {
  const program = { ...snackProgram('test', 0), kind: 'calm' as const }
  const css = snackCss(program.kind) + vectorSnackCss(program)
  expect((css.match(/@keyframes sncalmHead\{/g) ?? []).length).toBe(1)
  expect(css.includes('var(--snack-dip,translate(2px,4px) rotate(2deg))')).toBe(true)
  expect(css.includes('--snack-dip:translate(.12px,.25px)')).toBe(true)
  expect(css.includes('VectorHead')).toBe(false)
})

test('shared vector parents do not manufacture single-use child definitions', () => {
  const attrs = { d: 'M0 0' + 'L10 10L20 20'.repeat(15), fill: '#abcdef' }
  const leaf = { tag: 'path', attrs, children: [] }
  const pose = (reversed: boolean): VectorPose => ({ tree: { tag: 'g', attrs: {}, children: [
    { ...leaf, attrs: reversed ? { fill: attrs.fill, d: attrs.d } : attrs },
  ] }, before: 0, geometryAfter: 0, after: 0, mouth: [8, 11] })
  const defs = vectorDefinitions([{ id: 'cs0fA', pose: pose(false) }, { id: 'cs0fB', pose: pose(true) }])
  expect((defs.match(/id="vp\d+"/g) ?? []).length).toBe(1)
  expect((defs.match(/<path /g) ?? []).length).toBe(1)
  expect((defs.match(/href="#vp0"/g) ?? []).length).toBe(2)
})

test('snack pruning retains future food cycles and only reachable bite stages', () => {
  const program = { ...snackProgram('test', 0), kind: 'calm' as const, foods: 0 }
  const carrot = snackDefinitions(SNACK_DEFS, [program])
  expect(carrot.includes('class="food-carrot"')).toBe(true)
  expect(carrot.includes('class="food-cake"')).toBe(false)
  expect(carrot.includes('class="cookie-only"')).toBe(false)
  expect(carrot.includes('class="snack-stage bite5"')).toBe(true)
  const alternating = snackDefinitions(SNACK_DEFS, [{ ...program, foods: 1 }])
  expect(alternating.includes('class="food-cake"')).toBe(true)
  const dieting = snackDefinitions(SNACK_DEFS, [{ ...program, kind: 'dieting' }])
  expect(dieting.includes('class="cookie-only"')).toBe(true)
  expect(dieting.includes('class="carrot-only"')).toBe(false)
  expect(dieting.includes('class="snack-stage bite1"')).toBe(true)
  expect(dieting.includes('class="snack-stage bite2"')).toBe(false)
})
