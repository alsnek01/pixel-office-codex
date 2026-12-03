import { hashOf } from './pixel'

// Local sprite coordinates (16 x 21). Four bites remove the tip, never scale
// the carrot. Geometry and keyframes are shared once in defs, even at tables.
const BITE_AT = [10, 28, 46, 64] as const
export const SNACK_CYCLE_MIN_MS = 65_000
export const SNACK_CYCLE_MAX_MS = 76_000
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
  '<g id="snackFood"><g class="snack"><g class="snack-grip"><g transform="translate(8 14.8) rotate(-32)">' +
  CARROT.map((_, i) => `<use href="#carrot${i}" class="snack-stage bite${i}"/>`).join('') +
  '<use href="#carrotLeaves"/></g><use href="#snackPaws"/></g><g class="crumbs"><path d="M7.8 15.1l.55.1-.2.5-.45-.1Z" fill="#ffb65b"/></g><g class="crumbs crumb-right"><path d="M9 15.3l.4.1-.1.4-.4-.1Z" fill="#f99b3d"/></g></g></g>' +
  '<g id="snackFront" transform="scale(.1)"><g style="transform:var(--bunny-size,none)"><g transform="scale(10)"><use href="#snackFood"/></g></g></g>' +
  '<g id="snackSide" transform="translate(5.2 -.2)"><use href="#snackFront"/></g>' +
  '<g id="snackHappyFront" class="snack-happy" fill="none" stroke="var(--face)" stroke-width="2.4" stroke-linecap="round"><path d="M47 124q6-8 12 0m42 0q6-8 12 0"/><use href="#snackSparkle"/></g>' +
  '<g id="snackHappySide" class="snack-happy" fill="none" stroke="var(--face)" stroke-width="2.4" stroke-linecap="round"><path d="M119 124q6-8 12 0"/><use href="#snackSparkle"/></g>' +
  '<g id="snackSparkle" fill="#ffe4a0" stroke="none"><path d="M157 80l3 8L168 91l-8 3L157 102l-3-8L146 91l8-3Z"/><circle cx="141" cy="76" r="2.5"/></g>'

// Four bites over 42–49 seconds, then a long empty-handed pause.
// Chewing occupies most of each gap; the full CSS cycle survives scene redraws.
const pct = (n: number): string => `${Number(n.toFixed(2))}%`
const selectors = (offsets: readonly number[]): string => BITE_AT.flatMap(at => offsets.map(off => pct(at + off))).join(',')
const chewFrames = (name: string, peak: string): string => `@keyframes ${name}{0%,${selectors([1, 3, 5, 7, 9, 11, 13])},100%{transform:none}${selectors([2, 4, 6, 8, 10, 12])}{transform:${peak}}}`
const windowFrames = (name: string, start: number, end: number): string => `@keyframes ${name}{0%{opacity:${start === 0 ? 1 : 0}}${start === 0 ? '' : `${pct(start)}{opacity:1}`}${pct(end)},100%{opacity:0}}`

export const SNACK_CSS = [
  '@keyframes snackTime{0%,66%,100%{opacity:0;transform:translateY(1px)}2%,65%{opacity:1;transform:translateY(0)}}',
  '@keyframes snackAway{0%,66%,100%{opacity:1}2%,65%{opacity:0}}',
  '@keyframes snackLift{0%,6%,18%,24%,36%,42%,54%,60%,66%,100%{transform:none}10%,13%{transform:translate(-.3px,-.4px)}28%,31%{transform:translate(-.8px,-.9px)}46%,49%{transform:translate(-1.5px,-2px)}64%,65%{transform:translate(-2.2px,-3.1px)}}',
  `@keyframes snackHead{0%,${selectors([-1, 2.5])},100%{transform:none}${selectors([0, 1.8])}{transform:translate(2px,4px) rotate(2deg)}}`,
  chewFrames('snackChew', 'scale(1.16,1.3)'),
  chewFrames('snackMouth', 'translateY(1.4px) scale(.8,1.8)'),
  `@keyframes snackCrumb{0%,${selectors([-.01, 2])},100%{opacity:0;transform:translate(0,0)}${selectors([0])}{opacity:1;transform:translate(0,0)}${selectors([1.95])}{opacity:0;transform:translate(var(--crumb-x,-1.7px),2.5px) rotate(35deg)}}`,
  windowFrames('snackHappy', 78, 81),
  '@keyframes snackEyes{0%,81%,100%{opacity:1}78%{opacity:0}}',
  ...CARROT.map((_, i) => windowFrames(`snackBite${i}`, i === 0 ? 0 : BITE_AT[i - 1] ?? 0, BITE_AT[i] ?? 64)),
  '.resting,.snack,.snack-away{--snack-clock:var(--snack-span) var(--snack-delay) infinite}',
  '.resting{--snack-head:snackHead var(--snack-clock);--chew:snackChew var(--snack-clock);--snack-mouth:snackMouth var(--snack-clock);--snack-eyes:snackEyes var(--snack-clock) steps(1,end);--snack-paws:snackAway var(--snack-clock);--snack-happy:snackHappy var(--snack-clock) steps(1,end)}',
  '.snack{opacity:0;animation:snackTime var(--snack-clock)}.snack-grip{animation:snackLift var(--snack-clock)}.snack-away{animation:snackAway var(--snack-clock)}',
  '.snack-stage{opacity:0;animation:var(--bite) var(--snack-clock) steps(1,end)}' + CARROT.map((_, i) => `.bite${i}{--bite:snackBite${i}}`).join(''),
  '.crumbs{opacity:0;animation:snackCrumb var(--snack-clock)}.crumb-right{--crumb-x:1.7px}.snack-happy{opacity:0;animation:var(--snack-happy,none)}',
  '@media(prefers-reduced-motion:reduce){.snack,.crumbs{animation:none;opacity:0}.snack-away{animation:none;opacity:1}.resting{--snack-head:none;--chew:none;--snack-mouth:none;--snack-eyes:none;--snack-paws:none;--snack-happy:none!important}}',
].join('')

/** Stable independent phase through redraws. The scene applies it to resting poses only. */
export const snackStyle = (id: string, now: number): string => {
  const seed = hashOf(id), span = SNACK_CYCLE_MIN_MS + seed % (SNACK_CYCLE_MAX_MS - SNACK_CYCLE_MIN_MS + 1), delay = -((now + seed % span) % span)
  return `--snack-span:${span}ms;--snack-delay:${delay}ms`
}
