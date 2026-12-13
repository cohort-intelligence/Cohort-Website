import { useEffect, useId, useLayoutEffect, useState } from 'react'
import {
  C_CENTER,
  C_INNER,
  C_JOINT_WIDTH,
  C_OUTER,
  C_SIZE,
  C_START_ANGLE,
  cPath,
  jointPath,
  point,
  wordmark,
} from '../brand/geometry'
import { LOGO_DURATION, logoFrame } from '../brand/timeline'
import './LogoDraw.css'

const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

/**
 * Draws the cohort wordmark from its parameters: the ring is swept between its
 * two radii, filled, cut by the joint curve, then joined by the letters.
 *
 * The server renders the finished wordmark. A visitor without JavaScript, or
 * one who prefers reduced motion, sees that and nothing moves.
 */
export default function LogoDraw({ label }: { label: string }) {
  const maskId = useId()
  const [elapsed, setElapsed] = useState<number>(LOGO_DURATION)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      delete document.documentElement.dataset['logoPending']
      return
    }
    let request = 0
    let start: number | undefined
    const tick = (now: number): void => {
      start ??= now
      const next = Math.min(LOGO_DURATION, now - start)
      setElapsed(next)
      setPlaying(next < LOGO_DURATION)
      if (next < LOGO_DURATION) request = requestAnimationFrame(tick)
    }
    request = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(request)
  }, [])

  // The page hides the finished logo until the first frame is committed, so the
  // animation never starts with a flash of its own last frame.
  useBrowserLayoutEffect(() => {
    if (playing) delete document.documentElement.dataset['logoPending']
  }, [playing])

  const frame = logoFrame(elapsed)
  const [centerX, centerY] = C_CENTER
  const [radiusX, radiusY] = point(C_OUTER, C_START_ANGLE + frame.sweep)

  return (
    <div className="logo-draw" data-playing={playing ? '' : undefined}>
      <svg
        viewBox={`0 0 ${wordmark.width} ${wordmark.height}`}
        width={wordmark.width}
        height={wordmark.height}
        role="img"
        aria-label={label}
      >
        <defs>
          <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width={C_SIZE} height={C_SIZE}>
            <rect width={C_SIZE} height={C_SIZE} fill="white" />
            {frame.joint > 0 && (
              <path
                d={jointPath(frame.joint)}
                fill="none"
                stroke="black"
                strokeWidth={C_JOINT_WIDTH}
                strokeLinecap="round"
              />
            )}
          </mask>
        </defs>
        <g transform={frame.cTransform}>
          {frame.guides > 0 && (
            <g className="logo-draw-guides" opacity={frame.guides}>
              <circle cx={centerX} cy={centerY} r={C_OUTER} strokeDasharray="2 6" />
              <circle cx={centerX} cy={centerY} r={C_INNER} strokeDasharray="2 6" />
              <path d={`M ${centerX - 14} ${centerY} h 28 M ${centerX} ${centerY - 14} v 28`} />
              <path d={`M ${centerX} ${centerY} L ${radiusX} ${radiusY}`} />
              <path className="logo-draw-outline" d={cPath(frame.sweep)} />
            </g>
          )}
          <path d={cPath()} fill="currentColor" opacity={frame.fill} mask={`url(#${maskId})`} />
        </g>
        {wordmark.glyphs.map((glyph, index) => {
          const state = frame.glyphs[index]
          return (
            <g
              key={index}
              opacity={state?.opacity ?? 1}
              transform={`translate(${(state?.offset ?? 0).toFixed(2)} 0)`}
            >
              <path d={glyph.path} transform={glyph.transform} fill="currentColor" />
            </g>
          )
        })}
      </svg>
      <p className="logo-draw-spec" aria-hidden="true">
        <span>
          r {C_OUTER} / {C_INNER}
        </span>
        <span>sweep {Math.round(frame.sweep)}°</span>
        <span>joint {Math.round(frame.joint * C_JOINT_WIDTH)}</span>
      </p>
    </div>
  )
}
