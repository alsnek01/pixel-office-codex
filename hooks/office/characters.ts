import type { EngineInterface } from 'claude-code'
import type { OfficeWalker } from '../../types'
import { decodePng } from './png'
import { CHARACTER_ID, CHARACTER_SHEET_FILE, COLUMNS, POSES, SHEET } from './sheet-layout'
import { ORIGINAL_COLUMNS } from './sheet-reference'
import { paintSamples } from './character-palette'
import type { Sample } from './character-palette'
import { traceRegions } from './region-tracer'

type Column = { status: 'empty' | 'original' } | { status: 'custom'; pose: (quality: number, row: number) => string }
export type CharacterSheet = {
  columns: readonly Column[]
  keys: readonly string[]
  roster: readonly string[]
}
// Keep a fine pixel grid by reducing the palette before dropping spatial detail.
const PIXEL_PROFILES = [
  { step: 1, colors: 32, levels: 5 },
  { step: 2, colors: 48, levels: 5 },
  { step: 2, colors: 24, levels: 5 },
  { step: 3, colors: 32, levels: 5 },
  { step: 3, colors: 16, levels: 4 },
  { step: 4, colors: 20, levels: 4 },
  { step: 6, colors: 16, levels: 3 },
  { step: 6, colors: 9, levels: 3 },
  { step: 8, colors: 12, levels: 3 },
  { step: 8, colors: 8, levels: 3 },
  { step: 12, colors: 8, levels: 3 },
  { step: 24, colors: 6, levels: 3 },
  // Reserve a compact silhouette for many different sheets arriving together.
  { step: 24, colors: 3, levels: 2 },
  { step: 24, colors: 1, levels: 2 },
] as const
// Reduce palette and contour precision before the last-resort pixel grid.
const SMOOTH_PROFILES = [
  { step: 1, colors: 24, tolerance: .65 },
  { step: 1, colors: 16, tolerance: .8, speckArea: 20, speckContrast: 80 },
  { step: 1, colors: 12, tolerance: 1, speckArea: 28, speckContrast: 90 },
  { step: 1, colors: 8, tolerance: 1.2, speckArea: 32, speckContrast: 90 },
  { step: 2, colors: 20, tolerance: .65, speckArea: 3 },
  { step: 2, colors: 12, tolerance: .85, speckArea: 3 },
  { step: 2, colors: 8, tolerance: 1, speckArea: 3 },
] as const
const PROFILES = [...SMOOTH_PROFILES, ...PIXEL_PROFILES] as const
const DETAIL_PRIORITY = new Map(['kF', 'kS', 'rd', 'kB'].map((pose, i) => [POSES.findIndex(one => one === pose), i]))
const POSE_USE = /href="#(fS|fA|fB|bS|bA|bB|sS|sA|kB|kF|kS|rd)"/g

const columnPixels = (rgba: Uint8Array, column: number): Uint8Array => {
  const out = new Uint8Array(SHEET.cellWidth * SHEET.height * 4)
  for (let y = 0; y < SHEET.height; y += 1) {
    const at = (y * SHEET.width + column * SHEET.cellWidth) * 4
    out.set(rgba.subarray(at, at + SHEET.cellWidth * 4), y * SHEET.cellWidth * 4)
  }
  return out
}

type Rectangle = { x: number; y: number; w: number; h: number; color: string }
type Profile = typeof PIXEL_PROFILES[number]
const colorAt = (pixels: Uint8Array, row: number, x: number, y: number, { step, levels }: Profile): Sample | undefined => {
  let r = 0, g = 0, b = 0, a = 0
  for (let dy = y; dy < y + step; dy += 1) {
    for (let dx = x; dx < x + step; dx += 1) {
      const at = ((row * SHEET.cellHeight + dy) * SHEET.cellWidth + dx) * 4, alpha = pixels[at + 3] ?? 0
      r += (pixels[at] ?? 0) * alpha; g += (pixels[at + 1] ?? 0) * alpha; b += (pixels[at + 2] ?? 0) * alpha; a += alpha
    }
  }
  const opacity = Math.round(a / (255 * step * step) * (levels - 1)) / (levels - 1)
  return opacity === 0 ? undefined : { rgb: [r / a, g / a, b / a], alpha: opacity }
}

/** Use grid coordinates and one stroke for all single-row runs of a color. */
const vectorPose = (pixels: Uint8Array, row: number, profile: Profile): string => {
  const { step, colors } = profile
  const width = SHEET.cellWidth / step, height = SHEET.cellHeight / step
  const grid = Array.from({ length: width * height }, (_, i) =>
    colorAt(pixels, row, i % width * step, Math.floor(i / width) * step, profile))
  const samples = grid.filter((sample): sample is Sample => sample !== undefined)
  if (samples.length === 0) return ''
  paintSamples(samples, colors)
  const rectangles: Rectangle[] = []
  let previous = new Map<string, Rectangle>()
  for (let y = 0; y < height; y += 1) {
    const next = new Map<string, Rectangle>()
    for (let x = 0; x < width;) {
      const color = grid[y * width + x]?.paint, start = x
      x += 1
      while (x < width && grid[y * width + x]?.paint === color) x += 1
      if (color === undefined) continue
      const w = x - start, key = `${start}/${w}/${color}`
      const existing = previous.get(key)
      if (existing !== undefined) { existing.h += 1; next.set(key, existing) }
      else { const rect = { x: start, y, w, h: 1, color }; rectangles.push(rect); next.set(key, rect) }
    }
    previous = next
  }
  const paths = new Map<string, { areas: string; lines: string }>()
  for (const { color, x, y, w, h } of rectangles) {
    let paint = paths.get(color)
    if (paint === undefined) { paint = { areas: '', lines: '' }; paths.set(color, paint) }
    if (h === 1) paint.lines += `M${x} ${y}h${w}`
    else paint.areas += `M${x} ${y}h${w}v${h}H${x}z`
  }
  const fills: string[] = [], strokes: string[] = []
  for (const [paint, { areas, lines }] of paths) {
    const color = paint.slice(0, 6), alpha = paint.slice(6)
    if (areas !== '') fills.push(`<path fill="#${color}"${alpha ? ` fill-opacity="${alpha}"` : ''} d="${areas}"/>`)
    if (lines !== '') strokes.push(`<path stroke="#${color}"${alpha ? ` stroke-opacity="${alpha}"` : ''} d="${lines}"/>`)
  }
  return fills.join('') + (strokes.length === 0 ? '' : '<g fill="none" transform="translate(0 .5)">' + strokes.join('') + '</g>')
}

const emptyColumn: Column = { status: 'empty' }

const smoothPose = (pixels: Uint8Array, row: number, profile: typeof SMOOTH_PROFILES[number]): string => {
  const { step } = profile, width = SHEET.cellWidth / step, height = SHEET.cellHeight / step
  const cell = pixels.subarray(row * SHEET.cellWidth * SHEET.cellHeight * 4, (row + 1) * SHEET.cellWidth * SHEET.cellHeight * 4)
  if (step === 1) return traceRegions(cell, width, height, profile)
  const reduced = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    let r = 0, g = 0, b = 0, alpha = 0
    for (let dy = 0; dy < step; dy += 1) for (let dx = 0; dx < step; dx += 1) {
      const at = ((y * step + dy) * SHEET.cellWidth + x * step + dx) * 4, a = cell[at + 3] ?? 0
      r += (cell[at] ?? 0) * a; g += (cell[at + 1] ?? 0) * a; b += (cell[at + 2] ?? 0) * a; alpha += a
    }
    const at = (y * width + x) * 4
    if (alpha > 0) { reduced[at] = Math.round(r / alpha); reduced[at + 1] = Math.round(g / alpha); reduced[at + 2] = Math.round(b / alpha) }
    reduced[at + 3] = Math.round(alpha / (step * step))
  }
  return traceRegions(reduced, width, height, profile)
}

const readColumn = async (pixels: Uint8Array, originalHash?: string): Promise<Column> => {
  let visible = false
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i] !== 0) { visible = true; break }
  if (!visible) return emptyColumn
  if (originalHash !== undefined) {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', pixels))
    const hash = Array.from(digest, v => v.toString(16).padStart(2, '0')).join('')
    if (hash === originalHash) return { status: 'original' }
  }
  // New characters cost only a PNG decode at startup. Cache SVG poses on first use.
  const cache = new Map<number, string>()
  return {
    status: 'custom',
    pose: (quality, row) => {
      const key = quality * POSES.length + row
      const cached = cache.get(key)
      if (cached !== undefined) return cached
      const profile = PROFILES[quality] ?? PROFILES[0]
      const paths = 'tolerance' in profile
        ? smoothPose(pixels, row, profile)
        : vectorPose(pixels, row, profile)
      cache.set(key, paths)
      return paths
    },
  }
}

const sheetOf = (columns: Column[], keys: string[]): CharacterSheet => {
  const roster = keys.filter((_, i) => columns[i]?.status === 'custom')
  return { columns, keys, roster }
}

/** PNG-only workflow: empty and unchanged atlas columns need no user sidecar. */
export const readCharacterSheet = async (bytes: Uint8Array): Promise<CharacterSheet> => {
  const { rgba } = decodePng(bytes, SHEET.width, SHEET.height)
  const columns = await Promise.all(COLUMNS.map((_, col) => readColumn(columnPixels(rgba, col), ORIGINAL_COLUMNS[col])))
  return sheetOf(columns, [...COLUMNS])
}

async function readPng($: EngineInterface, path: string): Promise<Uint8Array> {
  const { base64 } = await $.fs.read(path, { as: 'bytes' })
  if (base64.length > Math.ceil(2 * 1024 * 1024 / 3) * 4) throw new Error('Character PNG exceeds 2 MiB')
  return Uint8Array.from(atob(base64), ch => ch.charCodeAt(0))
}

/** Discover the atlas and single-character strips without letting one bad file hide the others. */
export async function loadCharacterSheet($: EngineInterface, directory: string): Promise<CharacterSheet | undefined> {
  let entries: Awaited<ReturnType<EngineInterface['fs']['list']>>
  try {
    entries = await $.fs.list(directory)
  } catch (error) {
    if (!/ENOENT|not found|no such file/i.test(error instanceof Error ? error.message : String(error))) {
      $.ui.log('pixel-office-codex: override-characters unavailable; built-in characters retained')
    }
    return undefined
  }
  const names = entries.filter(entry => entry.kind === 'file' && !entry.isLink)
    .map(entry => entry.name).filter(name => name.endsWith('.png') && CHARACTER_ID.test(name.slice(0, -4))).sort()
  const columns: Column[] = COLUMNS.map(() => emptyColumn)
  const keys: string[] = [...COLUMNS]
  let skipped = 0
  if (names.includes(CHARACTER_SHEET_FILE)) {
    try {
      const atlas = await readCharacterSheet(await readPng($, `${directory}/${CHARACTER_SHEET_FILE}`))
      columns.splice(0, columns.length, ...atlas.columns)
    } catch {
      skipped += 1
    }
  }
  for (const name of names) {
    if (name === CHARACTER_SHEET_FILE) continue
    const key = name.slice(0, -4)
    try {
      const bytes = await readPng($, `${directory}/${name}`)
      const original = COLUMNS.findIndex(column => column === key)
      const strip = await readColumn(decodePng(bytes, SHEET.cellWidth, SHEET.height).rgba, ORIGINAL_COLUMNS[original])
      if (strip.status !== 'custom') continue
      if (original < 0) {
        keys.push(key)
        columns.push(strip)
      } else {
        columns[original] = strip
      }
    } catch {
      skipped += 1
    }
  }
  if (skipped > 0) $.ui.log(`pixel-office-codex: skipped ${skipped} unreadable character PNG file(s)`)
  return columns.some(column => column.status === 'custom') ? sheetOf(columns, keys) : undefined
}

/** A frame-local reference set; all expensive decoding and conversion is cached. */
export const characterFrame = (sheet: CharacterSheet | undefined): {
  draw: (body: string, walker: OfficeWalker, settled?: boolean) => string
  defs: (available: number) => string
} => {
  const used = new Map<string, { col: number; row: number; settled: boolean }>()
  return {
    draw: (body, walker, settled = false) => {
      if (sheet === undefined || walker.appearance === undefined) return body
      const col = sheet.keys.indexOf(walker.appearance)
      if (sheet.columns[col]?.status !== 'custom') return body
      const hasBook = body.includes('href="#rd"')
      const drawn = body.replace(POSE_USE, (_, pose: typeof POSES[number]) => {
        const id = `cs${col}${pose}`
        used.set(id, { col, row: POSES.indexOf(pose), settled: settled || used.get(id)?.settled === true })
        return `href="#${id}"`
      })
      // The book belongs to the editable cell; chairs, mugs and cart remain props.
      return hasBook ? drawn.replace(/<use href="#book"[^>]*\/>/g, '') : drawn
    },
    defs: available => {
      if (sheet === undefined || used.size === 0) return ''
      const pack = (quality: number, settledQuality: number, upgrades: ReadonlyMap<string, number> = new Map()): string | undefined => {
        const shared = new Map<string, string>()
        let body = '<defs>'
        for (const [id, { col, row, settled }] of used) {
          const tier = upgrades.get(id) ?? (settled ? settledQuality : quality)
          const step = PROFILES[tier]?.step ?? 1
          const column = sheet.columns[col]
          const paths = column?.status === 'custom' ? column.pose(tier, row) : ''
          const smooth = tier < SMOOTH_PROFILES.length
          const key = smooth + ':' + step + ':' + paths
          const existing = shared.get(key)
          if (existing !== undefined) {
            body += `<g id="${id}"><use href="#${existing}"/></g>`
          } else {
            shared.set(key, id)
            const namespaced = smooth ? paths.replaceAll('tracedSilhouette', `${id}sil`).replaceAll('tracedClip', `${id}clip`) : paths
            body += `<g id="${id}" transform="translate(${SHEET.left} ${SHEET.top}) scale(${step / SHEET.scale})" shape-rendering="${smooth ? 'geometricPrecision' : 'crispEdges'}">${namespaced}</g>`
          }
          if (body.length + '</defs>'.length > available) return undefined
        }
        return body + '</defs>'
      }
      const hasSettled = [...used.values()].some(one => one.settled)
      for (let quality = 0; quality < PROFILES.length; quality += 1) {
        const base = pack(quality, quality)
        if (base === undefined) continue
        // Keep seated and working characters clear when others need walk frames.
        if (hasSettled) {
          for (let better = 0; better < quality; better += 1) {
            const upgraded = pack(quality, better)
            if (upgraded !== undefined) return upgraded
          }
        }
        // A group upgrade can miss useful spare space. Spend it on visible
        // seated faces first, then backs, without lowering anyone else's tier.
        const upgrades = new Map<string, number>()
        let best = base
        const seated = [...used].filter(([, one]) => one.settled)
          .sort((a, b) => (DETAIL_PRIORITY.get(a[1].row) ?? 4) - (DETAIL_PRIORITY.get(b[1].row) ?? 4))
        for (const [id] of seated) for (let better = 0; better < quality; better += 1) {
          upgrades.set(id, better)
          const upgraded = pack(quality, quality, upgrades)
          if (upgraded !== undefined) { best = upgraded; break }
          upgrades.delete(id)
        }
        return best
      }
      // Only an already near-limit room reaches this; the caller retries vectors.
      throw new Error('Character frame exceeds the backdrop SVG limit')
    },
  }
}
