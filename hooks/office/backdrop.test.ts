import { expect, test } from 'claude-code/testing'
import { officeBackdrop, retimeOfficeLayers } from './backdrop'
import { nextCharacterFrameAt, renderOffice, renderOfficeLayers } from './scene'
import { splitSvgLayers, SVG_LAYER_COUNT, SVG_LAYER_LIMIT } from './svg-layers'
import { rgbaRuns } from './rgba-runs'
import { compactSvg } from './svg'
import type { CharacterSheet } from './characters'
import type { OfficeScene } from '../../types'

const scene: OfficeScene = { walkers: Array.from({ length: 6 }, (_, i) => ({
  id: i === 0 ? 'main' : `helper-${i}`, kind: i === 0 ? 'main' : 'sub', cast: 'plain', look: 0, title: '', appearance: `custom${i}`,
  act: 'idle', from: [323, 196], route: [i % 2 === 0 ? 'sa' : 'sb'], departAt: 0, arriveAt: 0,
})) }
// Deliberately distinct, large vector poses. No private PNG in the repository.
const sheet: CharacterSheet = {
  keys: scene.walkers.map(w => w.appearance ?? ''), roster: scene.walkers.map(w => w.appearance ?? ''),
  columns: scene.walkers.map((_, i) => ({ status: 'custom', pose: () => `<path fill="#${i}55" d="${'M0 0h1v1H0z'.repeat(1150)}"/>` })),
}
const options = { characters: sheet, daySeconds: 75600, castConfig: { motions: new Map(sheet.keys.map(key => [key, []])) } }

for (const surface of ['desktop', 'mobile'] as const) test(`engine accepts layered pure-vector Backdrop on ${surface}`, async ($, on) => {
  const sources = renderOfficeLayers(scene, 10000, options)
  expect(sources.length > 1 && sources.length <= SVG_LAYER_COUNT).toBe(true)
  on('ui.render', { component: 'Backdrop' }, () => officeBackdrop(sources, 'Office test'))
  const ui = await $.ui.mount({ plugin: 'pixel-office-codex', surface, component: 'Backdrop', props: { scene: 'layer-test', plugin: 'pixel-office-codex', glass: false } })
  const tree = await ui.drawn()
  expect(tree.type).toBe('Box')
  if (tree.type !== 'Box') throw new Error('Expected a full-window backdrop Box')
  expect(tree.props).toMatchObject({ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 })
  expect(tree.children?.length).toBe(sources.length)
  for (const child of tree.children ?? []) {
    if (typeof child !== 'object' || child === null || !('type' in child)) continue
    expect(child.type).toBe('Box')
    if (child.type !== 'Box') throw new Error('Expected an absolute layer Box')
    expect(child.props).toMatchObject({ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 })
  }
  const svgs = await ui.findAll({ type: 'Svg' })
  expect(svgs.length).toBe(sources.length)
  await ui.unmount()
})

test('layers retain alignment, clock, references, order and one night veil', () => {
  const sources = renderOfficeLayers(scene, 10000, options)
  for (const source of sources) {
    expect(source.length <= SVG_LAYER_LIMIT).toBe(true)
    expect(source.includes('data-character-quality="0"')).toBe(true)
    expect(source.includes('viewBox="0 -12 384 228" preserveAspectRatio="xMidYMin meet"')).toBe(true)
    expect(source.includes('86400s')).toBe(true)
    expect(/<(?:image|feImage|foreignObject)|data:|base64|@import|@font-face|url\((?!#)/i.test(source)).toBe(false)
    const ids = new Set([...source.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]))
    expect([...source.matchAll(/(?:href="#|url\(#)([\w-]+)/g)].every(m => ids.has(m[1]))).toBe(true)
  }
  expect((sources.join('').match(/class="night nt"/g) ?? []).length).toBe(1)
  const pieces = splitSvgLayers('<svg><style></style><defs></defs><g opacity=".5">' + ['A', 'B', 'C'].map(id => `<path id="${id}" d="${'M0 0h1v1z'.repeat(9000)}"/>`).join('') + '</g></svg>', new Set(), 3)
  expect(pieces?.length).toBe(3)
  expect(pieces?.map(p => p.match(/id="([ABC])"/)?.[1])).toEqual(['A', 'B', 'C'])
})

test('bunny output and its single interactive Svg stay unchanged', () => {
  const bunny = { walkers: scene.walkers.map(({ appearance, ...walker }) => walker) }
  expect(renderOfficeLayers(bunny, 1000)).toEqual([renderOffice(bunny, 1000)])
  expect(officeBackdrop(renderOfficeLayers(bunny, 1000), 'Bunnies')).toMatchObject({ type: 'Svg', props: { isInteractive: true } })
})

test('RGBA packing keeps original colors and single pixels, all opaque, no blending', () => {
  const svg = rgbaRuns(new Uint8Array([17, 34, 51, 7, 18, 35, 52, 255, 0, 0, 0, 0, 255, 255, 255, 200]), 2, 2)
  expect(svg.includes('#112233')).toBe(false)
  expect(svg.includes('#122334')).toBe(true)
  expect(svg.includes('#fff"')).toBe(true)
  expect(/#[0-9a-f]{8}"/.test(svg)).toBe(false)
  expect(svg.includes('mix-blend-mode')).toBe(false)
})

test('animation rebasing changes delays without changing durations or geometry', () => {
  const source = '<svg><style>.a{animation:w 2s infinite}.b{animation:move 2500ms linear -100ms both}.c{animation-delay:-20s;--rest-delay:-1000ms}</style></svg>'
  const timed = retimeOfficeLayers([source], 125)[0] ?? ''
  expect(timed.includes('animation:w 2s infinite')).toBe(true)
  expect(timed.includes('animation:move 2500ms linear -225ms both')).toBe(true)
  expect(timed.includes('animation-delay:-20.125s')).toBe(true)
  expect(timed.includes('--rest-delay:-1125ms')).toBe(true)
})

test('complete override timelines never schedule a direction, depth or seat redraw', () => {
  expect(nextCharacterFrameAt(scene, 10000)).toBeUndefined()
  const moving: OfficeScene = { walkers: [{ ...scene.walkers[0]!, from: [68, 64], route: ['d0'], act: 'type', desk: 0, departAt: 1000, arriveAt: 5000 }] }
  const boundary = nextCharacterFrameAt(moving, 1100)
  expect(boundary).toBeUndefined()
  expect(nextCharacterFrameAt(moving, 5002)).toBeUndefined()
})

test('six compact override poses prefer one SVG and retain continuous life', () => {
  const tiny: CharacterSheet = { ...sheet, columns: sheet.columns.map(() => ({ status: 'custom', sourceScale: 4, pose: () => '<path fill="#ffeedd" d="M0 0h60v80H0z"/>' })) }
  const layers = renderOfficeLayers(scene, 10000, { ...options, characters: tiny })
  expect(layers.length).toBe(1)
  expect(layers[0]?.includes('overrideBreath')).toBe(true)
  expect(layers[0]?.includes('data-life-pose')).toBe(true)
})

test('overflow split always separates the same room and actors, with no depth repartition', () => {
  const sources = renderOfficeLayers(scene, 10000, options)
  expect(sources.length).toBe(2)
  expect(sources[0]?.includes('data-office-layer="room"')).toBe(true)
  expect(sources[0]?.includes('data-walker=')).toBe(false)
  expect(sources[1]?.includes('data-office-layer="actors"')).toBe(true)
  expect((sources[1]?.match(/data-walker=/g) ?? []).length).toBe(6)
})

test('exceptionally dense art retains a complete ordered timeline beyond eight documents', () => {
  const svg = '<svg><style>@keyframes travel{to{transform:translateX(1px)}}</style><defs></defs>' +
    Array.from({ length: 10 }, (_, i) => `<g data-piece="${i}" style="animation:travel 8s linear -2s both"><path d="${'M0 0h1v1z'.repeat(8500)}"/></g>`).join('') + '</svg>'
  const layers = splitSvgLayers(svg, new Set())
  expect(layers?.length).toBe(10)
  expect(layers?.map(s => s.match(/data-piece="(\d+)"/)?.[1])).toEqual(Array.from({ length: 10 }, (_, i) => String(i)))
  expect(layers?.every(s => s.length <= SVG_LAYER_LIMIT && s.includes('-2s both'))).toBe(true)
})

for (const surface of ['desktop', 'mobile'] as const) test(`RGBA compositing is accepted by the ${surface} Backdrop validator`, async ($, on) => {
  const source = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 1">' + rgbaRuns(new Uint8Array([200, 50, 30, 255, 30, 80, 220, 100]), 2, 1) + '</svg>'
  on('ui.render', { component: 'Backdrop' }, () => officeBackdrop([source], 'RGBA'))
  const ui = await $.ui.mount({ plugin: 'pixel-office-codex', surface, component: 'Backdrop', props: { scene: 'rgba-test', plugin: 'pixel-office-codex', glass: false } })
  expect(await ui.drawn()).toMatchObject({ type: 'Svg', props: { source, isInteractive: true } })
  await ui.unmount()
})

test('repacking a layer never reuses existing generated paint or style classes', () => {
  const source = '<svg><style>.q0{fill:red}.z0{opacity:.5}</style><defs></defs>' + '<path fill="blue" stroke="yellow" stroke-width="3" d="M0 0h1v1z" style="isolation:isolate"/>'.repeat(20) + '</svg>'
  const packed = compactSvg(source, new Set())
  expect((packed.match(/\.q0\{/g) ?? []).length).toBe(1)
  expect((packed.match(/\.z0\{/g) ?? []).length).toBe(1)
})

test('layer CSS keeps inherited event clocks and reduced motion while dropping unreachable programs', () => {
  const svg = '<svg><style>@keyframes usedHappy{0%{opacity:0}100%{opacity:1}}@keyframes unusedHappy{to{opacity:1}}.person{--snack-happy:usedHappy 40s -3s infinite}.expression-happy{animation:var(--snack-happy)}.absent{animation:unusedHappy 40s infinite}@media(prefers-reduced-motion:reduce){.expression-happy{animation:none;opacity:0}.absent{opacity:0}}</style><defs><g id="pose"><path class="expression-happy" d="M0 0h1v1z"/></g></defs><g class="person"><use href="#pose"/></g></svg>'
  const layers = splitSvgLayers(svg, new Set())!
  expect(layers[0]?.includes('@keyframes usedHappy')).toBe(true)
  expect(layers[0]?.includes('unusedHappy')).toBe(false)
  expect(layers[0]?.includes('@media(prefers-reduced-motion:reduce){.expression-happy')).toBe(true)
})
