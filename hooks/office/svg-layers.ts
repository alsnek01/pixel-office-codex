export const SVG_LAYER_LIMIT = 122_000
// Normal overflow is fixed room + actors. Exceptional noisy high-resolution
// art may need more whole-subtree documents, fixed for the complete timeline.
export const SVG_LAYER_COUNT = 16
const TIMING_RESERVE = 2048
type Element = { open: string; body: string; close: string; whole: string }

// Every layer is an isolated document. Retain rules for its reachable classes
// and named animations only; repeating other people's programs can exceed the
// budget even when a single exact RGBA cell fits comfortably by itself.
const localCss = (css: string, markup: string): string => {
  const classes = new Set(['night', 'day', 'dawn', 'dusk'])
  for (const match of markup.matchAll(/class="([^"]+)"/g)) for (const cls of (match[1] ?? '').split(/\s+/)) classes.add(cls)
  const frames: { name: string; rule: string }[] = []
  const rules = (source: string): string => {
    let out = '', cursor = 0
    while (cursor < source.length) {
      const open = source.indexOf('{', cursor)
      if (open < 0) break
      const selector = source.slice(cursor, open)
      let depth = 1, end = open + 1
      while (depth > 0 && end < source.length) {
        if (source[end] === '{') depth += 1
        if (source[end] === '}') depth -= 1
        end += 1
      }
      const body = source.slice(open + 1, end - 1), rule = source.slice(cursor, end)
      const name = selector.match(/^@keyframes\s+([\w-]+)/)?.[1]
      if (name !== undefined) frames.push({ name, rule })
      else if (selector.startsWith('@media')) { const kept = rules(body); if (kept !== '') out += selector + '{' + kept + '}' }
      else {
        const needed = [...selector.matchAll(/\.([\w-]+)/g)].map(m => m[1] ?? '')
        if (needed.length === 0 || needed.some(cls => classes.has(cls))) out += rule
      }
      cursor = end
    }
    return out
  }
  const kept = rules(css), referenced = new Set((kept + markup).match(/[\w-]+/g) ?? [])
  return frames.filter(frame => referenced.has(frame.name)).map(frame => frame.rule).join('') + kept
}

/** Prune styles even when the complete document is still over budget. */
export const compactSvgStyles = (svg: string): string => svg.replace(/<style>([\s\S]*?)<\/style>/g,
  (_style, css: string) => '<style>' + localCss(css, svg.replace(/<style>[\s\S]*?<\/style>/g, '')) + '</style>')

// Only our generated, well-formed markup enters here. Keep whole subtrees in
// painter order; CSS and referenced definitions are local to every document.
const elements = (source: string): Element[] => {
  const out: Element[] = []
  let depth = 0, start = 0, open = ''
  for (const match of source.matchAll(/<\/?[A-Za-z][^>]*>/g)) {
    const tag = match[0]
    if (depth === 0) { start = match.index; open = tag }
    depth += tag.startsWith('</') ? -1 : tag.endsWith('/>') ? 0 : 1
    if (depth === 0) out.push({ open, body: source.slice(start + open.length, match.index), close: tag.startsWith('</') ? tag : '', whole: source.slice(start, match.index + tag.length) })
  }
  return out
}

/** Split the ordered painting, never the pixels within a character pose. */
export const splitSvgLayers = (svg: string, _casts: ReadonlySet<string>, maxLayers = SVG_LAYER_COUNT, fixed = false): string[] | undefined => {
  const root = elements(svg)[0]
  if (root === undefined) return undefined
  const top = elements(root.body), definitions = new Map<string, string>()
  let styles = ''
  const paint: Element[] = []
  for (const node of top) {
    if (node.open === '<defs>') {
      for (const def of elements(node.body)) {
        const id = def.open.match(/\bid="([^"]+)"/)?.[1]
        if (id !== undefined) definitions.set(id, def.whole)
      }
    } else if (node.open === '<style>') styles += node.body
    else paint.push(node)
  }
  const refs = (body: string): string[] => [...body.matchAll(/(?:href="#|url\(#)([\w-]+)/g)].map(m => m[1] ?? '')
  const dependencies = new Map([...definitions].map(([id, body]) => [id, refs(body)]))
  // The room is already packed. Re-scan only references as a layer grows,
  // instead of repeatedly compacting hundreds of thousands of pixel commands.
  const document = (body: string): string => {
    const used = new Set<string>(), todo = refs(body + styles)
    while (todo.length > 0) {
      const id = todo.pop()
      if (id === undefined || used.has(id)) continue
      used.add(id); todo.push(...dependencies.get(id) ?? [])
    }
    const defs = [...definitions].filter(([id]) => used.has(id)).map(([, value]) => value).join('')
    return root.open + '<style>' + localCss(styles, body + defs) + '</style><defs>' + defs + '</defs>' + body + root.close
  }
  const result: string[] = []
  if (maxLayers === 1) {
    const packed = document(paint.map(node => node.whole).join(''))
    return packed.length <= SVG_LAYER_LIMIT - TIMING_RESERVE ? [packed] : undefined
  }
  if (fixed) {
    // Stable semantic documents, never repartitioned at a depth/seat boundary.
    for (const role of ['room', 'actors']) {
      const body = paint.filter(node => node.open.includes(`data-office-layer="${role}"`)).map(node => node.whole).join('')
      if (body === '') return undefined
      const packed = document(body)
      if (packed.length > SVG_LAYER_LIMIT - TIMING_RESERVE) return undefined
      result.push(packed)
    }
    return result
  }
  let body = '', packed = ''
  const append = (node: Element, before = '', after = ''): boolean => {
    const whole = before + node.whole + after
    const candidate = document(body + whole)
    if (candidate.length <= SVG_LAYER_LIMIT - TIMING_RESERVE) { body += whole; packed = candidate; return true }
    const alone = document(whole)
    if (alone.length <= SVG_LAYER_LIMIT - TIMING_RESERVE) {
      if (packed !== '') result.push(packed)
      if (result.length >= maxLayers) return false
      body = whole; packed = alone
      return true
    }
    // A walking definition can contain several future poses. Expand its uses
    // with their original transforms/timing before choosing a document break.
    const ref = node.open.match(/^<use\b[^>]*href="#([^"]+)"/)
    if (ref !== null && !ref[1]?.startsWith('cs')) {
      const definition = definitions.get(ref[1] ?? '')
      if (definition === undefined) return false
      const x = node.open.match(/\bx="([^"]+)"/)?.[1] ?? '0', y = node.open.match(/\by="([^"]+)"/)?.[1] ?? '0'
      const attrs = node.open.replace(/^<use/, '<g').replace(/ href="[^"]+"| [xy]="[^"]+"/g, '').replace(/\/>$/, '>')
      const expanded = elements(definition.replace(/ id="[^"]+"/, ''))[0]
      return expanded !== undefined && append(expanded, before + attrs + `<g transform="translate(${x} ${y})">`, '</g></g>' + after)
    }
    if (!node.open.startsWith('<g') || /\bid="cs|class="rgbaPixels"/.test(node.open)) return false
    const children = elements(node.body)
    return children.length > 0 && children.every(child => append(child, before + node.open, node.close + after))
  }
  for (const node of paint) if (!append(node)) return undefined
  if (packed !== '') result.push(packed)
  return result
}
