// One continuous panorama. Geometry is shared in defs;
// the local-clock layers animate opacity/transform only, never repaint colors.
import { sample } from './timing'

export const SKY_W = 172
export const SKY_H = 52
const use = (id: string, extra = ''): string => `<use href="#${id}"${extra}/>`
const rect = (fill: string): string => `<path d="M0 0h${SKY_W}v${SKY_H}H0z" fill="${fill}"/>`
const gradient = (id: string, colors: readonly string[]): string => `<linearGradient id="${id}" x2="0" y2="1">${colors.map((color, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`).join('')}</linearGradient>`
const sky = (id: string, cls: string): string => `<g class="${cls}">${rect(`url(#${id})`)}</g>`

const city = (): string => {
  // Unequal roofs cross the mullions without repeating tiles.
  const buildings = [[-2,37,12],[10,31,10],[20,35,14],[34,24,11],[45,33,13],[58,29,10],[68,36,15],[83,26,12],[95,32,10],[105,38,13],[118,30,11],[129,35,15],[144,39,12],[156,33,18]]
  let body = '', left = '', right = '', noonShadow = '', longShadow = ''
  const windows = ['', '', '', '']
  buildings.forEach(([x = 0, y = 0, w = 10], i) => {
    body += `M${x} ${y}h${w}V52H${x}zM${x+1} ${y-1}h${w-2}v1H${x+1}z`
    left += `M${x} ${y}h1.2V52H${x}z`
    right += `M${x+w-1.5} ${y}h1.5V52h-1.5z`
    noonShadow += `M${x} ${y+1}h${w}`
    longShadow += `M${x} ${y+1}l${Math.round(w*.65)} ${Math.min(w,51-y)}V52H${x}z`
    if (i % 4 === 1) body += `M${x+3} ${y-3}h3v3h-3zM${x+2} ${y-3}l2.5-1.5 2.5 1.5z`
    if (i === 3 || i === 7) body += `M${x+5} ${y-6}h.4v6h-.4zM${x+3} ${y-4}h4.4v.3h-4.4z`
    for (let yy=y+3,row=0; yy<51; yy+=4,row++) for (let xx=x+2,col=0; xx<x+w-1; xx+=3.5,col++) {
      windows[(i+row*2+col)%4] += `M${xx} ${yy}h1`
    }
  })
  // Each rectangular light bank is defined once for daylight glass and night lights.
  return windows.map((d,i)=>`<path id="cityGlass${i}" d="${d}" fill="none" stroke="currentColor" stroke-width="1.4"/>`).join('') +
    `<g id="city"><path d="${body}" fill="var(--city,#344351)"/><g style="color:var(--glass,#667c88)" opacity=".45">${windows.map((_,i)=>use(`cityGlass${i}`)).join('')}</g></g>` +
    `<path id="cityLeft" d="${left}" fill="#d8c4a0"/><path id="cityRight" d="${right}" fill="#e0b383"/>` +
    `<path id="cityNoonShadow" d="${noonShadow}" fill="none" stroke="#162c40" stroke-width=".7"/><path id="cityLongShadow" d="${longShadow}" fill="#293340"/>` +
    `<g id="cityLit" color="#c8ad7d">${[0,1,2].map(i=>`<g class="city-l${i}">${use(`cityGlass${i}`)}</g>`).join('')}</g>`
}

export const SKY_DEFS = [
  `<clipPath id="skyClip">${rect('#fff')}</clipPath>`,
  gradient('skyMorning', ['#688ca9','#acbfcb','#d1c9ad']),
  gradient('skyNoon', ['#527fa3','#92afc0','#b1c1c5']),
  gradient('skyAfternoon', ['#6c849c','#b7afa9','#d0b58c']),
  gradient('skyBlueHour', ['#233958','#485976','#68758a']),
  gradient('skyDeep', ['#101b32','#1a2b46','#32415a']),
  gradient('skyPeach', ['#343752','#82657d','#e1ad90']),
  gradient('skySundown', ['#3a3157','#a0566a','#e0925a']),
  '<radialGradient id="sunHalo"><stop stop-color="#f8dfab" stop-opacity=".38"/><stop offset="1" stop-color="#f8dfab" stop-opacity="0"/></radialGradient>',
  '<g id="skySun"><circle r="10" fill="url(#sunHalo)"/><circle r="3.1" fill="#ead8ad" opacity=".9"/></g>',
  '<g id="skyMoon"><circle r="4" fill="#bdcddd" opacity=".05"/><path d="M.8-2.35A2.5 2.5 0 1 0 2.1 1.4A2.6 2.6 0 0 1 .8-2.35" fill="#becad7"/><circle cx="-1" cy=".8" r=".35" fill="#91a4ba" opacity=".5"/></g>',
  '<g id="skyCloud"><path d="M-7 1q.7-1.6 3-1.4Q-3-3 0-2q2.4-1 3.7 1.3Q7-.5 8 1Q.5 2.4-7 1" fill="currentColor"/><path d="M-5 2q7 .8 13-.4" fill="none" stroke="currentColor" stroke-width=".35" opacity=".35"/></g>',
  '<g id="skyBirds" fill="none" stroke="#4c6376" stroke-width=".35" stroke-linecap="round"><path d="M0 1q1-1 2 0q1-1 2 0M5 3q.8-.8 1.6 0q.8-.8 1.6 0"/></g>',
  '<g id="skyClouds"><use href="#skyCloud" transform="translate(12 12) scale(1.4 1)"/><use href="#skyCloud" transform="translate(48 19) scale(.8 .65)"/><use href="#skyCloud" transform="translate(86 9) scale(1.7 .85)"/><use href="#skyCloud" transform="translate(124 16) scale(1.1 .7)"/><use href="#skyCloud" transform="translate(164 8) scale(.8 .6)"/></g>',
  '<g id="skyHills"><path d="M0 39Q12 33 24 36Q38 30 51 35Q65 31 78 36Q93 33 108 36Q124 30 138 35Q156 31 172 35V52H0Z" fill="var(--hill,#607786)"/><path d="M0 42l9-3 8 2 11-5 12 3 8-2 14 4 11-3 9 2 12-4 14 3 11-2 12 4 14-5 10 2 9-3 10 3V52H0Z" fill="var(--tree,#4e6875)"/></g>',
  '<g id="skyStars" fill="none" stroke="#b4c5dd" stroke-width=".5"><path class="star-a" d="M6 6h.4M38 3h.3M64 17h.3M103 6h.5M140 21h.3M163 4h.3"/><path class="star-b" d="M21 17h.3M54 7h.5M82 4h.3M116 16h.4M151 10h.3M169 24h.3"/><path class="star-c" d="M30 10h1.4m-.7-.7v1.4M75 24h.3M95 14h.3M131 4h1.4m-.7-.7v1.4M155 27h.3" stroke-width=".3"/></g>',
  city(),
].join('')

/** Contents only; the panoramic frame and foreground furniture belong to art.ts. */
export const skyAt = (night: boolean): string => {
  const clouds = `<g class="sky-cloud" style="color:${night?'#7b829b':'#e5e7df'}">${use('skyClouds')}</g>`
  const terrain = use('skyHills') + use('city')
  const nightBody = rect('url(#skyDeep)') + sky('skyBlueHour','blue-hour') + sky('skyPeach','dawn') +
    `<g class="sky-stars">${use('skyStars')}</g><g class="sky-moon-light"><g class="sky-moon">${use('skyMoon')}</g></g>` + clouds +
    `<g style="--city:#202e41;--glass:#4e6071;--hill:#3a4961;--tree:#2c3e53">${terrain}</g>` + use('cityLit') +
    '<circle class="tower-beacon" cx="88.2" cy="20" r=".35" fill="#bb776e"/>'
  const dayBody = rect('url(#skyMorning)') + sky('skyNoon','sky-noon') + sky('skyAfternoon','sky-afternoon') + sky('skyPeach','dawn') + sky('skySundown','dusk') +
    `<g class="sky-sun">${use('skySun')}</g>` + clouds +
    `<g class="dusk" style="color:#e4b5a4">${use('skyClouds')}</g>` +
    `<g class="sky-birds">${use('skyBirds')}</g>` + terrain +
    `<g class="city-left">${use('cityLeft')}</g><g class="city-right">${use('cityRight')}</g>` +
    `<g class="city-noon-shadow">${use('cityNoonShadow')}</g><g class="city-long-shadow">${use('cityLongShadow')}</g>`
  return `<g clip-path="url(#skyClip)">${night ? nightBody : dayBody}</g>`
}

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
    ['city-left', 'cityLeftTime', [[0,0],[6,.25],[8,.5],[11,.3],[14,0],[24,0]]],
    ['city-right', 'cityRightTime', [[0,0],[13,0],[15,.35],[17.5,.6],[18,0],[24,0]]],
    ['city-noon-shadow', 'cityNoonShade', [[0,0],[10,0],[11,.3],[14.5,.3],[16,0],[24,0]]],
    ['city-long-shadow', 'cityLongShade', [[0,0],[14,0],[15.5,.2],[17.5,.4],[18,0],[24,0]]],
    ...[0,1,2].map((i): OpacityRule => [`city-l${i}`, `cityLight${i}`, [[0,.1+i*.07],[4.9+i*.15,.1+i*.07],[5.5+i*.25,0],[17.6+i*.1,0],[18.2+i*.15,.8],[21.8-i*.2,.8],[23,.1+i*.07],[24,.1+i*.07]]]),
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
  css += travel('sky-sun', 'skySunTravel', [[0,-10,52],[6,-6,40],[7.5,20,20],[10,62,8],[12,90,5],[14.5,119,12],[17.5,147,27],[17.75,149,34],[18,151,54],[24,180,54]])
  css += travel('sky-moon', 'skyMoonRise', [[0,126,8],[5,86,12],[6.5,64,22],[18,153,31],[19.5,145,12],[22,137,6],[24,126,8]])
  css += '@keyframes skyDrift{from{transform:translate(-8px,0)}to{transform:translate(18px,0)}}' + `.sky-cloud{opacity:.47;${translate(-8+26*(seconds%160)/160,0)};animation:skyDrift 160s linear -${seconds%160}s infinite}`
  css += '@keyframes skyTwinkle{0%,100%{opacity:.35}50%{opacity:.85}}' + ['a','b','c'].map((c,i)=>`.star-${c}{animation:skyTwinkle ${4+i*1.7}s ease-in-out -${(seconds+i*1.4)%(4+i*1.7)}s infinite}`).join('')
  const birds = [[0,0,-10,20],[76,0,-10,20],[78,.65,-8,20],[92,.65,174,10],[94,0,180,10],[100,0,-10,20]] as const
  const [opacity, x, y] = sample(birds, seconds % 59 / 59 * 100)
  css += `@keyframes skyBirdPass{${birds.map(([p,o,x,y]) => `${p}%{opacity:${o};${translate(x,y)}}`).join('')}}` +
    `.sky-birds{opacity:${opacity};${translate(x!,y!)};animation:skyBirdPass 59s linear -${seconds%59}s infinite}`
  css += '@keyframes skyBeacon{0%,78%,100%{opacity:.15}82%,86%{opacity:.65}}' + `.tower-beacon{opacity:.15;animation:skyBeacon 7s linear -${seconds%7}s infinite}`
  return css + '@media(prefers-reduced-motion:reduce){.sky-cloud,.sky-birds,.star-a,.star-b,.star-c,.tower-beacon{animation:none}.sky-birds{opacity:0}}'
}
