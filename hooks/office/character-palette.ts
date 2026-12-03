export type Sample = { rgb: [number, number, number]; alpha: number; paint?: string }
const CHANNELS = [0, 1, 2] as const
type Channel = typeof CHANNELS[number]

type Swatch = { samples: Sample[]; axis: Channel; score: number }

const swatchOf = (samples: Sample[]): Swatch => {
  const low = [255, 255, 255], high = [0, 0, 0]
  for (const { rgb } of samples) {
    for (const i of CHANNELS) {
      low[i] = Math.min(low[i] ?? 255, rgb[i])
      high[i] = Math.max(high[i] ?? 0, rgb[i])
    }
  }
  let axis: Channel = 0, range = 0
  for (const i of CHANNELS) {
    const difference = (high[i] ?? 0) - (low[i] ?? 255)
    if (difference > range) { range = difference; axis = i }
  }
  return { samples, axis, score: samples.length * range * range }
}

/** Shared colors coalesce runs while preserving each pose's original palette. */
export const paintSamples = (samples: Sample[], colors: number): void => {
  const swatches = [swatchOf(samples)]
  while (swatches.length < colors) {
    swatches.sort((a, b) => b.score - a.score)
    const largest = swatches[0]
    if (largest === undefined || largest.score === 0) break
    const { samples: group, axis } = largest
    group.sort((a, b) => a.rgb[axis] - b.rgb[axis])
    const middle = Math.floor(group.length / 2)
    swatches.splice(0, 1, swatchOf(group.slice(0, middle)), swatchOf(group.slice(middle)))
  }
  const palette = swatches.map(({ samples: group }) => {
    const rgb = CHANNELS.map(i => Math.round(group.reduce((sum, one) => sum + one.rgb[i], 0) / group.length))
    return { rgb, hex: rgb.map(value => value.toString(16).padStart(2, '0')).join('') }
  })
  // A median cut only chooses the swatches. Assigning directly by its buckets
  // leaves false contours where nearly equal colors fell on opposite sides.
  for (const sample of samples) {
    const [r, g, b] = sample.rgb
    let closest = '', distance = Infinity
    for (const { rgb, hex } of palette) {
      const dr = r - (rgb[0] ?? 0), dg = g - (rgb[1] ?? 0), db = b - (rgb[2] ?? 0)
      const error = dr * dr + dg * dg + db * db
      if (error < distance) { closest = hex; distance = error }
    }
    sample.paint = closest + (sample.alpha === 1 ? '' : String(Number(sample.alpha.toFixed(2))))
  }
}

