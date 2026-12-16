import type { OfficeWalker } from '../../types'
import { hashOf } from './pixel'
import { expressionFrames, expressionStyle, EVENT_MOMENTS, percent } from './expressions'
import { sample } from './timing'

export type EmoteKind = 'heart' | 'note' | 'call' | 'question' | 'sleep' | 'sweat' | 'chat'
export type EmoteEvent = { kind: EmoteKind; at: number; duration?: number }
const icons: Record<EmoteKind, string> = {
  heart: '<path d="M-2.5-.5Q-5-3.4-5-1Q-5 1-2.5 2.5Q0 1 0-1Q0-3.4-2.5-.5" fill="#d697a9" transform="translate(2.5 0) scale(.7)"/>',
  note: '<path d="M.3 1.3v-3l2-.5v2.8M.3-1l2-.5" fill="none" stroke="#829a8d" stroke-width=".6"/><ellipse cx="-.4" cy="1.5" rx=".9" ry=".6" fill="#829a8d"/><ellipse cx="1.6" cy=".8" rx=".9" ry=".6" fill="#829a8d"/>',
  call: '<path d="M0-2v2.4m0 1.4v.2" stroke="#967e54" stroke-width=".8" stroke-linecap="round"/>',
  question: '<path d="M-1-1.1q0-1.7 1.3-1.2 1.7.7-.2 1.8V.6m0 1.2v.1" fill="none" stroke="#7c8890" stroke-width=".65" stroke-linecap="round"/>',
  sleep: '<path d="M-2.5-1.7h2l-2 2.8h2m1-1.4h1.7L.5 1.7h1.7" fill="none" stroke="#8b9fac" stroke-width=".5"/>',
  sweat: '<path d="M0-2.1Q-3 1.8 0 2 3 1.8 0-2.1" fill="#91b4c5"/>',
  chat: '<path d="M-2 0h.1M0 0h.1M2 0h.1" stroke="#83918a" stroke-width=".8" stroke-linecap="round"/>',
}
export const EMOTE_DEFS = '<g id="emoteShell"><path d="M-3.6-3.3h7.2q1 0 1 1v4q0 1-1 1H1L-.5 4v-1.3h-3.1q-1 0-1-1v-4q0-1 1-1" fill="#e5e5d5" fill-opacity=".93" stroke="#a5b0a3" stroke-width=".22"/></g>' +
  Object.entries(icons).map(([kind, icon]) => `<g id="emote-${kind}"><use href="#emoteShell"/><g style="transform:scaleX(var(--emote-flip,1))">${icon}</g></g>`).join('') +
  '<g id="workDust" fill="#b2b8ac"><ellipse cx="-2" cy="0" rx="1.4" ry=".55"/><ellipse cx="1" cy=".3" rx=".9" ry=".4"/></g>'

export const emoteFrames = (name: string, span: number, events: readonly EmoteEvent[]): string => {
  let css = ''
  for (const kind of new Set(events.map(event => event.kind))) {
    const p = (t: number): string => percent(t, span)
    css += `@keyframes ${name}${kind}{0%,100%{opacity:0;transform:scale(.7)}`
    for (const event of events.filter(e => e.kind === kind)) {
      const end = event.at + (event.duration ?? 1300)
      css += `${p(event.at)}{opacity:0;transform:scale(.7)}${p(event.at + 150)}{opacity:1;transform:scale(1.07)}${p(event.at + 260)},${p(end - 260)}{opacity:1;transform:scale(1)}${p(end)}{opacity:0;transform:scale(.96)}`
    }
    css += '}'
  }
  return css
}
export const emoteStyle = (name: string, clock: string, events: readonly EmoteEvent[]): string => [...new Set(events.map(e => e.kind))].map(kind => `--emo-${kind}:${name}${kind} ${clock}`).join(';')
export const emotes = (events: readonly EmoteEvent[], side = false): string => `<g transform="translate(${side ? 17 : 15} -2) scale(.7)">` + [...new Set(events.map(e => e.kind))].map(kind => `<g class="emote" style="animation:var(--emo-${kind},none)"><use href="#emote-${kind}"/></g>`).join('') + '</g>'

const sit = [[0,1,1],[30,1.025,.965],[65,.995,1.012],[100,1,1]] as const
const stand = [[0,1,1],[30,1.02,.96],[65,.99,1.025],[100,1,1]] as const
type ScaleStops = readonly (readonly [number, number, number])[]
const scaleFrames = (name: string, stops: ScaleStops): string =>
  `@keyframes ${name}{${stops.map(([p,x,y]) => `${p}%{transform:scale(${x},${y})}`).join('')}}`
const scaleAt = (stops: ScaleStops, fraction: number): string => {
  if (fraction <= 0 || fraction >= 1) return ''
  const [x, y] = sample(stops, fraction * 100, 'ease')
  return `transform:scale(${x},${y});`
}

export const FEEL_CSS = [
  '.emote{opacity:0;transform-origin:0 0}.social-slot{opacity:0}',
  scaleFrames('sitPlop', sit), scaleFrames('standDip', stand),
  '@keyframes walkBob{0%,100%{transform:none}50%{transform:translateY(-.18px)}}',
  '@keyframes dustPuff{0%{opacity:0;transform:none}15%{opacity:.35}100%{opacity:0;transform:translate(-1px,.2px) scale(1.4)}}',
  '@keyframes standPose{0%{opacity:1}100%{opacity:0}}@keyframes afterStand{0%{opacity:0}100%{opacity:1}}',
  expressionFrames('standEvent', 1400, [EVENT_MOMENTS.stand]),
  emoteFrames('workCall', 1400, [{ kind: 'call', at: 0, duration: 1300 }]),
  '@media(prefers-reduced-motion:reduce){.emote,.work-dust{animation:none!important;opacity:0!important}.feel-motion,.social-lean{animation:none!important}.feel-motion{transform:none!important}.social-slot{animation:none!important;opacity:0!important}.social-solo{animation:none!important;opacity:1!important}.standing-event{--snack-eyes:none!important;--snack-happy:none!important}}',
].join('')

/** Sprite-local settle; never transforms the furniture or physical route. */
export const settleSprite = (body: string, walker: OfficeWalker, now: number): string => {
  if (now >= walker.arriveAt + 520 || walker.departAt === walker.arriveAt) return body
  return `<g class="feel-motion" style="transform-origin:8px 21px;${scaleAt(sit, (now - walker.arriveAt) / 520)}animation:sitPlop 520ms ${walker.arriveAt - now}ms both">${body}</g>`
}

const callStyle = (elapsed: number): string => {
  if (elapsed <= 0 || elapsed >= 1300) return ''
  const [opacity, scale] = sample([[0,0,.7],[150,1,1.07],[260,1,1],[1040,1,1],[1300,0,.96]], elapsed, 'ease')
  return `opacity:${opacity};transform:scale(${scale});`
}

const dustStyle = (elapsed: number): string => {
  if (elapsed <= 0 || elapsed >= 500) return 'opacity:0;'
  const [opacity] = sample([[0,0],[75,.35],[500,0]], elapsed, 'ease')
  const [x,y,scale] = sample([[0,0,0,1],[500,-1,.2,1.4]], elapsed, 'ease')
  return `opacity:${opacity};transform:translate(${x}px,${y}px) scale(${scale});`
}

export const departureFeel = (body: string, walker: OfficeWalker, now: number, complete: boolean, called: boolean, showEmotes = true): string => {
  const seed = hashOf(walker.id), delay = walker.departAt - now
  if (complete) body = `<g style="opacity:0;animation:afterStand 380ms ${delay}ms steps(1,end) both">${body}</g><g style="animation:standPose 380ms ${delay}ms steps(1,end) both"><use href="#fS" x="-8" y="-21"/></g>`
  const start = `<g class="feel-motion" style="${scaleAt(stand, -delay / 380)}animation:standDip 380ms ${delay}ms both">${body}</g>`
  const bob = `<g class="feel-motion" style="animation:walkBob 440ms ${-((now + seed) % 440)}ms infinite">${start}</g>`
  const smile = -delay >= EVENT_MOMENTS.stand[0] && -delay < EVENT_MOMENTS.stand[1] ? '--stand-base:0;--stand-happy:1;' : ''
  const face = complete ? `${smile}--departure-delay:${delay}ms;` + expressionStyle('standEvent', '1400ms var(--departure-delay) both') : ''
  const bubble = called && showEmotes ? `<g transform="translate(7 -24) scale(.7)"><g class="emote" style="${callStyle(-delay)}animation:workCallcall 1400ms ${delay}ms both"><use href="#emote-call"/></g></g>` : ''
  const dust = called ? `<g class="work-dust" style="${dustStyle(-delay - 100)}animation:dustPuff 500ms ${delay + 100}ms both"><use href="#workDust"/></g>` : ''
  return `<g class="standing-event" style="${face}">${bob}${bubble}${dust}</g>`
}
