import type { OfficeWalker } from '../../types'
import type { RestMotion } from './cast-config'
import { POSE_MS } from './motion'
import { hashOf } from './pixel'

const SLOT_MS = 9_000
const FINISH = 52
export const DEFAULT_REST: readonly RestMotion[] = ['stretch', 'sip']
const use = (id: string, x = 0, y = 0): string => `<use href="#${id}" x="${x}" y="${y}"/>`
const path = (d: string, fill: string): string => `<path d="${d}" fill="${fill}"/>`
const line = (d: string, stroke: string, width = .55): string =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
const during = (kind: string, shape: string): string => `<g class="rest-${kind}">${shape}</g>`
const phone = use('phone', 10, 14)
const camera = '<rect x="8.5" y="13.5" width="6.2" height="4.1" rx=".6" fill="#424d51"/>' +
  '<rect x="9.5" y="12.7" width="1.8" height="1" rx=".25" fill="#8f9690"/>' +
  '<circle cx="11.7" cy="15.5" r="1.36" fill="#8ba59f"/><circle cx="11.7" cy="15.5" r=".8" fill="#304552"/>' +
  '<circle cx="11.4" cy="15.2" r=".28" fill="#e6ece5"/>'
const note = line('M15.5 8V4l2.9-.6V7m-2.9-1 2.9-.6', '#e6c2dc') +
  path('M15.5 7q-2-1-2 1t2 0m2.9-2q-2-1-2 1t2 0', '#e6c2dc')
const flash = (x: number, y: number): string => during('flash',
  `<g transform="translate(${x} ${y})">${path('M0-2.7 .6-.6 2.7 0 .6.6 0 2.7-.6.6-2.7 0-.6-.6Z','#fff1cd')}${path('M3-2.8l.3.8.8.3-.8.3-.3.8-.3-.8-.8-.3.8-.3Z','#ffcf92')}</g>`)
const alert = line('M14.8 7v2.4m0 1.35v.2', '#e7c883', .75)
const heart = path('M14 8q-1.7-2.5-3-1.1T14 11q4-2.8 2.5-4.1T14 8', '#ef9eb3')
const biscuit = path('M9.4 17.5q-.4-1.1 1-1.5l2.9-.6q1.25-.1 1.6 1.2l.2.75q.25 1.1-1.05 1.4l-3.15.55q-1.15.15-1.5-1Z', '#8b543f') +
  path('M9.7 17.3q-.18-.85.9-1.1l2.7-.55q1-.15 1.32.9l.2.65q.2.8-.8 1l-3 .55q-.9.1-1.1-.8Z', '#e5a66d') +
  line('M10.7 16.85h.4m1.7-.36h.3m-.9 1.27h.4m1-.44h.25', '#845137', .55)
const lastBite = path('M9.5 17q-.05-.7 .8-.9l1.8-.3q-.35.4 0 .75-.3.39.15.75-.1.42.4.6l-1.6.7q-1.2.2-1.4-.45Z', '#e2a36b') +
  line('M10.2 17.7h.45m.4-.6h.35', '#885840', .5)
const crumbs = during('crumbs', path('M12.1 11.3l.5.18-.16.52-.5-.18Zm2.4.35.5.1-.04.46-.5-.1Z', '#e5a66d'))
const spark = line('M16 9v3m-1.5-1.5h3m2-4v2m-1-1h2', '#dec391')
const steam = line('M11 13q-1-1 0-2t0-2m2 4q-1-1 0-2', '#c4c8b9')
const message = path('M12 5h7q.9 0 .9 1v3q0 1-.9 1h-4l-2 2v-2h-1q-1 0-1-1V6q0-1 1-1', '#c4c9ba') +
  line('M13 7.5h.1m2 0h.1m2 0h.1', '#56676a', .7)
const sleep = during('bubble', '<circle cx="13.4" cy="11.3" r="1.4" fill="#c3ddec" fill-opacity=".55"/>' + line('M12.8 10.7h.25', '#e7f6ff', .44)) +
  during('float', line('M14.8 7.6h2.7l-2.7 2.8h2.7m1.6-4.2H21l-1.9 2H21', '#bad6ef'))
const sweat = path('M15 8q-2.8 2.5-.8 3.1 2 .1 .8-3.1', '#8eb0bb')
const book = path('M4.1 15.9q1.9-.8 4.2.45 2.3-1.1 4.2-.45l.5 3.6q-2.4-.75-4.7.25-2.3-1-4.7-.25Z', '#92607d') +
  path('M4.45 15.4q2.05-.3 3.85.95 1.8-1.25 3.85-.95l.34 3.5q-2.42-.28-4.19.55-1.77-.83-4.19-.55Z', '#f7e6ca') +
  line('M5.1 16.45q1.15-.22 2.25.49m.95-.39v2.6m.95-2.2q1.1-.7 2.25-.49', '#b98789', .31) +
  during('page', path('M8.3 19.3v-2.95q1.1-1.65 2.95-1.35l.38 3.4q-1.8-.28-3.33.9Z', '#fff0d9'))

const props: Readonly<Record<RestMotion, string>> = {
  bounce: during('float', note),
  phone: during('lift', phone) + during('float', alert),
  selfie: during('selfie', use('phone', 11.8, 14)) + flash(13.8, 10.8) + during('float', heart),
  snack: during('bite', during('whole', biscuit) + during('bitten', lastBite)) + crumbs,
  makeup: during('lift', line('M11.9 15.8v3', '#b497ad', .8) +
    '<ellipse cx="11.9" cy="14.2" rx="1.95" ry="2.55" fill="#ac9ab4"/><ellipse cx="11.9" cy="14.1" rx="1.4" ry="1.95" fill="#b1c9c8"/>') + during('float', spark),
  stretch: '',
  sulk: line('M6.5 17.4l4.9 1.3m0-1.3-4.9 1.3', '#968986', .75) +
    during('float', path('M14 13q0-1.2 1-1 1-1.6 2 .1 1.2.2.65 1.4-.65.7-1.8.65-1.5 0-1.85-1.15', '#c2c0b3')),
  camera: during('camera', camera) + flash(11.7, 12),
  shy: during('float', sweat),
  sip: during('lift', use('mugS', 9, 15.6)) + during('float', steam),
  craft: during('tap', line('M8.5 15l3 2.8', '#b0b7b5', .7) +
    line('M7.6 14.1l1.2 1.2', '#ad895c', 1.25) + path('M11 18l3-.8.75 2.2-3 .8z', '#86a297')) + during('float', spark),
  peek: during('float', sweat + alert),
  read: during('lift', book),
  review: during('tap', '<g transform="translate(0 2)">' + camera + '</g>'),
  sing: during('lift', line('M12.2 16.2l-1 3.1', '#8e9998', .9) +
    '<ellipse cx="12.5" cy="15.5" rx="1.15" ry="1.35" fill="#b0b8aa"/>') + during('float', note),
  doze: sleep,
  chat: phone + during('float', message),
  share: during('reach', biscuit) + during('float', heart),
}

// Props are SVG definitions, so crowded frames share geometry; unused motions are trimmed.
export const REST_DEFS = Object.entries(props).map(([id, body]) =>
  body === '' ? '' : `<g id="rest-${id}">${body}</g>`).join('')
const CSS =
  '.custom-rest{transform-origin:8px 21px}.rest-slot,.rest-float,.rest-flash,.rest-crumbs,.rest-bitten,.rest-bubble,.rest-page{opacity:0}' +
  '@keyframes restFloat{13%,47%{opacity:0}19%,35%{opacity:1}47%{transform:translate(.65px,-2.4px)}}' +
  '@keyframes restFlash{21%,26%,100%{opacity:0}22%{opacity:.9}23.5%{opacity:.35}}' +
  '@keyframes restLift{4%,42%{transform:none}13%{transform:translateY(-1.6px)}32%{transform:translateY(-1.3px)}}' +
  '@keyframes restTap{12%,20%,28%,43%{transform:none}16%,24%,32%{transform:translateY(.55px)}}' +
  '@keyframes restReach{10%,45%{transform:none}22%,34%{transform:translate(2.6px,-1.25px)}}' +
  '@keyframes restCamera{6%,42%{transform:none}16%,27%{transform:translateY(-3.5px)}34%{transform:translateY(-2.4px)}}' +
  '@keyframes restSelfie{6%,43%{transform:none}16%,26%{transform:translate(2px,-4.4px) rotate(-8deg)}32%{transform:translate(1.6px,-3px)}}' +
  '@keyframes restBite{4%,44%{transform:none}16%,23%{transform:translate(-1.15px,-5.3px)}30%,34%{transform:translate(-1.1px,-4.7px)}}' +
  '@keyframes restWhole{21%{opacity:1}22%,100%{opacity:0}}@keyframes restBitten{21%,34%,100%{opacity:0}22%,31%{opacity:1}}' +
  '@keyframes restCrumbs{21%,32%,100%{opacity:0}22%{opacity:1}29%{transform:translate(1px,2px) rotate(5deg)}}' +
  '@keyframes restBubble{14%,42%,100%{opacity:0}22%{opacity:.7;transform:scale(.65)}37%{opacity:.8;transform:scale(1.25)}}' +
  '@keyframes restPage{21%,35%,100%{opacity:0}24%{opacity:1;transform:scaleX(1)}31%{opacity:.85;transform:scaleX(-1)}}' +
  '.rest-float{animation:restFloat var(--rest-detail)}.rest-flash{animation:restFlash var(--rest-detail)}' +
  '.rest-lift{animation:restLift var(--rest-detail)}.rest-tap{animation:restTap var(--rest-detail)}.rest-reach{animation:restReach var(--rest-detail)}' +
  '.rest-camera{animation:restCamera var(--rest-detail)}.rest-selfie{transform-origin:14px 13px;animation:restSelfie var(--rest-detail)}' +
  '.rest-bite{animation:restBite var(--rest-detail)}.rest-whole{animation:restWhole var(--rest-detail)}.rest-bitten{animation:restBitten var(--rest-detail)}.rest-crumbs{animation:restCrumbs var(--rest-detail)}' +
  '.rest-bubble{transform-origin:12px 12px;animation:restBubble var(--rest-detail)}.rest-page{transform-origin:8.3px 17px;animation:restPage var(--rest-detail)}' +
  '@media(prefers-reduced-motion:reduce){.custom-rest,.rest-slot,.rest-slot *{animation:none!important}.rest-slot{opacity:0!important}}'

type Stop = readonly [number, string]
const BODY: Readonly<Record<RestMotion, readonly Stop[]>> = {
  bounce: [[8, 'scale(1.04,.94)'], [13, 'translateY(-1.6px) rotate(-4deg)'], [19, 'scale(1.03,.95)'], [25, 'translateY(-1.15px) rotate(4deg)'], [33, 'scale(1.02,.97)'], [38, 'none']],
  phone: [[11, 'rotate(3deg)'], [18, 'rotate(4deg)'], [22, 'translateY(-1px) scaleY(1.08)'], [28, 'rotate(-3deg)'], [36, 'rotate(1deg)']],
  selfie: [[8, 'rotate(2deg)'], [17, 'translateY(-.45px) rotate(-4deg)'], [25, 'rotate(-4deg)'], [34, 'scale(1.025,.98)']],
  snack: [[12, 'rotate(2deg)'], [19, 'rotate(3deg) scaleY(.98)'], [23, 'scaleY(1.02)'], [26, 'scaleY(.975)'], [29, 'scaleY(1.01)'], [32, 'scaleY(.98)'], [42, 'rotate(-1deg)']],
  makeup: [[10, 'rotate(-3deg)'], [28, 'rotate(-2deg)']],
  stretch: [[15, 'scale(.97,1.10)'], [27, 'scale(.97,1.10)']],
  sulk: [[10, 'skewX(-3deg) scale(.97,.98)'], [29, 'skewX(-3deg) scale(.97,.98)']],
  camera: [[9, 'rotate(-1deg)'], [19, 'rotate(2deg)'], [22, 'translateY(.25px) rotate(1deg)'], [29, 'rotate(2deg)'], [41, 'none']],
  shy: [[12, 'translateY(.7px) scale(.94,.94)'], [31, 'translateY(.7px) scale(.94,.94)']],
  sip: [[11, 'rotate(2deg)'], [28, 'rotate(2deg)']],
  craft: [[10, 'rotate(1deg)'], [17, 'none'], [26, 'rotate(1deg)']],
  peek: [[12, 'rotate(-4deg)'], [23, 'translateY(-.6px) rotate(2deg)']],
  read: [[11, 'rotate(1deg)'], [28, 'rotate(1deg)']],
  review: [[10, 'rotate(3deg)'], [17, 'none'], [24, 'rotate(3deg)']],
  sing: [[10, 'scaleY(1.04)'], [17, 'none'], [24, 'scaleY(1.04)']],
  doze: [[10, 'rotate(2deg)'], [20, 'translateY(.5px) rotate(6deg)'], [33, 'translateY(.45px) rotate(5deg)'], [39, 'translateY(-.6px) scaleY(1.06)'], [46, 'rotate(1deg)']],
  chat: [[10, 'rotate(-2deg)'], [24, 'rotate(2deg)']],
  share: [[10, 'rotate(3deg)'], [28, 'rotate(3deg)']],
}

export type RestGesture = {
  draw: (sprite: string) => string
  props: (side: boolean) => string
}

/** Each distinct motion list has one schedule. CSS continues even between scene redraws. */
export const restFrame = () => {
  const programs = new Map<string, { name: string; css: string }>()
  return {
    gesture: (walker: OfficeWalker, now: number, list: readonly RestMotion[]): RestGesture | undefined => {
      if (list.length === 0) return undefined
      const key = list.join(',')
      let program = programs.get(key)
      const count = list.length
      if (program === undefined) {
        const name = 'restProgram' + programs.size
        let body = '', css = ''
        list.forEach((motion, i) => {
          const pct = (n: number): string => Number(((100 * i + n) / count).toFixed(3)) + '%'
          body += `${pct(0)}{transform:none}${BODY[motion].map(([n, transform]) => `${pct(n)}{transform:${transform}}`).join('')}${pct(FINISH)}{transform:none}`
          if (props[motion] !== '') {
            css += `@keyframes ${name}s${i}{0%,${pct(0)},${pct(FINISH)},100%{opacity:0}${pct(5)},${pct(42)}{opacity:1}}`
          }
        })
        css += `@keyframes ${name}{${body}100%{transform:none}}`
        program = { name, css }
        programs.set(key, program)
      }
      const elapsed = now - walker.arriveAt - POSE_MS - hashOf(walker.id) % 2200
      const duration = count * SLOT_MS
      // A later visit can open with another gesture even if the break is short.
      const first = hashOf(walker.id + ':rest') % count * SLOT_MS
      const phase = ((elapsed + first) % duration + duration) % duration
      const delay = elapsed < 0 && first === 0 ? -elapsed : -phase
      const clock = `${duration}ms ease-in-out ${delay}ms infinite both`
      const { name } = program
      return {
        draw: sprite => `<g class="custom-rest" style="animation:${name} ${clock}">${sprite}</g>`,
        props: side => `<g class="custom-rest" style="animation:${name} ${clock};--rest-detail:${SLOT_MS}ms ease-in-out ${delay}ms infinite both">` +
          list.map((motion, i) => props[motion] === '' ? '' :
            `<g class="rest-slot" style="animation:${name}s${i} ${clock}">${use('rest-' + motion, side ? 4 : 0)}</g>`).join('') + '</g>',
      }
    },
    css: (): string => programs.size === 0 ? '' : CSS + [...programs.values()].map(program => program.css).join(''),
  }
}
