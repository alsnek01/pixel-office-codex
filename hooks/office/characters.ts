import type { EngineInterface } from 'claude-code'
import type { OfficeWalker } from '../../types'
import { decodePng } from './png'
import { CHARACTER_ID, CHARACTER_SHEET_FILE, COLUMNS, POSES, SHEET, HAPPY_ROWS, SHEET_MAX_ROWS, sheetGeometry } from './sheet-layout'
import { ORIGINAL_COLUMNS } from './sheet-reference'
import { paintSamples } from './character-palette'
import type { Sample } from './character-palette'
import { rgbaRuns } from './rgba-runs'
import { livingPose } from './override-life'
import { prepareRegionTrace } from './region-tracer'
import { readVectorCharacter, vectorDefinitions, VECTOR_FILE_LIMIT } from './vector-character'
import type { VectorCharacter } from './vector-character'

type Column = { status: 'empty' | 'original' } | { status: 'custom'; vector?: VectorCharacter; sourceScale?: number; happyRows?: ReadonlySet<number>; pose: (quality: number, row: number) => string }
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
// Preserve all samples first; reserve reduced colors for crowded motion.
const RGBA_PROFILES = [
  { step: 1, bits: 8, colors: 0 },
  { step: 1, bits: 8, colors: 256 }, { step: 1, bits: 8, colors: 128 },
  { step: 1, bits: 8, colors: 64 }, { step: 1, bits: 8, colors: 32 }, { step: 1, bits: 8, colors: 16 },
  { step: 2, bits: 8, colors: 128 }, { step: 2, bits: 8, colors: 64 }, { step: 2, bits: 8, colors: 32 },
  { step: 3, bits: 8, colors: 64 }, { step: 4, bits: 8, colors: 64 }, { step: 6, bits: 8, colors: 32 }, { step: 12, bits: 8, colors: 16 },
] as const
const PROFILES = [...RGBA_PROFILES, ...PIXEL_PROFILES] as const
export const CHARACTER_QUALITIES = PROFILES.length
const DETAIL_PRIORITY = new Map(['kF', 'kS', 'rd', 'kB'].map((pose, i) => [POSES.findIndex(one => one === pose), i]))
const POSE_USE = /href="#(fS|fA|fB|bS|bA|bB|sS|sA|kB|kF|kS|rd)"/g

const columnPixels = (rgba: Uint8Array, column: number, height: number, scale: number): Uint8Array => {
  const cellWidth = SHEET.cellWidth * scale, width = SHEET.width * scale
  const out = new Uint8Array(cellWidth * height * 4)
  for (let y = 0; y < height; y += 1) {
    const at = (y * width + column * cellWidth) * 4
    out.set(rgba.subarray(at, at + cellWidth * 4), y * cellWidth * 4)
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

const readColumn = async (pixels: Uint8Array, originalHash?: string, sourceScale = 1): Promise<Column> => {
  let visible = false
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i] !== 0) { visible = true; break }
  if (!visible) return emptyColumn
  if (originalHash !== undefined && sourceScale === 1) {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', pixels))
    const hash = Array.from(digest, v => v.toString(16).padStart(2, '0')).join('')
    if (hash === originalHash) return { status: 'original' }
  }
  // New characters cost only a PNG decode at startup. Cache SVG poses on first use.
  const cache = new Map<number, string>()
  // Reuse color segmentation/contours for tolerance retries, with bounded
  // per-column retention. SVG results remain cached for all requested poses.
  const traces = new Map<number, ReturnType<typeof prepareRegionTrace>>()
  const happyRows = new Set<number>()
  const cellWidth = SHEET.cellWidth * sourceScale, cellHeight = SHEET.cellHeight * sourceScale
  const cellSize = cellWidth * cellHeight * 4
  for (let row = POSES.length; row < SHEET_MAX_ROWS; row += 1) {
    for (let i = row * cellSize + 3; i < Math.min(pixels.length, (row + 1) * cellSize); i += 4) {
      if (pixels[i] !== 0) { happyRows.add(row); break }
    }
  }
  return {
    status: 'custom',
    sourceScale,
    happyRows,
    pose: (quality, row) => {
      const tier = sourceScale > 1 ? Math.min(quality, 3) : quality
      const key = tier * SHEET_MAX_ROWS + row
      const cached = cache.get(key)
      if (cached !== undefined) return cached
      if (sourceScale > 1) {
        const cell = pixels.subarray(row * cellSize, (row + 1) * cellSize)
        let trace = traces.get(row)
        if (trace === undefined) {
          trace = prepareRegionTrace(cell, cellWidth, cellHeight, {
            flat: true, scale: sourceScale, colors: 32, tolerance: .65 * sourceScale, smoothing: 1.5 * sourceScale,
            speckArea: 10 * sourceScale * sourceScale, speckContrast: 60,
          })
          if (traces.size >= 8) traces.delete(traces.keys().next().value ?? row)
          traces.set(row, trace)
        }
        const paths = trace(([.65, .95, 1.3, 1.7][tier] ?? .65) * sourceScale)
        if (tier === 3) traces.delete(row)
        const result = `<g transform="scale(${1 / sourceScale})">${paths}</g>`
        cache.set(key, result)
        return result
      }
      const profile = PROFILES[quality] ?? PROFILES[0]
      const cell = pixels.subarray(row * SHEET.cellWidth * SHEET.cellHeight * 4, (row + 1) * SHEET.cellWidth * SHEET.cellHeight * 4)
      const paths = 'bits' in profile
        ? rgbaRuns(cell, SHEET.cellWidth, SHEET.cellHeight, profile.bits, profile.step, profile.colors)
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

/** PNG workflow: empty and unchanged atlas columns need no user sidecar. */
export const readCharacterPng = (bytes: Uint8Array, width: number) => {
  if (bytes.length < 24) throw new Error('Missing PNG dimensions')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const actualWidth = view.getUint32(16), height = view.getUint32(20)
  const geometry = sheetGeometry(actualWidth, height, width === SHEET.width ? 10 : 1)
  return { ...decodePng(bytes, actualWidth, height), ...geometry }
}
export const readCharacterSheet = async (bytes: Uint8Array): Promise<CharacterSheet> => {
  const { rgba, height, scale } = readCharacterPng(bytes, SHEET.width)
  const columns = await Promise.all(COLUMNS.map((_, col) => readColumn(columnPixels(rgba, col, height, scale), ORIGINAL_COLUMNS[col], scale)))
  return sheetOf(columns, [...COLUMNS])
}

async function readPng($: EngineInterface, path: string): Promise<Uint8Array> {
  const { base64 } = await $.fs.read(path, { as: 'bytes' })
  if (base64.length > Math.ceil(24 * 1024 * 1024 / 3) * 4) throw new Error('Character PNG exceeds 24 MiB')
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
    .map(entry => entry.name).filter(name => /\.(png|svg)$/.test(name) && CHARACTER_ID.test(name.slice(0, -4))).sort()
  const columns: Column[] = COLUMNS.map(() => emptyColumn)
  const keys: string[] = [...COLUMNS]
  let skipped = 0
  if (names.includes(CHARACTER_SHEET_FILE)) {
    try {
      const atlas = await readCharacterSheet(await readPng($, `${directory}/${CHARACTER_SHEET_FILE}`))
      columns.splice(0, columns.length, ...atlas.columns)
    } catch (error) {
      $.ui.log(`pixel-office-codex: ${CHARACTER_SHEET_FILE}: ${error instanceof Error ? error.message : String(error)}; built-in characters retained`)
      skipped += 1
    }
  }
  for (const name of names) {
    if (name === CHARACTER_SHEET_FILE || !name.endsWith('.png')) continue
    const key = name.slice(0, -4)
    try {
      const bytes = await readPng($, `${directory}/${name}`)
      const original = COLUMNS.findIndex(column => column === key)
      const decoded = readCharacterPng(bytes, SHEET.cellWidth)
      const strip = await readColumn(decoded.rgba, ORIGINAL_COLUMNS[original], decoded.scale)
      if (strip.status !== 'custom') continue
      if (original < 0) {
        keys.push(key)
        columns.push(strip)
      } else {
        columns[original] = strip
      }
    } catch (error) {
      $.ui.log(`pixel-office-codex: ${name}: ${error instanceof Error ? error.message : String(error)}; built-in characters retained`)
      skipped += 1
    }
  }
  // SVG is read last so a valid vector wins; a bad one leaves its PNG intact.
  for (const name of names.filter(one => one.endsWith('.svg'))) {
    try {
      if ((entries.find(entry => entry.name === name)?.size ?? 0) > VECTOR_FILE_LIMIT) throw new Error('SVG exceeds 512 KiB')
      const { base64 } = await $.fs.read(directory + '/' + name, { as: 'bytes' })
      if (base64.length > Math.ceil(VECTOR_FILE_LIMIT / 3) * 4) throw new Error('SVG exceeds 512 KiB')
      const bytes = Uint8Array.from(atob(base64), ch => ch.charCodeAt(0))
      const vector = readVectorCharacter(new TextDecoder('utf-8').decode(bytes))
      const key = name.slice(0, -4), existing = keys.indexOf(key)
      const column: Column = { status: 'custom', vector, pose: () => '' }
      if (existing < 0) { keys.push(key); columns.push(column) }
      else columns[existing] = column
    } catch (error) {
      $.ui.log('pixel-office-codex: ' + name + ': ' + (error instanceof Error ? error.message : String(error)) + '; PNG or built-in character retained')
    }
  }
  if (skipped > 0) $.ui.log(`pixel-office-codex: skipped ${skipped} unreadable character PNG file(s)`)
  return columns.some(column => column.status === 'custom') ? sheetOf(columns, keys) : undefined
}

/** A frame-local reference set; all expensive decoding and conversion is cached. */
export const characterFrame = (sheet: CharacterSheet | undefined): {
  draw: (body: string, walker: OfficeWalker, settled?: boolean, expressions?: boolean, now?: number) => string
  defs: (available: number, quality?: number, keepPriority?: boolean) => string
} => {
  const used = new Map<string, { col: number; row: number; settled: boolean; main: boolean }>()
  return {
    draw: (body, walker, settled = false, expressions = false, now) => {
      if (sheet === undefined || walker.appearance === undefined) return body
      const col = sheet.keys.indexOf(walker.appearance)
      if (sheet.columns[col]?.status !== 'custom') return body
      const hasBook = body.includes('href="#rd"')
      let drawn = body.replace(POSE_USE, (_, pose: typeof POSES[number]) => {
        const id = `cs${col}${pose}`
        used.set(id, { col, row: POSES.indexOf(pose), settled: settled || used.get(id)?.settled === true, main: walker.kind === 'main' })
        return `href="#${id}"`
      })
      const column = sheet.columns[col]
      if (column?.status === 'custom' && column.vector !== undefined) {
        // The supplied kB cell uses the full y=368 baseline. The desk carrier
        // ends at the built-in seated feet (17.22), not standing feet (21).
        drawn = drawn.replace(/<use\b[^>]*href="#cs\d+kB"[^>]*\/>/g, tag => {
          const y = Number(tag.match(/ y="([^"]+)"/)?.[1] ?? 0) - 3.78
          return tag.replace(/ y="[^"]+"/g, '').replace('/>', ' y="' + Number(y.toFixed(3)) + '"/>')
        })
      }
      if (expressions && column?.status === 'custom') drawn = drawn.replace(/<use\b[^>]*href="#(cs\d+(kF|kS|fS))"[^>]*\/>/g, (tag, id: string, pose: 'kF' | 'kS' | 'fS') => {
        const row = HAPPY_ROWS[pose]
        if (row === undefined || !column.happyRows?.has(row)) return tag
        const happy = id + 'Happy'
        used.set(happy, { col, row, settled, main: walker.kind === 'main' })
        return `<g class="expression-base">${tag}</g><g class="expression-happy">${tag.replace(`href="#${id}"`, `href="#${happy}"`)}</g>`
      })
      if (settled && now !== undefined) drawn = drawn.replace(/<use\b[^>]*href="#cs\d+(fS|bS|sS|kB|kF|kS|rd)(?:Happy)?"[^>]*\/>/g,
        (tag, pose: typeof POSES[number]) => livingPose(tag, pose, walker, now))
      // The book belongs to the editable cell; chairs, mugs and cart remain props.
      return hasBook ? drawn.replace(/<use href="#book"[^>]*\/>/g, '') : drawn
    },
    defs: (available, forcedQuality, keepPriority = true) => {
      if (sheet === undefined || used.size === 0) return ''
      const pack = (quality: number, settledQuality: number, upgrades: ReadonlyMap<string, number> = new Map()): string | undefined => {
        const shared = new Map<string, string>()
        const vectors = [...used].flatMap(([id, { col, row }]) => {
          const column = sheet.columns[col]
          const pose = column?.status === 'custom' ? column.vector?.poses[row] : undefined
          return pose === undefined ? [] : [{ id, pose }]
        })
        let body = '<defs>' + vectorDefinitions(vectors)
        for (const [id, { col, row, settled, main }] of used) {
          const tier = forcedQuality !== undefined && keepPriority && (settled || main) ? 0 : upgrades.get(id) ?? (settled ? settledQuality : quality)
          const column = sheet.columns[col]
          if (column?.status === 'custom' && column.vector !== undefined) continue
          const hires = column?.status === 'custom' && (column.sourceScale ?? 1) > 1
          const step = hires ? 1 : PROFILES[tier]?.step ?? 1
          const paths = column?.status === 'custom' ? column.pose(tier, row) : ''
          const smooth = hires || tier < RGBA_PROFILES.length
          const key = smooth + ':' + step + ':' + paths
          const existing = shared.get(key)
          if (existing !== undefined) {
            body += `<g id="${id}"><use href="#${existing}"/></g>`
          } else {
            shared.set(key, id)
            const namespaced = smooth ? paths.replaceAll('tracedSilhouette', `${id}sil`).replaceAll('tracedClip', `${id}clip`) : paths
            body += `<g id="${id}" transform="translate(${SHEET.left} ${SHEET.top}) scale(${step / SHEET.scale})" shape-rendering="${smooth ? 'geometricPrecision' : 'crispEdges'}">${namespaced}</g>`
          }
        }
        // Exact repeated color regions (especially walking heads) share geometry.
        const paths = new Map<string, number>()
        const pattern = /<path fill="#[a-f\d]+" d="[^"]+"\/>/g
        for (const match of body.matchAll(pattern)) paths.set(match[0], (paths.get(match[0]) ?? 0) + 1)
        const aliases = new Map<string, string>()
        for (const [path, count] of paths) if (count > 1 && path.length > 70) aliases.set(path, `rgbaShared${aliases.size}`)
        body = body.replace(pattern, path => aliases.has(path) ? `<use href="#${aliases.get(path)}"/>` : path)
        body = body.replace('<defs>', '<defs>' + [...aliases].map(([path, id]) => path.replace('<path ', `<path id="${id}" `)).join('')) + '</defs>'
        return body.length <= available ? body : undefined
      }
      if (forcedQuality !== undefined) {
        const exact = pack(forcedQuality, forcedQuality)
        if (exact !== undefined) return exact
        throw new Error('Character quality exceeds the layer budget')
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

/** Vector metadata is cached at session start; this never touches the filesystem. */
export const vectorOf = (sheet: CharacterSheet | undefined, appearance: string | undefined): VectorCharacter | undefined => {
  const column = appearance === undefined ? undefined : sheet?.columns[sheet.keys.indexOf(appearance)]
  return column?.status === 'custom' ? column.vector : undefined
}
export const hasVectors = (sheet: CharacterSheet | undefined): boolean => sheet?.columns.some(c => c.status === 'custom' && c.vector !== undefined) === true
