import { expect, test } from 'claude-code/testing'
import type { OfficeScene, OfficeWalker } from '../../types'
import { retimeOfficeLayers } from './backdrop'
import type { CharacterSheet } from './characters'
import type { MovingWalker } from './motion'
import { renderOfficeLayers, vectorSceneFits } from './scene'
import { readVectorCharacter } from './vector-character'
import { syntheticVector } from './vector-fixture'

const sheet: CharacterSheet = { keys: ['custom'], roster: ['custom'], columns: [
  { status: 'custom', vector: readVectorCharacter(syntheticVector()), pose: () => '' },
] }
const walker: OfficeWalker = {
  id: 'main', kind: 'main', cast: 'plain', look: 0, title: '', appearance: 'custom',
  act: 'type', desk: 0, from: [160,130], route: ['d0'], departAt: 0, arriveAt: 5000,
}
const draw = (scene: OfficeScene, now: number, characters?: CharacterSheet, daySeconds = 43200): string =>
  renderOfficeLayers(scene, now, { characters, daySeconds })[0]!

// Read only static declarations, including the .z classes from inline-style packing.
// No keyframes, animation delay or fill-mode participate in these assertions.
const rule = (svg: string, cls: string): string =>
  [...svg.matchAll(new RegExp('\\.' + cls + '(?:,\\.[\\w-]+)*\\{([^{}]*)\\}', 'g'))].map(m => m[1]).join(';')
const opacity = (style: string): number => Number([...style.matchAll(/(?:^|;)opacity:([\d.]+)/g)].at(-1)?.[1] ?? 1)

// Multiply enclosing group opacities for each use in the painted scene (outside defs).
const uses = (svg: string, ids: RegExp): number[] => {
  const stack = [1], values: number[] = []
  const scene = svg.slice(svg.lastIndexOf('</defs>') + 7)
  for (const [tag] of scene.matchAll(/<\/?g\b[^>]*>|<use\b[^>]*>/g)) {
    if (tag.startsWith('</')) stack.pop()
    else if (tag.startsWith('<use')) {
      if (ids.test(tag.match(/href="#([^"]+)"/)?.[1] ?? '')) values.push(stack.at(-1)!)
    } else if (!tag.endsWith('/>')) {
      const classes = tag.match(/class="([^"]+)"/)?.[1]?.split(' ') ?? []
      const style = [...classes.map(cls => rule(svg, cls)), tag.match(/style="([^"]+)"/)?.[1]].join(';')
      stack.push(stack.at(-1)! * opacity(style))
    }
  }
  return values
}

for (const characters of [undefined, sheet]) {
  const kind = characters ? 'vector' : 'bunny'
  test('first paint follows every turn and shows only the current depth slice: ' + kind, () => {
    // At 10 px/s these four runs have lengths 48, 52, 48 and 100.
    const scene: OfficeScene = { walkers: [{ ...walker, act: 'search', route: ['m208','b208','b160','t160'], arriveAt: 24800 }] }
    for (const [now, dir, dx, dy] of [[2400,'r',24,48],[4800,'d',48,48],[7400,'d',48,74],[12400,'l',24,100],[19800,'u',0,50]] as const) {
      const svg = draw(scene, now, characters)
      expect(rule(svg, 'k0move').includes('transform:translate(' + dx + 'px,' + dy + 'px)')).toBe(true)
      expect(svg.includes('transform="translate(160 82)"')).toBe(true)
      const faces = [...svg.matchAll(/<g opacity="(\d)" style="animation:k0([lrud]) /g)]
      expect(faces.filter(m => m[1] === '1').map(m => m[2])).toEqual([dir])
      // Vector slices can reference several tracks, each gated by its own facing.
      const tracks = uses(svg, characters ? new RegExp('^k0track' + dir + '$') : /^k0track$/)
      expect(tracks.filter(v => v === 1).length).toBe(1)
      if (now === 2400) expect(uses(svg, /^k0track/).includes(0)).toBe(true)
      expect(uses(svg, /^(cs0)?bS$/)).toEqual([0])
    }
  })

  test('first paint crossfades the previous pose, track and desk sitter: ' + kind, () => {
    const moving: MovingWalker = { ...walker, previousPose: { spot: 'm160', act: 'idle' } }
    const scene = { walkers: [moving] }
    const start = draw(scene, 0, characters)
    expect(opacity(rule(start, 'k0in'))).toBe(0)
    expect(opacity(rule(start, 'k0old'))).toBe(1)
    const leaving = draw(scene, .25, characters)
    expect(opacity(rule(leaving, 'k0in'))).toBe(.25)
    expect(opacity(rule(leaving, 'k0old'))).toBe(.75)
    expect(uses(leaving, /^(cs0)?kB$/)).toEqual([0])
    const arrival = draw(scene, 5000.25, characters)
    expect(opacity(rule(arrival, 'k0out'))).toBe(.75)
    expect(uses(arrival, /^(cs0)?kB$/)).toEqual([.25])
    const seated = draw(scene, 5156, characters)
    expect(uses(seated, /^(cs0)?kB$/)).toEqual([1])
    expect(uses(seated, /^k0track/)).toEqual([])
    expect(seated.includes('transform:scale(1.025,0.965);animation:sitPlop')).toBe(true)
  })
}

test('first paint opens the door only within the entry and exit windows', () => {
  const exit: OfficeScene = { walkers: [{ ...walker, act: 'leave', route: ['din'] }] }
  for (const [at, expected] of [[3799,[0]],[3800,[1]],[5399,[1]],[5400,[]]] as const) {
    expect(uses(draw(exit, at), /^officeDoorOpen$/)).toEqual(expected)
  }
  const entry: OfficeScene = { walkers: [{ ...walker, from: [66,61], bornAt: 1000, departAt: 1000 }] }
  for (const [at, expected] of [[999,[0]],[1000,[1]],[2599,[1]],[2600,[]]] as const) {
    expect(uses(draw(entry, at, sheet), /^officeDoorOpen$/)).toEqual(expected)
  }
  const born = draw(entry, 1200, sheet)
  expect(Math.abs(opacity(rule(born, 'k0born')) - .68464) < .0001).toBe(true)
  const shifted = retimeOfficeLayers([born], 250)[0]!
  expect(rule(shifted, 'k0born').includes('ease-out -450ms')).toBe(true)
  expect(opacity(rule(shifted, 'k0born'))).toBe(opacity(rule(born, 'k0born')))
  expect(rule(shifted, 'k0move').split(';')[0]).toBe(rule(born, 'k0move').split(';')[0])
})

test('first paint samples daylight, twilight and the greenhouse sky at the local clock', () => {
  for (const [minute, night, day, dawn, dusk] of [
    [0,1,0,0,0], [300,1,0,0,0], [340,5/9,4/9,1,0], [345,.5,.5,.9,0], [390,0,1,0,0],
    [720,0,1,0,0], [1050,0,1,0,0], [1060,0,1,0,.85*2/3], [1065,.25,1,0,.85],
    [1070,.5,2/3,0,.85*2/3], [1080,1,0,0,0],
  ] as const) {
    const svg = draw({ walkers: [] }, 0, undefined, minute * 60)
    expect(rule(svg, 'night').match(/display:\w+/g)?.at(-1)).toBe('display:inline')
    for (const [cls, value] of Object.entries({ night, day, dawn, dusk })) {
      expect(Math.abs(opacity(rule(svg, cls)) - value) < .00001).toBe(true)
    }
    if (minute === 720) {
      expect(rule(svg, 'sky-sun').includes('translate(165px,9px)')).toBe(true)
      expect(opacity(rule(svg, 'sky-afternoon'))).toBe(0)
      expect(opacity(rule(svg, 'sunlight'))).toBe(1)
      expect(opacity(rule(svg, 'sky-stars'))).toBe(0)
    }
    if (minute === 0) {
      expect(rule(svg, 'sky-moon').includes('translate(150px,10px)')).toBe(true)
      expect(opacity(rule(svg, 'sky-stars'))).toBe(1)
      expect(opacity(rule(svg, 'star-a'))).toBe(.35)
      expect(opacity(rule(svg, 'sunlight'))).toBe(0)
    }
    if (minute === 1050) expect(opacity(rule(svg, 'sunlight'))).toBe(.3)
  }
})

test('first paint includes one-shot departure effects and the janitor fade', () => {
  const stand: MovingWalker = { ...walker, act: 'rest', previousPose: { spot: 'd1', act: 'type' } }
  const svg = draw({ walkers: [stand] }, 114)
  expect(svg.includes('opacity:0;animation:afterStand')).toBe(true)
  expect(svg.includes('transform:scale(1.02,0.96);animation:standDip')).toBe(true)
  const called = draw({ walkers: [{ ...walker, previousPose: { spot: 'd1', act: 'rest' } } as MovingWalker] }, 175)
  expect(called.includes('opacity:0.35;transform:translate(')).toBe(true)
  expect(called.includes('opacity:1;transform:scale(')).toBe(true)
  const cleaning: OfficeScene = {
    walkers: [{ ...walker, kind: 'janitor', from: [99,100], route: ['din'] }],
    janitor: { startedAt: 0, arriveAt: 5000, level: 10 },
  }
  expect(Math.abs(uses(draw(cleaning, 300), /^pile-pages$/)[0]! - .68464) < .0001).toBe(true)
})

test('full-detail planning accounts for the underlying styles and reserve', () => {
  const scene = { walkers: [walker] }, options = { characters: sheet, daySeconds: 43200 }
  const longest = Math.max(...[0,5000,5520].map(now => draw(scene, now, sheet).length))
  const room = 122000 - 2048 - longest
  expect(room > 0).toBe(true)
  expect(vectorSceneFits(scene, options, room)).toBe(true)
  expect(vectorSceneFits(scene, options, room + 1)).toBe(false)
})
