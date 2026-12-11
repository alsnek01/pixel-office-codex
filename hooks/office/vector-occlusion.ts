import { VECTOR_OCCLUDERS, VECTOR_OCCLUDER_DEFS } from './art'

/** Repaint furniture over vector actors behind it; no masks (masked animated actors drop the real app to about 20 fps).
 * A copy follows its actor in paint order, so it covers that actor and anything farther back, never anyone in front.
 * `occupied` lists seat furniture (cafe table index or 'sofa') someone is headed to or sits at: a copy would cover that sitter. */
export const vectorOcclusion = (occupied: ReadonlySet<number | string> = new Set()) => {
  const used = new Set<number>()
  return {
    depths: (horizontal: readonly [number, number]): number[] => VECTOR_OCCLUDERS.filter(o => o.right >= horizontal[0] && o.left <= horizontal[1]).map(o => o.y),
    wrap: (body: string, depth: number, seatedTable?: number | string, horizontal?: readonly [number, number], bottom = depth + 2): string => {
      if (!body) return body
      const indices = VECTOR_OCCLUDERS.flatMap((o, i) => o.y > depth && o.top <= bottom && (horizontal === undefined || o.right >= horizontal[0] && o.left <= horizontal[1]) &&
        (!('table' in o) || o.table !== seatedTable && !occupied.has(o.table)) ? [i] : [])
      indices.forEach(i => used.add(i))
      return body + indices.map(i => '<use href="#vf' + i + '"/>').join('')
    },
    defs: (): string => Object.entries(VECTOR_OCCLUDER_DEFS).filter(([id]) => [...used].some(i => VECTOR_OCCLUDERS[i]!.svg.includes('href="#' + id + '"'))).map(([, svg]) => svg).join('') +
      [...used].map(i => '<g id="vf' + i + '">' + VECTOR_OCCLUDERS[i]!.svg + '</g>').join(''),
  }
}
