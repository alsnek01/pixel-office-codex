import { POSES, SHEET } from './sheet-layout'
import type { SheetPose } from './sheet-layout'

export const VECTOR_FILE_LIMIT = 512 * 1024
export const VECTOR_POSE_LIMIT = 12 * 1024
type Node = { tag: string; attrs: Record<string, string>; children: Node[]; start?: number; end?: number }
export type VectorPose = { tree: Node; before: number; geometryAfter: number; after: number; mouth: readonly [number, number] }
export type VectorCharacter = { poses: readonly VectorPose[] }
const OPTIONAL_HIDDEN = new Set(['eyes-closed', 'mouth-open', 'mouth-smile', 'mouth-chew-a', 'mouth-chew-b', 'cheek-chew-a', 'cheek-chew-b'])
const PARTS = new Set(['body', 'head', 'eyes-open', 'mouth', 'cheeks', 'cheek-base', 'arm-l', 'arm-r', ...OPTIONAL_HIDDEN])
const CHEW_POSES: ReadonlySet<SheetPose> = new Set(['fS', 'kF', 'kS'])
const TAGS = new Set(['svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'polygon', 'polyline', 'line'])
const NUM = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g
const ATTRS = new Set(['d', 'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'fill-rule', 'opacity', 'fill-opacity', 'stroke-opacity', 'transform', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height', 'points', 'x1', 'y1', 'x2', 'y2', 'id'])
const COLORS = new Set(('aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen none').split(' '))
const fail = (why: string): never => { throw new Error('Invalid character SVG: ' + why) }
const number = (n: number): string => String(Math.round(n * 10) / 10).replace(/^(-?)0\./, '$1.')
const numbers = (s: string): number[] => {
  if (s.replace(NUM, '').replace(/[\s,]/g, '') !== '') fail('non-numeric coordinate')
  const values = [...s.matchAll(NUM)].map(m => Number(m[0]))
  if (values.some(n => !Number.isFinite(n) || Math.abs(n) > 100_000)) fail('coordinate range')
  return values
}
const joinNumbers = (values: readonly number[]): string => values.map(number).join(' ').replace(/ (?=-)/g, '')
type Command = { cmd: string; values: number[] }
const ARITY: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }
/** Parse command arities before optimizing; never pass raw path text through. */
const commands = (d: string): Command[] => {
  const tokens = d.match(/[a-df-zA-DF-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? []
  if (d.replace(/[a-df-zA-DF-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g, '').replace(/[\s,]/g, '')) fail('path syntax')
  const out: Command[] = []
  let i = 0, cmd = ''
  while (i < tokens.length) {
    if (/^[A-Za-z]$/.test(tokens[i]!)) cmd = tokens[i++]!
    const count = ARITY[cmd.toUpperCase()]
    if (count === undefined || (!out.length && cmd.toUpperCase() !== 'M')) fail('path command')
    if (count === 0) { out.push({ cmd, values: [] }); cmd = ''; continue }
    const values = tokens.slice(i, i + count!).map(v => numbers(v)[0]!)
    if (values.length !== count || values.some(v => v === undefined)) fail('path arguments')
    if (cmd.toUpperCase() === 'A' && (values[0]! < 0 || values[1]! < 0 || ![0, 1].includes(values[3]!) || ![0, 1].includes(values[4]!))) fail('arc arguments')
    out.push({ cmd, values }); i += count!
    if (cmd === 'M') cmd = 'L'
    else if (cmd === 'm') cmd = 'l'
  }
  return out
}
const pathData = (d: string): string => {
  let x = 0, y = 0, sx = 0, sy = 0, out = ''
  for (const { cmd, values } of commands(d)) {
    const upper = cmd.toUpperCase(), relative = cmd !== upper
    if (upper === 'Z') { out += 'z'; x = sx; y = sy; continue }
    const absolute = [...values], local = [...values]
    const pairs = upper === 'A' ? [5] : upper === 'H' || upper === 'V' ? [] : Array.from({ length: values.length / 2 }, (_, i) => i * 2)
    for (const i of pairs) {
      if (relative) { absolute[i] = values[i]! + x; absolute[i + 1] = values[i + 1]! + y }
      else { local[i] = values[i]! - x; local[i + 1] = values[i + 1]! - y }
    }
    if (upper === 'H') { absolute[0] = relative ? values[0]! + x : values[0]!; local[0] = absolute[0]! - x }
    if (upper === 'V') { absolute[0] = relative ? values[0]! + y : values[0]!; local[0] = absolute[0]! - y }
    const a = upper + joinNumbers(absolute), b = upper.toLowerCase() + joinNumbers(local)
    out += b.length < a.length ? b : a
    if (upper === 'H') x = absolute[0]!
    else if (upper === 'V') y = absolute[0]!
    else { x = absolute[absolute.length - 2]!; y = absolute[absolute.length - 1]! }
    if (upper === 'M') { sx = x; sy = y }
  }
  return out
}
const transforms = (s: string): { kind: string; values: number[] }[] => {
  const out: { kind: string; values: number[] }[] = []
  let rest = s.trim()
  while (rest) {
    const m = /^(translate|scale|rotate|matrix)\s*\(([^()]*)\)\s*,?\s*/.exec(rest)
    if (!m) fail('transform')
    const values = numbers(m![2]!)
    const allowed: Record<string, number[]> = { translate: [1, 2], scale: [1, 2], rotate: [1, 3], matrix: [6] }
    if (!allowed[m![1]!]!.includes(values.length)) fail('transform arguments')
    out.push({ kind: m![1]!, values }); rest = rest.slice(m![0].length)
  }
  if (!out.length) fail('empty transform')
  return out
}
const attrValue = (key: string, value: string): string => {
  if (key === 'id') { if (!PARTS.has(value) && !POSES.includes(value as SheetPose)) fail('id'); return value }
  if (key === 'd') return pathData(value)
  if (key === 'transform') return transforms(value).map(t => `${t.kind}(${joinNumbers(t.values)})`).join(' ')
  if (key === 'fill' || key === 'stroke') {
    const lower = value.toLowerCase()
    if (!/^#(?:[a-f0-9]{3}|[a-f0-9]{4}|[a-f0-9]{6}|[a-f0-9]{8})$/.test(lower) && !COLORS.has(lower)) fail('color')
    return lower.replace(/^#([a-f\d])\1([a-f\d])\2([a-f\d])\3$/, '#$1$2$3')
  }
  const choices: Record<string, string[]> = { 'stroke-linecap': ['butt', 'round', 'square'], 'stroke-linejoin': ['miter', 'round', 'bevel'], 'fill-rule': ['nonzero', 'evenodd'] }
  if (choices[key]) { if (!choices[key]!.includes(value)) fail(key); return value }
  const values = numbers(value)
  if (key === 'points') { if (!values.length || values.length % 2) fail('points'); return joinNumbers(values) }
  if (values.length !== 1) fail(key)
  if (/opacity$/.test(key) && (values[0]! < 0 || values[0]! > 1)) fail(key)
  if (/^(?:r|rx|ry|width|height|stroke-width|stroke-miterlimit)$/.test(key) && values[0]! < 0) fail(key)
  return number(values[0]!)
}
const serialize = (node: Node, children = node.children.map(n => serialize(n)).join('')): string =>
  `<${node.tag}${Object.entries(node.attrs).map(([k, v]) => ` ${k}="${v}"`).join('')}${children ? `>${children}</${node.tag}>` : '/>'}`
const group = (attrs: Record<string, string>, children: Node[]): Node => ({ tag: 'g', attrs, children })

const optimize = (node: Node, inherited: Record<string, string> = {}): void => {
  // Hoist a common stroke only when every child declares it (no accidental inheritance).
  for (const key of ['stroke', 'stroke-width']) {
    const value = node.children[0]?.attrs[key]
    if (node.tag === 'g' && value !== undefined && node.children.length > 1 && node.children.every(n => n.attrs[key] === value)) {
      node.attrs[key] = value
      for (const child of node.children) delete child.attrs[key]
    }
  }
  for (const key of ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'fill-rule', 'fill-opacity', 'stroke-opacity']) {
    if (node.attrs[key] !== undefined && node.attrs[key] === inherited[key]) delete node.attrs[key]
  }
  if (node.attrs.opacity === '1') delete node.attrs.opacity
  const next = { ...inherited, ...node.attrs }
  for (const child of node.children) optimize(child, next)
  // A mirrored copy often repeats a preceding run of siblings verbatim.
  for (let i = 0; i < node.children.length; i += 1) {
    const mirror = node.children[i]!
    const n = mirror.children.length
    if (mirror.tag !== 'g' || !mirror.attrs.transform?.includes('scale(-1 1)') || !n || i < n) continue
    const earlier = node.children.slice(i - n, i)
    if (earlier.map(v => serialize(v)).join('') === mirror.children.map(v => serialize(v)).join('')) {
      node.children.splice(i - n, n, group({}, earlier)); i -= n - 1
      mirror.children = [group({}, mirror.children)]
    }
  }
}

type Matrix = readonly [number, number, number, number, number, number]
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]
const multiply = (a: Matrix, b: Matrix): Matrix => [a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1], a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3], a[0]*b[4]+a[2]*b[5]+a[4], a[1]*b[4]+a[3]*b[5]+a[5]]
const matrixOf = (text?: string): Matrix => {
  let out = IDENTITY
  for (const { kind, values: v } of text ? transforms(text) : []) {
    let next: Matrix = IDENTITY
    if (kind === 'translate') next = [1, 0, 0, 1, v[0]!, v[1] ?? 0]
    if (kind === 'scale') next = [v[0]!, 0, 0, v[1] ?? v[0]!, 0, 0]
    if (kind === 'matrix') next = v as unknown as Matrix
    if (kind === 'rotate') {
      const a = v[0]! * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), x = v[1] ?? 0, y = v[2] ?? 0
      next = [c, s, -s, c, x - c*x + s*y, y - s*x - c*y]
    }
    out = multiply(out, next)
  }
  return out
}
/** Mouth bounds use control points too; sufficient for the food's local anchor. */
const mouthAnchor = (root: Node): readonly [number, number] => {
  const points: [number, number][] = []
  const visit = (node: Node, parent: Matrix, active: boolean): void => {
    const m = multiply(parent, matrixOf(node.attrs.transform)), on = active || node.attrs.id === 'mouth'
    const add = (x: number, y: number): void => { points.push([m[0]*x+m[2]*y+m[4], m[1]*x+m[3]*y+m[5]]) }
    if (on) {
      const a = node.attrs
      if (a.cx !== undefined) add(Number(a.cx), Number(a.cy ?? 0))
      if (a.x !== undefined) add(Number(a.x) + Number(a.width ?? 0)/2, Number(a.y ?? 0) + Number(a.height ?? 0)/2)
      if (a.d !== undefined) {
        let x = 0, y = 0, sx = 0, sy = 0
        for (const { cmd, values: v } of commands(a.d)) {
          const u = cmd.toUpperCase(), rel = cmd !== u
          if (u === 'Z') { x = sx; y = sy; continue }
          if (u === 'H') x = v[0]! + (rel ? x : 0)
          else if (u === 'V') y = v[0]! + (rel ? y : 0)
          else {
            const ox = x, oy = y
            for (let i = u === 'A' ? 5 : 0; i < v.length; i += 2) { x = v[i]! + (rel ? ox : 0); y = v[i+1]! + (rel ? oy : 0); add(x, y) }
          }
          add(x, y)
          if (u === 'M') { sx = x; sy = y }
        }
      }
    }
    for (const child of node.children) visit(child, m, on)
  }
  visit(root, IDENTITY, false)
  if (!points.length) return [8, 11]
  return [SHEET.left + (Math.min(...points.map(p => p[0])) + Math.max(...points.map(p => p[0]))) / 32,
    SHEET.top + (Math.min(...points.map(p => p[1])) + Math.max(...points.map(p => p[1]))) / 32]
}

const animateParts = (root: Node, pose: SheetPose): Node => {
  const parts = new Map<string, Node>()
  const collect = (node: Node): void => { if (node.attrs.id) parts.set(node.attrs.id, node); node.children.forEach(collect) }
  collect(root)
  const chewA = parts.get('mouth-chew-a'), chewB = parts.get('mouth-chew-b')
  const chewFrames = CHEW_POSES.has(pose) && chewA?.children.length && chewB?.children.length ? [chewA, chewB] : []
  const cheekFrames = Boolean(parts.get('cheek-chew-a')?.children.length && parts.get('cheek-chew-b')?.children.length)
  const plain = (node: Node): Node => ({ ...node, attrs: Object.fromEntries(Object.entries(node.attrs).filter(([key]) => key !== 'id')), children: node.children.map(plain) })
  const part = (node: Node): Node => group({ class: 'vp-' + node.attrs.id }, [plain(node)])
  const visit = (node: Node): Node[] => {
    const id = node.attrs.id
    if (pose === 'kB' && (id === 'arm-l' || id === 'arm-r')) return []
    if (id && node.children.length === 0) return []
    // A replaceable face is visible through the rest gate when the cheek pair takes over.
    if (id === 'cheek-base') return chewFrames.length && cheekFrames ? [group({ class: 'chew-rest' }, [part(node)])] : [part(node)]
    if ((id === 'cheek-chew-a' || id === 'cheek-chew-b') && chewFrames.length && cheekFrames) return [group({ class: 'chew-gate' }, [part(node)])]
    if (id && OPTIONAL_HIDDEN.has(id)) return []
    if (id === 'eyes-open') {
      const closed = parts.get('eyes-closed')
      return [group({ class: 'expression-base' }, [group({ class: 'vp-blink-open' }, [part(node)]), ...(closed ? [group({ class: 'vp-blink-closed' }, [part(closed)])] : [])]),
        ...(closed ? [group({ class: 'snack-happy' }, [part(closed)])] : [])]
    }
    if (id === 'mouth') {
      const smile = parts.get('mouth-smile')
      const chew = chewFrames.length ? [...chewFrames.map(part), group({ class: 'vp-chew-pause' }, [part(node)])] : [group({ class: 'vp-mumble' }, [part(node)])]
      return [group({ class: 'expression-base' }, [group({ class: 'chew-rest' }, [part(node)]), group({ class: 'chew-gate' }, chew)]),
        group({ class: 'snack-happy' }, [part(smile ?? node)])]
    }
    // Faint blush scaling read as flicker next to drawn chew mouths; keep it still there.
    if (id === 'cheeks') return chewFrames.length ? [part(node)] : [group({ class: 'chew-rest' }, [part(node)]), group({ class: 'chew-gate' }, [group({ class: 'vp-puff' }, [part(node)])])]
    const attrs = { ...node.attrs }; delete attrs.id
    const children = node.children.flatMap(visit)
    // Process nested expressions before applying the legacy head puff.
    if (id === 'head' && CHEW_POSES.has(pose) && !chewFrames.length) {
      const head = group({ class: 'vp-head' }, [{ ...node, attrs, children }])
      return [group({ class: 'chew-rest' }, [head]), group({ class: 'chew-gate' }, [group({ class: 'vp-face-puff' }, [head])])]
    }
    if (id) attrs.class = 'vp-' + id
    return [{ ...node, attrs, children }]
  }
  return visit(root)[0]!
}

/** A small non-DOM parser. Only validated, reconstructed attributes reach Backdrop. */
export const readVectorCharacter = (source: string): VectorCharacter => {
  if (source.length > VECTOR_FILE_LIMIT || new TextEncoder().encode(source).length > VECTOR_FILE_LIMIT) fail('file exceeds 512 KiB')
  // Comments/declarations/entities are unnecessary in this interchange format.
  if (/[&\u0000-\u0008\u000b\u000c\u000e-\u001f]|<!|<\?/.test(source)) fail('entities or declarations')
  const stack: Node[] = [], roots: Node[] = []
  let offset = 0, count = 0
  const tags = /<[^<>]*>/g
  for (const match of source.matchAll(tags)) {
    if (source.slice(offset, match.index).trim()) fail('text')
    const raw = match[0]; offset = match.index + raw.length
    const closing = /^<\/([a-z]+)\s*>$/.exec(raw)
    if (closing) {
      const node = stack.pop()
      if (!node || node.tag !== closing[1]) fail('unbalanced tags')
      node!.end = offset; continue
    }
    const opening = /^<([a-z]+)([\s\S]*?)(\/?)>$/.exec(raw)
    if (!opening || !TAGS.has(opening[1]!)) fail('element')
    const tag = opening![1]!, attrs: Record<string, string> = {}, body = opening![2]!
    let at = 0
    const attr = /\s+([A-Za-z][\w:-]*)\s*=\s*(?:"([^"<>]*)"|'([^'<>]*)')/g
    for (const m of body.matchAll(attr)) {
      if (m.index !== at) fail('attribute syntax')
      const key = m[1]!, value = m[2] ?? m[3]!
      if (Object.prototype.hasOwnProperty.call(attrs, key)) fail('duplicate attribute')
      if (tag === 'svg' && (key === 'xmlns' || key === 'viewBox')) attrs[key] = value
      else if (key === 'display') attrs[key] = value
      else { if (!ATTRS.has(key)) fail('attribute ' + key); attrs[key] = attrValue(key, value) }
      at = m.index + m[0].length
    }
    if (body.slice(at).trim()) fail('attribute syntax')
    if (attrs.display !== undefined) {
      // Delivered optional expressions use this marker; strip it, never emit display input.
      if (tag !== 'g' || !OPTIONAL_HIDDEN.has(attrs.id ?? '') || attrs.display !== 'none') fail('display')
      delete attrs.display
    }
    if (attrs.id && tag !== 'g') fail('part must be a group')
    if (++count > 12_000 || stack.length > 32) fail('tree complexity')
    const node: Node = { tag, attrs, children: [], start: match.index, end: offset }
    const parent = stack[stack.length - 1]
    if (parent) { if (parent.tag !== 'g' && parent.tag !== 'svg') fail('shape children'); parent.children.push(node) }
    else roots.push(node)
    if (tag === 'svg' && parent) fail('nested svg')
    if (!opening![3]) stack.push(node)
  }
  if (stack.length || source.slice(offset).trim() || roots.length !== 1) fail('document')
  const root = roots[0]!
  if (root.tag !== 'svg' || root.attrs.viewBox !== '0 0 288 4608' || (root.attrs.xmlns !== undefined && root.attrs.xmlns !== 'http://www.w3.org/2000/svg')) fail('root geometry')
  if (Object.keys(root.attrs).some(key => key !== 'viewBox' && key !== 'xmlns')) fail('root attributes')
  if (root.children.length !== POSES.length) fail('12 poses required')
  const poses = root.children.map((node, i): VectorPose => {
    if (node.tag !== 'g' || node.attrs.id !== POSES[i]) fail('pose order')
    const t = transforms(node.attrs.transform ?? '')
    if (t.length !== 1 || t[0]!.kind !== 'translate' || t[0]!.values[0] !== 0 || (t[0]!.values[1] ?? 0) !== i * 384) fail('pose offset')
    const seen = new Set<string>()
    const validate = (child: Node): void => {
      const id = child.attrs.id
      if (id) { if (!PARTS.has(id) || seen.has(id)) fail('duplicate or misplaced part'); seen.add(id) }
      child.children.forEach(validate)
    }
    node.children.forEach(validate)
    for (const required of ['body', 'head', 'eyes-open', 'mouth', ...(['kF', 'kS'].includes(POSES[i]!) ? ['arm-l', 'arm-r'] : [])]) if (!seen.has(required)) fail('missing ' + required)
    const before = node.end! - node.start!
    if (before > VECTOR_POSE_LIMIT) fail('pose exceeds 12 KiB')
    delete node.attrs.id; delete node.attrs.transform
    const mouth = mouthAnchor(node)
    optimize(node, { fill: 'black', stroke: 'none', 'stroke-width': '1', 'stroke-linecap': 'butt', 'stroke-linejoin': 'miter', 'stroke-miterlimit': '4', 'fill-rule': 'nonzero', 'fill-opacity': '1', 'stroke-opacity': '1' })
    const geometryAfter = vectorDefinitions([{ id: 'cs0' + POSES[i], pose: { tree: node, before, geometryAfter: 0, after: 0, mouth } }]).length
    return { tree: animateParts(node, POSES[i]!), before, geometryAfter, after: 0, mouth }
  })
  for (const [i, pose] of poses.entries()) pose.after = vectorDefinitions([{ id: 'cs0' + POSES[i], pose }]).length
  return { poses }
}

// Parsed pose trees are immutable after preparation; planning reuses them across
// many scene-clock samples. Do not sort and serialize their attributes per sample.
const vectorKeys = new WeakMap<Node, string>()

/** Share exact subtrees (including mirrored halves) and paths across only used poses. */
export const vectorDefinitions = (used: readonly { id: string; pose: VectorPose }[]): string => {
  const counts = new Map<string, number>(), cache = vectorKeys
  const keyOf = (n: Node): string => { let key = cache.get(n); if (key === undefined) { key = serialize({ ...n, attrs: Object.fromEntries(Object.entries(n.attrs).sort(([a], [b]) => a.localeCompare(b))) }, n.children.map(keyOf).join('')); cache.set(n, key) } return key }
  const count = (n: Node): void => { const key = keyOf(n); counts.set(key, (counts.get(key) ?? 0) + 1); n.children.forEach(count) }
  used.forEach(({ pose }) => count(pose.tree))
  // A shared parent is emitted once. Its children must not be counted once
  // per original pose too, otherwise single-use parts gain redundant wrappers.
  const references = new Map<string, number>(), expanded = new Set<string>()
  const reference = (node: Node): void => {
    const key = keyOf(node)
    references.set(key, (references.get(key) ?? 0) + 1)
    if ((counts.get(key) ?? 0) > 1 && key.length > 90) {
      if (expanded.has(key)) return
      expanded.add(key)
    }
    node.children.forEach(reference)
  }
  used.forEach(({ pose }) => reference(pose.tree))
  const aliases = new Map<string, string>(), defs: string[] = []
  const emit = (node: Node): string => {
    const key = keyOf(node)
    if ((references.get(key) ?? 0) > 1 && key.length > 90) {
      let id = aliases.get(key)
      if (!id) { id = 'vp' + aliases.size; aliases.set(key, id); defs.push(serialize({ ...node, attrs: { id, ...node.attrs } }, node.children.map(emit).join(''))) }
      return `<use href="#${id}"/>`
    }
    return serialize(node, node.children.map(emit).join(''))
  }
  const poses = used.map(({ id, pose }) => `<g id="${id}" transform="translate(-1 -2) scale(.0625)" shape-rendering="geometricPrecision">${emit(pose.tree)}</g>`).join('')
  return defs.join('') + poses
}
