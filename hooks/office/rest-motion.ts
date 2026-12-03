import type { OfficeWalker } from '../../types'
import type { RestMotion } from './cast-config'
import { POSE_MS } from './motion'
import { hashOf } from './pixel'
import { expressionFrames, expressionStyle, restEvents } from './expressions'
import type { EventWindow } from './expressions'
import { emoteFrames, emoteStyle, emotes } from './game-feel'
import type { EmoteEvent } from './game-feel'
import { CHEW_PULSE_MS } from './snack-program'

export type RestPose = 'kF' | 'kS' | 'fS'
const BOTH: readonly RestPose[] = ['kF', 'kS']
const STANDING: readonly RestPose[] = [...BOTH, 'fS']
// Wide, two-handed gestures need a front-facing lap; mirroring cannot fix them.
export const REST_POSES: Readonly<Record<RestMotion, readonly RestPose[]>> = {
  bounce: BOTH, phone: STANDING, selfie: BOTH, snack: BOTH, makeup: BOTH,
  stretch: STANDING, sulk: ['kF'], camera: ['kF'], shy: BOTH, sip: STANDING,
  craft: ['kF'], peek: BOTH, read: ['kF'], review: ['kF'], sing: BOTH,
  doze: BOTH, chat: STANDING, share: BOTH,
}
export const REST_ACTIVITY_MS: Readonly<Record<RestMotion, number>> = {
  bounce: 30_000, phone: 42_000, selfie: 38_000, snack: 46_000, makeup: 40_000,
  stretch: 30_000, sulk: 36_000, camera: 42_000, shy: 32_000, sip: 44_000,
  craft: 46_000, peek: 30_000, read: 50_000, review: 44_000, sing: 40_000,
  doze: 52_000, chat: 46_000, share: 36_000,
}
export const REST_PAUSE_MS = 14_000
export const restTiming = (motion: RestMotion, id: string): { active: number; pause: number } => {
  const pace = .9 + hashOf(id) % 251 / 1000
  return { active: Math.round(REST_ACTIVITY_MS[motion] * pace), pause: Math.round(REST_PAUSE_MS * pace) }
}
export const motionsForPose = (list: readonly RestMotion[], pose: RestPose): RestMotion[] =>
  list.filter(motion => REST_POSES[motion].includes(pose))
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
const flash = (x: number, y: number): string => during('flash',
  `<g transform="translate(${x} ${y})">${path('M0-2.7 .6-.6 2.7 0 .6.6 0 2.7-.6.6-2.7 0-.6-.6Z','#fff1cd')}${path('M3-2.8l.3.8.8.3-.8.3-.3.8-.3-.8-.8-.3.8-.3Z','#ffcf92')}</g>`)
const alert = line('M14.8 7v2.4m0 1.35v.2', '#e7c883', .75)
const biscuit = path('M9.4 17.5q-.4-1.1 1-1.5l2.9-.6q1.25-.1 1.6 1.2l.2.75q.25 1.1-1.05 1.4l-3.15.55q-1.15.15-1.5-1Z', '#8b543f') +
  path('M9.7 17.3q-.18-.85.9-1.1l2.7-.55q1-.15 1.32.9l.2.65q.2.8-.8 1l-3 .55q-.9.1-1.1-.8Z', '#e5a66d') +
  line('M10.7 16.85h.4m1.7-.36h.3m-.9 1.27h.4m1-.44h.25', '#845137', .55)
const lastBite = path('M9.5 17q-.05-.7 .8-.9l1.8-.3q-.35.4 0 .75-.3.39.15.75-.1.42.4.6l-1.6.7q-1.2.2-1.4-.45Z', '#e2a36b') +
  line('M10.2 17.7h.45m.4-.6h.35', '#885840', .5)
const crumbs = during('crumbs', path('M12.1 11.3l.5.18-.16.52-.5-.18Zm2.4.35.5.1-.04.46-.5-.1Z', '#e5a66d'))
const spark = line('M16 9v3m-1.5-1.5h3m2-4v2m-1-1h2', '#dec391')
const steam = line('M11 13q-1-1 0-2t0-2m2 4q-1-1 0-2', '#c4c8b9')
const sweat = path('M15 8q-2.8 2.5-.8 3.1 2 .1 .8-3.1', '#8eb0bb')
const book = path('M4.1 15.9q1.9-.8 4.2.45 2.3-1.1 4.2-.45l.5 3.6q-2.4-.75-4.7.25-2.3-1-4.7-.25Z', '#92607d') +
  path('M4.45 15.4q2.05-.3 3.85.95 1.8-1.25 3.85-.95l.34 3.5q-2.42-.28-4.19.55-1.77-.83-4.19-.55Z', '#f7e6ca') +
  line('M5.1 16.45q1.15-.22 2.25.49m.95-.39v2.6m.95-2.2q1.1-.7 2.25-.49', '#b98789', .31) +
  during('page', path('M8.3 19.3v-2.95q1.1-1.65 2.95-1.35l.38 3.4q-1.8-.28-3.33.9Z', '#fff0d9'))

const props: Readonly<Record<RestMotion, string>> = {
  bounce: '',
  phone: during('lift', phone) + during('float', alert),
  selfie: during('selfie', use('phone', 11.8, 14)) + flash(13.8, 10.8),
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
    line('M7.6 14.1l1.2 1.2', '#ad895c', 1.25)) + during('float', spark),
  peek: during('float', sweat + alert),
  read: during('lift', book),
  review: during('tap', '<g transform="translate(0 2)">' + camera + '</g>'),
  sing: during('lift', line('M12.2 16.2l-1 3.1', '#8e9998', .9) +
    '<ellipse cx="12.5" cy="15.5" rx="1.15" ry="1.35" fill="#b0b8aa"/>'),
  doze: '',
  chat: phone,
  share: during('reach', biscuit),
}

// Props are SVG definitions, so crowded frames share geometry; unused motions are trimmed.
export const REST_DEFS = Object.entries(props).map(([id, body]) =>
  body === '' ? '' : `<g id="rest-${id}">${body}</g>`).join('')
// Each detail runs once within its activity in the full program, never a short sub-loop.
const DETAILS: Readonly<Record<string, string>> = {
  float: '0%,12%,46%,63%,96%,100%{opacity:0}20%,34%,73%,86%{opacity:1}44%,94%{transform:translate(.65px,-2.4px)}',
  flash: '0%,23%,26%,72%,75%,100%{opacity:0}24%,73%{opacity:.9}',
  lift: '0%,8%,38%,61%,91%,100%{transform:none}17%,27%,70%,80%{transform:translateY(-1.6px)}',
  tap: '0%,18%,30%,64%,76%,100%{transform:none}22%,69%{transform:translateY(.55px)}',
  reach: '0%,10%,47%,100%{transform:none}23%,36%,72%,86%{transform:translate(2.6px,-1.25px)}',
  camera: '0%,8%,42%,62%,93%,100%{transform:none}18%,29%,69%,80%{transform:translateY(-3.5px)}',
  selfie: '0%,8%,43%,61%,94%,100%{transform:none}18%,30%{transform:translate(2px,-4.4px) rotate(-8deg)}70%,81%{transform:translate(1.6px,-3px) rotate(4deg)}',
  bite: '0%,7%,27%,60%,84%,100%{transform:none}14%,20%{transform:translate(-1.15px,-5.3px)}67%,74%{transform:translate(-1.1px,-4.7px)}',
  whole: '0%,19.99%{opacity:1}20%,100%{opacity:0}',
  bitten: '0%,19.99%,75%,100%{opacity:0}20%,74.99%{opacity:1}',
  crumbs: '0%,20%,27%,74%,82%,100%{opacity:0}21%,75%{opacity:1}26%,81%{transform:translate(1px,2px) rotate(5deg)}',
  bubble: '0%,10%,93%,100%{opacity:0}28%{opacity:.7;transform:scale(.65)}56%,76%{opacity:.8;transform:scale(1.25)}',
  page: '0%,28%,35%,78%,85%,100%{opacity:0}29%,79%{opacity:1;transform:scaleX(1)}34%,84%{opacity:.85;transform:scaleX(-1)}',
}
const CSS = '.custom-rest{transform-origin:8px 21px}.rest-slot,.rest-float,.rest-flash,.rest-crumbs,.rest-bitten,.rest-bubble,.rest-page{opacity:0}' +
  '.rest-selfie{transform-origin:14px 13px}.rest-bubble{transform-origin:12px 12px}.rest-page{transform-origin:8.3px 17px}' +
  Object.keys(DETAILS).map(kind => '.rest-' + kind + '{animation:var(--rest-' + kind + ',none)}').join('') +
  '@media(prefers-reduced-motion:reduce){.custom-rest,.rest-slot,.rest-slot *{animation:none!important}.rest-slot{opacity:0!important}}'

type Stop = readonly [number, string]
// Override characters are PNG drawings: tilting or shearing them makes hair and
// faces look torn on screen, so body motion uses small shifts instead.
const unrotated = (transform: string): string => {
  const out = transform
    .replace(/rotate\((-?[\d.]+)deg\)/g, (_, deg: string) => `translateX(${Number((Number(deg) * .06).toFixed(3))}px)`)
    .replace(/skewX\([^)]*\)\s*/g, '').trim()
  return out === '' ? 'none' : out
}
const BODY: Readonly<Record<RestMotion, readonly Stop[]>> = {
  bounce: [[8, 'scale(1.04,.94)'], [13, 'translateY(-1.6px) rotate(-4deg)'], [19, 'scale(1.03,.95)'], [25, 'translateY(-1.15px) rotate(4deg)'], [33, 'scale(1.02,.97)'], [38, 'none']],
  phone: [[11, 'rotate(3deg)'], [18, 'rotate(4deg)'], [22, 'translateY(-1px) scaleY(1.08)'], [28, 'rotate(-3deg)'], [36, 'rotate(1deg)']],
  selfie: [[8, 'rotate(2deg)'], [17, 'translateY(-.45px) rotate(-4deg)'], [25, 'rotate(-4deg)'], [34, 'scale(1.025,.98)']],
  snack: Array.from({ length: 22 }, (_, i): Stop => [11 + i * 1.7, i % 2 === 0 ? 'scaleY(.985)' : 'scaleY(1.008)']),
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
  hasEvents?: boolean
}

/** Shared schedules, with a stable personal pace and an empty-handed gap after every activity. */
export const restFrame = () => {
  const programs = new Map<string, { name: string; css: string; span: number; events: EmoteEvent[]; happy: boolean }>()
  return {
    gesture: (walker: OfficeWalker, now: number, requested: readonly RestMotion[], pose: RestPose = 'kF'): RestGesture | undefined => {
      const list = motionsForPose(requested, pose)
      if (list.length === 0) return undefined
      const pace = restTiming(list[0]!, walker.id).active / REST_ACTIVITY_MS[list[0]!]
      const key = list.join(',')
      let program = programs.get(key)
      if (program === undefined) {
        const name = 'restProgram' + programs.size
        const span = list.reduce((sum, motion) => sum + REST_ACTIVITY_MS[motion] + REST_PAUSE_MS, 0)
        let body = '', nod = '', css = '', start = 0
        const happy: EventWindow[] = [], events: EmoteEvent[] = []
        list.forEach((motion, i) => {
          const active = REST_ACTIVITY_MS[motion]
          const windows = restEvents(motion, start, active)
          happy.push(...windows)
          if (motion === 'snack' || motion === 'sip' || motion === 'share') events.push(...windows.map(([at]) => ({ kind: 'heart' as const, at })))
          if (motion === 'chat') events.push(...windows.map(([at]) => ({ kind: 'chat' as const, at })))
          if (motion === 'sing') events.push({ kind: 'note', at: start + active * .25 })
          if (motion === 'doze') events.push({ kind: 'sleep', at: start + active * .58, duration: 1800 })
          const pct = (n: number): string => Number(((start + active * n / 100) / span * 100).toFixed(4)) + '%'
          body += pct(0) + '{transform:none}' + BODY[motion].map(([n, transform]) => pct(n / 52 * 100) + '{transform:' + unrotated(transform) + '}').join('') + pct(100) + '{transform:none}'
          nod += pct(0) + '{transform:none}'
          if (motion === 'sip') {
            for (const at of [17, 70]) nod += pct(at - 3) + '{transform:none}' + pct(at) + ',' + pct(at + 9) + '{transform:translateY(.12px)}' + pct(at + 13) + '{transform:none}'
          } else if (motion === 'snack') {
            // Four nominal 150 ms pulses, a pause, then four more. Share the
            // schedule; each character's duration keeps pulses within 135–173 ms.
            for (const bite of [20, 74]) {
              const t = active * bite / 100
              const at = (ms: number): string => pct((t + ms) / active * 100)
              nod += at(-190) + '{transform:none}'
              for (const group of [0, 850]) for (let pulse = 0; pulse < 4; pulse += 1) {
                const ms = group + pulse * CHEW_PULSE_MS
                nod += at(ms) + '{transform:translateY(.04px)}' + at(ms + CHEW_PULSE_MS / 2) + '{transform:translateY(.14px)}' + at(ms + CHEW_PULSE_MS) + '{transform:translateY(.04px)}'
              }
              nod += at(1600) + '{transform:none}'
            }
          }
          nod += pct(100) + '{transform:none}'
          if (props[motion] !== '') {
            const slot = name + 's' + i
            css += '@keyframes ' + slot + '{0%,' + pct(0) + ',' + pct(100) + ',100%{opacity:0}' + pct(3) + ',' + pct(96) + '{opacity:1}}'
            let variables = ''
            const details = new Set([...props[motion].matchAll(/class="rest-([a-z]+)"/g)].map(m => m[1] ?? ''))
            for (const kind of details) {
              const frames = DETAILS[kind]
              if (frames === undefined) continue
              const detail = slot + kind
              css += '@keyframes ' + detail + '{' + frames.replace(/([\d.]+)%/g, (_, n: string) => pct(Number(n))) + '}'
              variables += ';--rest-' + kind + ':' + detail + ' var(--rest-clock)'
            }
            css += '.' + slot + '{animation:' + slot + ' var(--rest-clock)' + variables + '}'
          }
          start += active + REST_PAUSE_MS
        })
        css += '@keyframes ' + name + '{' + body + '100%{transform:none}}'
        css += '@keyframes ' + name + 'Nod{' + nod + '100%{transform:none}}'
        css += expressionFrames(name, span, happy) + emoteFrames(name, span, events)
        program = { name, css, span, events, happy: happy.length > 0 }
        programs.set(key, program)
      }
      const duration = Math.round(program.span * pace)
      const elapsed = now - walker.arriveAt - POSE_MS - 3000 - hashOf(walker.id + walker.arriveAt) % 5001
      const delay = elapsed < 0 ? -elapsed : -(elapsed % duration)
      const clock = duration + 'ms ease-in-out var(--rest-delay) infinite both'
      const { name } = program
      const eventClock = duration + 'ms var(--rest-delay) infinite both'
      const eventStyle = expressionStyle(name, eventClock) + ';' + emoteStyle(name, eventClock, program.events)
      return {
        hasEvents: program.happy,
        draw: sprite => '<g class="custom-rest" style="--rest-delay:' + delay + 'ms;animation:' + name + ' ' + clock + ';--override-nod:' + name + 'Nod ' + clock + ';' + eventStyle + '">' + sprite + emotes(program.events, pose === 'kS') +
          (list.includes('snack') || list.includes('sip') ? '<g class="snack-happy" transform="scale(.1)"><use href="#snackSparkle"/></g>' : '') + '</g>',
        props: side => '<g class="custom-rest" style="--rest-delay:' + delay + 'ms;animation:' + name + ' ' + clock + ';--rest-clock:' + clock + ';--override-nod:' + name + 'Nod ' + clock + '">' +
          list.map((motion, i) => props[motion] === '' ? '' : '<g class="rest-slot ' + name + 's' + i + '" data-rest-motion="' + motion + '"><g class="override-nod">' + use('rest-' + motion, side ? 4 : 0) + '</g></g>').join('') + '</g>',
      }
    },
    css: (): string => programs.size === 0 ? '' : CSS + [...programs.values()].map(program => program.css).join(''),
  }
}
