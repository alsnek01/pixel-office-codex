type Color = { rgb: number[]; count: number; flat: number }
const distance = (a: readonly number[], b: readonly number[]): number =>
  ((a[0] ?? 0) - (b[0] ?? 0)) ** 2 + ((a[1] ?? 0) - (b[1] ?? 0)) ** 2 + ((a[2] ?? 0) - (b[2] ?? 0)) ** 2
const hex = (rgb: readonly number[]): string => rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')

/** Recover flat interiors, keeping rare, distinct ink/eye colors ahead of blur bands. */
export const flatPalette = (rgba: Uint8Array, width: number, height: number, limit: number): { paints: (string | undefined)[]; clean: boolean } => {
  const histogram = new Map<number, Color>(), length = width * height
  const keyAt = (i: number): number => ((rgba[i * 4] ?? 0) << 16) | ((rgba[i * 4 + 1] ?? 0) << 8) | (rgba[i * 4 + 2] ?? 0)
  for (let i = 0; i < length; i += 1) {
    if ((rgba[i * 4 + 3] ?? 0) < 128) continue
    const key = keyAt(i), rgb = [rgba[i * 4] ?? 0, rgba[i * 4 + 1] ?? 0, rgba[i * 4 + 2] ?? 0]
    let one = histogram.get(key)
    if (one === undefined) { one = { rgb, count: 0, flat: 0 }; histogram.set(key, one) }
    one.count += 1
    if (i % width > 0 && i % width < width - 1 && i >= width && i < length - width &&
      [i - 1, i + 1, i - width, i + width].every(n => (rgba[n * 4 + 3] ?? 0) >= 240 &&
        Math.abs((rgba[n * 4] ?? 0) - rgb[0]!) + Math.abs((rgba[n * 4 + 1] ?? 0) - rgb[1]!) + Math.abs((rgba[n * 4 + 2] ?? 0) - rgb[2]!) <= 12)) one.flat += 1
  }
  if (histogram.size === 0) return { paints: new Array<string | undefined>(length), clean: true }
  const bins = new Map<number, Color>()
  for (const one of histogram.values()) {
    const key = ((one.rgb[0]! >> 3) << 10) | ((one.rgb[1]! >> 3) << 5) | (one.rgb[2]! >> 3)
    const bin = bins.get(key)
    if (bin === undefined) bins.set(key, { rgb: one.rgb.map(v => v * one.count), count: one.count, flat: one.flat })
    else { bin.count += one.count; bin.flat += one.flat; one.rgb.forEach((v, i) => { bin.rgb[i] = bin.rgb[i]! + v * one.count }) }
  }
  const exact = [...histogram.values()].sort((a, b) => b.count - a.count)
  const coverage = exact.slice(0, limit).reduce((n, c) => n + c.count, 0) / exact.reduce((n, c) => n + c.count, 0)
  const noisy = histogram.size > limit * 8 && coverage < .65
  const interiors = exact.filter(color => color.flat >= 2)
  const colors = (noisy ? [...bins.values()].map(bin => ({ ...bin, rgb: bin.rgb.map(v => Math.round(v / bin.count)) })) : coverage >= .65 && interiors.length > 0 ? interiors : exact)
    .sort((a, b) => (b.flat * 8 + b.count) - (a.flat * 8 + a.count))
  const palette: number[][] = []
  // Exact flat art keeps its colors. Near-identical resampling noise is merged;
  // a palette cap is needed only for the owner's blurred upscale/noisy sources.
  for (const one of colors) {
    if (palette.every(rgb => distance(rgb, one.rgb) > (noisy ? 30 : 9) ** 2)) palette.push(one.rgb.slice())
    if (palette.length >= limit) break
  }
  // Weighted Lloyd refinement on interior samples, not on antialias fringes.
  // Retain seeded colors for genuinely flat art (no shading drift).
  if (noisy) for (let pass = 0; pass < 3; pass += 1) {
    const sums = palette.map(() => [0, 0, 0, 0])
    for (const one of colors) {
      if (one.flat === 0) continue
      let best = 0, error = Infinity
      palette.forEach((rgb, j) => { const d = distance(rgb, one.rgb); if (d < error) { best = j; error = d } })
      const sum = sums[best]!, weight = one.flat
      for (let c = 0; c < 3; c += 1) sum[c] = sum[c]! + one.rgb[c]! * weight
      sum[3] = sum[3]! + weight
    }
    sums.forEach((sum, j) => { if (sum[3]! > 0) palette[j] = sum.slice(0, 3).map(v => Math.round(v / sum[3]!)) })
  }
  const lookup = new Map<number, number>()
  for (const [key, one] of histogram) {
    let best = 0, error = Infinity
    palette.forEach((rgb, j) => { const d = distance(rgb, one.rgb); if (d < error) { best = j; error = d } })
    lookup.set(key, best)
  }
  const labels = new Int16Array(length).fill(-1), errors = new Float32Array(length)
  for (let i = 0; i < length; i += 1) if ((rgba[i * 4 + 3] ?? 0) >= 128) {
    const label = lookup.get(keyAt(i)) ?? 0
    labels[i] = label
    errors[i] = distance([rgba[i * 4]!, rgba[i * 4 + 1]!, rgba[i * 4 + 2]!], palette[label]!)
  }
  const paints = palette.map(hex), result = Array.from(labels, label => label < 0 ? undefined : paints[label])
  // An ambiguous blend can only adopt a touching interior region. This avoids
  // inventing a third shading band between an outline and a flat cheek.
  for (let i = 0; i < length; i += 1) {
    if (labels[i]! < 0 || errors[i]! < (noisy ? 144 : 36)) continue
    let best = labels[i]!, error = Infinity
    const rgb = [rgba[i * 4]!, rgba[i * 4 + 1]!, rgba[i * 4 + 2]!]
    const neighbors: number[] = []
    const radius = noisy ? 1 : 3, x = i % width, y = Math.floor(i / width)
    for (let dy = -radius; dy <= radius; dy += 1) for (let dx = -radius; dx <= radius; dx += 1) {
      if (x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height) neighbors.push(i + dy * width + dx)
    }
    for (const n of neighbors) {
      const label = labels[n] ?? -1
      if (label < 0 || errors[n]! >= errors[i]!) continue
      if (!noisy && errors[n]! >= 36) continue
      const d = distance(rgb, palette[label]!)
      if (d < error) { error = d; best = label }
    }
    if (!noisy && Number.isFinite(error) || error < errors[i]! * 1.5) result[i] = paints[best]
  }
  return { paints: result, clean: !noisy }
}
