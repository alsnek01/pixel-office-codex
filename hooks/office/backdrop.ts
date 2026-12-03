import type { RenderElement } from 'claude-code'
import { SVG_LAYER_LIMIT } from './svg-layers'

/** Account for conversion time without restarting any animation's phase. */
export const retimeOfficeLayers = (sources: readonly string[], elapsed: number): string[] => {
  if (elapsed <= 0) return [...sources]
  const shift = (value: string, unit: string): string => `${Number((Number(value) - elapsed / (unit === 's' ? 1000 : 1)).toFixed(3))}${unit}`
  const timed = sources.map(source => source
    .replace(/((?:animation-delay|--[\w-]*delay):)(-?[\d.]+)(ms|s)/g, (_, prefix: string, value: string, unit: string) => prefix + shift(value, unit))
    .replace(/animation:([^;}"<]+)/g, (_, animation: string) => {
      let times = 0
      return 'animation:' + animation.replace(/(-?[\d.]+)(ms|s)\b/g, (time: string, value: string, unit: string) => ++times === 2 ? shift(value, unit) : time)
    }))
  if (timed.some(source => source.length > SVG_LAYER_LIMIT)) throw new Error('Retimed office layer exceeds the SVG limit')
  return timed
}

/** Equal, inset-zero boxes give every isolated SVG the same viewport. */
export const officeBackdrop = (sources: readonly string[], alt: string): RenderElement => {
  const svg = (source: string, label: string): RenderElement => ({ type: 'Svg', props: { source, alt: label, isInteractive: true } })
  if (sources.length === 1) return svg(sources[0] ?? '', alt)
  const fill = { position: 'absolute' as const, top: 0, right: 0, bottom: 0, left: 0 }
  return { type: 'Box', props: fill, children: sources.map((source, i) => ({
    type: 'Box', props: { ...fill, key: `office-layer-${i}` }, children: [svg(source, i === 0 ? alt : '')],
  })) }
}
