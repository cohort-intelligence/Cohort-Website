// Pure timing for the logo construction animation. Given the milliseconds
// elapsed it returns every parameter LogoDraw needs, so the final frame can be
// checked against the static wordmark without a browser.

import { C_SIZE, C_SWEEP, wordmark } from './geometry'

/** Phase boundaries in milliseconds. */
export const PHASES = {
  outline: [0, 1100],
  fill: [1100, 1600],
  joint: [1600, 2200],
  wordmark: [2200, 3550],
} as const

export const LOGO_DURATION = PHASES.wordmark[1]

/** The ring is drawn larger than its place in the wordmark, then settles into it. */
const DRAW_SCALE = 1.6
const SETTLE_DURATION = 700
/** Letters wait until the ring has almost reached its place, so they never overlap it. */
const GLYPH_DELAY = 550
const GLYPH_STAGGER = 80
const GLYPH_DURATION = 450
const GLYPH_TRAVEL = 70

export interface LogoFrame {
  /** Degrees of the ring drawn so far, 0 to 284. */
  sweep: number
  /** Opacity of the construction lines. */
  guides: number
  /** Opacity of the solid ring. */
  fill: number
  /** Portion of the joint cut, 0 to 1. */
  joint: number
  /** Transform that places the 512-unit C on the wordmark canvas. */
  cTransform: string
  glyphs: { opacity: number; offset: number }[]
}

function progress(elapsed: number, [start, end]: readonly [number, number]): number {
  return Math.min(1, Math.max(0, (elapsed - start) / (end - start)))
}

function easeInOut(value: number): number {
  return value < 0.5 ? 4 * value ** 3 : 1 - (-2 * value + 2) ** 3 / 2
}

function easeOut(value: number): number {
  return 1 - (1 - value) ** 3
}

function lerp(from: number, to: number, amount: number): number {
  return from + (to - from) * amount
}

export function logoFrame(elapsed: number): LogoFrame {
  const settleStart = PHASES.wordmark[0]
  const settle = easeInOut(progress(elapsed, [settleStart, settleStart + SETTLE_DURATION]))
  const { scale, x, y } = wordmark.c
  const half = C_SIZE / 2
  const currentScale = lerp(scale * DRAW_SCALE, scale, settle)
  const centerX = lerp(wordmark.width / 2, x + half * scale, settle)
  const centerY = lerp(wordmark.height / 2, y + half * scale, settle)
  const glyphStart = PHASES.wordmark[0] + GLYPH_DELAY

  return {
    sweep: C_SWEEP * easeInOut(progress(elapsed, PHASES.outline)),
    guides: 1 - progress(elapsed, PHASES.fill),
    fill: easeOut(progress(elapsed, PHASES.fill)),
    joint: easeInOut(progress(elapsed, PHASES.joint)),
    cTransform:
      `translate(${(centerX - half * currentScale).toFixed(3)} ${(centerY - half * currentScale).toFixed(3)}) ` +
      `scale(${currentScale.toFixed(6)})`,
    glyphs: wordmark.glyphs.map((_, index) => {
      const start = glyphStart + index * GLYPH_STAGGER
      const shown = easeOut(progress(elapsed, [start, start + GLYPH_DURATION]))
      return { opacity: shown, offset: (shown - 1) * GLYPH_TRAVEL }
    }),
  }
}
