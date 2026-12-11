import { hashOf } from './pixel'
import { EVENT_MOMENTS, expressionFrames, expressionStyle, opacityFrames, percent } from './expressions'
import type { EventWindow } from './expressions'
import { emoteFrames, emoteStyle } from './game-feel'
import type { EmoteEvent } from './game-feel'

// One om-nom beat: a big chew then a small one (about 1.6 beats per second).
export const CHEW_PULSE_MS = 620
export const HEAD_DIP_MS = 650
export const CRUMB_MS = 390
export const SNACK_CYCLE_MIN_MS = 50_000
export const SNACK_CYCLE_MAX_MS = 76_000
export const SNACK_PERSONALITIES = ['lively', 'calm', 'shy', 'clumsy', 'glutton', 'dieting'] as const
export type SnackPersonality = typeof SNACK_PERSONALITIES[number]
export const DEFAULT_SNACK_PERSONALITY: SnackPersonality = 'calm'
type SnackPlan = { span: number; bites: readonly number[]; start: number; finish: number; second?: number }
export const SNACK_PLANS: Readonly<Record<SnackPersonality, SnackPlan>> = {
  lively: { span: 64_000, start: 2000, bites: [5000, 10_000], finish: 11_300 },
  calm: { span: 76_000, start: 2000, bites: [6000, 13_000, 20_000, 27_000, 34_000, 41_000], finish: 42_300 },
  shy: { span: 72_000, start: 2000, bites: [7000, 14_000, 21_000, 28_000, 35_000, 42_000], finish: 43_300 },
  clumsy: { span: 72_000, start: 2000, bites: [6000, 17_000, 28_000, 39_000], finish: 40_300 },
  glutton: { span: 50_000, start: 1500, bites: [5000, 11_000, 17_000, 24_000, 30_000, 36_000], second: 20_000, finish: 37_300 },
  dieting: { span: 76_000, start: 2500, bites: [33_000], finish: 35_000 },
}
/** Everything random about one sit, rolled once from the walker and its arrival
 *  time: stable across redraws, new each time the bunny sits down again. */
export type SnackProgram = { kind: SnackPersonality; tempo: number; settle: number; foods: number; arrivedAt: number; seed: number }
export const SNACK_TEMPO_MIN = .85
export const SNACK_TEMPO_MAX = 1.3
export const SNACK_SETTLE_MIN_MS = 1500
export const SNACK_SETTLE_MAX_MS = 5000
/** Foods over four snack cycles, one bit per cycle (0 carrot, 1 cake). */
export const SNACK_FOOD_CYCLES = 4
// Vector characters have no emotes, so the dieting hesitation (cookie held, question marks) reads as idle.
const VECTOR_PERSONALITIES = SNACK_PERSONALITIES.filter(kind => kind !== 'dieting')
export const snackProgram = (id: string, arrivedAt: number, vector = false): SnackProgram => {
  const roll = (salt: string): number => hashOf(`${id}@${arrivedAt}#${salt}`)
  const kinds: readonly SnackPersonality[] = vector ? VECTOR_PERSONALITIES : SNACK_PERSONALITIES
  return {
    kind: kinds[roll('kind') % kinds.length]!,
    tempo: SNACK_TEMPO_MIN + (roll('tempo') % 1001) / 1000 * (SNACK_TEMPO_MAX - SNACK_TEMPO_MIN),
    settle: SNACK_SETTLE_MIN_MS + roll('settle') % (SNACK_SETTLE_MAX_MS - SNACK_SETTLE_MIN_MS + 1),
    foods: roll('food') % (1 << SNACK_FOOD_CYCLES),
    arrivedAt,
    seed: roll('seed'),
  }
}
/** Continuous chewing from each bite until the next one; a short pause only for
 *  the bite itself (mouth busy) and a swallow after the last bite of a food. */
export const CHEW_AFTER_BITE_MS = 320
export const CHEW_BEFORE_BITE_MS = 220
export const SWALLOW_AFTER_MS = 3200
export const chewWindows = (kind: SnackPersonality): EventWindow[] => {
  const { bites, second } = SNACK_PLANS[kind]
  return bites.map((bite, i) => {
    const next = bites[i + 1]
    const last = next === undefined || (second !== undefined && bite < second && next >= second)
    return [bite + CHEW_AFTER_BITE_MS, last ? bite + SWALLOW_AFTER_MS : next - CHEW_BEFORE_BITE_MS] as const
  })
}
export const snackHappyWindows = (kind: SnackPersonality): EventWindow[] => {
  const { bites, second } = SNACK_PLANS[kind]
  return (second === undefined ? [bites[bites.length - 1]!] : [17_000, 36_000]).map(at => [at + 600, at + 600 + EVENT_MOMENTS.snackFinish[1]])
}
export const snackEmotes = (kind: SnackPersonality): EmoteEvent[] => [
  ...snackHappyWindows(kind).map(([at]) => ({ kind: 'heart' as const, at })),
  ...(kind === 'clumsy' ? [{ kind: 'sweat' as const, at: 22_200 }] : []),
  ...(kind === 'dieting' ? [{ kind: 'question' as const, at: 8000 }, { kind: 'question' as const, at: 21_000 }] : []),
]
/** Exactly one food silhouette, including the sequential second carrot. */
export const snackStages = (kind: SnackPersonality): EventWindow[][] => {
  const { start, finish, bites, second } = SNACK_PLANS[kind]
  const stages: EventWindow[][] = Array.from({ length: 6 }, () => [])
  if (kind === 'dieting') { stages[0]!.push([start, bites[0]!]); stages[1]!.push([bites[0]!, finish]) }
  else {
    const groups = second === undefined ? [{ start, bites }] : [{ start, bites: bites.slice(0, 3) }, { start: second, bites: bites.slice(3) }]
    for (const group of groups) group.bites.forEach((bite, i) => stages[Math.floor(i * 6 / group.bites.length)]!.push([i ? group.bites[i - 1]! : group.start, bite]))
  }
  return stages
}
/** Compile only the personalities used in this scene; geometry and fast loops remain shared. */
const snackCssCache = new Map<SnackPersonality, string>()
export const snackCss = (kind: SnackPersonality): string => {
  const cached = snackCssCache.get(kind)
  if (cached !== undefined) return cached
  const { span, start, finish, bites, second } = SNACK_PLANS[kind], name = 'sn' + kind
  const p = (at: number): string => percent(at, span)
  const active: EventWindow[] = second === undefined ? [[start, finish]] : [[start, 18_300], [second, finish]]
  let css = opacityFrames(name + 'Time', span, active) + opacityFrames(name + 'Away', span, active, true) +
    opacityFrames(name + 'Chewing', span, chewWindows(kind)) + opacityFrames(name + 'Still', span, chewWindows(kind), true) + expressionFrames(name, span, snackHappyWindows(kind))
  const stages = snackStages(kind)
  // Every stage follows the same clock. Each silhouette enables just its own
  // opacity variable, instead of carrying six copies of the timeline.
  const stageStops = new Map<number, number>([[0, -1], [span, -1]])
  stages.forEach((windows, i) => windows.forEach(([start, end]) => { stageStops.set(start, i); if (!stageStops.has(end)) stageStops.set(end, -1) }))
  css += `@keyframes ${name}Bites{` + [...stageStops].sort(([a], [b]) => a - b)
    .map(([at, stage]) => `${p(at)}{opacity:${stage < 0 ? '0' : `var(--sn${stage},0)`}}`).join('') + '}'
  css += `@keyframes ${name}Head{0%,100%{transform:none}` + bites.map(at => `${p(at - 190)}{transform:none}${p(at)},${p(at + 340)}{transform:var(--snack-dip,translate(2px,4px) rotate(2deg))}${p(at + HEAD_DIP_MS - 190)}{transform:none}`).join('') + '}'
  css += `@keyframes ${name}Crumb{0%,100%{opacity:0;transform:none}` + bites.map(at => `${p(at - 1)}{opacity:0;transform:none}${p(at)}{opacity:.9;transform:none}${p(at + CRUMB_MS)}{opacity:0;transform:translate(var(--crumb-x,-1.7px),2.5px) rotate(35deg)}`).join('') + '}'
  css += `@keyframes ${name}Lift{0%,100%{transform:none}` + bites.map((at, i) => {
    const lift = kind === 'shy' ? 'translate(-.7px,-2.5px)' : `translate(${-0.3 - (i % 3) * .55}px,${-.4 - (i % 3) * .8}px)`
    const hold = kind === 'shy' ? 'translate(0,-1.9px)' : 'none'
    return `${p(at - 650)}{transform:${hold}}${p(at - 120)},${p(at + 500)}{transform:${lift}}${p(at + 850)}{transform:${hold}}`
  }).join('') + (second === undefined ? '' : `${p(second - 1)}{transform:translateY(2px)}${p(second + 400)}{transform:none}`) + '}'
  css += `@keyframes ${name}Body{0%,100%{transform:none}`
  if (kind === 'lively') for (const at of [11_300, 11_850, 12_400]) css += `${p(at)}{transform:scale(1.025,.97)}${p(at + 170)}{transform:translateY(-.65px) scale(.99,1.02)}${p(at + 450)}{transform:none}`
  else if (kind === 'shy') css += `${p(start + 500)},${p(finish)}{transform:skewX(-3deg) scaleX(.96)}${p(finish + 600)}{transform:none}`
  else if (kind === 'clumsy') css += `${p(22_300)}{transform:none}${p(23_000)}{transform:translateY(.6px) rotate(3deg)}${p(24_200)}{transform:none}`
  css += '}'
  if (kind === 'clumsy') css += `@keyframes snackDrop{0%,${p(22_000)},${p(24_200)},100%{transform:none}${p(22_350)},${p(23_250)}{transform:translate(1px,5px) rotate(24deg)}}`
  if (kind === 'dieting') css += `@keyframes snackHesitate{0%,${p(11_000)},${p(25_000)},${p(32_350)},${p(33_850)},100%{transform:none}${p(6000)},${p(9000)},${p(20_000)},${p(23_000)},${p(32_880)},${p(33_500)}{transform:translate(-.5px,-3.2px)}${p(13_000)},${p(17_000)}{transform:translate(1px,1.4px)}}`
  const clock = 'var(--snack-clock)', stepped = clock + ' steps(1,end)'
  css += emoteFrames(name, span, snackEmotes(kind))
  css += `.sn-${kind}{--snack-clock:var(--snack-span,${span}ms) var(--snack-delay) infinite;--snack-time:${name}Time ${stepped};--snack-away:${name}Away ${stepped};--chew-gate:${name}Chewing ${stepped};--chew-rest:${name}Still ${stepped};--snack-head:${name}Head ${clock};--snack-lift:${name}Lift ${clock};--snack-crumb:${name}Crumb ${clock};--snack-body:${name}Body ${clock};--snack-paws:${name}Away ${stepped};${expressionStyle(name, clock)};${emoteStyle(name, clock, snackEmotes(kind))};` +
    `--snack-bites:${name}Bites ${stepped};` +
    (kind === 'calm' ? '--cheek-x:1.08;--cheek-y:1.18;--mouth-y:1.4;' : '') +
    (kind === 'dieting' ? '--cookie-display:inline;--carrot-display:none;--snack-lift:snackHesitate var(--snack-clock);' : '') +
    (kind === 'clumsy' ? '--snack-object:snackDrop var(--snack-clock);' : '') + '}'
  snackCssCache.set(kind, css)
  return css
}
export const SNACK_CSS = [
  // Two uneven pulses per beat with eased in-betweens read as soft "om-nom"
  // chewing; a single on/off pulse flickers.
  '@keyframes snackChew{0%,100%{transform:none;animation-timing-function:ease-out}24%{transform:scale(var(--cheek-x,1.16),var(--cheek-y,1.3));animation-timing-function:ease-in-out}46%{transform:scale(1.03,1.06)}68%{transform:scale(calc(var(--cheek-x,1.16) * .96),calc(var(--cheek-y,1.3) * .9));animation-timing-function:ease-in}}',
  '@keyframes snackMouth{0%,100%{transform:none;animation-timing-function:ease-out}24%{transform:translateY(1.4px) scale(.8,var(--mouth-y,1.8));animation-timing-function:ease-in-out}46%{transform:translateY(.3px) scale(.95,1.1)}68%{transform:translateY(1px) scale(.86,calc(var(--mouth-y,1.8) * .8));animation-timing-function:ease-in}}',
  `.resting{--chew:snackChew ${CHEW_PULSE_MS}ms var(--fast-delay) infinite;--snack-mouth:snackMouth ${CHEW_PULSE_MS}ms var(--fast-delay) infinite}`,
  '.chew-rest{animation:var(--chew-rest,none)}.chew-gate{opacity:0;animation:var(--chew-gate,none)}',
  '.snack{opacity:0;animation:var(--snack-time,none)}.snack-grip{animation:var(--snack-lift,none)}.snack-away{animation:var(--snack-away,none)}.snack-body{transform-origin:8px 21px;animation:var(--snack-body,none)}',
  '.snack-stage{opacity:0;animation:var(--snack-bites,none)}' + Array.from({ length: 6 }, (_, i) => `.bite${i}{--sn${i}:1}`).join(''),
  '.crumbs{opacity:0;animation:var(--snack-crumb,none)}.crumb-right{--crumb-x:1.7px}.snack-happy{opacity:0;animation:var(--snack-happy,none)}',
  `.food-carrot{animation:var(--food-carrot,none) calc(var(--snack-span) * ${SNACK_FOOD_CYCLES}) var(--food-delay) infinite steps(1,end)}.food-cake{opacity:0;animation:var(--food-cake,none) calc(var(--snack-span) * ${SNACK_FOOD_CYCLES}) var(--food-delay) infinite steps(1,end)}`,
  '.cookie-only{display:var(--cookie-display,none)}.carrot-only{display:var(--carrot-display,inline)}.snack-object{animation:var(--snack-object,none)}',
  '@media(prefers-reduced-motion:reduce){.snack,.crumbs,.chew-gate,.snack-happy{animation:none!important;opacity:0!important}.snack-away,.chew-rest,.food-carrot{animation:none!important;opacity:1!important}.food-cake{animation:none!important;opacity:0!important}.snack-body{animation:none!important}.resting{--snack-head:none;--chew:none;--snack-mouth:none;--snack-eyes:none;--snack-paws:none;--snack-happy:none!important}}',
].join('')
/** Keyframes for one food pattern; only patterns on screen are compiled. */
export const foodCss = (foods: number): string => {
  const frames = (cake: boolean): string => Array.from({ length: SNACK_FOOD_CYCLES }, (_, c) => {
    const on = ((foods >> c) & 1) === 1 === cake ? 1 : 0, from = c * 100 / SNACK_FOOD_CYCLES, to = (c + 1) * 100 / SNACK_FOOD_CYCLES - .01
    return `${from}%,${to.toFixed(2)}%{opacity:${on}}`
  }).join('')
  const last = (foods >> (SNACK_FOOD_CYCLES - 1)) & 1
  return `@keyframes fc${foods}{${frames(false)}100%{opacity:${1 - last}}}@keyframes fk${foods}{${frames(true)}100%{opacity:${last}}}`
}
/** The long cycle starts a few seconds after sitting down, never mid-snack. */
export const snackStyle = (program: SnackProgram, now: number): string => {
  const { kind, tempo, settle, arrivedAt, foods } = program, span = Math.round(SNACK_PLANS[kind].span * tempo)
  const elapsed = now - arrivedAt - settle, wrap = (value: number, m: number): number => ((value % m) + m) % m
  const delay = elapsed < 0 ? -elapsed : -wrap(elapsed, span)
  const foodDelay = elapsed < 0 ? -elapsed : -wrap(elapsed, span * SNACK_FOOD_CYCLES)
  return `--snack-span:${span}ms;--snack-delay:${delay}ms;--food-delay:${foodDelay}ms;--fast-delay:${-wrap(elapsed, CHEW_PULSE_MS)}ms;--food-carrot:fc${foods};--food-cake:fk${foods}`
}
