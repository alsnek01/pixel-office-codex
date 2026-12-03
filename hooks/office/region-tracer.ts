import { paintSamples } from './character-palette'
import type { Sample } from './character-palette'
import { flatPalette } from './flat-palette'

export type TraceProfile = { colors: number; tolerance: number; speckArea?: number; speckContrast?: number; flat?: boolean; smoothing?: number; scale?: number }
type Point = { x: number; y: number }
type Edge = { start: number; end: number; direction: number }
const ALPHA_CUTOFF = 128
const CLOSE_COLOR = 40 * 40

const distance = (a: Point, b: Point): number => (a.x - b.x) ** 2 + (a.y - b.y) ** 2
const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
// Half-pixel coordinates become integers inside one scale(.5) group.
const number = (n: number): string => String(Math.round(n * 2))
const xy = (p: Point): string => `${number(p.x)} ${number(p.y)}`

// Follow directed cell edges with occupied pixels on the right. At a diagonal
// contact, turn right first: separate islands must not become a figure eight.
const contours = (mask: Uint8Array, width: number, height: number): Point[][] => {
  const stride = width + 1, edges: Edge[] = [], outgoing = new Map<number, number[]>()
  const edge = (start: number, end: number, direction: number): void => {
    const list = outgoing.get(start) ?? []
    list.push(edges.length); outgoing.set(start, list)
    edges.push({ start, end, direction })
  }
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const i = y * width + x, p = y * stride + x
    if (!mask[i]) continue
    if (y === 0 || !mask[i - width]) edge(p, p + 1, 0)
    if (x === width - 1 || !mask[i + 1]) edge(p + 1, p + stride + 1, 1)
    if (y === height - 1 || !mask[i + width]) edge(p + stride + 1, p + stride, 2)
    if (x === 0 || !mask[i - 1]) edge(p + stride, p, 3)
  }
  const seen = new Uint8Array(edges.length), loops: Point[][] = []
  for (let first = 0; first < edges.length; first += 1) {
    if (seen[first]) continue
    const loop: Point[] = []
    let at = first
    while (!seen[at]) {
      const current = edges[at]
      if (current === undefined) break
      seen[at] = 1
      loop.push({ x: current.start % stride, y: Math.floor(current.start / stride) })
      if (current.end === edges[first]?.start) break
      const next = outgoing.get(current.end) ?? []
      let best = -1, rank = 5
      for (const candidate of next) {
        const one = edges[candidate]
        if (seen[candidate] || one === undefined) continue
        const turn = (one.direction - current.direction + 4) % 4
        const priority = turn === 1 ? 0 : turn === 0 ? 1 : turn === 3 ? 2 : 3
        if (priority < rank) { best = candidate; rank = priority }
      }
      if (best < 0) break
      at = best
    }
    if (loop.length >= 4) loops.push(loop)
  }
  return loops
}

// Iterative Douglas-Peucker avoids recursion on adversarial noisy sheets.
const simplify = (points: Point[], tolerance: number): Point[] => {
  const keep = new Uint8Array(points.length), todo: [number, number][] = [[0, points.length - 1]]
  keep[0] = 1; keep[points.length - 1] = 1
  while (todo.length > 0) {
    const [from, to] = todo.pop() ?? [0, 0], a = points[from], b = points[to]
    if (a === undefined || b === undefined) continue
    let farthest = -1, error = tolerance * tolerance
    const length = distance(a, b)
    for (let i = from + 1; i < to; i += 1) {
      const p = points[i]
      if (p === undefined) continue
      const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / length))
      const d = distance(p, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) })
      if (d > error) { error = d; farthest = i }
    }
    if (farthest >= 0) { keep[farthest] = 1; todo.push([from, farthest], [farthest, to]) }
  }
  return points.filter((_, i) => keep[i])
}

const curve = (points: Point[], tolerance: number): string => {
  const todo: Point[][] = [points]
  let path = ''
  while (todo.length > 0) {
    const arc = todo.pop() ?? [], a = arc[0], b = arc[arc.length - 1]
    if (a === undefined || b === undefined) continue
    const chord = simplify(arc, tolerance)
    if (chord.length === 2) {
      const delta = { x: b.x - a.x, y: b.y - a.y }
      const relative = delta.x === 0 ? `v${number(delta.y)}` : delta.y === 0 ? `h${number(delta.x)}` : `l${xy(delta)}`
      const absolute = `L${xy(b)}`
      path += relative.length < absolute.length ? relative : absolute
      continue
    }
    const lengths = [0]
    for (let i = 1; i < arc.length; i += 1) lengths[i] = (lengths[i - 1] ?? 0) + Math.sqrt(distance(arc[i - 1] ?? a, arc[i] ?? b))
    const total = lengths[lengths.length - 1] ?? 1
    let cx = 0, cy = 0, denominator = 0
    arc.forEach((p, i) => {
      const t = (lengths[i] ?? 0) / total, s = 1 - t, weight = 2 * s * t
      cx += weight * (p.x - s * s * a.x - t * t * b.x)
      cy += weight * (p.y - s * s * a.y - t * t * b.y)
      denominator += weight * weight
    })
    const control = denominator === 0 ? mid(a, b) : { x: Math.round(cx / denominator * 2) / 2, y: Math.round(cy / denominator * 2) / 2 }
    let error = tolerance * tolerance, split = -1
    for (let i = 1; i < arc.length - 1; i += 1) {
      const t = (lengths[i] ?? 0) / total, s = 1 - t
      const d = distance(arc[i] ?? a, { x: s * s * a.x + 2 * s * t * control.x + t * t * b.x, y: s * s * a.y + 2 * s * t * control.y + t * t * b.y })
      if (d > error) { error = d; split = i }
    }
    if (split >= 0) { todo.push(arc.slice(split), arc.slice(0, split + 1)); continue }
    const absolute = `Q${xy(control)} ${xy(b)}`
    const relative = `q${xy({ x: control.x - a.x, y: control.y - a.y })} ${xy({ x: b.x - a.x, y: b.y - a.y })}`
    path += relative.length < absolute.length ? relative : absolute
  }
  return path
}

const outline = (loop: Point[], tolerance: number, smoothing = 0): string => {
  const first = loop[0]
  if (first === undefined) return ''
  // Two open arcs give a closed contour stable anchors instead of the degenerate
  // start=end segment. Tiny islands/holes retain a tighter error bound.
  let opposite = 1, farthest = 0, area = 0
  loop.forEach((p, i) => {
    const next = loop[(i + 1) % loop.length] ?? first
    area += p.x * next.y - next.x * p.y
    const d = distance(first, p)
    if (d > farthest) { farthest = d; opposite = i }
  })
  const thickness = Math.abs(area) / loop.length
  const epsilon = Math.min(tolerance, Math.max(.3, thickness * .65))
  // Smooth along the contour, never across the region: a thin dark strand's
  // two sides keep their width. Short loops use a smaller window for eyes.
  const radius = Math.min(Math.round(smoothing), Math.floor(loop.length / 12))
  const smooth = loop.map((p, i) => {
    if (radius === 0) return mid(p, loop[(i + 1) % loop.length] ?? first)
    let x = 0, y = 0, weight = 0
    for (let j = -radius; j <= radius; j += 1) {
      const q = loop[(i + j + loop.length) % loop.length] ?? p, w = radius + 1 - Math.abs(j)
      x += q.x * w; y += q.y * w; weight += w
    }
    return { x: x / weight, y: y / weight }
  })
  const start = smooth[0] ?? first
  return `M${xy(start)}` + curve(simplify(smooth.slice(0, opposite + 1), .2), epsilon) +
    curve(simplify([...smooth.slice(opposite), start], .2), epsilon) + 'z'
}

const colorDistance = (a: string, b: string): number => {
  let total = 0
  for (let i = 0; i < 6; i += 2) total += (parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) ** 2
  return total
}

// Merge small shading fragments into a touching, similar-colored region. A
// contrast gate protects facial marks; component area alone would erase eyes.
const mergeSpecks = (paints: (string | undefined)[], width: number, height: number, profile: TraceProfile): (string | undefined)[] => {
  const ids = new Int32Array(paints.length).fill(-1)
  const components: { paint: string; size: number; parent: number; neighbors: Set<number> }[] = []
  const neighbors = (i: number): number[] => [i % width > 0 ? i - 1 : -1, i % width < width - 1 ? i + 1 : -1,
    i >= width ? i - width : -1, i < width * (height - 1) ? i + width : -1]
  for (let i = 0; i < paints.length; i += 1) {
    const paint = paints[i]
    if (paint === undefined || ids[i] !== -1) continue
    const id = components.length, todo = [i]
    const component = { paint, size: 0, parent: id, neighbors: new Set<number>() }
    ids[i] = id
    for (let at = 0; at < todo.length; at += 1) {
      component.size += 1
      for (const n of neighbors(todo[at] ?? i)) if (n >= 0 && ids[n] === -1 && paints[n] === paint) { ids[n] = id; todo.push(n) }
    }
    components.push(component)
  }
  ids.forEach((id, i) => {
    if (id < 0) return
    for (const n of neighbors(i)) {
      const other = ids[n] ?? -1
      if (other >= 0 && other !== id) components[id]?.neighbors.add(other)
    }
  })
  const root = (id: number): number => {
    let c = components[id]
    while (c !== undefined && c.parent !== id) { id = c.parent; c = components[id] }
    return id
  }
  const ordered = components.map((_, i) => i).sort((a, b) => (components[a]?.size ?? 0) - (components[b]?.size ?? 0))
  for (const id of ordered) {
    const c = components[id]
    if (c === undefined || c.parent !== id || c.size > (profile.speckArea ?? 12)) continue
    let best = -1, error = (profile.speckContrast ?? 70) ** 2
    for (const adjacent of c.neighbors) {
      const other = root(adjacent), next = components[other]
      if (next === undefined || other === id || next.size < c.size) continue
      const d = colorDistance(c.paint, next.paint)
      if (d < error) { best = other; error = d }
    }
    const next = components[best]
    if (next !== undefined) {
      c.parent = best; next.size += c.size
      for (const adjacent of c.neighbors) next.neighbors.add(adjacent)
    }
  }
  return paints.map((paint, i) => paint === undefined ? undefined : components[root(ids[i] ?? -1)]?.paint)
}

// A later layer will repaint enclosed details. Fill those holes now, avoiding
// duplicate boundaries and dark AA seams; actual transparent holes stay open.
const underpaint = (mask: Uint8Array, ranks: Int16Array, rank: number, width: number, height: number): Uint8Array => {
  const out = mask.slice(), seen = mask.slice()
  for (let i = 0; i < mask.length; i += 1) {
    if (seen[i]) continue
    const todo = [i]
    let covered = true
    seen[i] = 1
    for (let at = 0; at < todo.length; at += 1) {
      const p = todo[at] ?? i, x = p % width, y = Math.floor(p / width)
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1 || (ranks[p] ?? -1) < rank) covered = false
      for (const n of [x > 0 ? p - 1 : -1, x < width - 1 ? p + 1 : -1, y > 0 ? p - width : -1, y < height - 1 ? p + width : -1]) {
        if (n >= 0 && !seen[n]) { seen[n] = 1; todo.push(n) }
      }
    }
    if (covered) for (const p of todo) out[p] = 1
  }
  return out
}

/** Opaque, antialiased region paths in sheet pixels; no DOM or image elements. */
export const prepareRegionTrace = (rgba: Uint8Array, width: number, height: number, profile: TraceProfile): ((tolerance: number) => string) => {
  if (width <= 0 || height <= 0 || rgba.length !== width * height * 4) throw new Error('Invalid character cell')
  const mask = new Uint8Array(width * height), grid: (Sample | undefined)[] = new Array(width * height)
  for (let i = 0; i < mask.length; i += 1) mask[i] = (rgba[i * 4 + 3] ?? 0) >= ALPHA_CUTOFF ? 1 : 0
  // Do not erode/dilate the whole outline: that deletes 1px eyes/hair or fattens
  // fingers. Close only a partially covered 1px notch with three opaque sides.
  const closed = mask.slice()
  for (let y = 1; y < height - 1; y += 1) for (let x = 1; x < width - 1; x += 1) {
    const i = y * width + x
    if (!mask[i] && (rgba[i * 4 + 3] ?? 0) >= 64 &&
      (mask[i - 1] ?? 0) + (mask[i + 1] ?? 0) + (mask[i - width] ?? 0) + (mask[i + width] ?? 0) >= 3) closed[i] = 1
  }
  const samples: Sample[] = []
  for (let i = 0; i < closed.length; i += 1) if (closed[i]) {
    const at = i * 4
    const sample: Sample = { rgb: [rgba[at] ?? 0, rgba[at + 1] ?? 0, rgba[at + 2] ?? 0], alpha: 1 }
    grid[i] = sample; samples.push(sample)
  }
  if (samples.length === 0) return () => ''
  if (!profile.flat) paintSamples(samples, profile.colors)
  const flat = profile.flat ? flatPalette(rgba, width, height, profile.colors) : undefined
  const paints = flat?.paints ?? grid.map(sample => sample?.paint), clean = paints.slice()
  // Remove only isolated, low-contrast interior specks. High-contrast eyes,
  // mouth, highlights and 1px outlines survive even without equal neighbours.
  for (let y = 1; y < height - 1; y += 1) for (let x = 1; x < width - 1; x += 1) {
    const i = y * width + x, paint = paints[i]
    if (paint === undefined) continue
    const counts = new Map<string, number>()
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dy === 0) continue
      const neighbor = paints[i + dy * width + dx]
      if (neighbor !== undefined) counts.set(neighbor, (counts.get(neighbor) ?? 0) + 1)
    }
    if ((counts.get(paint) ?? 0) > 1 || [...counts.values()].reduce((a, b) => a + b, 0) < 8) continue
    for (const [other, count] of counts) if (count >= 5 && colorDistance(paint, other) < CLOSE_COLOR) clean[i] = other
  }
  const merged = mergeSpecks(clean, width, height, flat?.clean ? { ...profile, speckContrast: 10 } : profile)
  const regions = new Map<string, { mask: Uint8Array; area: number }>()
  merged.forEach((paint, i) => {
    if (paint === undefined) return
    let region = regions.get(paint)
    if (region === undefined) { region = { mask: new Uint8Array(closed.length), area: 0 }; regions.set(paint, region) }
    region.mask[i] = 1; region.area += 1
  })
  const ordered = [...regions].sort((a, b) => b[1].area - a[1].area)
  if (flat !== undefined) {
    // Cel outlines are the underlay. Tracing the same thin ring around every
    // fill doubles boundaries and turns tiny fitting errors into cracks.
    const area = ordered.reduce((sum, [, region]) => sum + region.area, 0)
    const ink = ordered.filter(([, region]) => region.area > area * .035)
      .sort((a, b) => parseInt(a[0].slice(0, 2), 16) + parseInt(a[0].slice(2, 4), 16) + parseInt(a[0].slice(4, 6), 16) -
        parseInt(b[0].slice(0, 2), 16) - parseInt(b[0].slice(2, 4), 16) - parseInt(b[0].slice(4, 6), 16))[0]
    if (ink !== undefined) { ordered.splice(ordered.indexOf(ink), 1); ordered.unshift(ink) }
  }
  const rankOf = new Map(ordered.map(([paint], i) => [paint, i]))
  const ranks = Int16Array.from(merged, paint => paint === undefined ? -1 : rankOf.get(paint) ?? -1)
  const silhouetteLoops = contours(closed, width, height)
  const regionLoops = ordered.slice(1).map(([paint, region], i) => ({ paint, loops: contours(underpaint(region.mask, ranks, i + 1, width, height), width, height) }))
  const smoothing = flat?.clean ? .3 * (profile.scale ?? 1) : profile.smoothing
  const isClean = flat?.clean === true, base = ordered[0]?.[0]
  if (base === undefined) return () => ''
  return (requestedTolerance: number): string => {
    const tolerance = isClean ? requestedTolerance / 3 : requestedTolerance
    const pathOf = (loops: Point[][]): string => loops.map(loop => outline(loop, tolerance, smoothing)).join('')
    // Rounded overlap covers AA cracks; transparent holes remain in the clip.
    const silhouette = pathOf(silhouetteLoops)
    // characterFrame namespaces this clip after sharing identical poses.
    return `<g transform="scale(.5)" fill-rule="evenodd" stroke-linejoin="round" stroke-width="1.4"><defs><path id="tracedSilhouette" d="${silhouette}"/><clipPath id="tracedClip"><use href="#tracedSilhouette" clip-rule="evenodd"/></clipPath></defs><use href="#tracedSilhouette" fill="#${base}"/><g clip-path="url(#tracedClip)">` +
      regionLoops.map(({ paint, loops }) => `<path fill="#${paint}" stroke="#${paint}" d="${pathOf(loops)}"/>`).join('') + '</g></g>'
  }
}

/** One-shot API for fixtures and callers that do not need budget retries. */
export const traceRegions = (rgba: Uint8Array, width: number, height: number, profile: TraceProfile): string =>
  prepareRegionTrace(rgba, width, height, profile)(profile.tolerance)
