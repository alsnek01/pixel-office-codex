import { expect, test } from 'claude-code/testing'
import type { EngineInterface } from 'claude-code'
import type { OfficeScene } from '../../types'
import { readVectorCharacter, vectorDefinitions } from './vector-character'
import { syntheticVector } from './vector-fixture'
import { characterFrame, loadCharacterSheet, vectorOf } from './characters'
import type { CharacterSheet } from './characters'
import { POSES } from './sheet-layout'
import { renderOfficeLayers } from './scene'
import { TEST_CHARACTER_PNG } from './test-sheet'
import { officeBackdrop } from './backdrop'
import { VECTOR_CSS, VECTOR_SNACK_DEFS, vectorSnackCss } from './vector-motion'
import { snackProgram } from './snack-program'
import { pointOf } from './layout'
import { loadCastConfig } from './cast-config'

const invalid = (source: string): boolean => { try { readVectorCharacter(source); return false } catch { return true } }
const source = syntheticVector()
const sheetOf = (count = 6, detail = 0): CharacterSheet => {
  const keys = Array.from({ length: count }, (_, i) => 'custom' + i)
  return { keys, roster: keys, columns: keys.map((_, i) => ({ status: 'custom', vector: readVectorCharacter(syntheticVector('#' + (0x88aacc + i * 99).toString(16), detail)), pose: () => '' })) }
}
const sceneOf = (n = 6, walking = false): OfficeScene => ({ walkers: Array.from({ length: n }, (_, i) => {
  const spot = ['d0', 'ta', 'tb', 'sa', 'sb', 'shA', 'd1', 'glA', 'cbA', 'frA'][i % 10]!
  return { id: i ? 'visitor' + i : 'main', kind: i ? 'sub' : 'main', cast: 'plain', look: 0, title: '', appearance: 'custom' + i,
    act: i === 0 ? 'type' : i === 5 ? 'read' : 'idle', from: walking ? [136, 145] : [...pointOf(spot)], route: [spot], departAt: walking ? 1000 : 0, arriveAt: walking ? 7000 : 0,
    ...(i ? { visitUntil: 300_000 } : { desk: 0 }) }
}) })

test('generic vector parses every pose, maps feet exactly, and emits only referenced poses without duplicate ids', () => {
  const vector = readVectorCharacter(source), sheet = sheetOf(1), walker = sceneOf(1).walkers[0]!
  expect(vector.poses.length).toBe(12)
  expect(vector.poses.every(p => p.before > 0 && p.after > 0)).toBe(true)
  const frame = characterFrame(sheet)
  frame.draw('<use href="#kF"/><use href="#sA"/>', walker, true)
  const defs = frame.defs(122000, 0)
  expect(defs.includes('translate(-1 -2) scale(.0625)')).toBe(true)
  expect(-1 + 144 / 16).toBe(8)
  expect(-2 + 368 / 16).toBe(21)
  expect(frame.draw('<use href="#kB" y="6"/>', walker).includes('y="2.22"')).toBe(true)
  expect(defs.includes('id="cs0kF"')).toBe(true)
  expect(defs.includes('id="cs0fS"')).toBe(false)
  const ids = [...defs.matchAll(/\bid="([^"]+)"/g)].map(m => m[1])
  expect(new Set(ids).size).toBe(ids.length)
  expect(defs.includes('vp-eyes-open') && defs.includes('vp-eyes-closed') && defs.includes('chew-gate') && defs.includes('vp-mumble') && !defs.includes('vp-mouth-beat') && defs.includes('vp-puff')).toBe(true)
  expect(VECTOR_CSS.includes('620ms') && VECTOR_CSS.includes('transform-box:fill-box')).toBe(true)
  expect(VECTOR_SNACK_DEFS.includes('snackPaws')).toBe(false)
  const dip = vectorSnackCss(snackProgram('main', 0))
  expect(dip.includes('--snack-dip:translate(.12px,.25px)') && !dip.includes('@keyframes') && !dip.includes('rotate') && !dip.includes('skew')).toBe(true)
})

for (const bad of ['script', 'style', 'foreignObject', 'image', 'text', 'filter', 'mask', 'linearGradient', 'radialGradient', 'use', 'animate', 'set', 'a']) {
  test('reject vector element ' + bad, () => { expect(invalid(source.replace('<g id="body">', `<g id="body"><${bad}/>`))).toBe(true) })
}
for (const attr of ['href="#x"', 'xlink:href="#x"', 'onclick="alert(1)"', 'onload="alert(1)"', 'style="fill:red"', 'filter="url(#x)"', 'mask="url(#x)"', 'class="evil"', 'fill="url(https://example.com)"', 'fill="var(--x)"', 'fill="currentColor"', 'transform="skewX(3)"', 'transform="translate(NaN)"', 'transform="matrix(1 0 0 1)"', 'display="block"', 'id="evil"', 'opacity="2"', 'd="M0 0L1"', 'd="M0 0A2 2 0 9 9 3 3"']) {
  test('reject vector attribute ' + attr, () => { expect(invalid(source.replace('<g id="body">', `<g id="body"><path ${attr}/>`))).toBe(true) })
}
for (const bad of ['<!-- odd -- comment -->', '<!DOCTYPE svg>', '<?xml version="1.0"?>', '&#60;', '&amp;', '<![CDATA[x]]>', 'visible text', '<svg/>']) {
  test('reject vector markup ' + bad, () => { expect(invalid(source.replace('<g id="body">', '<g id="body">' + bad))).toBe(true) })
}
test('reject broken geometry, duplicate parts, missing required parts and oversized input', () => {
  for (const bad of [source.replace('288 4608', '288 4607'), source.replace('id="fA"', 'id="fS"'), source.replace('id="body"', 'id="head"'), source.replace('<g id="body">', '<g>'), source.replace('translate(0 384)', 'translate(0 385)'), source.slice(0, -6), source.replace('fill="#88aacc"', 'fill="#88aacc" fill="red"'), source + ' '.repeat(512 * 1024)]) expect(invalid(bad)).toBe(true)
})
test('paired chew frames replace mouth scaling on eating poses only', () => {
  const a = '<g id="mouth-chew-a" display="none"><path d="M141 178q3 5 6 0q3 5 6 0v3h-12z" fill="#734852"/></g>'
  const b = '<g id="mouth-chew-b" display="none"><ellipse cx="147" cy="180" rx="4" ry="3" fill="#734852"/></g>'
  const frames = (pair: string): string => source.replaceAll('<g id="mouth">', pair + '<g id="mouth">')
  const paired = readVectorCharacter(frames(a + b))
  for (const pose of ['fS', 'kF', 'kS'] as const) {
    const defs = vectorDefinitions([{ id: 'cs0' + pose, pose: paired.poses[POSES.indexOf(pose)]! }])
    expect(defs.includes('vp-mouth-chew-a') && defs.includes('vp-mouth-chew-b')).toBe(true)
    expect(defs.includes('vp-mumble') || defs.includes('vp-face-puff') || defs.includes('vp-puff')).toBe(false)
  }
  const ca = '<g id="cheek-chew-a" display="none"><ellipse cx="128" cy="190" rx="6" ry="4" fill="#f0c8b0"/></g>'
  const cb = '<g id="cheek-chew-b" display="none"><ellipse cx="128" cy="190" rx="5" ry="3" fill="#f0c8b0"/></g>'
  const cheeky = readVectorCharacter(frames(a + b + ca + cb))
  const cheekDefs = vectorDefinitions([{ id: 'cs0kF', pose: cheeky.poses[POSES.indexOf('kF')]! }])
  expect(cheekDefs.includes('vp-cheek-chew-a') && cheekDefs.includes('vp-cheek-chew-b')).toBe(true)
  const cheekWalk = vectorDefinitions([{ id: 'cs0fA', pose: cheeky.poses[POSES.indexOf('fA')]! }])
  expect(cheekWalk.includes('vp-cheek-chew-a')).toBe(false)
  const cheekAlone = vectorDefinitions([{ id: 'cs0kF', pose: readVectorCharacter(frames(ca + cb)).poses[POSES.indexOf('kF')]! }])
  expect(cheekAlone.includes('vp-cheek-chew-a')).toBe(false)
  const walking = vectorDefinitions([{ id: 'cs0fA', pose: paired.poses[POSES.indexOf('fA')]! }])
  expect(walking.includes('vp-mouth-chew-a')).toBe(false)
  const incomplete = readVectorCharacter(frames(a))
  const fallback = vectorDefinitions([{ id: 'cs0fS', pose: incomplete.poses[0]! }])
  expect(fallback.includes('vp-mumble') && !fallback.includes('vp-mouth-chew-a')).toBe(true)

  const nested = source.replace('</g><g id="eyes-open">', '<g id="eyes-open">')
    .replace('</g><g id="mouth">', '</g></g><g id="mouth">')
  const nestedDefs = vectorDefinitions([{ id: 'cs0fS', pose: readVectorCharacter(nested).poses[0]! }])
  expect(nestedDefs.includes('vp-blink-open') && nestedDefs.includes('vp-blink-closed') && nestedDefs.includes('vp-face-puff')).toBe(true)
})

test('replacement cheeks hide the base face only when a complete chew pair is available', () => {
  const mouthFrames = ['a', 'b'].map(k => `<g id="mouth-chew-${k}" display="none"><ellipse cx="147" cy="181" rx="4" ry="3"/></g>`).join('')
  const base = '<g id="cheek-base"><circle cx="144" cy="150" r="65" fill="#edc8a5"/></g>'
  const overlays = ['a', 'b'].map(k => `<g id="cheek-chew-${k}" display="none"><ellipse cx="144" cy="150" rx="68" ry="65" fill="#edc8a5"/></g>`)
  const sample = (faces: string): string => source.replace(/<g id="head">[^<]*<circle[^>]*\/><\/g>/, `<g id="head">${base}${faces}</g>`)
    .replace('<g id="mouth">', mouthFrames + '<g id="mouth">')
  const render = (faces: string): string => vectorDefinitions([{ id: 'cs0fS', pose: readVectorCharacter(sample(faces)).poses[0]! }])
  const complete = render(overlays.join(''))
  expect(complete).toContain('class="chew-rest"><g class="vp-cheek-base"')
  expect(complete).toContain('vp-cheek-chew-a')
  expect(complete).toContain('vp-cheek-chew-b')
  const incomplete = render(overlays[0]!)
  expect(incomplete).toContain('vp-cheek-base')
  expect(incomplete).not.toContain('class="chew-rest"><g class="vp-cheek-base"')
  expect(incomplete).not.toContain('vp-cheek-chew-a')
})

test('optional expression absence degrades gracefully and exact subtrees share definitions', () => {
  const without = source.replace(/<g id="(?:mouth-open|mouth-smile|eyes-closed)"[^>]*>[\s\S]*?<\/g>/g, '')
  const vector = readVectorCharacter(without)
  const defs = vectorDefinitions([0, 1, 2].map(row => ({ id: 'cs0' + POSES[row], pose: vector.poses[row]! })))
  expect(defs.includes('vp-mumble')).toBe(true)
  expect(defs.length < vector.poses.slice(0, 3).reduce((n, p) => n + p.after, 0)).toBe(true)
})

test('advertised oversize SVG is rejected before reading bytes', async () => {
  let reads = 0
  const host = { fs: { list: async () => [{ name: 'large.svg', kind: 'file', isLink: false, size: 512 * 1024 + 1 }],
    read: async () => { reads += 1; return { base64: btoa(source) } } }, ui: { log: () => {} } } as unknown as EngineInterface
  expect(await loadCharacterSheet(host, '/generic')).toBe(undefined)
  expect(reads).toBe(0)
})

test('one malformed vector does not hide another new ID or its cast configuration', async () => {
  const host = { fs: { list: async () => ['broken.svg', 'new-id.svg'].map(name => ({ name, kind: 'file', isLink: false })),
    read: async (path: string) => ({ base64: btoa(path.endsWith('cast.json') ? '{"motions":{"new-id":["snack"]}}' : path.endsWith('broken.svg') ? '<script/>' : source) }) }, ui: { log: () => {} } } as unknown as EngineInterface
  const sheet = await loadCharacterSheet(host, '/generic')
  expect(sheet?.roster).toEqual(['new-id'])
  expect(vectorOf(sheet, 'new-id') !== undefined).toBe(true)
  expect((await loadCastConfig(host, '/generic'))?.motions.get('new-id')).toEqual(['snack'])
})

for (const mode of ['svg-wins', 'bad-svg', 'unreadable-svg', 'bad-only', 'oversize', 'linked'] as const) test('loader fallback: ' + mode, async () => {
  const logs: string[] = [], reads: string[] = []
  const host = { fs: { list: async () => [
    ...(mode === 'bad-only' || mode === 'oversize' || mode === 'linked' ? [] : [{ name: 'custom.png', kind: 'file' as const, isLink: false, size: 200, mtimeMs: 0 }]),
    { name: 'custom.svg', kind: 'file' as const, isLink: mode === 'linked', size: 200, mtimeMs: 0 },
  ], read: async (path: string) => {
    reads.push(path)
    if (mode === 'unreadable-svg' && path.endsWith('.svg')) throw new Error('EACCES')
    return { base64: path.endsWith('.png') ? TEST_CHARACTER_PNG : btoa(mode === 'oversize' ? ' '.repeat(512 * 1024 + 1) : mode === 'bad-svg' || mode === 'bad-only' ? '<script/>' : source) }
  } }, ui: { log: (s: string) => { logs.push(s) } } } as unknown as EngineInterface
  const sheet = await loadCharacterSheet(host, '/generic/override-characters')
  expect(vectorOf(sheet, 'custom') !== undefined).toBe(mode === 'svg-wins')
  expect(sheet?.roster.includes('custom') === true).toBe(['svg-wins', 'bad-svg', 'unreadable-svg'].includes(mode))
  expect(logs.length).toBe(mode === 'svg-wins' || mode === 'linked' ? 0 : 1)
  if (mode === 'linked') expect(reads.length).toBe(0)
})

const budgetTestSheet = sheetOf(10)
// Keep all 160 clock samples, with a separate timeout and failure label per size.
for (let n = 1; n <= 10; n += 1) test('vector scenes use one fixed-quality SVG below 122000 characters: ' + n, () => {
  const sheet = budgetTestSheet
  for (const walking of [false, true]) {
    const scene = sceneOf(n, walking)
    for (const now of [0, 1001, 3500, 6999, 7000, 7520, 35000, 80000]) {
      const layers = renderOfficeLayers(scene, now, { characters: sheet, daySeconds: 43200 })
      expect(layers.length).toBe(1)
      expect(layers[0]!.length <= 122000).toBe(true)
      expect(layers[0]!.includes('data-character-quality="vector"')).toBe(true)
      const ids = new Set([...layers[0]!.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]))
      expect([...layers[0]!.matchAll(/(?:href="#|url\(#)([\w-]+)/g)].every(m => ids.has(m[1]))).toBe(true)
      if (n <= 6) expect(layers[0]!.includes('id="cs0')).toBe(true)
    }
  }
})
test('overflow uses compact walking then stable visitor bunny fallback across remounts', () => {
  const sheet = sheetOf(6, 95), scene = sceneOf(6, true)
  const signatures = [1001, 1002, 2000, 3500].map(now => {
    const svg = renderOfficeLayers(scene, now, { characters: sheet })[0]!
    expect(svg.length <= 122000).toBe(true)
    expect(svg.includes('compact-gait')).toBe(true)
    return [...new Set([...svg.matchAll(/id="cs(\d+)/g)].map(m => m[1]))].sort()
  })
  expect(signatures[0]!.length < 6).toBe(true)
  expect(signatures.every(s => JSON.stringify(s) === JSON.stringify(signatures[0]))).toBe(true)
  expect(signatures[0]!.includes('0')).toBe(true)
})
test('budget cache separates rendering options while clock-only remounts retain art', () => {
  const sheet = sheetOf(6, 95), scene = sceneOf(6, true)
  for (const options of [{ daySeconds: 43200 }, {}, { dark: true }, { activeCodex: new Set(['main']) }]) {
    const a = renderOfficeLayers(scene, 2000, { ...options, characters: sheet })[0]!
    const b = renderOfficeLayers(scene, 2001, { ...options, characters: sheet })[0]!
    expect(a.length <= 122000 && b.length <= 122000).toBe(true)
    expect([...a.matchAll(/id="cs(\d+)/g)].map(m => m[1])).toEqual([...b.matchAll(/id="cs(\d+)/g)].map(m => m[1]))
  }
})
for (const surface of ['desktop', 'mobile'] as const) test('host accepts vector parts in exactly one Svg: ' + surface, async ($, on) => {
  const layers = renderOfficeLayers(sceneOf(), 10000, { characters: sheetOf() })
  on('ui.render', { component: 'Backdrop' }, () => officeBackdrop(layers, 'Vector office'))
  const ui = await $.ui.mount({ plugin: 'pixel-office-codex', surface, component: 'Backdrop', props: { scene: 'vector-test', plugin: 'pixel-office-codex', glass: false } })
  expect((await ui.findAll({ type: 'Svg' })).length).toBe(1)
  await ui.unmount()
})
