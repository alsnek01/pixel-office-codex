import type { OfficeWalker } from '../../types'
import type { SheetPose } from './sheet-layout'
import { SHEET } from './sheet-layout'
import { hashOf } from './pixel'

// Fixed neck rows in the 72 x 96 cells, measured from the cell top. Seated
// heads sit lower than standing heads; back hair needs a slightly lower cut.
// Both clips reuse the same pose definition, with a two-sheet-pixel overlap.
export const NECK_ROW: Readonly<Partial<Record<SheetPose, number>>> = {
  fS: 60, bS: 64, sS: 60, kB: 64, kF: 64, kS: 64, rd: 60,
}
const neckOf = (pose: SheetPose): number => SHEET.top + (NECK_ROW[pose] ?? 60) / SHEET.scale
export const OVERRIDE_LIFE_DEFS = Object.keys(NECK_ROW).map(key => {
  const pose = key as SheetPose, neck = neckOf(pose), overlap = 1 / SHEET.scale
  return `<clipPath id="lifeHead${pose}"><rect x="-2" y="-3" width="20" height="${neck + 3 + overlap}"/></clipPath>` +
    `<clipPath id="lifeBody${pose}"><rect x="-2" y="${neck - overlap}" width="20" height="${25 - neck}"/></clipPath>`
}).join('')

export const OVERRIDE_LIFE_CSS = [
  // Whole-sprite translations only: rotating or scaling the drawing (or cutting
  // it at the neck) tears hair and faces apart on screen.
  '@keyframes overrideBreath{0%,100%{transform:none}50%{transform:translateY(-.14px)}}',
  '@keyframes overrideSway{0%,42%,78%,100%{transform:none}54%{transform:translateX(.18px)}65%{transform:translateX(-.14px)}}',
  '@keyframes overrideLook{0%,18%,60%,100%{transform:none}28%,36%{transform:translate(.22px,-.05px)}43%,49%{transform:translate(-.2px,-.05px)}}',
  '@keyframes overrideSide{0%,38%,75%,100%{transform:none}48%,60%{transform:translateX(.22px)}}',
  '.override-breath,.override-sway{transform-origin:8px 21px}.override-look,.override-nod{transform-origin:8px var(--neck,14px)}',
  '.override-look{animation:var(--social-head,var(--override-look))}.override-nod{animation:var(--override-nod,none)}',
  '@media(prefers-reduced-motion:reduce){.override-breath,.override-sway,.override-look,.override-nod,.override-work{animation:none!important;transform:none!important}}',
].join('')

/** Absolute, id-staggered phases survive remounts and empty activity lists. */
export const lifeEnvelope = (body: string, walker: OfficeWalker, now: number, side = false): string => {
  const seed = hashOf(walker.id), breath = 3300 + seed % 601, sway = 9000 + seed % 10001
  const phase = (span: number): number => -((now + seed % span) % span)
  return `<g class="override-breath" style="animation:overrideBreath ${breath}ms ease-in-out ${phase(breath)}ms infinite"><g class="override-sway" style="animation:${side ? 'overrideSide' : 'overrideSway'} ${sway}ms ease-in-out ${phase(sway)}ms infinite">${body}</g></g>`
}

/** Split a stationary use in sprite-local coordinates, without copying pixels. */
export const livingPose = (tag: string, pose: SheetPose, walker: OfficeWalker, now: number): string => {
  if (NECK_ROW[pose] === undefined) return tag
  const x = tag.match(/ x="([^"]+)"/)?.[1] ?? '0', y = tag.match(/ y="([^"]+)"/)?.[1] ?? '0'
  const seed = hashOf(walker.id), span = 8000 + seed % 12001, delay = -((now + seed % span) % span)
  // One untouched copy of the pose: the look/nod groups move the whole sprite.
  const local = tag.replace(/ [xy]="[^"]+"| class="(?:ty|br)"/g, '')
  const body = `<g class="override-look" style="--neck:21px;--life-look-delay:${delay}ms;--override-look:overrideLook ${span}ms ease-in-out var(--life-look-delay) infinite"><g class="override-nod">${local}</g></g>`
  return `<g transform="translate(${x} ${y})" data-life-pose="${pose}">${lifeEnvelope(body, walker, now, pose === 'kS')}</g>`
}
