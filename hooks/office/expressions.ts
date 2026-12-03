import type { RestMotion } from './cast-config'

export type EventWindow = readonly [number, number]
// One event vocabulary for vector faces, optional PNG cells and emotes.
// Rest offsets are fractions of the activity; snack/stand offsets are milliseconds.
export const EVENT_MOMENTS = {
  snackFinish: [0, 1200], stand: [80, 1100],
  selfie: [.24, .73], bounce: [13 / 52, 25 / 52],
  snack: [.75], sip: [.80], share: [.30, .78], chat: [.22, .72],
  sing: [.25], doze: [.58],
} as const

export const restEvents = (motion: RestMotion, start: number, active: number): EventWindow[] => {
  const moments = EVENT_MOMENTS[motion as keyof typeof EVENT_MOMENTS]
  if (moments === undefined || motion === 'doze' || motion === 'sing') return []
  return moments.map(at => [start + active * at, start + active * at + 1100])
}
export const percent = (at: number, span: number): string => `${Number((at / span * 100).toFixed(5))}%`
export const opacityFrames = (name: string, span: number, windows: readonly EventWindow[], inverse = false): string =>
  `@keyframes ${name}{0%,100%{opacity:${inverse ? 1 : 0}}` + windows.map(([a, b]) =>
    `${percent(a, span)}{opacity:${inverse ? 0 : 1}}${percent(b, span)}{opacity:${inverse ? 1 : 0}}`).join('') + '}'

export const expressionFrames = (name: string, span: number, windows: readonly EventWindow[]): string =>
  opacityFrames(name + 'Happy', span, windows) + opacityFrames(name + 'Eyes', span, windows, true)
export const expressionStyle = (name: string, clock: string): string =>
  `--snack-happy:${name}Happy ${clock} steps(1,end);--snack-eyes:${name}Eyes ${clock} steps(1,end)`

export const EXPRESSION_CSS = '.expression-base{animation:var(--snack-eyes,none)}.expression-happy{opacity:0;animation:var(--snack-happy,none)}' +
  '@media(prefers-reduced-motion:reduce){.expression-base{animation:none!important;opacity:1!important}.expression-happy{animation:none!important;opacity:0!important}}'
