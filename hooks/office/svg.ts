// Lossless frame packing: keep only referenced definitions and visible cast
// branches, then share repeated inline styles. No geometry is simplified.
export const compactSvg = (svg: string, casts: ReadonlySet<string>): string => {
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
  const counts = new Map<string, number>()
  for (const m of svg.matchAll(/ style="([^"]+)"/g)) counts.set(m[1] ?? '', (counts.get(m[1] ?? '') ?? 0) + 1)
  const shared = new Map<string, string>()
  for (const [style, count] of counts) if (count > 1 && (count - 1) * style.length > 40) shared.set(style, `z${shared.size}`)
  svg = svg.replace(/<[A-Za-z][^>]*>/g, tag => {
    const style = tag.match(/ style="([^"]+)"/), cls = shared.get(style?.[1] ?? '')
    if (style === null || cls === undefined) return tag
    tag = tag.replace(style[0], '')
    return tag.includes(' class="') ? tag.replace(' class="', ` class="${cls} `) : tag.replace(/\s*\/?>$/, ending => ` class="${cls}"${ending}`)
  })
  return svg.replace('</style>', [...shared].map(([style, cls]) => `.${cls}{${style}}`).join('') + '</style>')
}
