// Lossless frame packing: keep only referenced definitions and visible cast
// branches, then share repeated inline styles. No geometry is simplified.
const motionRules = new Map<string, string>()

/** Group equal stops without changing offsets or interpolation. Duplicate offsets
 * retain their source order because CSS cascades declarations at those stops. */
export const compactMotionCss = (css: string): string => css.replace(
  /@keyframes ([\w-]+)\{((?:[^{}]+\{[^{}]*\})+)\}/g,
  (rule: string, name: string, body: string) => {
    const cached = motionRules.get(rule)
    if (cached !== undefined) return cached
    const stops = [...body.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    const offsets = stops.flatMap(stop => (stop[1] ?? '').split(',').map(offset => offset === 'from' ? 0 : offset === 'to' ? 100 : Number.parseFloat(offset)))
    if (new Set(offsets).size !== offsets.length) return rule
    const groups = new Map<string, string[]>()
    for (const stop of stops) {
      const value = stop[2] ?? '', keys = groups.get(value) ?? []
      keys.push(stop[1] ?? '')
      groups.set(value, keys)
    }
    const packed = `@keyframes ${name}{${[...groups].map(([value, keys]) => `${keys.join(',')}{${value}}`).join('')}}`
    // Bound dynamic walking clocks; static personality rules are reused often.
    if (motionRules.size >= 512) motionRules.delete(motionRules.keys().next().value!)
    motionRules.set(rule, packed)
    return packed
  },
)

export const compactSvg = (svg: string, casts: ReadonlySet<string>): string => {
  svg = svg.replace(/<style>([\s\S]*?)<\/style>/g, (_rule, css: string) => `<style>${compactMotionCss(css)}</style>`)
  const branch = /<g style="display:var\(--c-([\w-]+),none\)">/g
  const cuts: [number, number][] = []
  for (const match of svg.matchAll(branch)) {
    if (casts.has(match[1] ?? '')) continue
    const start = match.index, tail = svg.slice(start + match[0].length)
    let depth = 1
    for (const tag of tail.matchAll(/<\/?g\b[^>]*>/g)) {
      depth += tag[0].startsWith('</') ? -1 : tag[0].endsWith('/>') ? 0 : 1
      if (depth === 0) { cuts.push([start, start + match[0].length + tag.index + tag[0].length]); break }
    }
  }
  for (let i = cuts.length - 1; i >= 0; i -= 1) {
    const cut = cuts[i]
    if (cut !== undefined) svg = svg.slice(0, cut[0]) + svg.slice(cut[1])
  }
  const begin = svg.indexOf('<defs>'), end = svg.indexOf('</defs>', begin)
  if (begin >= 0 && end > begin) {
    const source = svg.slice(begin + 6, end), definitions = new Map<string, string>()
    let depth = 0, start = 0, id = ''
    for (const match of source.matchAll(/<\/?[A-Za-z][^>]*>/g)) {
      const tag = match[0]
      if (depth === 0) { start = match.index; id = tag.match(/\bid="([^"]+)"/)?.[1] ?? '' }
      depth += tag.startsWith('</') ? -1 : tag.endsWith('/>') ? 0 : 1
      if (depth === 0 && id !== '') definitions.set(id, source.slice(start, match.index + tag.length))
    }
    const used = new Set<string>()
    const refs = (body: string): string[] => [...body.matchAll(/(?:href="#|url\(#)([\w-]+)/g)].map(m => m[1] ?? '')
    const todo = refs(svg.slice(0, begin) + svg.slice(end + 7))
    while (todo.length > 0) {
      const next = todo.pop()
      if (next === undefined || used.has(next)) continue
      used.add(next)
      todo.push(...refs(definitions.get(next) ?? ''))
    }
    svg = svg.slice(0, begin + 6) + [...definitions].filter(([key]) => used.has(key)).map(([,body]) => body).join('') + svg.slice(end)
  }
  // Unclassed shapes have no local selector rules to override. Share their
  // repeated paint bundles, retaining inherited colors and inline styles.
  // Leave opacity and animation attributes alone: those control compositing.
  const paint = / (?:fill|stroke|stroke-width|stroke-linecap|stroke-linejoin)="[^"]+"/g
  const paints = new Map<string, number>()
  const paintOf = (tag: string): string => / (?:class|id)=/.test(tag) ? '' : (tag.match(paint) ?? []).join('')
  for (const match of svg.matchAll(/<(?:g|path|rect|ellipse|circle)\b[^>]*>/g)) {
    const key = paintOf(match[0])
    if (key !== '') paints.set(key, (paints.get(key) ?? 0) + 1)
  }
  const paintClasses = new Map<string, string>()
  const firstPaint = Math.max(-1, ...[...svg.matchAll(/\.q(\d+)\{/g)].map(m => Number(m[1]))) + 1
  for (const [key, count] of paints) if ((key.length - 9) * (count - 1) > 50) paintClasses.set(key, `q${firstPaint + paintClasses.size}`)
  svg = svg.replace(/<(?:g|path|rect|ellipse|circle)\b[^>]*>/g, tag => {
    const cls = paintClasses.get(paintOf(tag))
    return cls === undefined ? tag : tag.replace(paint, '').replace(/\s*\/?>$/, ending => ` class="${cls}"${ending}`)
  })
  const paintCss = [...paintClasses].map(([attrs, cls]) => `.${cls}{${[...attrs.matchAll(/ ([\w-]+)="([^"]+)"/g)].map(m => `${m[1]}:${m[2]}`).join(';')}}`).join('')
  svg = svg.replace('</style>', paintCss + '</style>')
  // Omitted use offsets are zero by SVG definition; equal radii are circles.
  svg = svg.replace(/<use\b[^>]*>/g, tag => tag.replace(/ [xy]="0"/g, ''))
  svg = svg.replace(/<ellipse\b[^>]*\/>/g, tag => {
    const rx = tag.match(/ rx="([^"]+)"/), ry = tag.match(/ ry="([^"]+)"/)
    return rx !== null && ry !== null && rx[1] === ry[1]
      ? tag.replace('<ellipse', '<circle').replace(rx[0], ` r="${rx[1]}"`).replace(ry[0], '') : tag
  })
  const counts = new Map<string, number>()
  for (const m of svg.matchAll(/ style="([^"]+)"/g)) counts.set(m[1] ?? '', (counts.get(m[1] ?? '') ?? 0) + 1)
  const shared = new Map<string, string>()
  const firstStyle = Math.max(-1, ...[...svg.matchAll(/\.z(\d+)\{/g)].map(m => Number(m[1]))) + 1
  for (const [style, count] of counts) if (count > 1 && (count - 1) * style.length > 40) shared.set(style, `z${firstStyle + shared.size}`)
  svg = svg.replace(/<[A-Za-z][^>]*>/g, tag => {
    const style = tag.match(/ style="([^"]+)"/), cls = shared.get(style?.[1] ?? '')
    if (style === null || cls === undefined) return tag
    tag = tag.replace(style[0], '')
    return tag.includes(' class="') ? tag.replace(' class="', ` class="${cls} `) : tag.replace(/\s*\/?>$/, ending => ` class="${cls}"${ending}`)
  })
  return svg.replace('</style>', [...shared].map(([style, cls]) => `.${cls}{${style}}`).join('') + '</style>')
}
