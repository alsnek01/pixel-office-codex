// The renderer and simulation share a clock, including the final slide into a seat.
// Optional departure poses survive JSON persistence without changing the scene shape.
import type { OfficeAct, OfficeWalker } from '../../types'
import { DESKS, KITCHEN_TABLE, SOFA_SEATS, TABLE_MIRROR, TABLE_SEATS, deskOfSpot, lengthOf, pointOf, pointsOf } from './layout'
import type { Pt } from './layout'

// Sitting down and standing up switch the pose at once (the user did not want a slide);
// only walking between places is continuous.
export const POSE_MS = 1
export type MovingWalker = OfficeWalker & { previousPose?: { spot: string; act: OfficeAct } }
export type MotionPoint = { at: number; point: Pt }
const dest = (walker: OfficeWalker): string => walker.route[walker.route.length - 1] ?? 'din'

/** Physical feet, not the aisle node: furniture keeps its existing placement. */
export const poseOffset = (walker: OfficeWalker): Pt => {
  const spot = dest(walker), [x, y] = pointOf(spot), desk = deskOfSpot(spot)
  if (desk !== undefined && ['type', 'think', 'ask', 'rest'].includes(walker.act)) {
    const at = DESKS[desk]
    if (at !== undefined) return [at.cx - x, at.top + 23.22 - y]
  }
  const table = TABLE_SEATS[spot]
  if (table !== undefined) {
    const left = KITCHEN_TABLE.x - 7
    return [(table.side === 'left' ? left : TABLE_MIRROR - left) - x, 2]
  }
  if (SOFA_SEATS[spot] !== undefined) return [0, 181 - y]
  return [0, 0]
}

/** Absolute timestamps keep redraws, fractional arrivals and saved routes in phase. */
export const motionOf = (walker: OfficeWalker): MotionPoint[] => {
  const points = pointsOf(walker.from, walker.route), length = lengthOf(points)
  const end = points[points.length - 1] ?? walker.from, offset = poseOffset(walker)
  if (length === 0) return [{ at: walker.arriveAt, point: [end[0] + offset[0], end[1] + offset[1]] }]
  let along = 0
  const out = points.map((point, i) => {
    const previous = points[i - 1]
    if (previous !== undefined) along += Math.hypot(point[0] - previous[0], point[1] - previous[1])
    return { at: walker.departAt + along / length * (walker.arriveAt - walker.departAt), point }
  })
  // Even stations without an offset keep the walking pose for the same crossfade.
  out.push({ at: walker.arriveAt + POSE_MS, point: [end[0] + offset[0], end[1] + offset[1]] })
  // Graph vertices along a straight run are navigation details, not animation
  // corners. Removing equal-velocity knots is exact and keeps long janitor tours small.
  const unique = out.filter((one, i) => i === 0 || one.at !== out[i - 1]?.at)
  return unique.filter((one, i) => {
    const a = unique[i - 1], b = unique[i + 1]
    if (a === undefined || b === undefined) return true
    return [0, 1].some(axis => Math.abs(((one.point[axis] ?? 0) - (a.point[axis] ?? 0)) / (one.at - a.at) - ((b.point[axis] ?? 0) - (one.point[axis] ?? 0)) / (b.at - one.at)) > 1e-9)
  })
}

export const positionAt = (track: readonly MotionPoint[], now: number): Pt => {
  for (let i = 1; i < track.length; i += 1) {
    const a = track[i - 1], b = track[i]
    if (a !== undefined && b !== undefined && now < b.at) {
      const k = Math.max(0, Math.min(1, (now - a.at) / (b.at - a.at)))
      return [a.point[0] + (b.point[0] - a.point[0]) * k, a.point[1] + (b.point[1] - a.point[1]) * k]
    }
  }
  return track[track.length - 1]?.point ?? [0, 0]
}
