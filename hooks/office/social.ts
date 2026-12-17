import type { OfficeWalker } from '../../types'
import { TABLE_SEATS, SOFA_SEATS, pointOf } from './layout'
import { destOf } from './world'
import { hashOf } from './pixel'
import { expressionFrames, expressionStyle, opacityFrames, percent, restEvents } from './expressions'
import { emoteFrames, emoteStyle, emotes } from './game-feel'
import type { RestGesture } from './rest-motion'

const groupOf = (walker: OfficeWalker): string | undefined => {
  const spot = destOf(walker), table = TABLE_SEATS[spot]
  return table !== undefined ? 'table' + table.table : SOFA_SEATS[spot] !== undefined ? 'sofa' : undefined
}
/** Pair only seated neighbours. A rare empty-handed exchange takes priority over solo props. */
export const socialFrame = (walkers: readonly OfficeWalker[], now: number, showEmotes: (walker: OfficeWalker) => boolean = () => true) => {
  const gestures = new Map<string, { wrap: (base: RestGesture | undefined) => RestGesture }>()
  let css = ''
  const resting = walkers.filter(w => (w.act === 'idle' || w.act === 'rest') && w.arriveAt <= now && groupOf(w) !== undefined).sort((a, b) => a.id.localeCompare(b.id))
  const paired = new Set<string>()
  for (const first of resting) {
    if (paired.has(first.id)) continue
    const second = resting.find(w => w.id !== first.id && !paired.has(w.id) && groupOf(w) === groupOf(first))
    if (second === undefined) continue
    paired.add(first.id); paired.add(second.id)
    const seed = hashOf(first.id + '/' + second.id), span = 110_000 + seed % 40_001, name = 'social' + gestures.size
    const start = 22_000 + seed % 6001, end = start + 6000
    const p = (at: number): string => percent(at, span)
    const elapsed = now - Math.max(first.arriveAt, second.arriveAt)
    const delay = `--social-delay:${-(elapsed % span)}ms;`
    const clock = `${span}ms var(--social-delay) infinite`
    css += opacityFrames(name + 'Solo', span, [[start, end]], true) + opacityFrames(name + 'Together', span, [[start, end]])
    css += `@keyframes ${name}Lean{0%,${p(start)},${p(end)},100%{transform:none}${p(start + 500)},${p(end - 500)}{transform:translateX(var(--social-lean))}}`
    for (const [i, walker] of [first, second].entries()) {
      const eventName = name + i, at = start + 900 + i * 2200
      const events = [{ kind: 'chat' as const, at, duration: 1700 }]
      // Reuse the chat highlight offsets from the common event list.
      const happy = restEvents('chat', at - 1000 * .22, 1000).slice(0, 1)
      css += emoteFrames(eventName, span, events) + expressionFrames(eventName, span, happy)
      const partner = i === 0 ? second : first
      const lean = pointOf(destOf(partner))[0] >= pointOf(destOf(walker))[0] ? 2 : -2
      const side = TABLE_SEATS[destOf(walker)] !== undefined && TABLE_SEATS[destOf(walker)]!.side !== 'back'
      // Table sprites already mirror toward the centre; sofa sprites share world axes.
      const angle = side ? TABLE_SEATS[destOf(walker)]?.side === 'right' ? -lean : lean : lean
      const solo = (body: string): string => `<g class="social-solo" style="${delay}animation:${name}Solo ${clock} steps(1,end)">${body}</g>`
      gestures.set(walker.id, { wrap: base => ({
        hasEvents: true,
        draw: sprite => solo(base?.draw(sprite) ?? sprite) + `<g class="social-slot" style="${delay}animation:${name}Together ${clock} steps(1,end);${expressionStyle(eventName, clock)};${emoteStyle(eventName, clock, events)}"><g class="social-lean" style="transform-origin:8px 21px;--social-lean:0px;--social-head:${name}Lean ${clock};animation:${name}Lean ${clock}">${sprite}${showEmotes(walker) ? emotes(events, side) : ''}</g></g>`,
        props: mirrored => solo(base?.props(mirrored) ?? ''),
      }) })
    }
  }
  return { wrap: (walker: OfficeWalker, base: RestGesture | undefined): RestGesture | undefined => gestures.get(walker.id)?.wrap(base) ?? base, css: (): string => css }
}
