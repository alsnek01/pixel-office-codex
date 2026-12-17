// Draws the office: the room, then everyone where the scene puts them. Walks
// run in CSS, timed against `now`, so a redraw picks a walk up where it is.

import type { OfficeAct, OfficeCast, OfficeScene, OfficeWalker } from '../../types'
import {
  CSS,
  GLOWING,
  MOTION,
  STICKY_SPOTS,
  atTable,
  clutterAt,
  doorOpen,
  drawerOpen,
  fridgeLight,
  fridgeOpen,
  stickyAt,
  GLOBE_SPIN,
  nightCss,
  rackLights,
  screenGlow,
  screenOf,
  steamAt,
} from './art'
import { themeFor } from './themes/index'
import { bunnyStyle } from './casts'
import { characterFrame, hasVectors, vectorOf } from './characters'
import type { CharacterSheet } from './characters'
import type { CastConfig } from './cast-config'
import { CLUTTER, DESKS, H, JANITOR_SPEED, SOFA_SEATS, TABLE_SEATS, TITLE_BAR, W, deskOfSpot, lengthOf, pointOf, pointsOf } from './layout'
import type { Clutter, Pt } from './layout'
import { text, textWidth } from './pixel'
import { destOf, placeOf } from './world'
import { motionOf, POSE_MS, poseOffset, positionAt } from './motion'
import type { MovingWalker } from './motion'
import { progress } from './timing'
import type { Easing } from './timing'
import { foodCss, snackCss, snackDefinitions, snackGesture, snackProgram } from './snack'
import type { SnackProgram } from './snack'
import { DEFAULT_REST, restFrame } from './rest-motion'

const CUSTOM_REST_MOTIONS = false
import type { RestGesture } from './rest-motion'
import { compactSvg } from './svg'
import { compactSvgStyles, splitSvgLayers, SVG_LAYER_LIMIT } from './svg-layers'
import { departureFeel, settleSprite } from './game-feel'
import { socialFrame } from './social'
import { lifeEnvelope, OVERRIDE_LIFE_CSS } from './override-life'
import { VECTOR_CSS, VECTOR_SNACK_DEFS, SHARED_VECTOR_SNACK_DEFS, sharedVectorSnackDefinitions, vectorBlinkStyle, vectorSnackCss, vectorSnackGesture } from './vector-motion'
import { POSES } from './sheet-layout'
import { vectorOcclusion } from './vector-occlusion'

const DESK_ACTS: ReadonlySet<OfficeAct> = new Set<OfficeAct>(['type', 'think', 'ask', 'rest'])

const ms = (n: number): string => `${Number(n.toFixed(3))}ms`
const pct = (n: number): string => `${Number(n.toFixed(6))}%`

// Make room for the shared snack art in crowded frames. Only generated walker
// rules are folded; their timing and geometry stay identical, including inline uses.
const shareFrameMotion = (svg: string): string => {
  const frames = new Map<string, string>(), aliases = new Map<string, string>(), classes = new Map<string, string[]>()
  svg = svg.replace(/@keyframes (k\d+[a-z]*)\{((?:[^{}]+\{[^{}]*\})+)\}/g, (rule: string, name: string, body: string) => {
    // CSS accepts a comma-separated list of offsets with the same declaration.
    // Keep duplicate offsets untouched so their original cascade order survives.
    const stops = [...body.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    const offsets = stops.flatMap(stop => (stop[1] ?? '').split(','))
    if (new Set(offsets).size === offsets.length) {
      const groups = new Map<string, string[]>()
      for (const stop of stops) {
        const value = stop[2] ?? '', keys = groups.get(value) ?? []
        keys.push(stop[1] ?? '')
        groups.set(value, keys)
      }
      body = [...groups].map(([value, keys]) => `${keys.join(',')}{${value}}`).join('')
    }
    const shared = frames.get(body)
    if (shared === undefined) { frames.set(body, name); return `@keyframes ${name}{${body}}` }
    aliases.set(name, shared)
    return ''
  }).replace(/animation:([\w-]+)(?=\s)/g, (rule: string, name: string) => aliases.has(name) ? `animation:${aliases.get(name)}` : rule)
  return svg.replace(/(\.(?:person\d+|k\d+(?:move|out|in|old|born)))\{([^{}]+)\}/g, (_rule: string, name: string, body: string) => {
    const names = classes.get(body) ?? []
    names.push(name)
    classes.set(body, names)
    return ''
  }).replace('</style>', [...classes].map(([body, names]) => `${names.join(',')}{${body}}`).join('') + '</style>')
}

// The wait is the animation itself, not a delay before a 1 ms one: an image
// player that skips that millisecond keeps the waiting state, and Claude stayed
// unseen at a station until the next redraw. A short wait starts part-way
// through 400 ms, since the app's player takes anything quicker for flashing.
const switchAt = (name: 'ap' | 'hd', wait: number): string => {
  const run = Math.max(wait, 400)

  // A pending hide already has SVG's default opacity of 1.
  return `${name === 'ap' ? 'opacity:0;' : ''}animation:${name} ${ms(run)} steps(1,end) ${ms(wait - run)} both`
}

const fadeStyle = (name: 'fi' | 'fo', duration: number, delay: number, easing: Easing = 'linear'): string => {
  const t = progress(-delay / duration, easing)
  const opacity = Number((name === 'fi' ? t : 1 - t).toFixed(5))
  return `${opacity === 1 ? '' : `opacity:${opacity};`}animation:${name} ${duration}ms ${easing} ${ms(delay)} both`
}

/** The door stays open this long after someone has walked out through it. */
const DOOR_CLOSE_MS = 400

/** Shows `body` from `at` on; drawn plainly once `at` has passed. */
const showFrom = (at: number, now: number, body: string): string =>
  body && at > now ? `<g style="${switchAt('ap', at - now)}">${body}</g>` : body

/** Shows `body` until `at`. */
const showUntil = (at: number, now: number, body: string): string =>
  at === Infinity ? body : at > now ? `<g style="${switchAt('hd', at - now)}">${body}</g>` : ''

const use = (id: string, x: number, y: number, cls?: string): string =>
  `<use href="#${id}"${x === 0 ? '' : ` x="${x}"`}${y === 0 ? '' : ` y="${y}"`}${cls === undefined ? '' : ` class="${cls}"`}/>`

const shadow = (x: number, y: number): string => `<ellipse class="shw" cx="${x}" cy="${y}" rx="5" ry="1.3"/>`

// ---------------------------------------------------------------- walking

type Dir = 'd' | 'u' | 'r' | 'l'
const DIRS: readonly Dir[] = ['d', 'u', 'r', 'l']

type Segment = { a: Pt; len: number; dir: Dir }

const segmentsOf = (points: readonly Pt[]): Segment[] => {
  const out: Segment[] = []

  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]
    const b = points[i]

    if (a === undefined || b === undefined) {
      continue
    }
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const len = Math.hypot(dx, dy)

    if (len > 0) {
      const dir: Dir = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'r' : 'l') : dy >= 0 ? 'd' : 'u'
      out.push({ a, len, dir })
    }
  }

  return out
}

const frames = (a: string, b: string): string =>
  `${shadow(0, 0)}${use(a, -8, -21, 'fa')}${use(b, -8, -21, 'fb')}`

const PERSON: Readonly<Record<Dir, string>> = {
  d: frames('fA', 'fB'),
  u: frames('bA', 'bB'),
  r: frames('sA', 'sS'),
  l: `<g transform="scale(-1 1)">${frames('sA', 'sS')}</g>`,
}

const JANITOR: Readonly<Record<Dir, string>> = {
  d: `${PERSON.d}${use('cart', -7, -7)}`,
  u: `${use('cart', -7, -25)}${PERSON.u}`,
  r: `${PERSON.r}${use('cart', 6, -11)}`,
  l: `<g transform="scale(-1 1)">${PERSON.r}${use('cart', 6, -11)}</g>`,
}

const WALK_DEFS = DIRS.map(dir => `<g id="walk-${dir}">${PERSON[dir]}</g>`).join('')

/** A walk as CSS keyframes: one move, and which way the walker faces when. */
const walking = (walker: OfficeWalker, name: string, now: number, shared: boolean, snapshot = false, compact = false, vectorMotion = false, remainingOnly = false, showEmotes = true): { css: string; svg: string; defs: string; select?: (start: number, end: number) => string } => {
  const previousAct = (walker as MovingWalker).previousPose?.act
  const wasResting = previousAct === 'idle' || previousAct === 'rest'
  const isResting = walker.act === 'idle' || walker.act === 'rest' || walker.act === 'leave'
  const completed = previousAct !== undefined && !wasResting && isResting && walker.kind !== 'janitor' && now < walker.departAt + 380
  const called = wasResting && !isResting && walker.kind !== 'janitor'
  const track = motionOf(walker)
  const points = track.map(one => one.point)
  const segments = segmentsOf(points)
  const dest = points[points.length - 1]
  const total = segments.reduce((sum, one) => sum + one.len, 0)

  const endAt = track[track.length - 1]?.at ?? walker.arriveAt
  if (dest === undefined || total === 0 || endAt <= now) {
    return { css: '', svg: '', defs: '' }
  }
  const span = endAt - walker.departAt
  const timing = `${ms(span)} steps(1,end) ${ms(walker.departAt - now)} both`
  const facing: Record<Dir, string> = { d: '', u: '', r: '', l: '' }
  const used = new Set<Dir>()
  const windows: { dir: Dir; start: number; end: number }[] = []
  let move = ''
  let lastDir: Dir = segments[segments.length - 1]?.dir ?? 'd'
  let previousDir: Dir | undefined

  for (let i = 0; i < track.length - 1; i += 1) {
    const one = track[i], next = track[i + 1]
    if (one === undefined || next === undefined || next.at <= one.at) continue
    const at = pct((one.at - walker.departAt) / span * 100)
    const dx = next.point[0] - one.point[0], dy = next.point[1] - one.point[1]
    if (one.at < walker.arriveAt && (dx !== 0 || dy !== 0)) lastDir = Math.abs(dx) >= Math.abs(dy) ? dx >= 0 ? 'r' : 'l' : dy >= 0 ? 'd' : 'u'
    move += `${at}{transform:translate(${one.point[0] - dest[0]}px,${one.point[1] - dest[1]}px)}`

    if (previousDir !== lastDir) {
      for (const dir of DIRS) if (previousDir === undefined || dir === previousDir || dir === lastDir) facing[dir] += `${at}{opacity:${lastDir === dir ? 1 : 0}}`
      previousDir = lastDir
    }
    used.add(lastDir)
    windows.push({ dir: lastDir, start: one.at, end: next.at })
  }
  const look = walker.kind === 'janitor' ? JANITOR : PERSON
  const currentDir = windows.find(w => w.end > now)?.dir
  let css = `@keyframes ${name}{${move}100%{transform:translate(0px,0px)}}`
  let body = ''
  const facings = new Map<Dir, string>()

  for (const dir of DIRS) {
    if (used.has(dir)) {
      if (remainingOnly && !windows.some(w => w.dir === dir && w.end > now)) continue
      if (snapshot && !windows.some(w => w.dir === dir && w.start <= now && w.end > now)) continue
      css += `@keyframes ${name}${dir}{${facing[dir]}100%{opacity:0}}`
      const gait = `${shadow(0, 0)}<g class="compact-gait" style="animation-delay:-${now % 440}ms">${use(vectorMotion ? dir === 'u' ? 'bA' : dir === 'd' ? 'fA' : 'sA' : 'fA', -8, -21)}</g>`
      const sprite = departureFeel(compact ? (dir === 'l' ? `<g transform="scale(-1 1)">${gait}</g>` : gait) : snapshot || !shared || walker.kind === 'janitor' ? look[dir] : use(`walk-${dir}`, 0, 0), walker, now, completed, called, showEmotes)
      const faceMarkup = snapshot ? sprite : `<g opacity="${dir === currentDir ? 1 : 0}" style="animation:${name}${dir} ${timing}">${sprite}</g>`
      facings.set(dir, faceMarkup)
      body += faceMarkup
    }
  }
  // Depth slices share one body. Copying every facing/pose into each slice
  // exceeded the host's SVG budget when several subagents entered together.
  let defs = `<g id="${name}body">${body}</g>`
  body = use(`${name}body`, 0, 0)
  // Both sprites follow the same physical feet during the arrival crossfade.
  // Linear motion belongs on the animation; facing changes still use steps.
  const [x, y] = positionAt(track, now)
  const offset = `translate(${Number((x - dest[0]).toFixed(4))}px,${Number((y - dest[1]).toFixed(4))}px)`
  css += `.${name}move{transform:${offset};animation:${name} ${ms(span)} linear ${ms(walker.departAt - now)} both}.${name}out{${fadeStyle('fo', POSE_MS, walker.arriveAt - now)}}`
  body = `<g class="${name}out">${body}</g>`
  const previous = (walker as MovingWalker).previousPose
  if (previous !== undefined && now < walker.departAt + POSE_MS) {
    const old = { ...walker, act: previous.act, route: [previous.spot] }
    const pose = poseOf(old), p = pointOf(previous.spot), off = poseOffset(old)
    if (pose !== undefined) {
      defs += `<g id="${name}prev" transform="translate(${-p[0] - off[0]} ${-p[1] - off[1]})">${pose.body}</g>`
      css += `.${name}in{${fadeStyle('fi', POSE_MS, walker.departAt - now)}}.${name}old{${fadeStyle('fo', POSE_MS, walker.departAt - now)}}`
      body = `<g class="${name}in">${body}</g><g class="${name}old">${use(`${name}prev`, 0, 0)}</g>`
    }
  }
  const born = walker.bornAt !== undefined && now - walker.bornAt < 600 ? walker.bornAt : undefined
  const fade = born === undefined ? '' : ` class="${name}born"`
  if (born !== undefined) css += `.${name}born{${fadeStyle('fi', 400, born - now, 'ease-out')}}`

  const trackSvg = `<g id="${name}track"><g transform="translate(${dest[0]} ${dest[1]})"${fade}><g class="${name}move">${body}</g></g></g>`
  defs += trackSvg
  if (!shared) {
    // A depth slice needs only the facings visible during that interval. Keeping
    // all future directions in every slice replicated whole PNG poses per layer.
    const first = [...facings.keys()][0]
    for (const [dir, facing] of facings) {
      let one = trackSvg.replace(`id="${name}track"`, `id="${name}track${dir}"`).replace(`href="#${name}body"`, `href="#${name}body${dir}"`)
      if (dir !== first) one = one.replace(new RegExp(`<g class="${name}old">[\\s\\S]*?</g>`), '')
      defs += `<g id="${name}body${dir}">${facing}</g>${one}`
    }
    const select = (start: number, end: number): string => [...facings.keys()]
      .filter(dir => windows.some(w => w.dir === dir && w.start < end && w.end > start) || dir === first && previous !== undefined && start < walker.departAt + POSE_MS)
      .map(dir => use(`${name}track${dir}`, 0, 0)).join('')
    return { css, defs, svg: select(now, Infinity), select }
  }
  return {
    css,
    defs,
    svg: use(`${name}track`, 0, 0),
  }
}

type Layered = { y: number; svg: string; order?: number }

/**
 * A walk cut where it crosses the depth of something that stands still: each
 * piece sits at its own depth and shows only while the walker is on it. Sorted
 * once at the walk's start, a chair below the start stayed over the walker
 * after it went past, until the next redraw.
 */
const byDepth = (walker: OfficeWalker, svg: string, depths: readonly number[], now: number, select?: (start: number, end: number) => string, snapshot = false): Layered[] => {
  const track = motionOf(walker)
  const points = track.map(one => one.point)
  const total = lengthOf(points)
  const span = (track[track.length - 1]?.at ?? walker.arriveAt) - walker.departAt

  if (total === 0 || span <= 0) {
    return [{ y: placeOf(walker, now)[1], svg }]
  }
  // Where along the walk it crosses a depth, and its depth halfway along each piece.
  const cuts: number[] = [0, total]
  const yAt = (along: number): number => {
    let left = along

    for (let i = 1; i < points.length; i += 1) {
      const a = points[i - 1]
      const b = points[i]

      if (a === undefined || b === undefined) {
        continue
      }
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])

      if (left <= len) {
        return a[1] + (b[1] - a[1]) * (len === 0 ? 1 : left / len)
      }
      left -= len
    }

    return points[points.length - 1]?.[1] ?? 0
  }
  let done = 0

  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]
    const b = points[i]

    if (a === undefined || b === undefined) {
      continue
    }
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])

    for (const depth of depths) {
      if ((a[1] - depth) * (b[1] - depth) < 0) {
        cuts.push(done + (len * (depth - a[1])) / (b[1] - a[1]))
      }
    }
    done += len
  }
  cuts.sort((a, b) => a - b)
  const timeAt = (along: number): number => {
    let left = along
    for (let i = 1; i < track.length; i += 1) {
      const a = track[i - 1], b = track[i]
      if (a === undefined || b === undefined) continue
      const len = Math.hypot(b.point[0] - a.point[0], b.point[1] - a.point[1])
      if (left <= len && len > 0) return a.at + left / len * (b.at - a.at)
      left -= len
    }
    return walker.departAt + span
  }
  const pieces: Layered[] = []

  for (let i = 1; i < cuts.length; i += 1) {
    const from = cuts[i - 1] ?? 0
    const to = cuts[i] ?? total

    if (to - from <= 0) {
      continue
    }
    const start = timeAt(from)
    const end = timeAt(to)
    const isLast = i === cuts.length - 1
    if (snapshot && start > now) continue

    if (!isLast && end <= now) {
      continue
    }
    // The last piece ends with the walk itself, which hides at arrival.
    const selected = select?.(Math.max(start, now), isLast ? walker.arriveAt + POSE_MS : end) ?? svg
    const until = isLast || snapshot ? selected : showUntil(end, now, selected)
    pieces.push({ y: yAt((from + to) / 2), svg: snapshot ? until : showFrom(start, now, until) })
  }

  return pieces
}

// ---------------------------------------------------------------- poses

const bubble = (act: OfficeAct, x: number, y: number): string => {
  if (act === 'think') {
    return `${use('bub', x, y)}<path class="ol d1" d="M${x + 2} ${y + 3}h1v1h-1z"/><path class="ol d2" d="M${x + 5} ${y + 3}h1v1h-1z"/><path class="ol d3" d="M${x + 8} ${y + 3}h1v1h-1z"/>`
  }
  if (act === 'ask') {
    return `${use('bub', x, y)}${text('ol', '?', x + 4, y + 1)}`
  }

  return ''
}

/** What a walker looks like once there: the person, what goes over the table, its bubble. */
type Pose = { body: string; front: string; over: string; y: number; snack?: string }

const restAt = (sprite: string, x: number, y: number, rest: RestGesture): string =>
  `<g transform="translate(${x} ${y})">${rest.draw(use(sprite, 0, 0))}${rest.props(false)}</g>`

const poseOf = (walker: OfficeWalker, snack = false, rest?: RestGesture): Pose | undefined => {
  const spot = destOf(walker)
  const [x, y] = pointOf(spot)
  const desk = deskOfSpot(spot)
  const table = TABLE_SEATS[spot]
  const sofa = SOFA_SEATS[spot]

  if (spot === 'din') {
    return undefined
  }
  if (desk !== undefined && DESK_ACTS.has(walker.act)) {
    const at = DESKS[desk]

    if (at !== undefined) {
      const bob = walker.act === 'type' ? 'ty' : walker.act === 'think' ? 'br' : undefined
      const left = at.cx - 8
      const top = at.top + 6

      const person = walker.act === 'rest'
        ? `<g transform="translate(${left + 1.44} ${top}) scale(.82)">${
          rest === undefined ? use('kF', 0, 0) + (snack ? use('snackFront', 0, 0) : '') : restAt('kF', 0, 0, rest)
        }</g>`
        : use('kB', left, top, bob)
      return { body: `${person}${use('chb', left, top)}`, front: '', over: bubble(walker.act, at.cx + 5, at.top - 5), y: at.top + 27 }
    }
  }
  if (table !== undefined) {
    return { ...atTable(table, snack, rest), over: '', y: table.y }
  }
  if (sofa !== undefined) {
    const body = rest === undefined
      ? `${use('kF', sofa - 8, 160)}${snack ? use('snackFront', sofa - 8, 160) : ''}`
      : restAt('kF', sofa - 8, 160, rest)
    return { body, front: '', over: '', y: 180 }
  }
  let body: string

  if (snack) {
    body = use('fS', x - 8, y - 21) + use('snackFront', x - 8, y - 21)
  } else if (rest !== undefined) {
    body = restAt('fS', x - 8, y - 21, rest)
  } else if (spot === 'shA' || spot === 'shB') {
    body = `${use('rd', x - 8, y - 21)}`
  } else if (spot === 'glA') {
    body = use('sS', x - 8, y - 21)
  } else if (spot === 'frA' && walker.act === 'memory') {
    body = `<g class="rum">${use('bS', x - 8, y - 21)}</g>`
  } else if (spot === 'kw' || walker.act === 'idle' || walker.act === 'rest') {
    body = use('fS', x - 8, y - 21)
  } else {
    body = use('bS', x - 8, y - 21)
  }

  return { body: `${shadow(x, y)}${body}`, front: '', over: bubble(walker.act, x + 3, y - 31), y }
}

// ---------------------------------------------------------------- paper

/** When the janitor passes nearest to `pile`, in ms from its start. */
const passOf = (janitor: OfficeWalker, pile: Clutter): number => {
  const points = pointsOf(janitor.from, janitor.route)
  const px = pile.x + 4
  const py = pile.y - 4
  let best = Infinity
  let bestAt = 0
  let done = 0

  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]
    const b = points[i]

    if (a === undefined || b === undefined) {
      continue
    }
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const len = Math.hypot(dx, dy)
    const k = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (len * len)))
    const gap = Math.hypot(a[0] + dx * k - px, a[1] + dy * k - py)

    if (gap < best) {
      best = gap
      bestAt = done + len * k
    }
    done += len
  }

  return (bestAt / JANITOR_SPEED) * 1000
}

const paper = (scene: OfficeScene, janitor: OfficeWalker | undefined, now: number, isOnTable: boolean): string => {
  const level = scene.level ?? 0
  const swept = scene.janitor !== undefined && janitor !== undefined ? scene.janitor.level : -1
  let out = ''

  for (const pile of CLUTTER) {
    if ((pile.onTable === true) !== isOnTable) {
      continue
    }
    const drawn = clutterAt(pile.x, pile.y, pile.kind)

    if (pile.at <= level) {
      out += drawn
    } else if (janitor !== undefined && pile.at <= swept) {
      const gone = janitor.departAt + passOf(janitor, pile)

      if (gone + 600 > now) {
        out += `<g style="${fadeStyle('fo', 600, gone - now, 'ease-in')}">${drawn}</g>`
      }
    }
  }

  return out
}

// ---------------------------------------------------------------- the board

const BOARD_LABEL = 'CONTEXT'

const board = (level: number | undefined): string => {
  const label = level === undefined ? '--%' : `${level}%`
  const color = level === undefined ? 'dn' : level >= 80 ? 'lr' : level >= 50 ? 'la' : 'lg'
  const digits = text(color, label, Math.round(331 - textWidth(label, 2) / 2), 13, 2)
  const lit = level === undefined ? 0 : Math.round(level / 10)
  let bar = ''

  for (let i = 0; i < 10; i += 1) {
    bar += `<path class="${i < lit ? color : 'doff'}" d="M${316 + i * 3} 24h2v2h-2z"/>`
  }

  return `<path class="sc" d="M314 6h34v20h-34z"/>${text('dl', BOARD_LABEL, Math.round(331 - textWidth(BOARD_LABEL) / 2), 7)}${digits}${bar}`
}

// ---------------------------------------------------------------- the office

const isAt = (walker: OfficeWalker, spots: readonly string[], act: OfficeAct): boolean =>
  walker.act === act && spots.includes(destOf(walker))

/** The whole backdrop for this scene at `now`; `dark` draws the night whatever the mode. */
type OfficeRenderOptions = {
  dark?: boolean
  daySeconds?: number
  characters?: CharacterSheet
  castConfig?: CastConfig
  /** Tests: exercise the parked custom rest motions. */
  customRestMotions?: boolean
  activeCodex?: ReadonlySet<string>
  /** Event-refreshed override frames omit invisible future poses/depth slices. */
  snapshot?: boolean
  /** Budget fallback: one walking cell and CSS gait, with the full route clock. */
  compactWalk?: boolean
}
const renderOfficeMarkup = (scene: OfficeScene, now: number, opts: OfficeRenderOptions = {}, quality?: number, keepPriority = true): string => {
  const theme = themeFor(scene.themeId)
  const vectorMode = hasVectors(opts.characters)
  const characters = characterFrame(opts.characters)
  const rests = restFrame()
  const social = socialFrame(scene.walkers, now, w => vectorOf(opts.characters, w.appearance) === undefined)
  const occlusion = vectorOcclusion(new Set(scene.walkers.flatMap<number | string>(w => { const spot = destOf(w); return SOFA_SEATS[spot] !== undefined ? ['sofa'] : TABLE_SEATS[spot] !== undefined ? [TABLE_SEATS[spot]!.table] : [] })))
  const snackPrograms = new Set<string>()
  const snacks: SnackProgram[] = []
  let bunnySnacking = false, vectorSnacking = false
  const people = scene.walkers.filter(walker => walker.kind !== 'janitor')
  const janitor = scene.walkers.find(walker => walker.kind === 'janitor')
  const layer: Layered[] = []
  const walks: { walker: OfficeWalker; svg: string; select?: (start: number, end: number) => string }[] = []
  let css = ''
  // Custom sheets still receive inline poses for characterFrame to replace.
  let walkDefs = opts.characters === undefined ? WALK_DEFS : ''
  let front = ''
  let over = ''
  let back = ''
  let glow = ''

  scene.walkers.forEach((walker, i) => {
    const resting = walker.act === 'idle' || walker.act === 'rest'
    const cast = walker.appearance
    const vector = vectorOf(opts.characters, cast)
    const walk = walking(walker, `k${i}`, now, opts.characters === undefined, opts.snapshot, opts.compactWalk, vectorMode, vector !== undefined, vector === undefined)
    const gesture = resting && vector === undefined && cast !== undefined && opts.characters?.roster.includes(cast)
    const spot = destOf(walker)
    // No snacks at a work desk: eating belongs to lounge seats and stands.
    const atDesk = deskOfSpot(spot) !== undefined
    const snacking = resting && !gesture && !atDesk
    // Rolled once per sit (walker + arrival): personality, tempo, foods, start delay.
    const program = snackProgram(walker.id, walker.arriveAt, vector !== undefined)
    const seatPose = TABLE_SEATS[spot] !== undefined ? TABLE_SEATS[spot]!.side === 'back' ? 'kF' : 'kS'
      : SOFA_SEATS[spot] !== undefined || deskOfSpot(spot) !== undefined ? 'kF' : 'fS'
    // Custom (PNG) character rest motions are parked until vector part art
    // exists: such characters only breathe and look around. Bunnies keep the
    // carrot snack personalities. Re-enable: CUSTOM_REST_MOTIONS = true.
    const solo = vector !== undefined && resting && !atDesk ? vectorSnackGesture(program, now, seatPose, vector.poses[POSES.indexOf(seatPose)]!.mouth)
      : gesture ? rests.gesture(walker, now, CUSTOM_REST_MOTIONS || opts.customRestMotions === true ? opts.castConfig?.motions.get(cast) ?? DEFAULT_REST : [], seatPose)
      : snacking ? snackGesture(program, now, seatPose) : undefined
    if (snacking) {
      if (vector === undefined) bunnySnacking = true
      else vectorSnacking = true
      snacks.push(program); snackPrograms.add(snackCss(program.kind)); snackPrograms.add(foodCss(program.foods)); if (vector !== undefined) snackPrograms.add(vectorSnackCss(program))
    }
    const rest = resting ? social.wrap(walker, solo) : undefined
    const settledRest = rest === undefined ? undefined : { ...rest, draw: (sprite: string) => settleSprite(rest.draw(sprite), walker, now), props: (side: boolean) => settleSprite(gesture ? lifeEnvelope(rest.props(side), walker, now, seatPose === 'kS') : rest.props(side), walker, now) }
    const pose = poseOf(walker, false, settledRest)
    const style = ` data-walker="${walker.id.replace(/[&"<>]/g, '')}" class="person${i}"`
    css += walk.css
    // Vector cells have literal paints; bunny palette/cast selectors are unused.
    css += `.person${i}{${vector === undefined || walker.kind === 'janitor' ? bunnyStyle(walker) : ''}${vector === undefined ? '' : ';' + vectorBlinkStyle(walker, now)}}`
    walkDefs += characters.draw(walk.defs, walker, false, walk.defs.includes('standEventHappy'))

    if (walk.svg !== '') {
      walks.push({ walker, svg: `<g${style}>${characters.draw(walk.svg, walker)}</g>`, select: walk.select === undefined ? undefined : (start, end) => `<g${style}>${characters.draw(walk.select?.(start, end) ?? '', walker)}</g>` })
    }
    if (pose !== undefined && (!opts.snapshot || walker.arriveAt <= now)) {
      let body = characters.draw(pose.body, walker, true, rest?.hasEvents === true, now)
      if (rest === undefined && now < walker.arriveAt + 520) body = body.replace(/<use href="#(?:cs\d+)?(?:kB|kF|kS)"[^>]*\/>/g, tag => {
        const x = tag.match(/ x="([^"]+)"/)?.[1] ?? '0', y = tag.match(/ y="([^"]+)"/)?.[1] ?? '0'
        return `<g transform="translate(${x} ${y})">${settleSprite(tag.replace(/ [xy]="[^"]+"/g, ''), walker, now)}</g>`
      })
      const hasWalk = lengthOf(pointsOf(walker.from, walker.route)) > 0
      const fadePose = (sprite: string): string => {
        if (hasWalk && now < walker.arriveAt + POSE_MS) {
          sprite = `<g style="${fadeStyle('fi', POSE_MS, walker.arriveAt - now)}">${sprite}</g>`
        }
        if (walker.bornAt !== undefined && now < walker.bornAt + 400) {
          sprite = `<g style="${fadeStyle('fi', 400, walker.bornAt - now, 'ease-out')}">${sprite}</g>`
        }
        return sprite
      }
      body = fadePose(body)
      layer.push({ y: pose.y, svg: vector === undefined ? `<g${style}>${body}</g>` : occlusion.wrap(`<g${style}>${body}</g>`, pose.y, (SOFA_SEATS[spot] !== undefined ? 'sofa' : TABLE_SEATS[spot]?.table), [pointOf(spot)[0] - 18, pointOf(spot)[0] + 18]) })
      if (pose.snack !== undefined && pose.snack !== '') {
        const bite = fadePose(pose.snack)
        layer.push({ y: pose.y, svg: vector === undefined ? `<g${style}>${bite}</g>` : occlusion.wrap(`<g${style}>${bite}</g>`, pose.y, (SOFA_SEATS[spot] !== undefined ? 'sofa' : TABLE_SEATS[spot]?.table), [pointOf(spot)[0] - 18, pointOf(spot)[0] + 18]) })
      }
      front += showFrom(walker.arriveAt, now, pose.front)
      if (vector === undefined) over += showFrom(walker.arriveAt, now, pose.over)
    }
    // The door opens for anyone who walks in from it (a main swapped in included) and
    // closes again right after someone walks out, even if no new frame follows.
    const door = pointOf('din')
    if (walker.bornAt !== undefined && now - walker.bornAt < 1600 && walker.from[0] === door[0] && walker.from[1] === door[1]) {
      back += showUntil(walker.bornAt + 1600, now, showFrom(walker.bornAt, now, doorOpen()))
    }
    if (destOf(walker) === 'din' && walker.arriveAt + DOOR_CLOSE_MS > now) {
      back += showUntil(walker.arriveAt + DOOR_CLOSE_MS, now, showFrom(walker.arriveAt - 1200, now, doorOpen()))
    }
  })

  // Desks: a chair waits empty, or holds someone with the screen on.
  DESKS.forEach((desk, i) => {
    const sitter = people.find(walker => walker.desk === i && deskOfSpot(destOf(walker)) === i && DESK_ACTS.has(walker.act))

    // A chair and its sitter share a depth; explicit tie order keeps the chair
    // behind the shirt without a duplicate half-unit animation slice per row.
    if (sitter === undefined || sitter.arriveAt > now) {
      layer.push({
        y: desk.top + 27,
        order: -1,
        svg: showUntil(sitter?.arriveAt ?? Infinity, now, `<path class="chf" d="M${desk.cx - 5} ${desk.top + 17}h10v3h-10z"/>${use('chb', desk.cx - 8, desk.top + 6)}`),
      })
    }
    if (sitter === undefined) {
      layer.push({ y: desk.top, svg: screenOf(i, 'off') })
      return
    }
    const mode = sitter.act === 'type' ? 'type' : 'on'
    const screen = screenOf(i, mode, opts.activeCodex?.has(sitter.id))
    // Screens share the desk's depth; painting them above all walkers masked
    // the face of a bunny passing in front of a monitor.
    layer.push({ y: desk.top, svg: sitter.arriveAt > now ? screenOf(i, 'off') + showFrom(sitter.arriveAt, now, screen) : screen })
    glow += showFrom(sitter.arriveAt, now, screenGlow(i))
  })

  const searcher = people.find(walker => isAt(walker, ['cbA', 'cbB'], 'search'))
  const brewer = people.find(walker => destOf(walker) === 'cof')
  back += searcher === undefined ? '' : showFrom(searcher.arriveAt, now, drawerOpen())
  if (people.some(walker => isAt(walker, ['glA', 'glB'], 'web'))) css += GLOBE_SPIN
  back += brewer === undefined ? '' : showFrom(brewer.arriveAt, now, steamAt(363, 36))

  // The fridge: open while someone looks inside; a new sticky goes up once they are there.
  const fridger = people.find(walker => isAt(walker, ['frA'], 'memory'))
  back += fridger === undefined ? '' : showFrom(fridger.arriveAt, now, fridgeOpen())
  glow += fridger === undefined ? '' : showFrom(fridger.arriveAt, now, fridgeLight())
  const notes = Math.min(scene.notes ?? 0, STICKY_SPOTS.length)

  for (let i = 0; i < notes; i += 1) {
    const isNewest = i === notes - 1 && fridger !== undefined
    back += isNewest ? showFrom(fridger.arriveAt + 900, now, stickyAt(i)) : stickyAt(i)
  }

  // Walks go in last, cut at the depths of everything standing still.
  const depths = [...new Set(layer.map(one => one.y))]

  for (const one of walks) {
    const vector = vectorOf(opts.characters, one.walker.appearance) !== undefined
    const track = motionOf(one.walker), xs = track.map(p => p.point[0])
    const horizontal: readonly [number, number] = [Math.min(...xs) - 18, Math.max(...xs) + 18]
    const slices = byDepth(one.walker, one.svg, vector ? [...depths, ...occlusion.depths(horizontal)] : depths, now, one.select, opts.snapshot)
    layer.push(...slices.map(slice => vector ? { ...slice, svg: occlusion.wrap(slice.svg, slice.y, undefined, horizontal, Math.max(...track.map(p => p.point[1])) + 2) } : slice))
  }
  const bodies = layer
    .sort((a, b) => a.y - b.y || (a.order ?? 0) - (b.order ?? 0))
    .map(one => one.svg)
    .join('')
  const busy = people.some(walker => isAt(walker, ['rkA', 'rkB'], 'bash'))
  const lit = `${rackLights(busy)}${board(scene.level)}`

  const shareSnacks = bunnySnacking && vectorSnacking
  let markup = compactSvg([
    // The top stays in view and a wide window crops the floor: the board is up there.
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${-TITLE_BAR} ${W} ${H + TITLE_BAR}" preserveAspectRatio="xMidYMin meet" shape-rendering="auto">`,
    // Long loops keep their phase across redraws instead of starting over.
    `<style>${CSS}${MOTION}${theme.css(now)}${vectorMode ? VECTOR_CSS : ''}${nightCss(opts.dark === true, opts.daySeconds)}.cd{animation-delay:-${now % 96_000}ms}${opts.characters === undefined ? '' : OVERRIDE_LIFE_CSS + `.fa,.fb{animation-delay:-${now % 440}ms}`}${opts.compactWalk ? (vectorMode ? '@keyframes compactGait{0%,50%,100%{transform:none}25%,75%{transform:translateY(-.4px)}}' : '@keyframes compactGait{0%,100%{transform:rotate(-1.5deg)}25%,75%{transform:translateY(-.4px)}50%{transform:rotate(1.5deg)}}') + '.compact-gait{animation:compactGait 440ms ease-in-out infinite;transform-origin:0px 0px}@media(prefers-reduced-motion:reduce){.compact-gait{animation:none}}' : ''}${css}${rests.css()}${social.css()}${[...snackPrograms].join('')}</style>`,
    snackDefinitions(shareSnacks ? sharedVectorSnackDefinitions(theme.defs) : theme.defs, snacks).replace('</defs>', `${walkDefs}${occlusion.defs()}${vectorMode ? snackDefinitions(shareSnacks ? SHARED_VECTOR_SNACK_DEFS : VECTOR_SNACK_DEFS, snacks) : ''}</defs>`),
    `<g data-office-layer="room">${theme.room}</g><g data-office-layer="actors">`,
    back,
    paper(scene, janitor, now, false),
    bodies,
    front,
    paper(scene, janitor, now, true),
    `<path class="night nt" d="M0 ${-TITLE_BAR}h${W}v${H + TITLE_BAR}h-${W}z"/>`,
    GLOWING,
    lit,
    over,
    `<g class="night">${theme.nightLights}${glow}</g>`,
    '</g></svg>',
  ].join(''), new Set(scene.walkers.map(walker => walker.kind === 'main' ? 'claude' : walker.kind === 'janitor' ? 'janitor' : walker.cast)))
  if (markup.length > 118_000) markup = shareFrameMotion(markup)
  try {
    const defs = characters.defs(quality === undefined ? 122_000 - markup.length : Number.MAX_SAFE_INTEGER, quality, keepPriority)
    if (vectorMode) {
      // Finish one document before pruning CSS/defs, so use-shadow parts stay reachable.
      const full = defs === '' ? markup : markup.replace('</defs>', defs.slice(6, -7) + '</defs>')
      const packed = compactSvgStyles(shareFrameMotion(compactSvg(full, new Set(scene.walkers.map(w => w.kind === 'main' ? 'claude' : w.kind === 'janitor' ? 'janitor' : w.cast)))))
      return splitSvgLayers(packed, new Set(), 1)?.[0] ?? packed
    }
    return defs === '' ? markup : markup.replace('</defs>', `</defs>${defs}`)
  } catch (error) {
    if (vectorMode) throw error
    return renderOffice(scene, now, { dark: opts.dark, daySeconds: opts.daySeconds, activeCodex: opts.activeCodex })
  }
}

/** Single-document compatibility renderer; built-in bunnies retain this path. */
export const renderOffice = (scene: OfficeScene, now: number, opts: OfficeRenderOptions = {}): string =>
  hasVectors(opts.characters) ? renderVectorOffice(scene, now, opts) : renderOfficeMarkup(scene, now, opts)

/** Fixed full-detail packing. Planning uses the scene's clocks, never render-time digits.
 * Reserve room for clock strings; remounts of the same scene retain the same plan. */
const VECTOR_BUDGET = 122_000
const VECTOR_RESERVE = 2048
const VECTOR_ATTRIBUTES = 'width="100%" height="100%" data-character-quality="vector" '
type VectorPlan = { compactWalk: boolean; retained: ReadonlySet<string> }
const vectorPlans = new WeakMap<OfficeScene, Map<CharacterSheet, Map<string, VectorPlan>>>()
const renderVectorOffice = (scene: OfficeScene, now: number, opts: OfficeRenderOptions): string => {
  const sheet = opts.characters!
  let plans = vectorPlans.get(scene)
  if (plans === undefined) { plans = new Map(); vectorPlans.set(scene, plans) }
  let variants = plans.get(sheet)
  if (variants === undefined) { variants = new Map(); plans.set(sheet, variants) }
  const variant = JSON.stringify([scene.themeId, opts.dark === true, opts.daySeconds === undefined, opts.compactWalk === true,
    [...opts.activeCodex ?? []].sort(), opts.customRestMotions === true ? [...opts.castConfig?.motions ?? []] : null])
  let plan = variants.get(variant)
  const withPlan = (retained: ReadonlySet<string>): CharacterSheet => ({ ...sheet,
    columns: sheet.columns.map((c, i) => retained.has(sheet.keys[i]!) ? c : { status: 'empty' }),
    roster: sheet.roster.filter(key => retained.has(key)),
  })
  const render = (at: number, retained: ReadonlySet<string>, compactWalk: boolean): string => renderOfficeMarkup(scene, at,
    { ...opts, characters: withPlan(retained), snapshot: false, compactWalk }, 0, false)
      .replace('<svg ', '<svg ' + VECTOR_ATTRIBUTES)
  if (plan === undefined) {
    const retained = new Set(scene.walkers.map(w => w.appearance).filter((v): v is string => v !== undefined))
    const anchor = scene.walkers.length ? Math.max(...scene.walkers.map(w => w.departAt)) : 0
    // Cover social seating and departure/arrival transitions independently of now.
    const times = [...new Set([anchor, ...scene.walkers.flatMap(w => [w.arriveAt, w.arriveAt + 520]).filter(at => at >= anchor)])]
    const fits = (compact: boolean): boolean => times.every(at => render(at, retained, compact).length <= VECTOR_BUDGET - VECTOR_RESERVE)
    let compactWalk = opts.compactWalk === true
    if (!fits(compactWalk)) {
      compactWalk = true
      // Visitors give up custom art first; main is last. No source changes tiers.
      const priority = [...scene.walkers].sort((a, b) => Number(b.kind === 'main') - Number(a.kind === 'main') || Number(a.visitUntil !== undefined) - Number(b.visitUntil !== undefined) || a.id.localeCompare(b.id))
      const remove = [...new Set(priority.map(w => w.appearance).filter((v): v is string => v !== undefined))].reverse()
      for (const key of remove) { if (fits(true)) break; retained.delete(key) }
    }
    plan = { retained, compactWalk }; variants.set(variant, plan)
  }
  const svg = render(now, plan.retained, plan.compactWalk)
  if (svg.length > VECTOR_BUDGET) throw new Error('Vector office exceeds the single SVG budget')
  return svg
}

/** Whether every custom character of `scene` fits one full-detail frame (no walk compaction,
 * no bunny fallback) across its whole timeline, with `margin` characters to spare. */
export const vectorSceneFits = (scene: OfficeScene, opts: OfficeRenderOptions, margin = 0): boolean => {
  if (!hasVectors(opts.characters)) return true
  const anchor = scene.walkers.length ? Math.max(...scene.walkers.map(w => w.departAt)) : 0
  const times = [...new Set([anchor, ...scene.walkers.flatMap(w => [w.arriveAt, w.arriveAt + 520]).filter(at => at >= anchor)])]
  return times.every(at => renderOfficeMarkup(scene, at, { ...opts, snapshot: false, compactWalk: false }, 0, false).length + VECTOR_ATTRIBUTES.length <= VECTOR_BUDGET - VECTOR_RESERVE - margin)
}

/** Prefer one complete CSS timeline. Overflow has two fixed semantic layers. */
export const renderOfficeLayers = (scene: OfficeScene, now: number, opts: OfficeRenderOptions = {}): string[] => {
  if (hasVectors(opts.characters)) return [renderVectorOffice(scene, now, opts)]
  const casts = new Set(scene.walkers.map(walker => walker.kind === 'main' ? 'claude' : walker.kind === 'janitor' ? 'janitor' : walker.cast))
  if (opts.characters === undefined) {
    const svg = renderOffice(scene, now, opts)
    if (svg.length <= SVG_LAYER_LIMIT - 2048) return [svg]
    const layers = splitSvgLayers(svg, casts, 2, true)
    if (layers !== undefined) return layers
    throw new Error('Bunny frame exceeds the backdrop budget')
  }
  const hires = opts.characters.columns.some(column => column.status === 'custom' && (column.sourceScale ?? 1) > 1)
  const candidates: string[] = []
  const tiers = hires ? 4 : 13
  // One Svg above all: the host reloads every layer frame on each render and
  // the frames load at different moments, which reads as flicker and jumps.
  // So a walking character first gives up its walk cycle (one cell plus a CSS
  // bob), then detail; several layers are only the very last resort.
  const walking = scene.walkers.some(walker => walker.arriveAt > now)
  const passes = walking && !opts.compactWalk ? [opts, { ...opts, compactWalk: true }] : [opts]
  for (const pass of passes) {
    for (let quality = 0; quality < tiers; quality += 1) {
      const svg = renderOfficeMarkup(scene, now, { ...pass, snapshot: false }, quality, false)
        .replace('<svg ', '<svg width="100%" height="100%" data-character-quality="' + quality + '" ')
      const single = splitSvgLayers(svg, casts, 1)
      if (single !== undefined) return single
      if (pass === opts) candidates.push(svg)
      // Try the compact walk at full detail before lowering detail.
      if (pass === opts && passes.length > 1 && quality === 0) break
    }
  }
  for (const svg of candidates) {
    const layers = splitSvgLayers(svg, casts, 2, true)
    if (layers !== undefined) return layers
  }
  if (hires) {
    // No snapshot timer: even the exceptional split contains every future
    // depth/pose gate and remains unchanged until a real scene event.
    const layers = splitSvgLayers(candidates[0] ?? '', casts)
    if (layers !== undefined) return layers
  }
  // Malformed/noisy art cannot grow the host tree indefinitely. Preserve the
  // scene and its clocks; callers can report the bounded bunny fallback.
  return renderOfficeLayers(scene, now, { dark: opts.dark, daySeconds: opts.daySeconds, activeCodex: opts.activeCodex })
}

/** Direction/depth/seat changes are already encoded in the complete SVG. */
export const nextCharacterFrameAt = (_scene: OfficeScene, _now: number): number | undefined => undefined

const ACTS: Readonly<Record<OfficeAct, string>> = {
  type: 'is typing at the desk',
  think: 'is thinking at the desk',
  ask: 'is waiting for an answer',
  rest: 'is sitting at the desk',
  search: 'is searching the filing cabinet',
  read: 'is reading at the bookcase',
  bash: 'is working at the server rack',
  web: 'is spinning the globe',
  memory: 'is looking in the fridge',
  idle: 'is resting in the kitchen',
  leave: 'is going home',
}

/** The backdrop in words, for a reader that cannot see it. */
const MODEL_NAMES: Readonly<Record<OfficeCast, string>> = {
  plain: 'another model',
  opus: 'Opus',
  fable: 'Fable',
  sonnet: 'Sonnet',
  haiku: 'Haiku',
  codex: 'Codex',
}

/** How many subagents run on each model, the most first: "2 on Opus, 1 on Haiku". */
const modelsOf = (subs: readonly OfficeWalker[]): string => {
  const counts = new Map<OfficeCast, number>()

  for (const walker of subs) {
    counts.set(walker.cast, (counts.get(walker.cast) ?? 0) + 1)
  }

  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([cast, n]) => `${n} on ${MODEL_NAMES[cast]}`)
    .join(', ')
}

export const describeOffice = (scene: OfficeScene): string => {
  const main = scene.walkers.find(walker => walker.kind === 'main')
  const subs = scene.walkers.filter(walker => walker.kind === 'sub')
  const parts = ['A glasshouse office with plants and garden tables.']

  if (main !== undefined) {
    const model = main.cast === 'plain' ? '' : ` (${MODEL_NAMES[main.cast]})`
    parts.push(`Claude${model} ${ACTS[main.act]}.`)
  }
  if (subs.length > 0) {
    parts.push(`Subagents in the office: ${subs.length} (${modelsOf(subs)}).`)
  }
  parts.push(scene.level === undefined ? 'Context fill is not known yet.' : `Context is ${scene.level}% full.`)

  if ((scene.notes ?? 0) > 0) {
    parts.push(`Sticky notes on the fridge: ${Math.min(scene.notes ?? 0, STICKY_SPOTS.length)}.`)
  }
  if (scene.janitor !== undefined) {
    parts.push('The janitor is clearing away the papers after the context was compacted.')
  }

  return parts.join(' ')
}
