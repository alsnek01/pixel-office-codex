// Glasshouse studio: static furniture and shared toon symbols are built once.
// Coordinates and feet anchors follow layout.ts; only drawing changes here.
import { DESKS, GLOBE, H, KITCHEN_TABLES, TABLE_SEATS, TITLE_BAR, W, WALL_BOTTOM } from './layout'
import type { ClutterKind, TableSeat } from './layout'
import { BUNNY_SPRITES } from './bunny'
import { skyView, skyDefs, skyCss } from './sky'
import type { Landscape } from './sky'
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
  // Both layers must stay mounted for the next sunrise or sunset.
  return '.night{display:inline}' + skyCss(daySeconds, true)
}

/** Keyframes every draw shares. Timing is slow on purpose: nothing flashes. */
export const MOTION = [SNACK_CSS, FEEL_CSS, EXPRESSION_CSS,
  '.expression-base{opacity:var(--stand-base,1)}.expression-happy,.snack-happy{opacity:var(--stand-happy,0)}',
  '@keyframes wa{0%{opacity:1}50%{opacity:0}}@keyframes wb{0%{opacity:0}50%{opacity:1}}',
  '.fa{animation:wa .44s steps(1,end) infinite}.fb{opacity:0;animation:wb .44s steps(1,end) infinite}',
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

const DESK_CHAIR = '<g stroke="#171e23" stroke-width=".6">' + rect(3, 15.4, 10, 5, '#385550', 2) + line('M8 20.5v1.6m-4 1 4-1 4 1', '#45494b', .7) + ellipse(4, 23, .8, .65, '#131b22') + ellipse(12, 23, .8, .65, '#131b22') + line('M4.5 16.8h7', '#628478', .45) + '</g>'

// Give the generated bunny eyes the same first-paint expression as vector eyes.
const SPRITES = [BUNNY_SPRITES.replaceAll('style="animation:var(--snack-eyes,none)"', 'class="expression-base"'),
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
  linear('floor', ['#965743', '#69382f', '#794233']),
  linear('walnut', ['#78573f', '#553e32']), linear('stone', ['#977255', '#65503d']), linear('velvet', ['#48756a', '#29544e']),
  linear('brass', ['#9b8564', '#5d5140']),
  glow('gh', '#ffbd65', .25), glow('gc', '#8eb0bc', .2), glow('gf', '#d8c7a6', .25), glow('gg', '#94b8a5', .12),
].join('')
const TERRACOTTA = '<pattern id="clay" width="63" height="42" patternUnits="userSpaceOnUse">' +
  path('M2 1h21v14H2zM23 29h21v13H23ZM23 0h21v1H23z', '#f3ad70', ' opacity=".072"') +
  path('M23 15h21v14H23zM44 1h19v14H44zM0 1h2v14H0z', '#2e1423', ' opacity=".12"') +
  line('M0 1H63M0 15H63M0 29H63M2 0V42M23 0V42M44 0V42', '#321d23', .86, ' opacity=".66"') +
  line('M0 2H63M0 16H63M0 30H63M3 0V42M24 0V42M45 0V42', '#ffc28c', .42, ' opacity=".32"') +
  path('M4 4h7l-5 .7v3zM26 20l3-2h9l-10 .8zM47 31h4l-3 1v3Z', '#e6a372', ' opacity=".24"') +
  line('M18 11h1m-2-2h.6M38 6h.7M31 24h1M9 31h.9M54 19h2M51 35h1', '#3c2123', .6, ' opacity=".44"') + '</pattern>'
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
// A small white iron bistro table, low enough to stay below a seated sitter's face.
// Origin: the floor under its centre; the top sits TOP_UP px up.
const TOP_UP = 7
const { rx: TABLE_RX, ry: TABLE_RY } = KITCHEN_TABLES[0]
const CAFE_TOP = def('gardenTable',
  line('M0-' + (TOP_UP - 1) + 'V-1M-4.6-.8q-1 0-1.3 .9M4.6-.8q1 0 1.3 .9', '#c7d6ca', 1.1) + ellipse(0, -.9, 4.6, 1.1, '#c7d6ca') +
  ellipse(0, -TOP_UP + 1, TABLE_RX, TABLE_RY, '#93ab9e') + ellipse(0, -TOP_UP, TABLE_RX, TABLE_RY, '#f5f0dc') +
  ellipse(0, -TOP_UP, TABLE_RX - 1.4, TABLE_RY - 1, '#e2e3d4') + line('M-7-' + (TOP_UP - 3) + 'q7 2.6 14 0', '#ffffec', .45) +
  // A cup on one side and a tiny potted sprig in the middle.
  ellipse(-4, -TOP_UP - .4, 1.5, .7, '#d8cdb5') + rect(-5.4, -TOP_UP - 3, 2.8, 2.6, '#fff8e8', .6) + line('M-2.6-' + (TOP_UP + 2.2) + 'q1.2 0 1.2 .9t-1.2 .9', '#fff8e8', .5) +
  rect(2.2, -TOP_UP - 2.4, 2.6, 2.4, '#b9785a', .5) + ellipse(3.5, -TOP_UP - 3.4, 2, 1.5, '#6f9c72') + ellipse(2.8, -TOP_UP - 4.1, 1, .8, '#8fbf86'))
const CAFE_SHADOWS = KITCHEN_TABLES.map(({ x, y, rx }) => ellipse(x, y - .4, rx * .8, 1.8, '#0d151c', ' opacity=".55"')).join('')
const CAFE_TABLES = KITCHEN_TABLES.map(({ x, y }) => use('gardenTable', x, y))
const kneeClip = (seat: TableSeat): string => 'cafe-knees-' + seat.x + '-' + seat.y
// The top's outline (its rim included), in room coordinates.
const topOutline = ({ x, y }: { x: number; y: number }): string =>
  'M' + (x - TABLE_RX - .5) + ' ' + (y - TOP_UP + .5) + 'a' + (TABLE_RX + .5) + ' ' + (TABLE_RY + 1) + ' 0 1 0 ' + (2 * TABLE_RX + 1) + ' 0a' + (TABLE_RX + .5) + ' ' + (TABLE_RY + 1) + ' 0 1 0 ' + (-2 * TABLE_RX - 1) + ' 0Z'
// A chair can be ahead of the walker while its table is behind: never repaint chair parts over a top.
const CHAIR_CLIP = '<clipPath id="visibleChairs"><path clip-rule="evenodd" d="M290 68h94v100h-94z' + KITCHEN_TABLES.map(topOutline).join('') + '"/></clipPath>'
// The part of a sitter hidden by their own table is cut out of the sitter: a repainted top
// would sit above the room's light as a pale patch. A back sitter loses everything inside the
// top; a side sitter only the near half below the top's centre line (lap and knees), so the
// face beside the table is never cut.
const nearHalf = ({ x, y }: { x: number; y: number }): string =>
  'M' + (x - TABLE_RX - .5) + ' ' + (y - TOP_UP + .5) + 'a' + (TABLE_RX + .5) + ' ' + (TABLE_RY + 1) + ' 0 0 0 ' + (2 * TABLE_RX + 1) + ' 0Z'
const kneeCut = (seat: TableSeat): string => '<path clip-rule="evenodd" d="M-20-60h440v360h-440z' +
  (seat.side === 'back' ? topOutline : nearHalf)(KITCHEN_TABLES[seat.table]) + '"/>'
const CAFE_DEFS = CHAIR_CLIP + CAFE_TOP + def('cafe-tables', CAFE_TABLES.join('')) + Object.values(TABLE_SEATS).map(seat =>
  '<clipPath id="' + kneeClip(seat) + '">' + kneeCut(seat) + '</clipPath>'
).join('')
const TABLE = use('cafe-tables')
/** Place a shared pile symbol at its original bottom-left anchor. */
export const clutterAt = (x: number, y: number, kind: ClutterKind): string => use('pile-' + kind, x, y)

// ---------------------------------------------------------------- room
const RIBS = 'M5 0L48 18V63M379 0L336 18V63' +
  Array.from({ length: 5 }, (_, i) => `M${i * 72 + 48}-12L${i * 48 + 96} 18V63`).join('')
const SILL = 'M5 75L48 63H336L379 75'
const SUN_PATCHES = Array.from({ length: 5 }, (_, i) => {
  const x = 51 + i * 48
  return `M${x} 65h44l-14 22H${x - 14}zM${x - 16} 90h44l-34 54h-44z`
}).join('')
const BULBS = 'M8 4h.1M24 8h.1M40 10h.1M56 10h.1M72 8h.1M88 4h.1'
export type GreenhouseDecor = {
  landscape: Landscape
  weather: string
  roof: string
  strandId: string
  bulbs: string
  daytimeLights: boolean
  pot: string
  door: string
  floor: string
  defs: string
  /** Drawn in the right floor corner instead of the potted plant (absolute room units). */
  corner?: string
  /** Under the corner piece and never repainted over walkers (soft shadows). */
  cornerUnder?: string
}

export const warmBulbs = line(BULBS, '#fff1bc', 2.6)
const stringLights = (decor: GreenhouseDecor): string => def(decor.strandId, line('M0 0q48 20 96 0', '#18242b', .6) +
  line(BULBS, '#ffbb55', 7, ' opacity=".19"') + decor.bulbs)

const glasshouse = (decor: GreenhouseDecor): string => skyView(decor.landscape) + decor.weather +
  '<g class="day">' + path('M31-12h18L30 9 19 5zM92-12h32L96 17H68zM100 17l28-29h7l-28 29zM210-12h27l-26 29h-18zM320-12h20l-27 29h-20zM120 19h12l-26 43H94zM137 19h4l-26 43h-4zM217 19h19l-26 43h-19zM359 10l14-6-24 36-11 2Z', '#f9f8e4', ' opacity=".14"') +
  '<g class="sunlight">' + path(SUN_PATCHES, '#ffdf93', ' opacity=".098"') + ellipse(123, 75, 120, 62, 'url(#sunHalo)') + '</g></g>' +
  '<g class="night">' + line(RIBS + 'M5 1H379', '#6196a8', 2.6, ' opacity=".5"') + '</g>' +
  path('M5 0L48 18V63L5 75ZM336 18L379 0V75L336 63Z', '#153d4c', ' opacity=".21"') +
  line(RIBS + 'M5 35L48 39H336L379 35M24 8v61M360 8v61M5 1H379', '#173536', 1.6) +
  line('M5 0L48 18H336L379 0' + SILL, '#1b3431', 2.8) + line('M5 1.5L48 19H336L379 1.5M48 40H336' + SILL, '#719789', .65) +
  decor.roof + line('M64 1v8M72 1v8M322 1v4M342 1v4', '#273e37', .75) +
  (decor.daytimeLights ? '' : '<g class="night">') + use(decor.strandId, 48, 18) + use(decor.strandId, 144, 18) + use(decor.strandId, 240, 18) +
  ellipse(192, 26, 54, 10, 'url(#sunHalo)') + (decor.daytimeLights ? '' : '</g>') + path('M0-12h5v228H0zM379-12h5v228h-5z', '#181c20')

const gardenDefs = (decor: GreenhouseDecor): string => [
  def('sprig', path('M0 0Q-9-2-7-7-1-8 0 0Q-4-9 1-12Q5-8 0 0Q2-8 8-6Q7-1 0 0', '#427653') +
    path('M0 0Q-6 0-5-4Q-1-5 0 0Q1-6 5-5Q6-1 0 0', '#86a55b')),
  def('pot', use('sprig', 0, -6) + path('M-5-6H5L3 0H-3Z', '#b76d45') + rect(-5, -6, 10, 1.5, '#e8ac70') + decor.pot),
  def('ivy', line('M0 0q-3 4-1 9t-1 9', '#3b6441', .6) +
    path('M-1 5q-5 0-5-4 4 0 5 4M-1 9q0-6 5-5 0 4-5 5M0 13q-6 0-5-5 4 0 5 5M0 14q4-5 5-2 0 3-5 2M-1 15q3 4-2 6-2-5 2-6', '#508351')),
  def('basket', line('M0-37V-9L-6 1M0-9L6 1', '#50493b', .6) + path('M-6 0Q-5 11 4 6L6 0Z', '#975a3d') +
    use('sprig') + use('ivy', -5) + use('ivy', 5, -2)),
  def('bloom', path('M-3-6Q-7-10-6-15L-2-11Q-4-19 1-21Q4-12 2-10L7-15Q7-8 2-6Z', '#57744c') +
    path('M-5-6h10L4 0H-4Z', '#9da786') + line('M-1-18h.1M-5-14h.1M4-13h.1', '#ffae5c', 3.6) +
    line('M-2-18h2m-6 4h2m7 1h2', '#ffe49d', 1)),
].join('')

const SHELVES = use('basket', 40, 20) + use('basket', 92, 20) + use('basket', 269, 13) +
  path('M9 28h40v2H9zM9 48h40v2H9zM9 65h40v2H9z', 'url(#walnut)') + line('M11 28v40M47 28v40', '#714d34', 1.5) +
  use('pot', 17, 28) + use('pot', 32, 48) + use('pot', 15, 65) + use('pot', 156, 46) +
  use('pot', 234, 56) + use('pot', 255, 56) + use('pot', 329, 43) +
  use('ivy', 12, 25) + use('ivy', 163, 43) + '<use href="#ivy" transform="translate(226 55) scale(.8 .62)"/>' +
  use('bloom', 244, 56) + use('bloom', 19, 48) + use('sprig', 366, 21) + rect(362, 20, 8, 4, '#917259') +
  path('M222 56h41v2h-41zM223 58h2v6h-2zM260 58h2v6h-2z', '#9c7951') +
  path('M23 65h12l2-8H21zM135 46h10v-2h-10z', '#a27350') + rect(136, 42, 8, 2, '#98a593') +
  use('sprig', 29, 58) + rect(174, 42, 11, 4, '#354847') + rect(175, 42, 9, 1, '#e3c496')

const plantShape = (x: number, y: number): string => {
  let leaves = ''
  const branches = [[-7, -22, -1, -14], [7, -26, 1, -14], [-6, -32, 0, -22], [5, -36, 0, -26], [-3, -40, 0, -31], [8, -18, 1, -10]]
  for (const [bx = 0, by = 0, tx = 0, ty = 0] of branches) {
    leaves += line('M' + (x + tx) + ' ' + (y + ty) + 'L' + (x + bx) + ' ' + (y + by), '#415448', .55) +
      path('M' + (x + tx) + ' ' + (y + ty) + 'Q' + (x + bx - 6) + ' ' + (y + by - 3) + ' ' + (x + bx) + ' ' + (y + by - 4) + 'Q' + (x + bx + 7) + ' ' + (y + by + 2) + ' ' + (x + tx) + ' ' + (y + ty), by % 4 === 0 ? '#478161' : '#24604d')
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
  rect(left, top, 32, 13, 'url(#walnut)', 1) + line('M' + (left + 1) + ' ' + (top + 1) + 'h30', '#bc8c54', .45) +
  line('M' + (left + 1) + ' ' + (top + 13) + 'h30', '#1e2426', .6) +
  rect(cx - 7, top + 3.8, 14, 5, '#252e32', .8) +
  rect(cx - 8, top - 13, 16, 13, '#111b22', 1) + line('M' + (cx - 7) + ' ' + (top - 12) + 'h14', '#556269', .4) +
  line('M' + cx + ' ' + top + 'v2.5m-3 0h6', '#788083', .7) +
  rect(cx - 5.5, top + 5, 11, 2.8, '#5e686b', .5) + line('M' + (cx - 4.5) + ' ' + (top + 6) + 'h9', '#90968e', .4) +
  ellipse(cx + 8.5, top + 6.4, 1.1, 1.5, '#757e7b')
const deskAt = (left: number, top: number, decor: string): string => use('officeDesk', left, top) + deskDecor(left, top, decor)
const atSeat = (seat: TableSeat, svg: string): string => seat.side === 'back'
  ? '<g transform="translate(' + seat.x + ' ' + seat.y + ')">' + svg + '</g>'
  : '<g style="--emote-flip:' + (seat.side === 'left' ? 1 : -1) + '" transform="translate(' + seat.x + ' ' + seat.y + ') scale(' + (seat.side === 'left' ? 1 : -1) + ' 1)">' + svg + '</g>'
// The approach ends just in front of the legs, at the bunny's feet.
const CAFE_CHAIR = line('M-5-5l-1 4M3-5l1 4M-5-5Q-9-14-5-14Q1-14-3-6M-5-5Q-1-6 2-4', '#c7d6ca', .85) +
  line('M-5-6Q-9-12-5-11Q-1-13-5-6', '#f6eed8', .56) + ellipse(-.6, -5.4, 5.4, 2.5, '#a7bdb0') +
  ellipse(-.6, -6, 5.4, 2.2, '#f5f0dc') + ellipse(-.6, -6.3, 4.5, 1.7, '#74a393')
// The back seat's chair seen from the front: a hoop back the sitter mostly hides.
const CAFE_CHAIR_FRONT = line('M-4-6l-.4 6M4-6l.4 6', '#c7d6ca', .85) + line('M-3.6-6.5V-10.5Q-3.6-14 0-14Q3.6-14 3.6-10.5V-6.5', '#c7d6ca', .85) +
  line('M-2-7.3V-10.3Q-2-12.3 0-12.3Q2-12.3 2-10.3V-7.3', '#f6eed8', .5) + ellipse(0, -5.4, 5, 1.8, '#a7bdb0') + ellipse(0, -6, 5, 1.5, '#f5f0dc') + ellipse(0, -6.2, 4.1, 1.1, '#74a393')
const chairAt = (seat: TableSeat): string => seat.side === 'back' ? use('cafeChairFront', seat.x, seat.y) : seat.side === 'left' ? use('cafeChair', seat.x, seat.y)
  : `<use href="#cafeChair" transform="translate(${seat.x} ${seat.y}) scale(-1 1)"/>`
const PENDANT = def('pendant', ellipse(0, 9, 23, 23, 'url(#gh)') + path('M-7 0l4-5h6l4 5Z', '#24463f') +
  ellipse(0, 0, 7, 1, '#ffcd7c') + ellipse(0, .3, 4, .7, '#ffebb0'))
const pendantGlow = (x: number, y: number): string => ellipse(x, y + 12, 22, 20, 'url(#gh)') + ellipse(x, y + 31, 25, 5, 'url(#gh)')

const SOFA_FEET = line('M314 184v6m34-6v6', '#968568', .8)
const SOFA_FRONT = rect(316, 179, 30, 6, '#37675c', 1.5) + rect(310.5, 165, 6.5, 22, 'url(#velvet)', 2.2) +
  rect(345, 165, 6.5, 22, 'url(#velvet)', 2.2)
const SOFA = ellipse(331, 188, 22, 3.2, '#111a20', ' opacity=".6"') + SOFA_FEET +
  rect(310, 158, 42, 30, '#1c3938', 3) + rect(312, 159, 38, 17, 'url(#velvet)', 3.5) +
  rect(316, 171, 14.6, 8, '#598879', 2.2) + rect(331.4, 171, 14.6, 8, '#527e73', 2.2) + SOFA_FRONT +
  rect(318, 163, 8, 8, '#d6aa67', 1.8, ' transform="rotate(-8 322 167)"') + rect(335, 163, 8, 8, '#b76e50', 1.8, ' transform="rotate(9 339 167)"')

const WASTE_BIN = rect(252, 150, 9, 10, '#2d3a3f', 1.2) + ellipse(256.5, 151, 4, 1.2, '#16242b') + line('M254 154v4m2-4v4m2-4v4', '#52605e', .35)
const gx = GLOBE.x, gy = GLOBE.y
const GLOBE_STAND = ellipse(gx + 6, gy + 25, 7, 1.8, '#111b22', ' opacity=".6"') + ellipse(gx + 6, gy + 24, 5.5, 1.4, 'url(#brass)') + line('M' + (gx + 6) + ' ' + (gy + 13) + 'v10', '#95805c', .8) +
    ellipse(gx + 6, gy + 6, 8, 7.5, 'none', ' stroke="#968361" stroke-width=".7" transform="rotate(-24 ' + (gx + 6) + ' ' + (gy + 6) + ')"') + ellipse(gx + 6, gy + 6, 6, 6, '#767358')

// Keep the map and its animation on the same surface for both paints.
export const GLOBE_SPIN = '@keyframes sp{to{transform:translate(-12px,0)}}.spin{animation:sp 2.4s linear infinite}'
const GLOBE_FACE = def('globeLand', path('M1 2l2-1 2 1-.4 2L3 5 2 3Zm5 4 2-2 3 1-1 3-2 2-1-2ZM0 8l2 1 1 2H0', '#b5a27b')) +
  def('globeFace', '<g clip-path="url(#glc)"><g class="spin">' + use('globeLand', gx, gy + 1) + use('globeLand', gx + 12, gy + 1) +
    '</g></g>' + ellipse(gx + 4, gy + 3, 2, 1, '#e0c897', ' opacity=".2"'))

export const leaf = line('M63 37q-1-6 8-9 1 8-8 9l5-5', '#f4d98e', .65, ' opacity=".65"')
const door = (decor: GreenhouseDecor): string => rect(54, 17, 28, 47, '#231f20') + rect(56, 18, 24, 46, 'url(#walnut)') +
  rect(58, 20, 20, 44, '#211e21') + rect(59, 21, 18, 43, '#2e544b') +
  line('M61 41V25H75V41ZM61 44H75V61H61Z', '#b78d5c', .55, ' opacity=".67"') +
  decor.door +
  path('M73 41h2v6h-2zM59 64h18v1H59z', '#d4b47b') + rect(57, 65, 22, 5, '#26312c') +
  line('M59 69h18M59 66h18', '#997857', .4) + rect(60, 8, 16, 7, '#22272a')

const ARCHIVE = rect(132, 46, 32, 21, '#254339') + rect(134, 49, 28, 15, '#211f23') +
  path('M136 63v-9h3v9zM151 63v-8h2v8z', '#aa7856') + path('M140 63v-8h2v8zM155 63l-1-10 3-.2 1 10z', '#74887c') +
  path('M143 63V52h3v11zM147 63v-9h3v9z', '#bc9d65') + line('M136 56h3m4-2h3m1 3h3m1 4h2', '#ead198', .5) +
  path('M170 46h31v22h-31zM132 46h32v2h-32z', 'url(#walnut)') + rect(171, 48, 29, 19, '#254339') +
  path('M172 49h27v8h-27zM172 58h27v8h-27z', '#567063') +
  path('M182 51h6v1h-6zM182 60h6v1h-6zM132 46h32v.55h-32zM170 46h31v.55h-31z', '#cca465')
const RACK_ROWS = [28, 34, 40, 46, 52, 58]
const RACK = rect(268, 22, 20, 46, '#261f20') + rect(269, 23, 18, 43, '#254339') +
  path(RACK_ROWS.map(y => `M270 ${y}h16v5h-16z`).join(''), '#19242a') +
  line('M270 25h16' + RACK_ROWS.map(y => `M278 ${y + 2}h6m-6 1.5h6`).join(''), '#687670', .6)

const KITCHEN = rect(321, 37, 54, 31, '#254339') + rect(322, 38, 52, 10, 'url(#stone)') +
  path([323, 336, 349, 362].map(x => `M${x} 49h12v17h-12z`).join(''), 'url(#walnut)') +
  line('M326 53v4m13-4v4m13-4v4m13-4v4', '#dfac6b', .7) +
  rect(337, 39, 14, 6, '#89968b') + rect(338, 40, 12, 4, '#364446') + line('M344 39v-5q0-3-3-1', '#cdc0a1', 1) +
  rect(359, 24, 12, 20, '#1d2429') + rect(360, 25, 10, 9, '#655953') + rect(361, 29, 8, 3, '#c4a470') + use('mugS', 363, 38) +
  rect(296, 16, 22, 52, '#1d2324') + rect(297, 17, 20, 50, '#3b6057') + line('M298 35h18M300 24v8M300 40v11', '#c5ac80', .7) +
  rect(306, 46, 5, 6, '#c4bca1') + line('M307 48h3m-3 1h2', '#51564c', .4) + rect(312, 4, 38, 24, '#302a28') + rect(313, 5, 36, 22, '#876741')

const FLOOR_PLANTS = [[46, 88]] as const
/** The right floor corner: a plant by default; a theme may put something else there. */
const CORNER = { x: 372, y: 154 } as const
export const room = (decor: GreenhouseDecor): string => {
  let body = rect(0, -TITLE_BAR, W, H + TITLE_BAR, '#181c20') + rect(5, WALL_BOTTOM, W - 10, H - WALL_BOTTOM, 'url(#floor)') +
    rect(5, WALL_BOTTOM, W - 10, H - WALL_BOTTOM, 'url(#clay)') + rect(5, WALL_BOTTOM, W - 10, 4, '#160f19', 0, ' opacity=".3"') +
    line('M292 64V216', '#c49254', .6, ' opacity=".3"') + glasshouse(decor) +
    ellipse(334, 181, 39, 25, '#203832') + ellipse(334, 181, 37, 23, '#39574c') +
    ellipse(334, 181, 35, 21, 'none', ' stroke="#bd9c60" stroke-dasharray="2 1" stroke-width=".6"') +
    SHELVES + door(decor) + ARCHIVE + RACK + KITCHEN
  for (const desk of DESKS) body += deskAt(desk.left, desk.top, desk.decor)
  body += WASTE_BIN
  for (const [x, y] of FLOOR_PLANTS) body += plantAt(x, y)
  body += (decor.cornerUnder ?? '') + CAFE_SHADOWS
  for (const seat of Object.values(TABLE_SEATS)) body += chairAt(seat)
  // The corner piece stands nearer than the table and its right chairs.
  return body + TABLE + '<g id="vcorner">' + (decor.corner ?? plantAt(CORNER.x, CORNER.y)) + '</g>' + SOFA + GLOBE_STAND + use('globeFace') + line('M29-12V8M252-12V10M330-12V70', '#302722', .55) +
    use('pendant', 29, 12) + use('pendant', 252, 14) + use('pendant', 330, 74) + decor.floor
}

// Translucent shadows are already in the room; copies keep only opaque paint so a redraw matches the room.
const opaqueOnly = (svg: string): string => svg.replace(/<(?:ellipse|path|rect)\b[^>]* opacity="[^"]+"[^>]*\/>/g, '')
export const VECTOR_OCCLUDER_DEFS: Readonly<Record<string, string>> = Object.fromEntries(Object.entries({
  voDesk: deskShape(0, 0, 16), voDeskChair: DESK_CHAIR, voPlant: plantShape(0, 0), voCafeChair: use('cafeChair'), voCafeChairFront: use('cafeChairFront'),
}).map(([id, svg]) => [id, def(id, opaqueOnly(svg))]))

/** Opaque furniture copies in room coordinates, repainted over vector actors behind them.
 * No masks: masked animated actors drop the real app to about 20 fps. */
export const VECTOR_OCCLUDERS = [
  ...DESKS.map(d => ({ y: d.top + 13, top: d.top - 14, left: d.left - 2, right: d.left + 34, svg: use('voDesk', d.left, d.top) + deskDecor(d.left, d.top, d.decor) })),
  ...DESKS.map(d => ({ y: d.top + 27, top: d.top + 21, left: d.cx - 6, right: d.cx + 6, svg: use('voDeskChair', d.cx - 8, d.top + 6) })),
  ...FLOOR_PLANTS.map(([x, y]) => ({ y, top: y - 44, left: x - 13, right: x + 13, svg: use('voPlant', x, y) })),
  // Whatever the theme drew in the corner, repainted as drawn (wide enough for a tree).
  { y: CORNER.y, top: CORNER.y - 56, left: CORNER.x - 20, right: CORNER.x + 13, svg: '<use href="#vcorner"/>' },
  ...Object.values(TABLE_SEATS).map(seat => ({ y: seat.y, top: seat.y - 15, left: seat.x - 8, right: seat.x + 8, svg: '<g clip-path="url(#visibleChairs)">' + atSeat(seat, use(seat.side === 'back' ? 'voCafeChairFront' : 'voCafeChair')) + '</g>' })),
  ...KITCHEN_TABLES.map((t, i) => ({ y: t.y, top: t.y - TOP_UP - t.ry - 4, left: t.x - t.rx - 1, right: t.x + t.rx + 1, table: i, svg: CAFE_TABLES[i]! })),
  { y: 160, top: 149, left: 251, right: 262, svg: WASTE_BIN },
  { y: GLOBE.y + 25, top: GLOBE.y - 3, left: GLOBE.x - 3, right: GLOBE.x + 15, svg: GLOBE_STAND + use('globeFace') },
  // Feet remain behind the backrest until they reach the seat seam.
  { y: 171, top: 157, left: 309, right: 353, table: 'sofa', svg: SOFA },
  { y: 188, top: 164, left: 310, right: 352, table: 'sofa', svg: SOFA_FEET + SOFA_FRONT },
].map(o => ({ ...o, svg: opaqueOnly(o.svg) }))


/** Knee overlays share their sitter's depth, below the next chair's face. */
export const atTable = (seat: TableSeat, snack = false, rest?: RestGesture): { body: string; front: string; snack: string } => {
  const back = seat.side === 'back', pose = back ? 'kF' : 'kS', lift = back ? -23 : -21
  const placeRest = (body: string): string => atSeat(seat, '<g transform="translate(-8 ' + lift + ')">' + body + '</g>')
  return {
    body: '<g clip-path="url(#' + kneeClip(seat) + ')">' +
      (rest === undefined ? atSeat(seat, use(pose, -8, lift)) : placeRest(rest.draw(use(pose)))) + '</g>',
    front: '',
    snack: rest !== undefined ? placeRest(rest.props(!back)) : snack ? atSeat(seat, use(back ? 'snackFront' : 'snackSide', -8, lift)) : '',
  }
}
export const GLOWING = rect(61, 9, 14, 5, '#527e69', .5) + line('M64 11.5h7m-2-1 2 1-2 1', '#c0cbb1', .5) +
  '<g class="night">' + line('M7 1.7h370', '#ba9667', .45, ' opacity=".65"') + ellipse(330, 74.2, 5.5, .6, '#d8b981') + ellipse(29, 12.2, 5.5, .6, '#c6a773') + ellipse(252, 14.2, 5.5, .6, '#c6a773') + '</g>' +
  DESKS.filter(d => d.decor === 'lamp').map(d => ellipse(d.left + 7, d.top + 3, 2, .4, '#cfad77')).join('')
export const NIGHT_LIGHTS = pendantGlow(29, 12) + pendantGlow(252, 14) + pendantGlow(330, 74) +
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
export const rackLights = (isBusy: boolean): string => {
  let body = '', i = 0
  for (const y of RACK_ROWS) for (const x of [271, 273]) {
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
export const definitions = (decor: GreenhouseDecor): string => '<defs>' + SPRITES + GRADIENTS + TERRACOTTA + stringLights(decor) + gardenDefs(decor) + PENDANT + GLOBE_FACE + CLIPS + CLUTTER_DEFS + CAFE_DEFS + skyDefs(decor.landscape) + SNACK_DEFS + REST_DEFS + EMOTE_DEFS +
  def('codex-desk-note', CODEX_NOTE) +
  def('officeDesk', deskShape(0, 0, 16)) + def('officePlant', plantShape(0, 0)) + def('officeDoorOpen', DOOR_OPEN) + def('cafeChair', CAFE_CHAIR) + def('cafeChairFront', CAFE_CHAIR_FRONT) + decor.defs + '</defs>'


