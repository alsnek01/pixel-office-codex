// A quiet city seen through two different crops. Geometry is shared in defs;
// the local-clock layers animate opacity/transform only, never repaint colors.
const use = (id: string, extra = ''): string => `<use href="#${id}"${extra}/>`
const rect = (fill: string): string => `<path d="M0 0h34v38H0z" fill="${fill}"/>`
const gradient = (id: string, colors: readonly string[]): string => `<linearGradient id="${id}" x2="0" y2="1">${colors.map((color, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`).join('')}</linearGradient>`
const sky = (id: string, cls: string): string => `<g class="${cls}">${rect(`url(#${id})`)}</g>`

const city = (side: number): string => {
  const buildings = side === 0 ? [[-2, 29, 7], [5, 23, 6], [11, 27, 5], [16, 19, 7], [23, 25, 6], [29, 28, 7]] : [[-2, 25, 6], [4, 29, 6], [10, 20, 6], [16, 26, 7], [23, 23, 6], [29, 30, 7]]
  let body = '', left = '', right = '', grid = '', sparse = '', noonShadow = '', longShadow = ''
  const lights = ['', '', '']
  buildings.forEach(([x = 0, y = 0, w = 6], i) => {
    body += `M${x} ${y}h${w}v${38-y}h-${w}zM${x+.5} ${y-.6}h${w-1}v.6h-${w-1}z`
    left += `M${x} ${y}h1.1v${38-y}h-1.1z`
    right += `M${x+w-1.2} ${y}h1.2v${38-y}h-1.2z`
    noonShadow += `M${x} ${y+.6}h${w}v.6h-${w}z`
    longShadow += `M${x} ${y+1}l${w*.65} ${Math.min(w*1.5,37-y)}V38H${x}z`
    if (i % 3 === 0) body += `M${x+2} ${y-2.7}h2v2.7h-2zM${x+1.5} ${y-2.7}l1.5-1 1.5 1z`
    if (i === 2 || i === 3) body += `M${x+3} ${y-4}h.3v4H${x+3}zM${x+2} ${y-2.9}h2.3v.25H${x+2}z`
    for (let yy = y+1.8, row=0; yy<37; yy+=2.8,row++) for (let xx=x+1.4,col=0;xx<x+w-1;xx+=2.1,col++) {
      const d=`M${Number(xx.toFixed(1))} ${Number(yy.toFixed(1))}h.85v1.2h-.85z`
      grid += d
      if ((i+row*2+col+side)%7===0) sparse+=d
      else if ((i+col+row)%4!==0) lights[(i+row+col)%3] += d
    }
  })
  return `<g id="city${side}"><path d="${body}" fill="var(--city,#344351)"/><path d="${grid}" fill="var(--glass,#667c88)" opacity=".45"/></g>`+
    `<g id="cityLeft${side}" fill="#d8c4a0"><path d="${left}"/></g><g id="cityRight${side}" fill="#e0b383"><path d="${right}"/></g>`+
    `<g id="cityNoonShadow${side}" fill="#162c40"><path d="${noonShadow}"/></g><g id="cityLongShadow${side}" fill="#293340"><path d="${longShadow}"/></g>`+
    `<g id="cityLit${side}" fill="#c8ad7d"><path d="${sparse}" opacity=".58"/>${lights.map((d,i)=>`<path class="city-l${i}" d="${d}" opacity=".7"/>`).join('')}</g>`
}

export const SKY_DEFS = [
  '<clipPath id="skyClip"><path d="M0 0h34v38H0z"/></clipPath>',
  gradient('skyMorning', ['#688ca9','#acbfcb','#d1c9ad']),
  gradient('skyNoon', ['#527fa3','#92afc0','#b1c1c5']),
  gradient('skyAfternoon', ['#6c849c','#b7afa9','#d0b58c']),
  gradient('skyBlueHour', ['#233958','#485976','#68758a']),
  gradient('skyDeep', ['#101b32','#1a2b46','#32415a']),
  gradient('skyPeach', ['#343752','#82657d','#e1ad90']),
  gradient('skySundown', ['#514568','#ab7880','#dba275']),
  '<radialGradient id="sunHalo"><stop stop-color="#f8dfab" stop-opacity=".38"/><stop offset="1" stop-color="#f8dfab" stop-opacity="0"/></radialGradient>',
  '<g id="skySun"><circle r="7" fill="url(#sunHalo)"/><circle r="2.35" fill="#ead8ad" opacity=".9"/></g>',
  '<g id="skyMoon"><circle r="4" fill="#bdcddd" opacity=".05"/><path d="M.8-2.35A2.5 2.5 0 1 0 2.1 1.4A2.6 2.6 0 0 1 .8-2.35" fill="#becad7"/><circle cx="-1" cy=".8" r=".35" fill="#91a4ba" opacity=".5"/></g>',
  '<g id="skyCloud"><path d="M-7 1q.7-1.6 3-1.4Q-3-3 0-2q2.4-1 3.7 1.3Q7-.5 8 1Q.5 2.4-7 1" fill="currentColor"/><path d="M-5 2q7 .8 13-.4" fill="none" stroke="currentColor" stroke-width=".35" opacity=".35"/></g>',
  '<g id="skyBirds" fill="none" stroke="#4c6376" stroke-width=".35" stroke-linecap="round"><path d="M0 1q1-1 2 0q1-1 2 0M5 3q.8-.8 1.6 0q.8-.8 1.6 0"/></g>',
  '<g id="skyHills"><path d="M-3 30Q3 23 10 28Q17 22 26 26Q31 24 38 28V38H-3Z" fill="var(--hill,#607786)"/><path d="M-2 33l2-2 2 1 2-2 2 1 2-2 3 2 2-1 2 2 3-1 2-2 2 1 2-2 2 1 2-1 3 2 2-1 3 2v6H-2Z" fill="var(--tree,#4e6875)"/></g>',
  '<g id="skyStars" fill="#b4c5dd"><g class="star-a"><circle cx="4" cy="5" r=".32"/><circle cx="22" cy="3" r=".26"/><circle cx="14" cy="14" r=".24"/></g><g class="star-b"><circle cx="13" cy="4" r=".37"/><circle cx="29" cy="12" r=".28"/><circle cx="6" cy="17" r=".22"/></g><g class="star-c"><path d="M19 9h1.4m-.7-.7v1.4" stroke="#b4c5dd" stroke-width=".22"/><circle cx="30" cy="4" r=".25"/></g></g>',
  city(0), city(1),
].join('')

/** Contents only: the caller retains the original frame, sill and mullions. */
export const skyAt = (side: number, night: boolean): string => {
  const clouds = `<g class="sky-cloud" style="color:${night?'#7b829b':'#e5e7df'}"><g transform="translate(${side ? 14 : 9} ${side ? 11 : 9})">${use('skyCloud')}</g><g transform="translate(${side ? 32 : 27} 16) scale(.65)">${use('skyCloud')}</g></g>`
  const terrain = use('skyHills', side ? ' transform="translate(-3 1) scale(1.15 1)"' : '') + use(`city${side}`)
  const nightBody = rect('url(#skyDeep)') + sky('skyBlueHour','blue-hour') + sky('skyPeach','dawn') +
    `<g class="sky-stars">${use('skyStars',side?' transform="translate(2 1)"':'')}</g>` +
    (side ? `<g class="sky-moon">${use('skyMoon')}</g>` : '') + clouds +
    `<g style="--city:#202e41;--glass:#4e6071;--hill:#3a4961;--tree:#2c3e53">${terrain}</g>` + use(`cityLit${side}`) +
    `<circle class="tower-beacon" cx="${side?13:19}" cy="${side?16:15}" r=".28" fill="#bb776e"/>`
  const dayBody = rect('url(#skyMorning)') + sky('skyNoon','sky-noon') + sky('skyAfternoon','sky-afternoon') + sky('skyPeach','dawn') + sky('skySundown','dusk') +
    `<g class="sky-sun${side}">${use('skySun')}</g>` + clouds +
    `<g class="dusk" style="color:#e4b5a4"><g transform="translate(16 14)">${use('skyCloud')}</g></g>` +
    `<g class="sky-birds">${use('skyBirds')}</g>` + terrain +
    `<g class="city-left">${use(`cityLeft${side}`)}</g><g class="city-right">${use(`cityRight${side}`)}</g>` +
    `<g class="city-noon-shadow">${use(`cityNoonShadow${side}`)}</g><g class="city-long-shadow">${use(`cityLongShadow${side}`)}</g>`
  return `<g clip-path="url(#skyClip)">${night ? nightBody : dayBody}</g>`
}

const at = (hour: number): string => `${Number((hour / 24 * 100).toFixed(8))}%`
const opacityFrames = (name: string, stops: readonly (readonly [number, number])[]): string =>
  `@keyframes ${name}{${stops.map(([h,v])=>`${at(h)}{opacity:${v}}`).join('')}}`
const moveFrames = (name: string, stops: readonly (readonly [number, number, number])[]): string =>
  `@keyframes ${name}{${stops.map(([h,x,y])=>`${at(h)}{transform:translate(${x}px,${y}px)}`).join('')}}`

/** Absolute local-day phase is reused after every scene redraw. */
export const skyCss = (seconds: number): string => {
  seconds = Math.max(0, Math.min(86399, Math.floor(seconds)))
  const clock = ` 86400s linear -${seconds}s infinite`
  const rules = [
    ['sky-noon', 'skyNoonTime', [[0,0],[9,0],[11,1],[14.5,1],[16,0],[24,0]]],
    ['sky-afternoon', 'skyGoldTime', [[0,0],[14,0],[15.5,1],[18,1],[24,0]]],
    ['blue-hour', 'skyBlueTime', [[0,0],[5,0],[6,.6],[17.5,.8],[18,1],[20.5,.6],[22,0],[24,0]]],
    ['sky-stars', 'skyStarTime', [[0,1],[5,1],[6,.1],[6.5,0],[18,0],[19,.6],[22,1],[24,1]]],
    ['city-left', 'cityLeftTime', [[0,0],[6,.25],[8,.5],[11,.3],[14,0],[24,0]]],
    ['city-right', 'cityRightTime', [[0,0],[13,0],[15,.35],[17.5,.6],[18,0],[24,0]]],
    ['city-noon-shadow', 'cityNoonShade', [[0,0],[10,0],[11,.3],[14.5,.3],[16,0],[24,0]]],
    ['city-long-shadow', 'cityLongShade', [[0,0],[14,0],[15.5,.2],[17.5,.4],[18,0],[24,0]]],
    ...[0,1,2].map(i=>[`city-l${i}`, `cityLight${i}`, [[0,.1+i*.07],[4.9+i*.15,.1+i*.07],[5.5+i*.25,0],[17.6+i*.1,0],[18.2+i*.15,.8],[21.8-i*.2,.8],[23,.1+i*.07],[24,.1+i*.07]]]),
  ] as const
  let css = ''
  for (const [cls, name, stops] of rules) css += opacityFrames(String(name), stops as readonly (readonly [number,number])[]) + `.${cls}{animation:${name}${clock}}`
  css += moveFrames('skySunLeft', [[0,-8,38],[6,-5,32],[7.5,6,20],[10,20,8],[11,40,3],[14,55,8],[24,55,38]]) + `.sky-sun0{animation:skySunLeft${clock}}`
  css += moveFrames('skySunRight', [[0,-20,38],[10,-18,4],[11,-7,3],[12,6,3],[14.5,17,12],[17.5,27,20],[17.75,28,25],[18,29,39],[24,40,39]]) + `.sky-sun1{animation:skySunRight${clock}}`
  css += moveFrames('skyMoonRise', [[0,24,6],[5,19,9],[6.5,14,18],[18,27,24],[19.5,26,9],[22,25,5],[24,24,6]]) + `.sky-moon{animation:skyMoonRise${clock}}`
  css += '@keyframes skyDrift{from{transform:translate(-8px,0)}to{transform:translate(18px,0)}}' + `.sky-cloud{opacity:.47;animation:skyDrift 160s linear -${seconds%160}s infinite}`
  css += '@keyframes skyTwinkle{0%,100%{opacity:.35}50%{opacity:.85}}' + ['a','b','c'].map((c,i)=>`.star-${c}{animation:skyTwinkle ${4+i*1.7}s ease-in-out -${(seconds+i*1.4)%(4+i*1.7)}s infinite}`).join('')
  css += '@keyframes skyBirdPass{0%,76%,100%{opacity:0;transform:translate(-10px,13px)}78%{opacity:.65;transform:translate(-8px,13px)}92%{opacity:.65;transform:translate(36px,8px)}94%{opacity:0;transform:translate(40px,8px)}}' + `.sky-birds{animation:skyBirdPass 59s linear -${seconds%59}s infinite}`
  css += '@keyframes skyBeacon{0%,78%,100%{opacity:.15}82%,86%{opacity:.65}}' + `.tower-beacon{animation:skyBeacon 7s linear -${seconds%7}s infinite}`
  return css + '@media(prefers-reduced-motion:reduce){.sky-cloud,.sky-birds,.star-a,.star-b,.star-c,.tower-beacon{animation:none}.sky-birds{opacity:0}}'
}
