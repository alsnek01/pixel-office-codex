// One continuous panorama. Geometry is shared in defs;
// the local-clock layers animate opacity/transform only, never repaint colors.
import { sample } from './timing'
import { TITLE_BAR, W, WALL_BOTTOM } from './layout'

const use = (id: string, extra = ''): string => `<use href="#${id}"${extra}/>`
const rect = (fill: string): string => `<path d="M5-${TITLE_BAR}H${W-5}V${WALL_BOTTOM}H5z" fill="${fill}"/>`
const gradient = (id: string, colors: readonly string[]): string => `<linearGradient id="${id}" x2="0" y2="1">${colors.map((color, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`).join('')}</linearGradient>`
const sky = (id: string, cls: string): string => `<g class="${cls}">${rect(`url(#${id})`)}</g>`

export type Landscape = {
  hills: readonly [string, string, string, string]
  fir: string
  branches: string
  shrubs: string
  shade: string
}

export const skyDefs = (land: Landscape): string => [
  `<clipPath id="skyClip">${rect('#fff')}</clipPath>`,
  gradient('skyMorning', ['#688ca9','#acbfcb','#d1c9ad']),
  gradient('skyNoon', ['#4985ae','#8bbdd0','#fee2b5']),
  gradient('skyAfternoon', ['#6c849c','#b7afa9','#d0b58c']),
  gradient('skyBlueHour', ['#233958','#485976','#68758a']),
  gradient('skyDeep', ['#101b32','#263e63','#557e93']),
  gradient('skyPeach', ['#343752','#82657d','#e1ad90']),
  gradient('skySundown', ['#3a3157','#a0566a','#e0925a']),
  '<radialGradient id="sunHalo"><stop stop-color="#f8dfab" stop-opacity=".38"/><stop offset="1" stop-color="#f8dfab" stop-opacity="0"/></radialGradient>',
  '<g id="skySun"><ellipse rx="53" ry="45" fill="url(#sunHalo)"/><circle r="5" fill="#fff3c0"/></g>',
  '<g id="skyMoon"><circle r="4" fill="#bdcddd" opacity=".05"/><path d="M.8-2.35A2.5 2.5 0 1 0 2.1 1.4A2.6 2.6 0 0 1 .8-2.35" fill="#becad7"/><circle cx="-1" cy=".8" r=".35" fill="#91a4ba" opacity=".5"/></g>',
  '<g id="skyCloud"><path d="M-7 1q.7-1.6 3-1.4Q-3-3 0-2q2.4-1 3.7 1.3Q7-.5 8 1Q.5 2.4-7 1" fill="currentColor"/><path d="M-5 2q7 .8 13-.4" fill="none" stroke="currentColor" stroke-width=".35" opacity=".35"/></g>',
  '<g id="skyBirds" fill="none" stroke="#4c6376" stroke-width=".35" stroke-linecap="round"><path d="M0 1q1-1 2 0q1-1 2 0M5 3q.8-.8 1.6 0q.8-.8 1.6 0"/></g>',
  '<g id="skyClouds"><use href="#skyCloud" transform="translate(12 12) scale(1.4 1)"/><use href="#skyCloud" transform="translate(48 19) scale(.8 .65)"/><use href="#skyCloud" transform="translate(86 9) scale(1.7 .85)"/><use href="#skyCloud" transform="translate(124 16) scale(1.1 .7)"/><use href="#skyCloud" transform="translate(164 8) scale(.8 .6)"/></g>',
  '<g id="skyStars" fill="none" stroke="#b4c5dd" stroke-width=".5"><path class="star-a" d="M6 6h.4M38 3h.3M64 17h.3M103 6h.5M140 21h.3M163 4h.3"/><path class="star-b" d="M21 17h.3M54 7h.5M82 4h.3M116 16h.4M151 10h.3M169 24h.3"/><path class="star-c" d="M30 10h1.4m-.7-.7v1.4M75 24h.3M95 14h.3M131 4h1.4m-.7-.7v1.4M155 27h.3" stroke-width=".3"/></g>',
  '<g id="fir"><path d="M0 0l-7 1 4-8h-2l3-7h-2l4-10 4 10h-2l3 7H3L7 1Z" fill="' + land.fir + '"/>' + land.branches + '</g>',
  '<pattern id="grove" width="82" height="64" patternUnits="userSpaceOnUse">' +
    '<use href="#fir" x="9" y="56"/><use href="#fir" x="23" y="63"/><use href="#fir" x="72" y="59"/>' +
    '<path d="M0 64V54q7-6 14 0 7-4 13 1 6-8 14-3 7-2 10 4 6-5 12-4 6-7 13 0l6 2v10Z" fill="' + land.shrubs + '"/></pattern>',
  '<linearGradient id="eve" x2="0" y2="1"><stop stop-color="#10213f" stop-opacity="0"/><stop offset=".28" stop-color="#10213f" stop-opacity="' + land.shade + '"/></linearGradient>',
].join('')

// Roof, rear panes and side returns share a single sky. The hills cover both
// moving layers, so the sun and moon disappear behind the same horizon.
const stars = '<g class="sky-stars">' +
  '<use href="#skyStars" x="4" y="-11"/><use href="#skyStars" x="174" y="-8"/>' +
  '<use href="#skyStars" x="42" y="9"/><use href="#skyStars" x="210" y="13"/>' +
  '<path fill="none" stroke="#e8f5ff" stroke-width=".8" d="M32 5h1M60 9h1M113-7h2m-1-1v2M145 5h1M127 22h1M160 21h1M197 12h1M240-3h1M298 12h1M357-7h1M17 17h1M87 2h1M111 13h2m-1-1v2M179 27h1M204 4h1M223 10h1M266 14h2m-1-1v2M320 2h1M373 12h1"/></g>'
const hills = (colors: Landscape['hills']): string => '<path fill="' + colors[0] + '" d="M5 38Q26 21 64 35T126 37Q151 18 194 36Q217 46 252 29T323 32Q357 23 379 36V76L336 64H48L5 76Z"/>' +
  '<path fill="' + colors[1] + '" d="M5 37Q46 49 74 41T145 46Q181 32 219 42T287 35Q344 24 379 46V64H5Z"/>' +
  '<path fill="' + colors[2] + '" d="M5 46Q42 33 87 48T167 49Q196 54 218 47T310 48L379 37V64H5Z"/>' +
  '<path fill="url(#grove)" d="M5 30H379V64H5Z"/><path fill="' + colors[3] + '" d="M5 62H48L5 76ZM336 62H379V76Z"/>' +
  '<g class="night"><path fill="url(#eve)" d="M5 16H379V76L336 64H48L5 76Z"/></g>'

export const skyView = (land: Landscape): string => '<g clip-path="url(#skyClip)"><g class="day">' +
  rect('url(#skyMorning)') + sky('skyNoon','sky-noon') + sky('skyAfternoon','sky-afternoon') + sky('skyPeach','dawn') + sky('skySundown','dusk') +
  '<g class="sky-sun">' + use('skySun') + '</g><g class="sky-cloud" color="#fdfbf0">' +
  '<use href="#skyClouds" x="-10" y="-7"/><use href="#skyClouds" x="196" y="-4"/><use href="#skyClouds" x="84" y="13"/></g>' +
  '<g class="sky-birds">' + use('skyBirds') + '</g></g><g class="night">' +
  rect('url(#skyDeep)') + sky('skyBlueHour','blue-hour') + sky('skyPeach','dawn') + stars +
  '<g class="sky-moon-light"><g class="sky-moon">' + use('skyMoon') + '</g></g></g></g>' + hills(land.hills)

const at = (hour: number): string => `${Number((hour / 24 * 100).toFixed(8))}%`
const opacityFrames = (name: string, stops: readonly (readonly [number, number])[]): string =>
  `@keyframes ${name}{${stops.map(([h,v])=>`${at(h)}{opacity:${v}}`).join('')}}`
const translate = (x: number, y: number): string => `transform:translate(${x}px,${y}px)`
type OpacityRule = readonly [string, string, readonly (readonly [number, number])[]]
const daylight: readonly OpacityRule[] = [
  ['night', 'tdN', [[0,1],[5,1],[6.5,0],[17+40/60,0],[18,1],[24,1]]],
  ['day', 'tdD', [[0,0],[5,0],[6.5,1],[17.75,1],[18,0],[24,0]]],
  ['dusk', 'tdK', [[0,0],[17.5,0],[17.75,.85],[18,0],[24,0]]],
  ['dawn', 'tdW', [[0,0],[5,0],[5+40/60,1],[6.5,0],[24,0]]],
]

/** Absolute local-day phase is reused after every scene redraw. */
export const skyCss = (seconds: number, localDay = false): string => {
  seconds = Math.max(0, Math.min(86399, Math.floor(seconds)))
  const hour = seconds / 3600
  const clock = ` 86400s linear -${seconds}s infinite`
  const rules: readonly OpacityRule[] = [
    ...(localDay ? daylight : []),
    ['sky-noon', 'skyNoonTime', [[0,0],[9,0],[11,1],[14.5,1],[16,0],[24,0]]],
    ['sky-afternoon', 'skyGoldTime', [[0,0],[14,0],[15.5,1],[18,1],[24,0]]],
    ['blue-hour', 'skyBlueTime', [[0,0],[5,0],[6,.6],[17.5,.8],[18,1],[20.5,.6],[22,0],[24,0]]],
    ['sky-stars', 'skyStarTime', [[0,1],[5,1],[6,.1],[6.5,0],[18,0],[19,.6],[22,1],[24,1]]],
    ['sky-moon-light', 'skyMoonLight', [[0,1],[5,1],[6.5,0],[18,0],[18.5,1],[24,1]]],
    ['sunlight', 'sunlightTime', [[0,0],[6,0],[9,.65],[11,1],[14,1],[17.5,.3],[18,0],[24,0]]],
  ]
  let css = ''
  for (const [cls, name, stops] of rules) {
    css += opacityFrames(name, stops) + `.${cls}{opacity:${sample(stops, hour)[0]};animation:${name}${clock}}`
  }
  const travel = (cls: string, name: string, stops: [number, number, number][]): string => {
    const [x, y] = sample(stops, hour)
    return `@keyframes ${name}{${stops.map(([h,x,y]) => `${at(h)}{${translate(x,y)}}`).join('')}}` +
      `.${cls}{${translate(x!,y!)};animation:${name}${clock}}`
  }
  css += travel('sky-sun', 'skySunTravel', [[0,-10,52],[6,9,42],[7.5,50,29],[10,115,12],[12,165,9],[14.5,229,12],[17.5,312,30],[17.75,336,37],[18,356,54],[24,390,54]])
  css += travel('sky-moon', 'skyMoonRise', [[0,150,10],[5,75,18],[6.5,30,42],[18,320,36],[19.5,242,12],[22,180,8],[24,150,10]])
  css += '@keyframes skyDrift{from{transform:translate(-8px,0)}to{transform:translate(18px,0)}}' + `.sky-cloud{opacity:.64;${translate(-8+26*(seconds%160)/160,0)};animation:skyDrift 160s linear -${seconds%160}s infinite}`
  css += '@keyframes skyTwinkle{0%,100%{opacity:.35}50%{opacity:.85}}' + ['a','b','c'].map((c,i) => {
    const period = 4 + i * 1.7, phase = (seconds + i * 1.4) % period
    const opacity = sample([[0,.35],[.5,.85],[1,.35]], phase / period)[0]
    return `.star-${c}{opacity:${opacity};animation:skyTwinkle ${period}s linear -${phase}s infinite}`
  }).join('')
  const birds = [[0,0,-10,20],[76,0,-10,20],[78,.65,-8,20],[92,.65,380,10],[94,0,390,10],[100,0,-10,20]] as const
  const [opacity, x, y] = sample(birds, seconds % 59 / 59 * 100)
  css += `@keyframes skyBirdPass{${birds.map(([p,o,x,y]) => `${p}%{opacity:${o};${translate(x,y)}}`).join('')}}` +
    `.sky-birds{opacity:${opacity};${translate(x!,y!)};animation:skyBirdPass 59s linear -${seconds%59}s infinite}`
  return css + '@media(prefers-reduced-motion:reduce){.sky-cloud,.sky-birds,.star-a,.star-b,.star-c{animation:none}.sky-birds{opacity:0}}'
}
