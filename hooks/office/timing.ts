// The host can paint the underlying style before it starts the CSS timeline.
export type Easing = 'linear' | 'ease' | 'ease-in' | 'ease-out'

const curves = {
  ease: [.25, .1, .25, 1],
  'ease-in': [.42, 0, 1, 1],
  'ease-out': [0, 0, .58, 1],
} as const

const cubic = (t: number, a: number, b: number): number =>
  3 * (1 - t) * t * ((1 - t) * a + t * b) + t * t * t

/** CSS cubic-bezier uses x for elapsed time and y for the interpolated value. */
export const progress = (fraction: number, easing: Easing): number => {
  if (fraction <= 0) return 0
  if (fraction >= 1) return 1
  if (easing === 'linear') return fraction
  const [x1, y1, x2, y2] = curves[easing]
  let lo = 0, hi = 1
  for (let i = 0; i < 20; i += 1) {
    const t = (lo + hi) / 2
    if (cubic(t, x1, x2) < fraction) lo = t
    else hi = t
  }
  return cubic((lo + hi) / 2, y1, y2)
}

type Stop = readonly [number, number, ...number[]]

/** Sample numeric keyframes [time, ...values], applying easing per interval. */
export const sample = (stops: readonly Stop[], at: number, easing: Easing = 'linear'): number[] => {
  const index = stops.findIndex(stop => stop[0] >= at)
  if (index <= 0) return stops[index === 0 ? 0 : stops.length - 1]!.slice(1)
  const a = stops[index - 1]!, b = stops[index]!
  const t = progress((at - a[0]) / (b[0] - a[0]), easing)
  return a.slice(1).map((v, i) => Number((v + (b[i + 1]! - v) * t).toFixed(5)))
}
