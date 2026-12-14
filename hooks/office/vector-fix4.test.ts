import { expect, test } from 'claude-code/testing'
import type { OfficeWalker, OfficeScene } from '../../types'
import type { CharacterSheet } from './characters'
import { readVectorCharacter, vectorDefinitions } from './vector-character'
import { syntheticVector } from './vector-fixture'
import { POSES } from './sheet-layout'
import { VECTOR_CSS, vectorSnackGesture } from './vector-motion'
import { CHEW_PULSE_MS, SNACK_PERSONALITIES, snackCss, snackProgram } from './snack-program'
import { snackGesture } from './snack'
import { departureFeel } from './game-feel'
import { socialFrame } from './social'
import { renderOfficeLayers } from './scene'
import { pointOf } from './layout'
import { vectorOcclusion } from './vector-occlusion'
import { VECTOR_OCCLUDERS } from './art'

const sheet: CharacterSheet = { keys: ['v'], roster: ['v'], columns: [{ status: 'custom', vector: readVectorCharacter(syntheticVector()), pose: () => '' }] }
const walker = (spot: string, act: OfficeWalker['act'] = 'idle', id = 'main'): OfficeWalker => ({ id, kind: id === 'main' ? 'main' : 'sub', cast: 'plain', title: '', look: 0, appearance: 'v', act, from: [...pointOf(spot)], route: [spot], departAt: 0, arriveAt: 0 })

test('vector chew keeps intact shared head behind complementary gates and two reduced-motion-safe pulses', () => {
  const vector = readVectorCharacter(syntheticVector().replaceAll('<g id="head">', '<g id="head"><path d="M100 150q20-30 40-10t40 10q-5 20-20 30t-30-15z" fill="#dec8ab"/>'))
  const defs = vectorDefinitions([{ id: 'cs0kF', pose: vector.poses[POSES.indexOf('kF')]! }])
  expect(defs.includes('vp-face-puff')).toBe(true)
  expect(defs.includes('chew-rest') && defs.includes('chew-gate') && defs.includes('vp-puff') && defs.includes('vp-mumble') && !defs.includes('vp-nod')).toBe(true)
  expect((defs.match(/r="65"/g) ?? []).length).toBe(1)
  expect(VECTOR_CSS.includes('vpFacePuff '+CHEW_PULSE_MS+'ms')).toBe(true)
  expect(VECTOR_CSS.includes('24%{transform:scale(1.035,.985)') && VECTOR_CSS.includes('68%{transform:scale(1.025,.99)') && !VECTOR_CSS.includes('vpNod')).toBe(true)
  expect(VECTOR_CSS.includes('.vp-face-puff,.vp-puff,.vp-mouth-scale,.vp-mumble,.vp-dip{animation:none!important;transform:none!important}')).toBe(true)
})

test('only kB omits supplied vector arms; other poses retain them', () => {
  let source = syntheticVector()
  for (const pose of ['kB', 'fS'] as const) {
    const open = '<g id="'+pose+'" transform="translate(0 '+POSES.indexOf(pose)*384+')">'
    source = source.replace(open, open+'<g id="arm-l"><circle cx="80" cy="230" r="8"/></g><g id="arm-r"><circle cx="208" cy="230" r="8"/></g>')
  }
  const v = readVectorCharacter(source)
  for (const pose of ['kB','fS','kF','kS'] as const) {
    const defs = vectorDefinitions([{ id: pose, pose: v.poses[POSES.indexOf(pose)]! }])
    expect(defs.includes('vp-arm-l')).toBe(pose !== 'kB')
    expect(defs.includes('vp-arm-r')).toBe(pose !== 'kB')
  }
})

test('vector snack and work-call carriers omit emotes while bunny carriers retain them', () => {
  const p = snackProgram('main',0)
  expect(vectorSnackGesture(p,20000,'kF',[8,12]).draw('<path/>').includes('class="emote"')).toBe(false)
  expect(snackGesture(p,20000,'kF').draw('<path/>').includes('class="emote"')).toBe(true)
  expect(departureFeel('<path/>',walker('rkA','bash'),0,false,true,false).includes('class="emote"')).toBe(false)
  expect(departureFeel('<path/>',walker('rkA','bash'),0,false,true).includes('class="emote"')).toBe(true)
})

test('social suppresses emotes per walker in a mixed pair', () => {
  const v=walker('ta'),b={...walker('tb','idle','b'),appearance:undefined}
  const social=socialFrame([v,b],30000,w=>w.appearance===undefined)
  expect(social.wrap(v,undefined)!.draw('<path/>').includes('class="emote"')).toBe(false)
  expect(social.wrap(b,undefined)!.draw('<path/>').includes('class="emote"')).toBe(true)
})

for (const [spot,act] of [['ta','idle'],['sa','rest'],['d0','think'],['d0','ask'],['rkA','bash']] as const) test('vector '+act+' emits no floating icon markup, including custom rest option',()=>{
  const scene: OfficeScene={walkers:[walker(spot,act)]}
  const svg=renderOfficeLayers(scene,30000,{characters:sheet,customRestMotions:true,castConfig:{motions:new Map([['v',['chat','doze','snack']]])}})[0]!
  expect(/class="emote"|href="#emote-|href="#bub"/.test(svg)).toBe(false)
})

test('server plant copy repaints behind its floor depth and releases in front',()=>{
  const masks=vectorOcclusion(), plant=VECTOR_OCCLUDERS.findIndex(o=>o.y===108)
  expect(masks.wrap('<g/>',82,undefined,[272,288]).includes('<use href="#vf'+plant+'"/>')).toBe(true)
  expect(masks.defs().includes('id="vf'+plant+'"')).toBe(true)
  const front=vectorOcclusion();front.wrap('<g/>',109,undefined,[272,288])
  expect(front.defs().includes('id="vf'+plant+'"')).toBe(false)
})

test('front occluders cover desks, chairs, all plants, cafe tables and sofa; own cafe seat keeps knee overlay',()=>{
  for(const depth of [109,159,123,173,88,108,154,97,112,105,135,131,146,158,188,160,190]) expect(VECTOR_OCCLUDERS.some(o=>o.y===depth)).toBe(true)
  const seated=vectorOcclusion();seated.wrap('<g/>',97,0,[313,339])
  const table=VECTOR_OCCLUDERS.findIndex(o=>'table' in o && (o.table as number | string)===0)
  expect(seated.defs().includes('href="#vf'+table+'"')).toBe(false)
})

test('vector walk repaints furniture without masks; bunny-only documents add no copies',()=>{
  const w={...walker('m270','bash'),from:[280,82] as [number,number],departAt:1000,arriveAt:6000}
  const v=renderOfficeLayers({walkers:[w]},1000,{characters:sheet})[0]!
  expect(v.includes('href="#vf')).toBe(true)
  expect(v.includes('<mask') || v.includes('mask=')).toBe(false)
  const b=renderOfficeLayers({walkers:[{...w,appearance:undefined}]},1000)[0]!
  expect(b.includes('href="#vf')).toBe(false)
})

test('sofa copies skip while anyone sits there or heads there',()=>{
  const sofa=VECTOR_OCCLUDERS.findIndex(o=>'table' in o && o.table==='sofa')
  const free=vectorOcclusion();free.wrap('<g/>',150,undefined,[315,345],160)
  expect(free.defs().includes('id="vf'+sofa+'"')).toBe(true)
  const busy=vectorOcclusion(new Set(['sofa']));busy.wrap('<g/>',150,undefined,[315,345],160)
  expect(busy.defs().includes('id="vf'+sofa+'"')).toBe(false)
})

test('no personality drops the snack to the floor',()=>{
  for(const kind of SNACK_PERSONALITIES)expect(snackCss(kind).includes('snackDrop')||snackCss(kind).includes('--snack-object')).toBe(false)
})

test('vector clumsy snack never slides the food away from fixed hands',()=>{
  expect(VECTOR_CSS.includes('.vp-rest .snack-object{animation:none!important}')).toBe(true)
})

test('vector sitters never roll the dieting personality; bunnies still can',()=>{
  const kinds=new Set<string>(),bunny=new Set<string>()
  for(let n=0;n<400;n++){kinds.add(snackProgram('v'+n,n*1237+11,true).kind);bunny.add(snackProgram('v'+n,n*1237+11).kind)}
  expect(kinds.has('dieting')).toBe(false)
  expect(kinds.size).toBe(5)
  expect(bunny.has('dieting')).toBe(true)
})
