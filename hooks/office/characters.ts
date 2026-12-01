import type { EngineInterface } from 'claude-code'
import type { OfficeWalker } from '../../types'
import { decodePng } from './png'
import { CHARACTER_SHEET_FILE, COLUMNS, POSES, SHEET } from './sheet-layout'
import { ORIGINAL_COLUMNS } from './sheet-reference'

type Column = { status: 'empty' | 'original' | 'custom'; poses: readonly (readonly string[])[] }
export type CharacterSheet = { columns: readonly Column[]; extras: readonly number[] }
// The backdrop contract forbids raster images/URLs and caps Svg at 131072 chars.
// Cache pure vector runs once. Only poses in this frame enter its shared defs.
// Try exact 4x pixels first, then fewer edge colors before reducing resolution.
const SAMPLE_STEPS = [1, 1, 2, 2, 4, 8, 12, 24] as const
const MAX_ADDED_MARKUP = 32_768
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

/** Alpha-weighted box filtering; full resolution retains every source pixel. */
const colorAt = (pixels: Uint8Array, row: number, x: number, y: number, step: number, compact: boolean): string => {
  let r = 0, g = 0, b = 0, a = 0, n = 0
  for (let dy = y; dy < Math.min(y + step, SHEET.cellHeight); dy += 1) {
    for (let dx = x; dx < Math.min(x + step, SHEET.cellWidth); dx += 1) {
      const at = ((row * SHEET.cellHeight + dy) * SHEET.cellWidth + dx) * 4, alpha = pixels[at + 3] ?? 0
      r += (pixels[at] ?? 0) * alpha; g += (pixels[at + 1] ?? 0) * alpha; b += (pixels[at + 2] ?? 0) * alpha; a += alpha; n += 1
    }
  }
  const quantize = (value: number, quantum: number): number => Math.min(255, Math.round(value / quantum) * quantum)
  const opacity = compact ? quantize(a / n, 17) : Math.round(a / n)
  if (opacity === 0) return ''
  const channel = (value: number): number => compact ? quantize(value / a, 8) : Math.round(value / a)
  return [channel(r), channel(g), channel(b), opacity].map(v => v.toString(16).padStart(2, '0')).join('')
}

/** Merge equal horizontal runs vertically, then group their paths by RGBA. */
const vectorPose = (pixels: Uint8Array, row: number, step: number, compact: boolean): string => {
  const rectangles: Rectangle[] = []
  let previous = new Map<string, Rectangle>()
  for (let y = 0; y < SHEET.cellHeight; y += step) {
    const next = new Map<string, Rectangle>()
    for (let x = 0; x < SHEET.cellWidth;) {
      const color = colorAt(pixels, row, x, y, step, compact), start = x
      x += step
      while (x < SHEET.cellWidth && colorAt(pixels, row, x, y, step, compact) === color) x += step
      if (color === '') continue
      const w = Math.min(x, SHEET.cellWidth) - start, h = Math.min(step, SHEET.cellHeight - y), key = `${start}/${w}/${color}`
      const existing = previous.get(key)
      if (existing !== undefined) { existing.h += h; next.set(key, existing) }
      else { const rect = { x: start, y, w, h, color }; rectangles.push(rect); next.set(key, rect) }
    }
    previous = next
  }
  const paths = new Map<string, string>()
  for (const r of rectangles) paths.set(r.color, (paths.get(r.color) ?? '') + `M${r.x} ${r.y}h${r.w}v${r.h}h-${r.w}z`)
  return [...paths].map(([color, d]) => {
    const alpha = parseInt(color.slice(6), 16)
    return `<path fill="#${color.slice(0, 6)}"${alpha === 255 ? '' : ` fill-opacity="${Number((alpha / 255).toFixed(4))}"`} d="${d}"/>`
  }).join('')
}

/** PNG-only workflow: empty and unchanged columns need no user sidecar. */
export const readCharacterSheet = async (bytes: Uint8Array): Promise<CharacterSheet> => {
  const { rgba } = decodePng(bytes, SHEET.width, SHEET.height)
  const columns: Column[] = []
  for (let col = 0; col < COLUMNS.length; col += 1) {
    const pixels = columnPixels(rgba, col)
    let visible = false
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i] !== 0) { visible = true; break }
    if (!visible) { columns.push({ status: 'empty', poses: [] }); continue }
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', pixels))
    const hash = Array.from(digest, v => v.toString(16).padStart(2, '0')).join('')
    if (hash === ORIGINAL_COLUMNS[col]) { columns.push({ status: 'original', poses: [] }); continue }
    columns.push({ status: 'custom', poses: SAMPLE_STEPS.map((step, i) => POSES.map((_, row) => vectorPose(pixels, row, step, i === 1 || i === 3))) })
  }
  return { columns, extras: [8, 9].filter(col => columns[col]?.status === 'custom') }
}

/** Fail softly for a missing, inaccessible, corrupt or wrong-size PNG; log once. */
export async function loadCharacterSheet($: EngineInterface): Promise<CharacterSheet | undefined> {
  try {
    const home = (await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME'))
    if (!home) throw new Error('No home folder')
    const { base64 } = await $.fs.read(`${home.replace(/\\/g, '/')}/${CHARACTER_SHEET_FILE}`, { as: 'bytes' })
    if (base64.length > Math.ceil(2 * 1024 * 1024 / 3) * 4) throw new Error('Character PNG exceeds 2 MiB')
    const binary = atob(base64), bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
    return await readCharacterSheet(bytes)
  } catch (error) {
    // No sheet is the normal case: stay quiet and keep the built-in bunnies.
    if (/ENOENT|not found|no such file/i.test(error instanceof Error ? error.message : String(error))) return undefined
    $.ui.log(`pixel-office-codex: character sheet unavailable; built-in characters retained (${error instanceof Error ? error.message : String(error)})`)
    return undefined
  }
}

/** Stable rotation by the existing look number: cast, extra1, extra2 (filled only). */
export const characterColumn = (sheet: CharacterSheet, walker: OfficeWalker): number => {
  if (walker.kind === 'main') return 0
  if (walker.kind === 'janitor') return 7
  const cast = COLUMNS.indexOf(walker.cast)
  const choices = [cast, ...sheet.extras]
  return choices[walker.look % choices.length] ?? cast
}

/** A frame-local reference set; all expensive decoding and conversion is cached. */
export const characterFrame = (sheet: CharacterSheet | undefined): {
  draw: (body: string, walker: OfficeWalker) => string
  defs: (available: number) => string
} => {
  const used = new Map<string, { col: number; row: number }>()
  return {
    draw: (body, walker) => {
      if (sheet === undefined) return body
      const col = characterColumn(sheet, walker)
      if (sheet.columns[col]?.status !== 'custom') return body
      const hasBook = body.includes('href="#rd"')
      const drawn = body.replace(POSE_USE, (_, pose: typeof POSES[number]) => {
        const id = `cs${col}${pose}`
        used.set(id, { col, row: POSES.indexOf(pose) })
        return `href="#${id}"`
      })
      // The book belongs to the editable cell; chairs, mugs and cart remain props.
      return hasBook ? drawn.replace(/<use href="#book"[^>]*\/>/g, '') : drawn
    },
    defs: available => {
      if (sheet === undefined || used.size === 0) return ''
      const budget = Math.min(MAX_ADDED_MARKUP, available)
      for (let quality = 0; quality < SAMPLE_STEPS.length; quality += 1) {
        const shared = new Map<string, string>()
        const body = [...used].map(([id, { col, row }]) => {
          const paths = sheet.columns[col]?.poses[quality]?.[row] ?? '', existing = shared.get(paths)
          if (existing !== undefined) return `<g id="${id}"><use href="#${existing}"/></g>`
          shared.set(paths, id)
          return `<g id="${id}" transform="translate(${SHEET.left} ${SHEET.top}) scale(.25)" shape-rendering="crispEdges">${paths}</g>`
        }).join('')
        const defs = `<defs>${body}</defs>`
        if (defs.length <= budget) return defs
      }
      // Only an already near-limit room reaches this; the caller retries vectors.
      throw new Error('Character frame exceeds the backdrop SVG limit')
    },
  }
}
