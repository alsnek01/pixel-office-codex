import { paintSamples } from './character-palette'

/** RGBA sample coverage; no contour fitting, speck removal or alpha cutoff. */
export const rgbaRuns = (pixels: Uint8Array, width: number, height: number, bits = 8, step = 1, colors = 0): string => {
  if (colors > 0) {
    const samples = []
    for (let at = 0; at < pixels.length; at += 4) if (pixels[at + 3]) samples.push({ rgb: [pixels[at] ?? 0, pixels[at + 1] ?? 0, pixels[at + 2] ?? 0] as [number, number, number], alpha: 1, at, paint: '' })
    paintSamples(samples, colors)
    pixels = new Uint8Array(pixels)
    for (const sample of samples) for (let c = 0; c < 3; c += 1) pixels[sample.at + c] = parseInt(sample.paint.slice(c * 2, c * 2 + 2), 16)
  }
  const paints = new Map<string, { d: string; x: number; y: number }>(), quantum = 2 ** (8 - bits)
  const hex = (value: number): string => value.toString(16).padStart(2, '0')
  const color = (x: number, y: number): string => {
    let r = 0, g = 0, b = 0, alpha = 0
    for (let dy = 0; dy < step; dy += 1) for (let dx = 0; dx < step; dx += 1) {
      const at = ((y + dy) * width + x + dx) * 4, a = pixels[at + 3] ?? 0
      r += (pixels[at] ?? 0) * a; g += (pixels[at + 1] ?? 0) * a; b += (pixels[at + 2] ?? 0) * a; alpha += a
    }
    if (alpha === 0) return ''
    const rgb = [r, g, b].map(c => hex(Math.min(255, Math.round(c / alpha / quantum) * quantum))).join('')
    const a = Math.round(alpha / (step * step))
    const full = rgb + (a === 255 ? '' : hex(a))
    return full.match(/^(.)\1(.)\2(.)\3(?:(.)\4)?$/) ? full.split('').filter((_, i) => i % 2 === 0).join('') : full
  }
  type Rectangle = { x: number; y: number; w: number; h: number; paint: string }
  const rectangles: Rectangle[] = []
  let previous = new Map<string, Rectangle>()
  for (let y = 0; y < height; y += step) {
    const next = new Map<string, Rectangle>()
    for (let x = 0; x < width;) {
      const paint = color(x, y), start = x
      x += step
      while (x < width && color(x, y) === paint) x += step
      if (paint === '') continue
      const key = `${start}/${x - start}/${paint}`, existing = previous.get(key)
      if (existing !== undefined) { existing.h += 1; next.set(key, existing) }
      else {
        const rect = { x: start / step, y: y / step, w: (x - start) / step, h: 1, paint }
        rectangles.push(rect); next.set(key, rect)
      }
    }
    previous = next
  }
  for (const { x, y, w, h, paint } of rectangles) {
    const prior = paints.get(paint), absolute = `M${x} ${y}`, relative = prior === undefined ? absolute : `m${x - prior.x} ${y - prior.y}`
    const move = relative.length < absolute.length ? relative : absolute
    const close = `h-${w}`.length < `H${x}`.length ? `h-${w}` : `H${x}`
    paints.set(paint, { d: (prior?.d ?? '') + `${move}h${w}v${h}${close}z`, x, y })
  }
  // Coverage must add inside an isolated transparent group. Source-over would
  // turn abutting antialiased samples into dark seams. Alpha is kept verbatim.
  return '<style>.rgbaPixels>path,.rgbaPixels>use{mix-blend-mode:plus-lighter}</style>' +
    '<g class="rgbaPixels" stroke="none" style="isolation:isolate">' +
    [...paints].map(([paint, { d }]) => `<path fill="#${paint}" d="${d}"/>`).join('') + '</g>'
}
