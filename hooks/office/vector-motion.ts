import type { OfficeWalker } from '../../types'
import type { RestGesture, RestPose } from './rest-motion'
import type { SnackProgram } from './snack-program'
import { CHEW_PULSE_MS } from './snack-program'
import { SNACK_DEFS, snackGesture } from './snack'
import { hashOf } from './pixel'

// Varied chew: a (closed) 300 -> b (open) 150 -> a 300 -> plain mouth pause 150.
const CHEW_FRAME_CYCLE_MS = 900
const CHEW_CLOCK = `${CHEW_FRAME_CYCLE_MS}ms var(--vp-chew-delay,0ms) infinite steps(1,end)`
const pct = (ms: number): string => String(Number((ms / CHEW_FRAME_CYCLE_MS * 100).toFixed(3)))

// Same food, stages and crumbs; the supplied character already has hands.
export const VECTOR_SNACK_DEFS = SNACK_DEFS.slice(SNACK_DEFS.indexOf('<g id="snackFood"'), SNACK_DEFS.indexOf('<g id="snackFront"'))
  .replace('id="snackFood"', 'id="vpSnackFood"').replace('<use href="#snackPaws"/>', '')

// Keep both carriers and their paint order, but share identical food/crumb art.
// This path is vector-only: the built-in bunny document remains byte-identical.
const objectStart = SNACK_DEFS.indexOf('<g class="snack-object">')
const snackObject = SNACK_DEFS.slice(objectStart, SNACK_DEFS.indexOf('<use href="#snackPaws"/>', objectStart))
const snackCrumbs = VECTOR_SNACK_DEFS.slice(VECTOR_SNACK_DEFS.indexOf('<g class="food-carrot"><g class="crumbs">'), -8)
const shareFood = (defs: string): string => defs.replace(snackObject, '<use href="#vpSnackObject"/>').replace(snackCrumbs, '<use href="#vpSnackCrumbs"/>')
export const sharedVectorSnackDefinitions = (defs: string): string => shareFood(defs)
export const SHARED_VECTOR_SNACK_DEFS = shareFood(VECTOR_SNACK_DEFS) +
  snackObject.replace('<g ', '<g id="vpSnackObject" ') + '<g id="vpSnackCrumbs">' + snackCrumbs + '</g>'

export const VECTOR_CSS = [
  '@keyframes vpBlinkOpen{0%,92%,100%{opacity:1}94%,97%{opacity:0}}',
  '@keyframes vpBlinkClosed{0%,92%,100%{opacity:0}94%,97%{opacity:1}}',
  '.vp-blink-open{animation:vpBlinkOpen var(--vp-blink,5200ms) var(--vp-blink-delay,0ms) infinite steps(1,end)}.vp-blink-closed{opacity:0;animation:vpBlinkClosed var(--vp-blink,5200ms) var(--vp-blink-delay,0ms) infinite steps(1,end)}',
  '@keyframes vpMouthOpen{0%,46%,100%{opacity:0}12%,58%{opacity:1}82%{opacity:0}}',
  '@keyframes vpMouthClosed{0%,46%,100%{opacity:1}12%,58%{opacity:0}82%{opacity:1}}',
  `.vp-mouth-beat{opacity:0;animation:vpMouthOpen ${CHEW_PULSE_MS}ms var(--fast-delay,0ms) infinite steps(1,end)}.vp-mouth-shut{animation:vpMouthClosed ${CHEW_PULSE_MS}ms var(--fast-delay,0ms) infinite steps(1,end)}`,
  `@keyframes vpChewA{0%{opacity:1}${pct(300)}%{opacity:0}${pct(450)}%{opacity:1}${pct(750)}%,100%{opacity:0}}@keyframes vpChewB{0%{opacity:0}${pct(300)}%{opacity:1}${pct(450)}%,100%{opacity:0}}@keyframes vpChewPause{0%{opacity:0}${pct(750)}%,100%{opacity:1}}`,
  `@keyframes vpCheekChewB{0%{opacity:0}${pct(300)}%{opacity:1}${pct(450)}%{opacity:0}${pct(750)}%,100%{opacity:1}}`,
  `.vp-mouth-chew-a,.vp-cheek-chew-a{animation:vpChewA ${CHEW_CLOCK}}.vp-mouth-chew-b{opacity:0;animation:vpChewB ${CHEW_CLOCK}}.vp-cheek-chew-b{opacity:0;animation:vpCheekChewB ${CHEW_CLOCK}}.vp-chew-pause{opacity:0;animation:vpChewPause ${CHEW_CLOCK}}`,
  '@keyframes vpFacePuff{0%,100%{transform:none;animation-timing-function:ease-out}24%{transform:scale(1.035,.985);animation-timing-function:ease-in-out}46%{transform:scale(1.006,.997)}68%{transform:scale(1.025,.99);animation-timing-function:ease-in}}',
  `.vp-face-puff{transform-box:fill-box;transform-origin:50% 72%;animation:vpFacePuff ${CHEW_PULSE_MS}ms var(--fast-delay,0ms) infinite}`,
  '.vp-puff,.vp-mouth-scale{transform-box:fill-box;transform-origin:center}.vp-puff{animation:var(--chew,none)}.vp-mouth-scale{animation:var(--snack-mouth,none)}',
  '@keyframes vpMumble{0%,100%{transform:none;animation-timing-function:ease-out}24%{transform:translateY(14%) scale(1.45,.55);animation-timing-function:ease-in-out}46%{transform:scale(.94,1.06)}68%{transform:translateY(8%) scale(1.3,.68);animation-timing-function:ease-in}}',
  `.vp-mumble{transform-box:fill-box;transform-origin:50% 40%;animation:vpMumble ${CHEW_PULSE_MS}ms var(--fast-delay,0ms) infinite}`,
  // The supplied hands stay put, so the clumsy drop would slide the food alone toward the floor.
  '.vp-rest .snack-body{animation:none}.vp-rest .snack-object{animation:none!important}.vp-dip{animation:var(--vp-head,none)}',
  // The world/sprite alignment stays exact; only food tips move to the mouth.
  '@media(prefers-reduced-motion:reduce){.vp-blink-open{animation:none!important;opacity:1!important}.vp-blink-closed,.vp-mouth-beat{animation:none!important;opacity:0!important}.vp-mouth-shut{animation:none!important;opacity:1!important}.vp-face-puff,.vp-puff,.vp-mouth-scale,.vp-mumble,.vp-dip{animation:none!important;transform:none!important}}',
].join('')

/** Derive the bite dip from the existing personality keyframes, in room units. */
export const vectorSnackCss = (program: SnackProgram): string => {
  const name = 'sn' + program.kind
  return `.vp-rest.sn-${program.kind}{--snack-dip:translate(.12px,.25px);--vp-head:${name}Head var(--snack-clock)}`
}

export const vectorBlinkStyle = (walker: OfficeWalker, now: number): string => {
  const seed = hashOf(walker.id), span = 4300 + seed % 2201
  return `--vp-blink:${span}ms;--vp-blink-delay:${-((now + seed % span) % span)}ms;`
}

/** Reuse arrival, settle, personalities, food clocks and continuous chew gates. */
export const vectorSnackGesture = (program: SnackProgram, now: number, pose: RestPose, mouth: readonly [number, number]): RestGesture => {
  const base = snackGesture(program, now, pose, false)
  const wrap = (markup: string): string => markup.replace('class="resting ', 'class="resting vp-rest ')
  const elapsed = now - program.arrivedAt - program.settle
  const chewPhase = (elapsed % CHEW_FRAME_CYCLE_MS + CHEW_FRAME_CYCLE_MS) % CHEW_FRAME_CYCLE_MS
  // Leave the lips visible between bites; the shared lift brings the tip closer.
  const x = Number((mouth[0] + .2).toFixed(2)), y = Number((mouth[1] + .65).toFixed(2))
  return {
    hasEvents: true,
    draw: sprite => wrap(base.draw(`<g class="vp-dip" style="--vp-chew-delay:${-chewPhase}ms">${sprite}</g>`)),
    props: side => wrap(base.props(side).replace(/<use href="#snack(?:Side|Front)"\/>/, `<g class="vp-food" transform="translate(${x} ${y}) scale(.85) translate(-8 -14.8)"><use href="#vpSnackFood"/></g>`)),
  }
}
