export * from './snack-program'
import { snackStyle, snackPersonality, snackEmotes } from './snack-program'
import { emotes } from './game-feel'
import type { RestGesture, RestPose } from './rest-motion'

export const snackGesture = (id: string, now: number, pose: RestPose = 'kF'): RestGesture => {
  const kind = snackPersonality(id)
  const wrap = (body: string): string => `<g class="resting sn-${kind}" style="${snackStyle(id, now, kind)}"><g class="snack-body">${body}</g></g>`
  return {
    hasEvents: true,
    draw: sprite => wrap(sprite + emotes(snackEmotes(kind), pose === 'kS')),
    props: side => wrap(`<use href="#snack${side ? 'Side' : 'Front'}"/>`),
  }
}

// Shared local snack artwork (16 x 21 room units).
const CARROT = [
  'M0 0Q-.5.2-1.3 2.4Q-2.1 4.5-1.5 5.2Q0 6 1.5 5.2Q2.1 4.5 1.3 2.4Q.5.2 0 0Z',
  'M-.9 1.5l.5.3.5-.4.4.5.5-.2Q2.1 4.5 1.5 5.2Q0 6-1.5 5.2Q-2.1 4.5-.9 1.5Z',
  'M-1.5 2.9l.6.4.5-.5.5.4.5-.4.8.5Q2.1 4.5 1.5 5.2Q0 6-1.5 5.2Q-2 4.5-1.5 2.9Z',
  'M-1.7 3.8l.6.3.6-.5.5.5.5-.4.5.3.3-.2Q2 5 1.5 5.2Q0 6-1.5 5.2Q-2 5-1.7 3.8Z',
] as const

const carrotStages = CARROT.map((d, i) => `<g id="carrot${i}"><path d="${d}" fill="url(#carrotShade)" stroke="#bc622d" stroke-width=".18"/>` +
  `<path d="${['M-.8 2.2l.8.1m.1 1.1.9.1m-2.2 1.1 1 .1', 'M.1 3.4l.9.1m-2.2 1.1 1 .1', 'M-1.2 4.6l1 .1', 'M-.8 5l.7.1'][i]}" fill="none" stroke="#cb712e" stroke-width=".23" stroke-linecap="round"/></g>`).join('')

export const SNACK_DEFS = '<linearGradient id="carrotShade" x1="0" x2="1" y1="0" y2="0"><stop stop-color="#ffc36b"/><stop offset=".48" stop-color="#f8993d"/><stop offset="1" stop-color="#dc6d29"/></linearGradient>' + carrotStages +
  '<g id="carrotLeaves" stroke="#4d813e" stroke-width=".17" stroke-linejoin="round"><path d="M0 5.4Q-2.8 4.9-2.6 6.3Q-1.6 7.2 0 5.7" fill="#82bd58"/><path d="M0 5.5Q-1 8 .1 8Q1.2 7.8.2 5.5" fill="#9bce64"/><path d="M.1 5.5Q2.3 5.4 2.5 6.7Q1.2 7.5.1 5.5" fill="#68a74b"/><path d="M-.1 5.6l-1.5.5m1.7-.3v1.3m.2-1.4 1.2.7" fill="none" stroke="#c2df83"/></g>' +
  '<g id="snackPaws" fill="var(--s)" stroke="var(--ink)" stroke-width=".19"><ellipse cx="9.5" cy="19.4" rx=".8" ry=".62" transform="rotate(-25 9.5 19.4)"/><ellipse cx="11.7" cy="18.3" rx=".8" ry=".62" transform="rotate(-30 11.7 18.3)"/><path d="M9.1 19.5l.3.2m1.9-1.3.3.2" fill="none" stroke="var(--h)"/></g>' +
  '<g id="carrotSmall1"><path d="M-.6 .8l.4.25.4-.2.5.2Q2.1 4.5 1.5 5.2Q0 6-1.5 5.2Q-2 4.5-.6 .8" fill="url(#carrotShade)" stroke="#bc622d" stroke-width=".18"/></g>' +
  '<g id="carrotSmall3"><path d="M-1.3 2.2l.5.3.5-.3.5.3.6-.2Q2.1 4.5 1.5 5.2Q0 6-1.5 5.2Q-2 4.5-1.3 2.2" fill="url(#carrotShade)" stroke="#bc622d" stroke-width=".18"/></g>' +
  '<g id="dietCookie"><circle cx="10" cy="16" r="2" fill="#d7a56c" stroke="#976f4c" stroke-width=".2"/><path d="M9 15h.3m1 1h.3m-1 1h.3" stroke="#82593d" stroke-width=".4"/></g>' +
  '<g id="dietCookieBitten"><path d="M9.3 14.2Q8 14.7 8 16a2 2 0 1 0 4 0q-.7.1-.7-.5-.7.2-.7-.4-.6.1-.5-.6Z" fill="#d7a56c" stroke="#976f4c" stroke-width=".2"/></g>' +
  '<g id="snackFood"><g class="snack"><g class="snack-grip"><g class="snack-object"><g class="carrot-only" transform="translate(8 14.8) rotate(-32)">' +
  ['carrot0', 'carrotSmall1', 'carrot1', 'carrotSmall3', 'carrot2', 'carrot3'].map((id, i) => '<g class="snack-stage bite' + i + '"><use href="#' + id + '"/><use href="#carrotLeaves"/></g>').join('') +
  '</g><g class="cookie-only" transform="translate(0 1.8)"><g class="snack-stage bite0"><use href="#dietCookie"/></g><g class="snack-stage bite1"><use href="#dietCookieBitten"/></g></g></g><use href="#snackPaws"/></g><g class="crumbs"><path d="M7.8 15.1l.55.1-.2.5-.45-.1Z" fill="#ffb65b"/></g><g class="crumbs crumb-right"><path d="M9 15.3l.4.1-.1.4-.4-.1Z" fill="#f99b3d"/></g></g></g>' +
  '<g id="snackFront" transform="scale(.1)"><g style="transform:var(--bunny-size,none)"><g transform="scale(10)"><use href="#snackFood"/></g></g></g>' +
  '<g id="snackSide" transform="translate(5.2 -.2)"><use href="#snackFront"/></g>' +
  '<g id="snackHappyFront" class="snack-happy" fill="none" stroke="var(--face)" stroke-width="2.4" stroke-linecap="round"><path d="M47 124q6-8 12 0m42 0q6-8 12 0"/><use href="#snackSparkle"/></g>' +
  '<g id="snackHappySide" class="snack-happy" fill="none" stroke="var(--face)" stroke-width="2.4" stroke-linecap="round"><path d="M119 124q6-8 12 0"/><use href="#snackSparkle"/></g>' +
  '<g id="snackSparkle" fill="#ffe4a0" stroke="none"><path d="M157 80l3 8L168 91l-8 3L157 102l-3-8L146 91l8-3Z"/><circle cx="141" cy="76" r="2.5"/></g>'
