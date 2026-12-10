import { VECTOR_OCCLUDERS, VECTOR_OCCLUDER_DEFS } from './art'

/** Mask only vector actors. Furniture stays in ROOM and bunnies keep their paint order. */
export const vectorOcclusion = () => {
  const masks = new Map<string, string>(), used = new Set<number>()
  return {
    depths: (horizontal: readonly [number, number]): number[] => VECTOR_OCCLUDERS.filter(o => o.right >= horizontal[0] && o.left <= horizontal[1]).map(o => o.y),
    wrap: (body: string, depth: number, seatedTable?: number | string, horizontal?: readonly [number, number], bottom = depth + 2): string => {
      const indices = VECTOR_OCCLUDERS.flatMap((o, i) => o.y > depth && o.top <= bottom && (horizontal === undefined || o.right >= horizontal[0] && o.left <= horizontal[1]) && (!('table' in o) || o.table !== seatedTable) ? [i] : [])
      if (!indices.length || !body) return body
      const key = indices.join(','), existing = masks.get(key), id = existing ?? 'vo' + masks.size
      if (existing === undefined) { masks.set(key, id); indices.forEach(i => used.add(i)) }
      return '<g mask="url(#' + id + ')">' + body + '</g>'
    },
    defs: (): string => Object.entries(VECTOR_OCCLUDER_DEFS).filter(([id]) => [...used].some(i => VECTOR_OCCLUDERS[i]!.svg.includes('href="#' + id + '"'))).map(([, svg]) => svg).join('') + [...used].map(i => '<g id="vf' + i + '">' + VECTOR_OCCLUDERS[i]!.svg + '</g>').join('') +
      [...masks].map(([key, id]) => '<mask id="' + id + '" maskUnits="userSpaceOnUse" x="0" y="-12" width="384" height="228"><path fill="#fff" d="M0-12h384v228H0z"/>' + key.split(',').map(i => '<use href="#vf' + i + '"/>').join('') + '</mask>').join(''),
  }
}
