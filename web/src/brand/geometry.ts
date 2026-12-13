// TypeScript port of the parametric "Open C" in the cohort repository
// (design/brand-options/cohort/identity.py). The constants and the path
// construction mirror that script; test/unit/geometry.test.ts checks the
// result against the geometry.json it generates.

import identity from '../assets/brand/geometry.json'

export type Point = readonly [x: number, y: number]

export const C_SIZE = 512
export const C_CENTER: Point = [282, 256]
export const C_OUTER = 244
export const C_INNER = 152
/** The ring opens to the right, between these two angles (degrees, clockwise from +x). */
export const C_START_ANGLE = 38
export const C_END_ANGLE = 322
export const C_SWEEP = C_END_ANGLE - C_START_ANGLE
/** Cubic Bezier that cuts the ring into two strokes. */
export const C_JOINT: readonly [Point, Point, Point, Point] = [
  [18, 206],
  [44, 244],
  [102, 245],
  [140, 288],
]
export const C_JOINT_WIDTH = identity.cJointWidth
/** Wider cut used when the mark is rendered small, as in wordmark-ui.svg. */
export const C_JOINT_WIDTH_COMPACT = 36

export function point(radius: number, angle: number): Point {
  const radians = (angle * Math.PI) / 180
  return [C_CENTER[0] + radius * Math.cos(radians), C_CENTER[1] + radius * Math.sin(radians)]
}

function fixed(value: number): string {
  return value.toFixed(6)
}

function pair([x, y]: Point): string {
  return `${fixed(x)} ${fixed(y)}`
}

/**
 * The ring between the start angle and `sweep` degrees further on. The default
 * sweep gives the complete letter and matches `c_path()` in identity.py.
 */
export function cPath(sweep: number = C_SWEEP): string {
  const end = C_START_ANGLE + sweep
  const largeArc = sweep > 180 ? 1 : 0
  return (
    `M ${pair(point(C_OUTER, C_START_ANGLE))} ` +
    `A ${C_OUTER} ${C_OUTER} 0 ${largeArc} 1 ${pair(point(C_OUTER, end))} ` +
    `L ${pair(point(C_INNER, end))} ` +
    `A ${C_INNER} ${C_INNER} 0 ${largeArc} 0 ${pair(point(C_INNER, C_START_ANGLE))} Z`
  )
}

/** An open arc at `radius`, used for the construction outline. */
export function arcPath(radius: number, sweep: number = C_SWEEP): string {
  const largeArc = sweep > 180 ? 1 : 0
  return (
    `M ${pair(point(radius, C_START_ANGLE))} ` +
    `A ${radius} ${radius} 0 ${largeArc} 1 ${pair(point(radius, C_START_ANGLE + sweep))}`
  )
}

function mix(from: Point, to: Point, amount: number): Point {
  return [from[0] + (to[0] - from[0]) * amount, from[1] + (to[1] - from[1]) * amount]
}

function plain([x, y]: Point): string {
  return `${Number(x.toFixed(3))} ${Number(y.toFixed(3))}`
}

/**
 * The joint curve from its start up to `progress` (0 to 1), split with
 * de Casteljau's algorithm. At 1 it is exactly `cJointPath` in geometry.json.
 */
export function jointPath(progress: number = 1): string {
  const amount = Math.min(1, Math.max(0, progress))
  const [start, controlA, controlB, end] = C_JOINT
  const a = mix(start, controlA, amount)
  const b = mix(controlA, controlB, amount)
  const c = mix(controlB, end, amount)
  const d = mix(a, b, amount)
  const e = mix(b, c, amount)
  return `M ${plain(start)} C ${plain(a)} ${plain(d)} ${plain(mix(d, e, amount))}`
}

const layout = identity.wordmark

export interface WordmarkGlyph {
  letter: string
  path: string
  /** Places the font-unit outline (y up) on the wordmark canvas (y down). */
  transform: string
}

/** Layout of the full "cohort" wordmark; letters are outlined from Outfit Regular. */
export const wordmark = {
  width: layout.width,
  height: layout.height,
  c: {
    scale: layout.cTransform[0] as number,
    x: layout.cTransform[1] as number,
    y: layout.cTransform[2] as number,
  },
  glyphs: layout.glyphs.map(
    (glyph): WordmarkGlyph => ({
      letter: glyph.letter,
      path: glyph.path,
      transform: `translate(${glyph.x.toFixed(3)} ${layout.baseline.toFixed(3)}) scale(${layout.scale.toFixed(6)} ${(-layout.scale).toFixed(6)})`,
    }),
  ),
} as const

export function cTransform(offsetX: number = 0): string {
  const { scale, x, y } = wordmark.c
  return `translate(${(x + offsetX).toFixed(3)} ${y.toFixed(3)}) scale(${scale.toFixed(6)})`
}
