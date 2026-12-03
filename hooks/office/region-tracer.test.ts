import { expect, test } from 'claude-code/testing'
import { traceRegions } from './region-tracer'
import { characterFrame } from './characters'
import type { CharacterSheet } from './characters'
import type { OfficeWalker } from '../../types'

const profile = { colors: 24, tolerance: .65 }
const cell = (width: number, height: number, paint: (x: number, y: number) => readonly number[]): Uint8Array => {
  const rgba = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) rgba.set(paint(x, y), (y * width + x) * 4)
  return rgba
}

test('region tracer is deterministic and does not modify the cell', () => {
  const rgba = cell(16, 16, (x, y) => [x * 16, y * 16, 128, x > 0 && y > 0 ? 255 : 60])
  const saved = [...rgba].join(',')
  const first = traceRegions(rgba, 16, 16, profile)
  expect(traceRegions(rgba, 16, 16, profile)).toBe(first)
  expect([...rgba].join(',')).toBe(saved)
  expect(first.includes('<image')).toBe(false)
  expect(first.includes('opacity=')).toBe(false)
})

test('region tracer leaves an empty or low-alpha cell empty', () => {
  expect(traceRegions(new Uint8Array(16 * 16 * 4), 16, 16, profile)).toBe('')
  expect(traceRegions(cell(4, 4, () => [255, 0, 0, 63]), 4, 4, profile)).toBe('')
})

test('region tracer preserves a single opaque pixel as a closed rounded outline', () => {
  const svg = traceRegions(cell(3, 3, (x, y) => [255, 0, 0, x === 1 && y === 1 ? 255 : 0]), 3, 3, profile)
  expect(svg.includes('fill="#ff0000"')).toBe(true)
  expect(svg.includes('Q') || svg.includes('q')).toBe(true)
  expect(svg.includes('z"')).toBe(true)
  expect(svg.includes('NaN')).toBe(false)
})

test('region tracer retains the outer loop and transparent hole with evenodd clipping', () => {
  const rgba = cell(10, 10, (x, y) => [80, 100, 120, x >= 3 && x < 7 && y >= 3 && y < 7 ? 0 : 255])
  const svg = traceRegions(rgba, 10, 10, profile)
  const silhouette = svg.match(/id="tracedSilhouette" d="([^"]+)"/)?.[1] ?? ''
  expect((silhouette.match(/M/g) ?? []).length).toBe(2)
  expect(svg.includes('fill-rule="evenodd"')).toBe(true)
  expect(svg.includes('clip-rule="evenodd"')).toBe(true)
})

test('region tracer keeps high-contrast one-pixel eyes and highlights', () => {
  const rgba = cell(16, 16, (x, y) => x === 5 && y === 7 ? [0, 0, 0, 255] : x === 10 && y === 7 ? [255, 255, 255, 255] : [220, 150, 120, 255])
  const svg = traceRegions(rgba, 16, 16, profile)
  expect(svg.includes('#000000')).toBe(true)
  expect(svg.includes('#ffffff')).toBe(true)
})

test('diagonal islands stay separate instead of becoming a self-intersecting loop', () => {
  const rgba = cell(4, 4, (x, y) => [20, 30, 40, (x === 1 && y === 1) || (x === 2 && y === 2) ? 255 : 0])
  const svg = traceRegions(rgba, 4, 4, profile)
  const silhouette = svg.match(/id="tracedSilhouette" d="([^"]+)"/)?.[1] ?? ''
  expect((silhouette.match(/M/g) ?? []).length).toBe(2)
})

test('smooth pose size stays bounded and frame packing falls back within its allowance', () => {
  const rgba = cell(72, 96, (x, y) => x < 12 || x > 60 || y < 6 || y > 91 ? [0, 0, 0, 0] : y < 50 ? [240, 180 + x % 3, 170, 255] : [40, 50, 70, 255])
  const pose = traceRegions(rgba, 72, 96, profile)
  expect(pose.length < 4000).toBe(true)
  const sheet: CharacterSheet = { keys: ['test'], roster: ['test'], columns: [{ status: 'custom', pose: quality => quality < 7 ? pose.repeat(4) : '<path d="M0 0h1v1z"/>' }] }
  const walker: OfficeWalker = { id: 'main', kind: 'main', cast: 'plain', look: 0, title: '', appearance: 'test', act: 'idle', from: [0, 0], route: [], departAt: 0, arriveAt: 0 }
  const frame = characterFrame(sheet)
  frame.draw('<use href="#kF"/><use href="#fA"/><use href="#bA"/>', walker)
  const defs = frame.defs(1500)
  expect(defs.length <= 1500).toBe(true)
  expect(defs.includes('geometricPrecision')).toBe(true)
})

test('frame namespaces local clips and shares identical cached poses', () => {
  const pose = traceRegions(cell(3, 3, () => [200, 50, 50, 255]), 3, 3, profile)
  const sheet: CharacterSheet = { keys: ['test'], roster: ['test'], columns: [{ status: 'custom', pose: () => pose }] }
  const walker: OfficeWalker = { id: 'main', kind: 'main', cast: 'plain', look: 0, title: '', appearance: 'test', act: 'idle', from: [0, 0], route: [], departAt: 0, arriveAt: 0 }
  const frame = characterFrame(sheet)
  frame.draw('<use href="#fA"/><use href="#fB"/>', walker)
  const defs = frame.defs(8000)
  expect(defs.includes('tracedClip')).toBe(false)
  expect(defs.includes('url(#cs0fAclip)')).toBe(true)
  expect(defs.includes('<g id="cs0fB"><use href="#cs0fA"/></g>')).toBe(true)
})
