import { describe, expect, it } from 'vitest'
import identity from '../../src/assets/brand/geometry.json'
import {
  C_END_ANGLE,
  C_JOINT_WIDTH,
  C_START_ANGLE,
  C_SWEEP,
  arcPath,
  cPath,
  cTransform,
  jointPath,
  wordmark,
} from '../../src/brand/geometry'
import { LOGO_DURATION, PHASES, logoFrame } from '../../src/brand/timeline'

// geometry.json is written by identity.py in the Cohort repository. These
// checks fail if the TypeScript port and the Python source ever disagree.
describe('Open C geometry', () => {
  it('computes the same ring path as identity.py', () => {
    expect(cPath()).toBe(identity.cPath)
    expect(cPath(C_SWEEP)).toBe(identity.cPath)
  })

  it('ends the joint curve exactly where identity.py does', () => {
    expect(jointPath()).toBe(identity.cJointPath)
    expect(jointPath(1)).toBe(identity.cJointPath)
    expect(C_JOINT_WIDTH).toBe(identity.cJointWidth)
  })

  it('opens the ring between 38 and 322 degrees', () => {
    expect([C_START_ANGLE, C_END_ANGLE, C_SWEEP]).toEqual([38, 322, 284])
  })

  it('draws a partial ring and joint that start where the full ones do', () => {
    const start = identity.cPath.split(' A ')[0]
    expect(cPath(90).startsWith(`${start} A 244 244 0 0 1 `)).toBe(true)
    expect(arcPath(244, 200).startsWith(`${start} A 244 244 0 1 1 `)).toBe(true)
    expect(jointPath(0.5).startsWith('M 18 206 C ')).toBe(true)
    expect(jointPath(0.5)).not.toBe(identity.cJointPath)
  })

  it('lays out the wordmark from the generated letter outlines', () => {
    const layout = identity.wordmark
    expect(wordmark.width).toBe(layout.width)
    expect(wordmark.height).toBe(layout.height)
    expect(wordmark.glyphs.map((glyph) => glyph.letter).join('')).toBe('ohort')
    expect(wordmark.glyphs.map((glyph) => glyph.path)).toEqual(
      layout.glyphs.map((glyph) => glyph.path),
    )
  })
})

describe('logo animation timeline', () => {
  it('starts with nothing drawn', () => {
    const frame = logoFrame(0)
    expect(frame.sweep).toBe(0)
    expect(frame.fill).toBe(0)
    expect(frame.joint).toBe(0)
    expect(frame.guides).toBe(1)
    expect(frame.glyphs.every((glyph) => glyph.opacity === 0)).toBe(true)
  })

  it('ends on exactly the static wordmark', () => {
    for (const elapsed of [LOGO_DURATION, LOGO_DURATION + 5000]) {
      const frame = logoFrame(elapsed)
      expect(frame.sweep).toBe(C_SWEEP)
      expect(frame.fill).toBe(1)
      expect(frame.joint).toBe(1)
      expect(frame.guides).toBe(0)
      expect(frame.cTransform).toBe(cTransform())
      expect(frame.glyphs).toEqual(wordmark.glyphs.map(() => ({ opacity: 1, offset: 0 })))
    }
  })

  it('runs its four phases in order', () => {
    const outlined = logoFrame(PHASES.outline[1])
    expect(outlined.sweep).toBe(C_SWEEP)
    expect(outlined.fill).toBe(0)

    const filled = logoFrame(PHASES.fill[1])
    expect(filled.fill).toBe(1)
    expect(filled.joint).toBe(0)

    const cut = logoFrame(PHASES.joint[1])
    expect(cut.joint).toBe(1)
    expect(cut.glyphs.every((glyph) => glyph.opacity === 0)).toBe(true)
    expect(cut.cTransform).not.toBe(cTransform())
  })
})
