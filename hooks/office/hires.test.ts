import { expect, test } from 'claude-code/testing'
import { sheetGeometry } from './sheet-layout'
import { traceRegions } from './region-tracer'

for (const scale of [1, 2, 4]) for (const rows of [12, 15]) for (const columns of [1, 10] as const) {
  test(`detect ${scale}x ${rows} rows ${columns} columns`, () => {
    expect(sheetGeometry(72 * scale * columns, 96 * scale * rows, columns)).toEqual({ scale, rows, cellWidth: 72 * scale, cellHeight: 96 * scale })
  })
}
test('invalid dimensions fail before allocating a full sheet', () => {
  for (const [width, height] of [[2160, 3456], [2880, 6000], [1441, 2304], [720, 1056]]) {
    let rejected = false
    try { sheetGeometry(width!, height!, 10) } catch { rejected = true }
    expect(rejected).toBe(true)
  }
})

test('4x flat regions retain holes, thin ink and small highlights within a pose budget', () => {
  const w = 288, h = 384, rgba = new Uint8Array(w * h * 4)
  for (let y = 10; y < 370; y += 1) for (let x = 30; x < 260; x += 1) {
    if ((x - 144) ** 2 + (y - 190) ** 2 > 110 ** 2 || (x - 144) ** 2 + (y - 110) ** 2 < 8 ** 2) continue
    const eye = (x - 114) ** 2 + (y - 170) ** 2 < 10 ** 2
    const highlight = (x - 114) ** 2 + (y - 167) ** 2 < 3 ** 2
    const thin = y >= 210 && y < 214 && x > 122 && x < 160
    rgba.set(highlight ? [255, 255, 255, 255] : eye || thin ? [20, 20, 20, 255] : [240, 180, 150, 255], (y * w + x) * 4)
  }
  const profile = { flat: true, scale: 4, colors: 32, tolerance: 2.6, smoothing: 6 }
  const svg = traceRegions(rgba, w, h, profile)
  expect(traceRegions(rgba, w, h, profile)).toBe(svg)
  expect(svg.length <= 12000).toBe(true)
  expect(svg.includes('#141414')).toBe(true)
  expect(svg.includes('#ffffff')).toBe(true)
  const silhouette = svg.match(/id="tracedSilhouette" d="([^"]+)"/)?.[1] ?? ''
  expect((silhouette.match(/M/g) ?? []).length).toBe(2)
  expect(svg.includes('Q') || svg.includes('q')).toBe(true)
})
