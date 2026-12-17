import { definitions, leaf, NIGHT_LIGHTS, room, warmBulbs } from '../art'
import type { GreenhouseDecor } from '../art'

export type OfficeTheme = {
  id: string
  name: string
  description: string
  room: string
  defs: string
  css: (now: number) => string
  nightLights: string
}

const garden: GreenhouseDecor = {
  landscape: {
    hills: ['#799f9a', '#517d73', '#356354', '#26453d'],
    fir: '#284c43', branches: '', shrubs: '#24463c', shade: '.71',
  },
  strandId: 'stringLights', bulbs: warmBulbs, daytimeLights: false, door: leaf,
  roof: '', weather: '', pot: '', floor: '', defs: '',
}

// Build the static SVG once, including any decorations behind the window frames.
export const greenhouseArt = (overrides: Partial<GreenhouseDecor> = {}) => {
  const decor = { ...garden, ...overrides }
  return { room: room(decor), defs: definitions(decor) }
}

export const greenhouse: OfficeTheme = {
  id: 'greenhouse',
  name: '온실',
  description: '유리 천장과 테라코타 바닥이 있는 식물 스튜디오',
  ...greenhouseArt(),
  css: () => '',
  nightLights: NIGHT_LIGHTS,
}
