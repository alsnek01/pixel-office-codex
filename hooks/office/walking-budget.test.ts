import { expect, test } from 'claude-code/testing'
import type { OfficeScene, OfficeWalker } from '../../types'
import type { CharacterSheet } from './characters'
import { readVectorCharacter } from './vector-character'
import { syntheticVector } from './vector-fixture'
import { renderOfficeLayers, nextCharacterFrameAt } from './scene'
import { compactSvgStyles } from './svg-layers'
import { pointOf } from './layout'

const sheet: CharacterSheet = { keys: ['custom'], roster: ['custom'], columns: [
  { status: 'custom', vector: readVectorCharacter(syntheticVector()), pose: () => '' },
] }
const walker: OfficeWalker = { id: 'main', kind: 'main', cast: 'plain', look: 0, title: '',
  appearance: 'custom', act: 'idle', from: [...pointOf('m160')], route: ['m208', 'b208'], departAt: 0, arriveAt: 10000 }
const scene: OfficeScene = { walkers: [walker] }
const draw = (now: number, compactWalk = false): string => renderOfficeLayers(scene, now, { characters: sheet, compactWalk, daySeconds: 43200 })[0]!

test('only future directions remain while destination survives the complete SVG timeline', () => {
  const early = draw(0), late = draw(9990)
  expect(early.includes('id="cs0sA"')).toBe(true)
  expect(early.includes('id="cs0sS"')).toBe(true)
  expect(late.includes('id="cs0sA"')).toBe(false)
  expect(late.includes('id="cs0sS"')).toBe(false)
  expect(late.includes('id="cs0fA"') && late.includes('id="cs0fB"')).toBe(true)
  expect(late.includes('id="cs0fS"')).toBe(true)
  expect(nextCharacterFrameAt(scene, 9990)).toBe(undefined)
})

test('compact walking has exactly one gait cell per remaining direction and keeps arrival', () => {
  const early = draw(0, true), late = draw(9990, true)
  expect(early.includes('id="cs0sA"') && early.includes('id="cs0fA"')).toBe(true)
  expect(early.includes('id="cs0sS"') || early.includes('id="cs0fB"')).toBe(false)
  expect(late.includes('id="cs0sA"') || late.includes('id="cs0sS"') || late.includes('id="cs0fB"')).toBe(false)
  expect(late.includes('id="cs0fA"') && late.includes('id="cs0fS"')).toBe(true)
  expect(late.includes('compact-gait')).toBe(true)
  expect(draw(10001, true).includes('id="cs0fA"')).toBe(false)
})

test('oversized CSS is pruned before budget rejection, retaining use-shadow and variable animations', () => {
  const css = '@keyframes keep{to{opacity:0}}@keyframes dead{to{opacity:1}}.part{animation:var(--clock)}.unused{animation:dead 1s}.carrier{--clock:keep 1s}'
  const svg = '<svg><style>' + css + '</style><defs><g id="pose" class="part"/></defs><g class="carrier"><use href="#pose"/></g>' + ' '.repeat(122000) + '</svg>'
  const packed = compactSvgStyles(svg)
  expect(packed.includes('@keyframes keep')).toBe(true)
  expect(packed.includes('.part{')).toBe(true)
  expect(packed.includes('@keyframes dead') || packed.includes('.unused{')).toBe(false)
  expect(packed.length < svg.length).toBe(true)
  expect(compactSvgStyles(packed)).toBe(packed)
})

test('fresh planning and clock-only rerenders select the same fixed character roster', () => {
  for (const compactWalk of [false, true]) for (const now of [0, 1, 5000, 9990, 10000, 10520]) {
    const a = draw(now, compactWalk)
    const b = renderOfficeLayers({ ...scene, walkers: scene.walkers.map(w => ({ ...w })) }, now, { characters: sheet, compactWalk, daySeconds: 43200 })[0]!
    expect(a).toBe(b)
    expect(a.length <= 122000).toBe(true)
    expect(a.includes('id="cs0')).toBe(true)
  }
})

test('vector instances omit unused bunny palettes but retain their blink clocks', () => {
  const svg = draw(1000)
  expect(svg.includes('--vp-blink:')).toBe(true)
  expect(svg.includes('--c-claude:inline')).toBe(false)
  const bunnies = renderOfficeLayers({ walkers: [{ ...walker, appearance: undefined }] }, 1000)[0]!
  expect(bunnies.includes('--c-claude:inline')).toBe(true)
})

test('mixed snack carriers share food and crumbs, pure vectors avoid single-use wrappers', () => {
  const human = { ...walker, from: [...pointOf('m208')] as [number, number], route: ['m208'], departAt: 0, arriveAt: 0 }
  const bunny = { ...human, id: 'bunny', kind: 'sub' as const, appearance: undefined, from: [...pointOf('b208')] as [number, number], route: ['b208'] }
  const mixed = renderOfficeLayers({ walkers: [human, bunny] }, 1000, { characters: sheet, daySeconds: 43200 })[0]!
  expect((mixed.match(/id="vpSnackObject"/g) ?? []).length).toBe(1)
  expect((mixed.match(/href="#vpSnackObject"/g) ?? []).length).toBe(2)
  expect(mixed.includes('id="vpSnackCrumbs"')).toBe(true)
  const ids = new Set([...mixed.matchAll(/id="([^"]+)"/g)].map(m => m[1]))
  expect([...mixed.matchAll(/(?:href="#|url\(#)([\w-]+)/g)].every(m => ids.has(m[1]))).toBe(true)
  const pure = renderOfficeLayers({ walkers: [human] }, 1000, { characters: sheet, daySeconds: 43200 })[0]!
  expect(pure.includes('id="vpSnackObject"')).toBe(false)
})
