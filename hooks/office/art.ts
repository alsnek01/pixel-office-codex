// Original vector studio: static furniture and shared toon symbols are built once.
// Coordinates and feet anchors follow layout.ts; only drawing changes here.
import { DESKS, GLOBE, H, KITCHEN_TABLES, TABLE_SEATS, TITLE_BAR, W, WALL_BOTTOM } from './layout'
import type { ClutterKind, TableSeat } from './layout'
import { BUNNY_SPRITES } from './bunny'
import { SKY_DEFS, SKY_H, SKY_W, skyAt, skyCss } from './sky'
import { SNACK_DEFS, SNACK_CSS } from './snack'
import { Painter, seeded, text } from './pixel'
import { REST_DEFS } from './rest-motion'
import type { RestGesture } from './rest-motion'
import { EMOTE_DEFS, FEEL_CSS } from './game-feel'
import { EXPRESSION_CSS } from './expressions'

export const CSS = [
  '.ol{fill:#302b2a}.hr{fill:var(--h)}.sk{fill:var(--s)}.tp{fill:var(--t)}.pn{fill:var(--p)}',
  '.ck{fill:#cf786f;opacity:.36}.fe{fill:#302d30}.wh{fill:#e4dfd3}.sd{fill:#282329;opacity:.22}.hl{fill:#fff1d4;opacity:.2}',
  '.ln{fill:none;stroke-linecap:round}.toon{stroke:#342c2b;stroke-width:.45;stroke-linejoin:round;stroke-linecap:round;shape-rendering:geometricPrecision}.toon .sd,.toon .hl,.toon .ck{stroke:none}',
  '.shoe{fill:#b9b4a9}.eye{fill:#302b2c;stroke:none}.shine{fill:#fff8eb;stroke:none}.uniform{display:var(--janitor,none)}',
  '.sc{fill:#10171d}.sn{fill:#202c35}.c1{fill:#7096a6}.c2{fill:#b39b6a}.c3{fill:#88a27c}.c4{fill:#ae7d70}.c5{fill:#9587a4}',
  '.lg{fill:#8cbd9c}.la{fill:#d1a769}.lr{fill:#de7b72}.lo{fill:#263832}.dl{fill:#9badae}.dn{fill:#6b7a88}.doff{fill:#27353b}',
  '.chf{fill:#30363b}.shw{fill:#050a0f;fill-opacity:.32}.nt{fill:#07101e;fill-opacity:.31}.glow{mix-blend-mode:screen}',
  '.mn{fill:#b8c2cd}.night{display:none}.dawn,.dusk{opacity:0}.pa1{fill:#8d8d83}.pa2{fill:#73766f}.pa3{fill:#505b58}',
  '.sy1{fill:#a69665}.sp1{fill:#a48089}.sg1{fill:#819477}.sb1{fill:#7e949f}',
  '.codex-note-ink{fill:#2c4438}',
].join('')

/** Night dims the room; lit windows, status displays and lamps stay above it. */
export const nightCss = (force: boolean, daySeconds?: number): string => {
  const swap = '.day{display:none}.night{display:inline}'
  if (force) return swap + skyCss(23 * 3600)
  if (daySeconds === undefined) return skyCss(12 * 3600) + '@media (prefers-color-scheme: dark){' + swap + skyCss(23 * 3600) + '}'
  // Local clock: night until 05:00, dawn 05:00-06:30, day, sunset 17:30-18:00, night.
  // One 24 h animation started at local midnight, so the fade runs smoothly even when
  // nothing else redraws the backdrop.
  const at = (h: number, m: number): string => ((h * 60 + m) / 1440 * 100).toFixed(3) + '%'
  const clock = ' 86400s linear infinite;animation-delay:-' + Math.max(0, Math.min(86399, Math.floor(daySeconds))) + 's'
  return '@keyframes tdN{0%,' + at(5, 0) + '{opacity:1}' + at(6, 30) + ',' + at(17, 40) + '{opacity:0}' + at(18, 0) + ',100%{opacity:1}}' +
    '@keyframes tdD{0%,' + at(5, 0) + '{opacity:0}' + at(6, 30) + ',' + at(17, 45) + '{opacity:1}' + at(18, 0) + ',100%{opacity:0}}' +
    '@keyframes tdK{0%,' + at(17, 30) + '{opacity:0}' + at(17, 45) + '{opacity:.85}' + at(18, 0) + ',100%{opacity:0}}' +
    '@keyframes tdW{0%,' + at(5, 0) + '{opacity:0}' + at(5, 40) + '{opacity:1}' + at(6, 30) + ',100%{opacity:0}}' +
    '.night{display:inline;animation:tdN' + clock + '}.day{animation:tdD' + clock + '}' +
    '.dusk{animation:tdK' + clock + '}.dawn{animation:tdW' + clock + '}' + skyCss(daySeconds)
}

/** Keyframes every draw shares. Timing is slow on purpose: nothing flashes. */
export const MOTION = [SNACK_CSS, FEEL_CSS, EXPRESSION_CSS,
  '@keyframes wa{0%{opacity:1}50%{opacity:0}}@keyframes wb{0%{opacity:0}50%{opacity:1}}',
  '.fa{animation:wa .44s steps(1,end) infinite}.fb{animation:wb .44s steps(1,end) infinite}',
  '@keyframes bob{0%{transform:translate(0,0)}50%{transform:translate(0,.45px)}}',
  '.ty{animation:bob .36s ease-in-out infinite}.br{animation:bob 2.6s ease-in-out infinite}',
  '@keyframes paw{50%{transform:translateY(-3px)}}.typing-l{animation:paw .7s ease-in-out infinite}.typing-r{animation:paw .7s ease-in-out -.35s infinite}',
  '@media(prefers-reduced-motion:reduce){.typing-l,.typing-r,.fa,.fb,.ty,.br{animation:none}.fb{opacity:0}}',
  '@keyframes ap{from{opacity:0}to{opacity:1}}@keyframes hd{from{opacity:1}to{opacity:0}}',
  '@keyframes fi{from{opacity:0}to{opacity:1}}@keyframes fo{from{opacity:1}to{opacity:0}}',
  '@keyframes d1{0%{opacity:0}25%{opacity:1}}@keyframes d2{0%{opacity:0}50%{opacity:1}}@keyframes d3{0%{opacity:0}75%{opacity:1}}',
  '.d1{animation:d1 1.8s steps(1,end) infinite}.d2{animation:d2 1.8s steps(1,end) infinite}.d3{animation:d3 1.8s steps(1,end) infinite}',
  '@keyframes stm{from{transform:translate(0,0);opacity:.9}to{transform:translate(0,-6px);opacity:0}}',
  '.stm{animation:stm 2.4s ease-out infinite}',
  // The busy blink names its keyframes: the app's player reads a bare duration
  // against the longest walk and then treats the office as flashing.
  '@keyframes bl{0%{opacity:1}50%{opacity:.3}}.led{animation:bl 2.6s steps(1,end) infinite}.busy .led{animation:bl .6s steps(1,end) infinite}',
  '@keyframes sp{to{transform:translate(-12px,0)}}.spin{animation:sp 2.4s linear infinite}',
  '@keyframes fly{from{transform:translate(0,0);opacity:1}to{transform:translate(2px,-10px);opacity:0}}',
  '.fly{animation:fly 1.4s linear infinite}',
  '@keyframes cd{from{transform:translate(-40px,0)}to{transform:translate(40px,0)}}.cd{animation:cd 96s linear infinite}',
  '@keyframes tw{0%{opacity:1}50%{opacity:.35}}.tw{animation:tw 3.2s steps(1,end) infinite}',
  '@keyframes scr{to{transform:translate(0,-8px)}}.scr{animation:scr 1.6s steps(4,end) infinite}',
  '@keyframes cb{0%{opacity:1}50%{opacity:0}}.cur{animation:cb 1.1s steps(1,end) infinite}',
  '@keyframes rum{0%{transform:translate(0,0)}25%{transform:translate(-1px,0)}50%{transform:translate(0,0)}75%{transform:translate(1px,0)}}',
  '.rum{animation:rum 1.6s steps(1,end) infinite}',
  '@keyframes pk{0%{transform:translate(0,0)}50%{transform:translate(0,-2px)}}.pk{animation:pk 2.2s steps(1,end) infinite}',
].join('')


const coord = (n: number): number => Number(n.toFixed(3))
const rect = (x: number, y: number, w: number, h: number, fill: string, r = 0, extra = ''): string =>
  '<rect x="' + coord(x) + '" y="' + coord(y) + '" width="' + coord(w) + '" height="' + coord(h) + '"' + (r === 0 ? '' : ' rx="' + r + '"') + ' fill="' + fill + '"' + extra + '/>'
const ellipse = (x: number, y: number, rx: number, ry: number, fill: string, extra = ''): string =>
  '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + fill + '"' + extra + '/>'
const path = (d: string, fill: string, extra = ''): string => '<path d="' + d + '" fill="' + fill + '"' + extra + '/>'
const line = (d: string, color: string, width = .5, extra = ''): string => '<path class="ln" d="' + d + '" stroke="' + color + '" stroke-width="' + width + '"' + extra + '/>'
const def = (id: string, body: string): string => '<g id="' + id + '">' + body + '</g>'
const use = (id: string, x = 0, y = 0): string => '<use href="#' + id + '" x="' + x + '" y="' + y + '"/>'
const clsPath = (cls: string, d: string): string => '<path class="' + cls + '" d="' + d + '"/>'

const DESK_CHAIR = '<g stroke="#171e23" stroke-width=".6">' + rect(3, 15.4, 10, 5, '#343c41', 2) + line('M8 20.5v1.6m-4 1 4-1 4 1', '#45494b', .7) + ellipse(4, 23, .8, .65, '#131b22') + ellipse(12, 23, .8, .65, '#131b22') + line('M4.5 16.8h7', '#51585a', .45) + '</g>'

const SPRITES = [BUNNY_SPRITES,
  def('chb', DESK_CHAIR),
  def('bub', path('M2 0h7q2 0 2 2v3q0 2-2 2H5L3 9V7H2Q0 7 0 5V2Q0 0 2 0Z', '#c0bcad', ' stroke="#544c42" stroke-width=".5"')),
  def('book', path('M0 0Q2.5-.8 4 .4Q5.5-.8 8 0v4q-2.6-.5-4 .3Q2.5 3.5 0 4Z', '#aaa38c', ' stroke="#494b48" stroke-width=".5"') + line('M4 .5v3M1 1.2h2m2 0h2M1 2.2h2m2 0h2', '#6d776f', .3)),
  def('mugS', rect(0, 0, 3.4, 3.5, '#b3ac98', .8) + line('M3.4 .8q2-.4 1.5 1.2-.3.9-1.5.6', '#b3ac98', .6) + ellipse(1.7, .4, 1.2, .35, '#493e36')),
  def('phone', rect(0, 0, 2.8, 4.2, '#222d32', .5) + rect(.45, .55, 1.9, 2.7, '#78968c', .2)),
  def('cart', line('M11.5-8 7 5', '#ac9873', .75) + path('M6 3.5q2.3-1 3.8.7L10 7H4.5Z', '#8f9d95') + rect(0, 1.5, 6.3, 6, '#495d62', 1.5) + ellipse(3.2, 1.8, 3.1, 1, '#7a8b8a') + line('M.8 1.2q2.5-4 5 .1', '#b0aba0', .5) + ellipse(1.3, 8.1, .7, .7, '#222c31') + ellipse(5.2, 8.1, .7, .7, '#222c31')),
].join('')

const linear = (id: string, colors: readonly string[], horizontal = false): string => '<linearGradient id="' + id + '" x2="' + (horizontal ? '1' : '0') + '" y2="' + (horizontal ? '0' : '1') + '">' + colors.map((c, i) => '<stop offset="' + i / (colors.length - 1) + '" stop-color="' + c + '"/>').join('') + '</linearGradient>'
const glow = (id: string, color: string, alpha: number): string => '<radialGradient id="' + id + '"><stop stop-color="' + color + '" stop-opacity="' + alpha + '"/><stop offset=".45" stop-color="' + color + '" stop-opacity="' + alpha * .3 + '"/><stop offset="1" stop-color="' + color + '" stop-opacity="0"/></radialGradient>'
const GRADIENTS = [
  linear('wall', ['#24262b', '#202328']), linear('floor', ['#222830', '#171e26', '#1c232b']),
  linear('walnut', ['#4e4038', '#38312e']), linear('stone', ['#333b40', '#242d34']), linear('velvet', ['#535949', '#3c453b']),
  linear('skyDay', ['#4f7898', '#8fa9ba']), linear('skyNight', ['#111e30', '#283448']),
  linear('skyDusk', ['#3a3157', '#a0566a', '#e0925a']), linear('skyDawn', ['#8a9fc0', '#f0c595']),
  linear('brass', ['#9b8564', '#5d5140']), linear('reflection', ['#343c44', '#1c232a']),
  glow('gh', '#d5a96c', .25), glow('gc', '#8eb0bc', .2), glow('gf', '#d8c7a6', .25), glow('gg', '#94b8a5', .12),
].join('') + '<linearGradient id="floorSheen" x2="0" y2="1"><stop stop-color="#a3aeb9" stop-opacity=".035"/><stop offset=".3" stop-color="#a3aeb9" stop-opacity=".005"/><stop offset=".8" stop-color="#a3aeb9" stop-opacity="0"/><stop offset="1" stop-color="#8a9aaa" stop-opacity=".035"/></linearGradient>'
const PATTERNS = '<pattern id="flutes" width="3" height="50" patternUnits="userSpaceOnUse">' + rect(0, 0, 3, 50, '#38312e') + rect(.6, 0, 1.8, 50, '#423830') + '</pattern>' +
  '<pattern id="marble" width="384" height="152" patternUnits="userSpaceOnUse">' +
  line('M0 32Q14 27 24 29T39 35Q49 37 57 33T77 45L91 43 112 53M39 35q3 8 7 10l17 5M264 89q11-6 17-10t13 2Q307 79 314 73t16 3L352 62Q368 70 384 68M314 73q-10-10-7-12l3-6', '#697178', .35, ' opacity=".18"') +
  line('M18 127l13-9 15 2 16-8 10 1M62 112l5-8M302 20l15 7 13-3 11 5 16-2 27 10', '#a08b6e', .25, ' opacity=".16"') +
  line('M0 0h384M0 76h384M128 0v152M256 0v152', '#788087', .35, ' opacity=".1"') + '</pattern>'
const SCREEN = { dx: -6, dy: -11, w: 12, h: 9 }
const CLIPS = '<clipPath id="glc"><circle cx="' + (GLOBE.x + 6) + '" cy="' + (GLOBE.y + 6) + '" r="5.5"/></clipPath>' +
  DESKS.map((d, i) => '<clipPath id="sc' + i + '">' + rect(d.cx + SCREEN.dx, d.top + SCREEN.dy, SCREEN.w, SCREEN.h, '#fff', .4) + '</clipPath>').join('')
/** Muted paper and archive boxes retain every original accumulation threshold. */
const clutterShape = (x: number, y: number, kind: ClutterKind): string => {
  if (kind === 'boxes') return clutterShape(x, y, 'box') + clutterShape(x + 1, y - 10, 'box')
  if (kind === 'box') return rect(x, y - 10, 12, 10, '#605b4e', .8) + rect(x + .7, y - 9.5, 10.6, 3, '#797160', .4) + rect(x + 5, y - 9.5, 2, 9, '#8b826a', .2) + rect(x + 2, y - 4, 3.5, 2, '#a6a08b', .2)
  if (kind === 'ball') return path('M' + x + ' ' + (y - 1) + 'l.2-2 1.5-1 1.6.6.8 1.7-1.2 1.5Z', '#868d80') + line('M' + (x + .6) + ' ' + (y - 2.8) + 'l1 1 1-.8', '#b3b5a0', .3)
  if (kind === 'sheets') return path('M' + x + ' ' + (y - 3) + 'l5-1 1 3-5 1Z', '#8b9083') + path('M' + (x + 4) + ' ' + (y - 2) + 'l4-.5.5 2-4 .5Z', '#717e73')
  const height = kind === 'tower' ? 15 : kind === 'stack' ? 8 : 4
  let body = rect(x, y - height, 7.5, height, '#727b70', .5) + rect(x + .3, y - height, 7, 1.5, '#9b9c8a', .4)
  for (let row = 2; row < height; row += 2) body += line('M' + (x + .4) + ' ' + (y - row) + 'h6.5', '#a0a18d', .35)
  body += line('M' + (x + 1.6) + ' ' + (y - height + .6) + 'h3', '#66786f', .3)
  return body
}

const CLUTTER_KINDS: readonly ClutterKind[] = ['pages', 'stack', 'tower', 'box', 'boxes', 'ball', 'sheets']
const CLUTTER_DEFS = CLUTTER_KINDS.map(kind => def('pile-' + kind, clutterShape(0, 0, kind))).join('')
const CAFE_TABLES = KITCHEN_TABLES.map(({ x, y, rx, ry }) =>
  ellipse(x, y + 13, rx + 1, 2.4, '#0e1820', ' opacity=".55"') +
  ellipse(x, y + 12, 5, 1.8, '#171f24') + line('M' + x + ' ' + (y + 3) + 'v9', '#40494a', 2) +
  ellipse(x, y + 2, rx + .5, ry + .5, '#1c272e') + ellipse(x, y, rx, ry, 'url(#stone)') +
  line('M' + (x - 10) + ' ' + (y - 3) + 'q5 4 8 2t7 5m-7-5 2-5', '#7a817d', .4, ' opacity=".38"') +
  line('M' + (x - 10) + ' ' + (y + 7) + 'q10 6 20 0', '#8a785b', .4)
).join('')
// Only knees belong behind the near rim; heads must remain above the top.
const kneeClip = (seat: TableSeat): string => 'cafe-knees-' + seat.x + '-' + seat.y
const CAFE_DEFS = def('cafe-tables', CAFE_TABLES) + Object.values(TABLE_SEATS).map(seat =>
  '<clipPath id="' + kneeClip(seat) + '">' + rect(seat.x - 8, seat.y - 5, 16, 9, '#fff') + '</clipPath>'
).join('')
const TABLE = use('cafe-tables')
/** Place a shared pile symbol at its original bottom-left anchor. */
export const clutterAt = (x: number, y: number, kind: ClutterKind): string => use('pile-' + kind, x, y)

// ---------------------------------------------------------------- room
const windowAt = (): string =>
  rect(87, 7, SKY_W + 4, SKY_H + 4, '#10191f', .6) +
  '<g transform="translate(89 9)"><g class="day">' + skyAt(false) + '</g><g class="night">' + skyAt(true) + '</g></g>' +
  path('M94 10h7L87 61h-2ZM205 10h3l-14 51h-3Z', '#dce6e7', ' opacity=".045"') +
  line('M118 9v52M147 9v52M176 9v52M205 9v52M234 9v52', '#17232a', 1.15) +
  line('M87 7h176v56', '#66675f', .6) + rect(86, 62, 178, 1.5, '#494b48', .3)
// Both sky layers stay behind furniture and walkers, including at night.
const WINDOW_DAY = windowAt()

const plantShape = (x: number, y: number): string => {
  let leaves = ''
  const branches = [[-7, -22, -1, -14], [7, -26, 1, -14], [-6, -32, 0, -22], [5, -36, 0, -26], [-3, -40, 0, -31], [8, -18, 1, -10]]
  for (const [bx = 0, by = 0, tx = 0, ty = 0] of branches) {
    leaves += line('M' + (x + tx) + ' ' + (y + ty) + 'L' + (x + bx) + ' ' + (y + by), '#415448', .55) +
      path('M' + (x + tx) + ' ' + (y + ty) + 'Q' + (x + bx - 6) + ' ' + (y + by - 3) + ' ' + (x + bx) + ' ' + (y + by - 4) + 'Q' + (x + bx + 7) + ' ' + (y + by + 2) + ' ' + (x + tx) + ' ' + (y + ty), by % 4 === 0 ? '#345447' : '#29463c')
  }
  return ellipse(x, y, 7.5, 2, '#10191e', ' opacity=".4"') + line('M' + x + ' ' + (y - 5) + 'v-31', '#4b5c4b', .75) + leaves +
    path('M' + (x - 5.5) + ' ' + (y - 11) + 'h11l-1.3 10q-4.2 1.7-8.4 0Z', 'url(#stone)') + ellipse(x, y - 11, 5.5, 1.8, '#495354') + ellipse(x, y - 11.4, 4.8, 1.1, '#252b29')
}
const plantAt = (x: number, y: number): string => use('officePlant', x, y)
const deskDecor = (left: number, top: number, decor: string): string => {
  if (decor === 'lamp') return line('M' + (left + 4) + ' ' + (top + 8) + 'v-5l3-2', '#968163', .65) + ellipse(left + 4, top + 8, 2.5, .65, '#6f6554') + path('M' + (left + 5) + ' ' + top + 'q4-2 5 3H' + (left + 4) + 'Z', '#53564b')
  if (decor === 'mug') return use('mugS', left + 4, top + 5)
  if (decor === 'plant') return rect(left + 3, top + 5, 4, 3.5, '#7b7060', .8) + path('M' + (left + 5) + ' ' + (top + 5) + 'q-6-4-2-5 3 1 2 5q0-7 3-5 1 3-3 5Z', '#416750')
  return rect(left + 2, top + 6, 8, 1.8, '#64757a', .3) + rect(left + 3, top + 4, 6.5, 1.8, '#a19477', .3) + line('M' + (left + 3) + ' ' + (top + 5) + 'h5', '#c0b79e', .4)
}
const deskShape = (left: number, top: number, cx: number): string =>
  ellipse(cx, top + 21, 18, 2.5, '#0d151c', ' opacity=".6"') +
  line('M' + (left + 2) + ' ' + (top + 11) + 'v11M' + (left + 30) + ' ' + (top + 11) + 'v11', '#111a20', 1.25) +
  rect(left + 21, top + 12, 10, 5, '#342f2c', .7) + line('M' + (left + 24) + ' ' + (top + 14) + 'h3.5', '#948065', .45) +
  rect(left, top, 32, 13, 'url(#walnut)', 1) + line('M' + (left + 1) + ' ' + (top + 1) + 'h30', '#74604b', .45) +
  line('M' + (left + 1) + ' ' + (top + 13) + 'h30', '#1e2426', .6) +
  rect(cx - 7, top + 3.8, 14, 5, '#252e32', .8) +
  rect(cx - 8, top - 13, 16, 13, '#111b22', 1) + line('M' + (cx - 7) + ' ' + (top - 12) + 'h14', '#556269', .4) +
  line('M' + cx + ' ' + top + 'v2.5m-3 0h6', '#788083', .7) +
  rect(cx - 5.5, top + 5, 11, 2.8, '#5e686b', .5) + line('M' + (cx - 4.5) + ' ' + (top + 6) + 'h9', '#90968e', .4) +
  ellipse(cx + 8.5, top + 6.4, 1.1, 1.5, '#757e7b')
const deskAt = (left: number, top: number, decor: string): string => use('officeDesk', left, top) + deskDecor(left, top, decor)
const atSeat = (seat: TableSeat, svg: string): string => '<g style="--emote-flip:' + (seat.side === 'left' ? 1 : -1) + '" transform="translate(' + seat.x + ' ' + seat.y + ') scale(' + (seat.side === 'left' ? 1 : -1) + ' 1)">' + svg + '</g>'
// The approach ends just in front of the legs, at the bunny's feet.
const CAFE_CHAIR = line('M-6-6v5M4-6v5', '#171f24', .8) + rect(-6, -8, 11, 5.2, '#555a50', 1.7) +
  rect(-7, -14, 2.6, 10.5, '#697064', 1.2) + line('M-6.3-13v7', '#8a8978', .3)
const chairAt = (seat: TableSeat): string => atSeat(seat, use('cafeChair'))
const pendant = (x: number, y: number): string => line('M' + x + ' -12V' + (y - 4), '#151d22', .55) +
  path('M' + (x - 7) + ' ' + y + 'q1-5 7-5t7 5Z', '#4b4841') + ellipse(x, y, 7, 1, '#968366') + ellipse(x, y + .3, 5.6, .5, '#c4a779')
const pendantGlow = (x: number, y: number): string => ellipse(x, y + 12, 22, 20, 'url(#gh)') + ellipse(x, y + 31, 25, 5, 'url(#gh)')

const SOFA = ellipse(331, 188, 22, 3.2, '#111a20', ' opacity=".6"') + line('M314 184v6m34-6v6', '#968568', .8) +
    rect(310, 158, 42, 30, '#343e35', 3) + rect(312, 159, 38, 17, 'url(#velvet)', 3.5) +
    rect(316, 171, 14.6, 8, '#646957', 2.2) + rect(331.4, 171, 14.6, 8, '#5e6453', 2.2) + rect(316, 179, 30, 6, '#4c5546', 1.5) +
    rect(310.5, 165, 6.5, 22, 'url(#velvet)', 2.2) + rect(345, 165, 6.5, 22, 'url(#velvet)', 2.2) +
    rect(318, 163, 8, 8, '#94846b', 1.8, ' transform="rotate(-8 322 167)"') + rect(335, 163, 8, 8, '#805f50', 1.8, ' transform="rotate(9 339 167)"')

const WASTE_BIN = rect(252, 150, 9, 10, '#2d3a3f', 1.2) + ellipse(256.5, 151, 4, 1.2, '#16242b') + line('M254 154v4m2-4v4m2-4v4', '#52605e', .35)
const gx = GLOBE.x, gy = GLOBE.y
const GLOBE_STAND = ellipse(gx + 6, gy + 25, 7, 1.8, '#111b22', ' opacity=".6"') + ellipse(gx + 6, gy + 24, 5.5, 1.4, 'url(#brass)') + line('M' + (gx + 6) + ' ' + (gy + 13) + 'v10', '#95805c', .8) +
    ellipse(gx + 6, gy + 6, 8, 7.5, 'none', ' stroke="#968361" stroke-width=".7" transform="rotate(-24 ' + (gx + 6) + ' ' + (gy + 6) + ')"') + ellipse(gx + 6, gy + 6, 6, 6, '#767358')

const room = (): string => {
  let body = rect(0, -TITLE_BAR, W, H + TITLE_BAR, '#171e26') + rect(0, WALL_BOTTOM, W, H - WALL_BOTTOM, 'url(#floor)') +
    rect(5, WALL_BOTTOM, W - 10, H - WALL_BOTTOM, 'url(#marble)') + rect(5, WALL_BOTTOM, W - 10, H - WALL_BOTTOM, 'url(#floorSheen)') + rect(0, -TITLE_BAR, W, WALL_BOTTOM + TITLE_BAR, 'url(#wall)') +
    rect(6, 5, 78, 56, 'url(#flutes)') + rect(252, 5, 40, 56, 'url(#flutes)') +
    rect(7, 3, 370, .55, '#89785e') + rect(7, 4, 370, 2, '#c09b66', 0, ' opacity=".07"') +
    rect(6, 60.5, 372, 3.5, '#131b22') + line('M6 60.5h372', '#655a49', .5) +
    rect(0, -12, 5, 228, '#141c23') + rect(379, -12, 5, 228, '#141c23') +
    line('M292 64V216', '#77694f', .3, ' opacity=".35"') +
    rect(67, 90, 186, 96, '#1c232a', 3, ' opacity=".7"') + rect(68, 91, 184, 94, 'none', 3, ' stroke="#3c4141" stroke-width=".4" opacity=".5"')
  // Quiet glazing reflections, without blur filters or repeating bright grain.
  body += path('M94 65h28l20 77H112Z', 'url(#reflection)', ' opacity=".12"') + path('M210 65h28l20 77h-30Z', 'url(#reflection)', ' opacity=".1"')
  body += rect(55, 17, 26, 47, '#111a20', .7) + rect(58, 19, 20, 45, 'url(#walnut)', .4) +
    line('M61 22v39M65 22v39M69 22v39', '#75604a', .25, ' opacity=".4"') + line('M75 39v7', '#b29972', .65) + rect(57, 64.5, 22, 5.5, '#30332f', 1) +
    rect(60, 8, 16, 7, '#1a2829', 1) + WINDOW_DAY
  // Minimal abstract canvas on the left wall, unchanged.
  body += rect(15, 17, 23, 24, '#75644f', .3) + rect(16, 18, 21, 22, '#303238') + path('M19 37Q33 18 34 35', '#777262') + ellipse(23, 24, 3.5, 3.5, '#8c6b56')
  // Low open bookcase: opaque backing, original footprint and reading anchors.
  body += rect(132, 47, 32, 20, '#20282c', .5) + rect(134, 49, 28, 15, '#182126') +
    rect(132, 46, 32, 2, 'url(#walnut)', .4) + line('M133 46h30', '#7c6850', .4) +
    line('M133 48v20m30-20v20', '#121b20', 1.3)
  const rnd = seeded(7), books = ['#745a51', '#5a6c74', '#82765c', '#586a5b', '#756776', '#8b6a50']
  for (const bottom of [63]) {
    let x = 136
    while (x < 158) {
      const w = 2 + Math.floor(rnd() * 2), h = 6 + Math.floor(rnd() * 4)
      if (rnd() < .16) { x += 3; continue }
      body += rect(x, bottom - h, w, h, books[Math.floor(rnd() * books.length)] ?? books[0] ?? '#677269', .25) + line('M' + (x + .5) + ' ' + (bottom - h + 1.4) + 'h' + (w - 1), '#bab19b', .3)
      x += w + 1
    }
    body += rect(133, bottom, 30, 1.7, 'url(#walnut)', .3) + line('M134 ' + bottom + 'h28', '#7c6850', .35)
  }
  body += rect(133, 65, 30, 2, '#161f25', .3) + rect(135, 44, 8, 2, '#64757a', .3) + rect(136, 42.5, 6, 1.5, '#a19477', .2) +
    path('M154 41h6l-1 5h-4Z', '#7b7060') + path('M157 41q-6-1-4-5 4 0 4 5q-1-7 3-7 2 4-3 7q3-5 5-2-1 3-5 2Z', '#527258')
  // Two broad drawers and a paper tray, with the same floor footprint.
  body += rect(170, 46, 31, 22, '#222c32', .9) + rect(170, 45, 31, 2, '#515b5b', .5)
  for (const y of [49, 58]) body += rect(171.7, y, 27.6, 8, '#3a4346', .6) + rect(182, y + 1.5, 6, 1.3, '#929283', .2) + line('M183 ' + (y + 4.5) + 'h4', '#b29b75', .55)
  body += rect(176, 42, 14, 3, '#29373c', .5) + rect(177, 41.5, 12, 1.6, '#a7a591', .2) + line('M178 42h9', '#737f79', .3)
  body += rect(268, 22, 20, 46, '#141d24', 1.4) + rect(269, 23, 18, 43, '#2e373e', 1) + line('M269 24h18', '#6a6b63', .45)
  for (const y of [28, 34, 40, 46, 52, 58]) body += rect(270, y, 16, 5, '#1d2931', .5) + line('M278 ' + (y + 1.5) + 'h6m-6 1.6h6', '#3f4b52', .5)
  // Kitchen counter, sink, espresso machine and matte-black fridge.
  body += rect(321, 37, 54, 31, '#252b2d', .6) + rect(322, 38, 52, 10, 'url(#stone)', .8) + line('M324 39l12 2 13-1 9 3 14-2', '#738087', .3, ' opacity=".45"')
  for (let i = 0; i < 4; i += 1) body += rect(323 + i * 13, 49, 12, 17, 'url(#walnut)', .3) + line('M' + (326 + i * 13) + ' 53v4', '#9b8668', .45)
  body += rect(337, 39, 14, 6, '#697474', 1.5) + rect(338, 40, 12, 4, '#38464a', 1.2) + line('M344 39v-5q0-3-3-1', '#a6a18f', .8) +
    rect(359, 24, 12, 20, '#1a242b', 1) + rect(360, 25, 10, 9, '#454f51', .8) + rect(361, 29, 8, 3.5, '#9a9687', .5) + rect(362, 35, 6, 6, '#111a22', .4) + use('mugS', 363, 38) +
    rect(322, 30, 14, 14, '#414b4d', 1) + rect(324, 33, 7, 7, '#15222a', .7) + line('M333 34v5', '#a1937a', .5) +
    rect(296, 16, 22, 52, '#141d23', 1.6) + rect(297, 17, 20, 50, '#283237', 1.2) + line('M298 18h18M297 35.5h20', '#535c5c', .45) +
    line('M299.5 24v8M299.5 40v11', '#a79a80', .6) + rect(306, 46, 5, 6, '#8e9386', .3) + line('M307 48h3m-3 1.2h2', '#576761', .35) +
    rect(329, 2, 4, 2, '#343d40', .2) + rect(312, 4, 38, 24, '#111d24', 1.5) + rect(313, 5, 36, 22, '#3a4547', 1)
  for (const desk of DESKS) body += deskAt(desk.left, desk.top, desk.decor)
  body += WASTE_BIN
  body += plantAt(46, 88) + plantAt(284, 108) + plantAt(372, 154)
  for (const seat of Object.values(TABLE_SEATS)) body += chairAt(seat)
  body += TABLE
  body += SOFA
  body += GLOBE_STAND
  body += pendant(29, 12) + pendant(252, 14) + pendant(337, 78) + pendantGlow(29, 12) + pendantGlow(337, 78)
  return body
}
export const ROOM = room()

// Translucent shadows are already in the room; copies keep only opaque paint so a redraw matches the room.
const opaqueOnly = (svg: string): string => svg.replace(/<(?:ellipse|path|rect)\b[^>]* opacity="[^"]+"[^>]*\/>/g, '')
export const VECTOR_OCCLUDER_DEFS: Readonly<Record<string, string>> = Object.fromEntries(Object.entries({
  voDesk: deskShape(0, 0, 16), voDeskChair: DESK_CHAIR, voPlant: plantShape(0, 0), voCafeChair: CAFE_CHAIR,
}).map(([id, svg]) => [id, def(id, opaqueOnly(svg))]))

/** Opaque furniture copies in room coordinates, repainted over vector actors behind them.
 * No masks: masked animated actors drop the real app to about 20 fps. */
export const VECTOR_OCCLUDERS = [
  ...DESKS.map(d => ({ y: d.top + 13, top: d.top - 14, left: d.left - 2, right: d.left + 34, svg: use('voDesk', d.left, d.top) + deskDecor(d.left, d.top, d.decor) })),
  ...DESKS.map(d => ({ y: d.top + 27, top: d.top + 21, left: d.cx - 6, right: d.cx + 6, svg: use('voDeskChair', d.cx - 8, d.top + 6) })),
  ...[[46, 88], [284, 108], [372, 154]].map(([x, y]) => ({ y: y!, top: y! - 44, left: x! - 13, right: x! + 13, svg: use('voPlant', x!, y!) })),
  ...Object.values(TABLE_SEATS).map(seat => ({ y: seat.y, top: seat.y - 15, left: seat.x - 8, right: seat.x + 8, svg: atSeat(seat, use('voCafeChair')) })),
  ...KITCHEN_TABLES.map((t, i) => ({ y: t.y + 12, top: t.y - t.ry - 1, left: t.x - t.rx - 1, right: t.x + t.rx + 1, table: i, svg: ellipse(t.x, t.y + 12, 5, 1.8, '#171f24') + line('M' + t.x + ' ' + (t.y + 3) + 'v9', '#40494a', 2) + ellipse(t.x, t.y + 2, t.rx + .5, t.ry + .5, '#1c272e') + ellipse(t.x, t.y, t.rx, t.ry, 'url(#stone)') + line('M' + (t.x - 10) + ' ' + (t.y + 7) + 'q10 6 20 0', '#8a785b', .4) })),
  { y: 160, top: 149, left: 251, right: 262, svg: WASTE_BIN },
  { y: GLOBE.y + 25, top: GLOBE.y - 3, left: GLOBE.x - 3, right: GLOBE.x + 15, svg: GLOBE_STAND },
  { y: 158, top: 157, left: 309, right: 353, table: 'sofa', svg: SOFA },
  { y: 188, top: 164, left: 310, right: 352, table: 'sofa', svg: line('M314 184v6m34-6v6', '#968568', .8) + rect(316, 179, 30, 6, '#4c5546', 1.5) + rect(310.5, 165, 6.5, 22, 'url(#velvet)', 2.2) + rect(345, 165, 6.5, 22, 'url(#velvet)', 2.2) },
].map(o => ({ ...o, svg: opaqueOnly(o.svg) }))


/** Knee overlays share their sitter's depth, below the next chair's face. */
export const atTable = (seat: TableSeat, snack = false, rest?: RestGesture): { body: string; front: string; snack: string } => {
  const placeRest = (body: string): string => atSeat(seat, '<g transform="translate(-8 -21)">' + body + '</g>')
  return {
    body: (rest === undefined ? atSeat(seat, use('kS', -8, -21)) : placeRest(rest.draw(use('kS')))) +
      '<g clip-path="url(#' + kneeClip(seat) + ')">' + TABLE + '</g>',
    front: '',
    snack: rest !== undefined ? placeRest(rest.props(true)) : snack ? atSeat(seat, use('snackSide', -8, -21)) : '',
  }
}
export const GLOWING = rect(61, 9, 14, 5, '#527e69', .5) + line('M64 11.5h7m-2-1 2 1-2 1', '#c0cbb1', .5) +
  '<g class="night">' + line('M7 3.5h370', '#ba9667', .45, ' opacity=".65"') + ellipse(337, 78.2, 5.5, .6, '#d8b981') + ellipse(29, 12.2, 5.5, .6, '#c6a773') + ellipse(252, 14.2, 5.5, .6, '#c6a773') + '</g>' +
  DESKS.filter(d => d.decor === 'lamp').map(d => ellipse(d.left + 7, d.top + 3, 2, .4, '#cfad77')).join('')
export const NIGHT_LIGHTS = pendantGlow(29, 12) + pendantGlow(252, 14) + pendantGlow(337, 78) +
  ellipse(278, 44, 14, 20, 'url(#gg)') + DESKS.filter(d => d.decor === 'lamp').map(d => ellipse(d.left + 6, d.top + 5, 11, 8, 'url(#gh)')).join('')

// ---------------------------------------------------------------- moving props
const DOOR_OPEN = rect(59, 21, 18, 43, '#0b151e', .3) + path('M76 21l3 2v41h-3Z', 'url(#walnut)') + line('M78 23v39', '#8b7658', .4)
export const doorOpen = (): string => use('officeDoorOpen')
export const drawerOpen = (): string => rect(171.5, 49, 28, 14, '#222c32', .7) + rect(172.5, 50, 26, 5, '#59635e', .4) +
  rect(175, 49.5, 7, 5, '#a39f88', .3) + rect(184, 50, 11, 5, '#8e9686', .3) + rect(172, 55, 27, 8, '#485352', .5) + line('M183 58.5h4', '#b4a17e', .6) +
  '<g class="fly">' + rect(181, 48, 3, 2, '#949789', .3) + '</g><g class="fly" style="animation-delay:-.7s">' + rect(192, 48, 2, 2, '#848e81', .3) + '</g>'
export const fridgeOpen = (): string => {
  let body = rect(353, 36, 20, 30, '#7e8171', .5) + rect(354, 37, 18, 28, '#929381', .4)
  for (const y of [44, 52, 59]) body += line('M354 ' + y + 'h18', '#c0bba0', .55)
  body += rect(356, 38, 3, 6, '#c5c1a8', .5) + rect(356, 40, 3, 1.6, '#5b7f89', .2) + ellipse(368, 42.5, 1.6, 1.5, '#94635a') +
    rect(356, 47, 3, 5, '#5e795c', .7) + rect(357, 45, 1, 2, '#526848', .3) + path('M361 52v-3l5 1v2Z', '#baa16a') + rect(367, 50, 4, 2, '#957767', .8) +
    rect(355, 55, 6, 4, '#667a77', .7) + ellipse(365, 57.5, 1.1, 1.4, '#c0bba3') + ellipse(368, 57.5, 1.1, 1.4, '#b6b397') + rect(354, 60, 18, 5, '#677a70', .7) +
    rect(373, 35, 5, 33, '#27333a', .6) + rect(374, 36, 3, 31, '#63726d', .3) + line('M374 45h3m-3 8h3m-3 8h3', '#a8ac95', .5) +
    rect(375, 41, 1.4, 4, '#a68d68', .3) + rect(374.5, 49, 1.3, 4, '#687d55', .3) + rect(376, 50, 1, 3, '#b7b7a0', .3) +
    '<g class="pk">' + rect(362, 39, 3, 1, '#5a635e', .2) + rect(362, 40, 3, 4, '#b39a63', .7) + '</g>'
  return '<g transform="translate(-56 0)">' + body + '</g>'
}
export const fridgeLight = (): string => ellipse(307, 52, 16, 20, 'url(#gf)', ' class="glow"')
export const STICKY_SPOTS: readonly (readonly [number, number])[] = [[302, 21], [307, 20], [306, 27], [301, 28], [312, 29], [299, 17]]
export const stickyAt = (i: number): string => {
  const [x, y] = STICKY_SPOTS[i % STICKY_SPOTS.length] ?? [302, 21]
  const color = ['#b3a06a', '#ab8590', '#819879', '#859eaa'][i % 4] ?? '#b3a06a'
  return path('M' + x + ' ' + y + 'h4v3l-1 1h-3Z', color) + line('M' + (x + .7) + ' ' + (y + 1.1) + 'h2.5m-2.5 1h1.6', '#4c5553', .25) + path('M' + (x + 3) + ' ' + (y + 3) + 'h1l-1 1Z', '#ced0b0')
}
export const globeLand = (isSpinning: boolean): string => {
  const land = path('M1 2l2-1 2 1-.4 2L3 5 2 3Zm5 4 2-2 3 1-1 3-2 2-1-2ZM0 8l2 1 1 2H0', '#b5a27b')
  return '<g clip-path="url(#glc)"><g' + (isSpinning ? ' class="spin"' : '') + '><g transform="translate(' + GLOBE.x + ' ' + (GLOBE.y + 1) + ')">' + land + '<g transform="translate(12 0)">' + land + '</g></g></g></g>' + ellipse(GLOBE.x + 4, GLOBE.y + 3, 2, 1, '#e0c897', ' opacity=".2"')
}
export const rackLights = (isBusy: boolean): string => {
  let body = '', i = 0
  for (const y of [28, 34, 40, 46, 52, 58]) for (const x of [271, 273]) {
    body += '<circle class="led ' + (i % 3 === 0 ? 'la' : 'lg') + '" cx="' + (x + .4) + '" cy="' + (y + 1.5) + '" r=".45" style="animation-delay:-' + ((i * 7) % 13) / 5 + 's"/>'
    i += 1
  }
  return isBusy ? '<g class="busy">' + body + '</g>' : body
}
export const steamAt = (x: number, y: number): string => '<g class="stm">' + line('M' + x + ' ' + y + 'q-1-1.5 0-3t0-2', '#b8b9a6', .45, ' opacity=".45"') + '</g><g class="stm" style="animation-delay:-1.2s">' + line('M' + (x + 2) + ' ' + y + 'q1-1.5 0-3', '#b8b9a6', .4, ' opacity=".35"') + '</g>'
/** One monitor's screen: off, on, or with code scrolling. */
export const screenOf = (i: number, mode: 'off' | 'on' | 'type', codex = false): string => {
  const desk = DESKS[i]

  if (desk === undefined) {
    return ''
  }
  const x = desk.cx + SCREEN.dx
  const y = desk.top + SCREEN.dy

  if (mode === 'off') {
    return String(new Painter().rect('sc', x, y, SCREEN.w, SCREEN.h).rect('doff', x + 10, y + 7, 1, 1))
  }
  const rnd = seeded(31 + i)
  const colors = ['c1', 'c2', 'c3', 'c4', 'c5']
  const lines = new Painter()

  for (let row = 0; row < 8; row += 1) {
    const indent = Math.floor(rnd() * 3) * 2
    const width = 3 + Math.floor(rnd() * 6)
    const cls = colors[Math.floor(rnd() * colors.length)] ?? 'c1'
    lines.rect(cls, x + 1 + indent, y + 1 + row * 2, Math.min(width, SCREEN.w - 2 - indent), 1)
    lines.rect(cls, x + 1 + indent, y + 17 + row * 2, Math.min(width, SCREEN.w - 2 - indent), 1)
  }
  const scroll = mode === 'type' ? ' class="scr"' : ''
  const note = codex ? `<g aria-label="Codex">${use('codex-desk-note', desk.cx, desk.top - 13)}</g>` : ''

  return `${new Painter().rect('sn', x, y, SCREEN.w, SCREEN.h)}<g clip-path="url(#sc${i})"><g${scroll}>${lines}</g></g><g class="cur">${new Painter().rect('c3', x + 9, y + 7, 2, 1)}</g>${note}`
}

export const screenGlow = (i: number): string => {
  const desk = DESKS[i]

  // a small halo hugging the screen, just reaching the keyboard
  return desk === undefined ? '' : `<ellipse class="glow" cx="${desk.cx}" cy="${desk.top - 5}" rx="13" ry="10" fill="url(#gc)"/>`
}

// Reuse identical furniture and door geometry without changing any placement.
const CODEX_NOTE = path('M-6-2.7H6V0l-1 .7H-6Z', '#b5c9a5') +
  rect(-2.3, -3.05, 4.6, .72, '#e0d5ae', .14, ' opacity=".72"') + text('codex-note-ink', 'CODEX', -4.75, -2.4, .5)
export const DEFS = '<defs>' + SPRITES + GRADIENTS + PATTERNS + CLIPS + CLUTTER_DEFS + CAFE_DEFS + SKY_DEFS + SNACK_DEFS + REST_DEFS + EMOTE_DEFS +
  def('codex-desk-note', CODEX_NOTE) +
  def('officeDesk', deskShape(0, 0, 16)) + def('officePlant', plantShape(0, 0)) + def('officeDoorOpen', DOOR_OPEN) + def('cafeChair', CAFE_CHAIR) + '</defs>'


