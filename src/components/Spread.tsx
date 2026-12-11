// The spread (PlayerCardExtras.pts_spread), under the card's Next game line, in the same well: his last
// 30 nights against our points line, each night's height its miss sized for that night's line (the
// same unit Steady and Swingy are measured in), so a swingy 11-point scorer and a steady 21-point star
// are drawn on one honest scale. The light is where he usually lands (± J); its two hard edges are the
// figures for his next game. Nights 10+ points off are in full ink; past ±2.5 a night is clamped with
// a chevron. Our line runs left from a ring tied up to his PTS figure. The same height for everyone,
// so a steady player leaves the room empty. Tagged players get the hand at the start of the line.
import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { FAR_POINTS, SWING_OFFSETS, TAG_WORD, spreadSaid, type PtsSpread, type PtsTag } from '../lib/scoutHand'
import './Spread.css'

const CLAMP = 2.5 // usual misses, up or down, before a night is clamped
const SEASON_GAP = 8 // px between the seasons
const FALLBACK_WIDTH = 640 // before the well is measured

export function Spread({ spread, line, tag }: { spread: PtsSpread; line: number; tag: PtsTag | null }) {
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  const grad = `sp-${useId().replace(/[^\w-]/g, '')}`
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const read = () => setW(el.clientWidth)
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const W = w || FALLBACK_WIDTH
  const phone = W < 420
  const U = phone ? 24 : 27 // px per usual miss
  const H = Math.round(2 * (CLAMP * U + 12))
  const y0 = H / 2
  const ptsX = W - W * 0.045625 // the PTS column's centre (NextGameSwap.css .ng-single: 9.125% a count column)
  const e = spread.j * U
  const nights = spread.nights
  const breaks = nights.reduce((a, n, i) => (i && n.season !== nights[i - 1].season ? a + 1 : a), 0)
  const x0 = tag ? (phone ? 70 : 78) : 4
  const x1 = ptsX - (phone ? 20 : 30)
  const step = nights.length > 1 ? (x1 - x0 - breaks * SEASON_GAP) / (nights.length - 1) : 0
  const fs = phone ? 14 : 15
  const origin = (x: number) => ({ transformOrigin: `${x}px ${y0}px` })

  let x = x0
  const marks = nights.map((n, i) => {
    if (i && n.season !== nights[i - 1].season) x += SEASON_GAP
    const c = Math.max(-CLAMP, Math.min(CLAMP, n.z))
    const y = y0 - c * U
    const far = Math.abs(n.did - n.line) >= FAR_POINTS
    const at = x
    x += step
    const style = { '--i': i, ...origin(at) } as CSSProperties
    const u = n.z > 0 ? -1 : 1
    const b = y + u * 6
    return (
      <g key={i}>
        <line className="sp-st" x1={at} x2={at} y1={y0} y2={y} style={style} />
        <circle className={far ? 'sp-dt sp-far' : 'sp-dt'} cx={at} cy={y} r={far ? 3.3 : 2.6} style={style}>
          <title>{`${Math.round(n.did)} pts · our line ${n.line}`}</title>
        </circle>
        {Math.abs(n.z) > CLAMP && (
          <path
            className="sp-cap"
            style={style}
            d={`M${at - 3.5} ${b - u * 3.5} L${at} ${b} L${at + 3.5} ${b - u * 3.5}`}
          />
        )}
      </g>
    )
  })

  let prev = 0
  return (
    <div ref={box} className="spread">
      <svg viewBox={`0 0 ${W} ${H}`} height={H} role="img" aria-label={spreadSaid(spread, line, tag)}>
        <defs>
          <linearGradient id={grad} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="sp-lamp" stopOpacity={0.3} />
            <stop offset="0.5" className="sp-lamp" stopOpacity={1} />
            <stop offset="1" className="sp-lamp" stopOpacity={0.3} />
          </linearGradient>
        </defs>
        <rect className="sp-lt" x={0} y={y0 - e} width={ptsX} height={2 * e} fill={`url(#${grad})`} style={origin(0)} />
        <line className="sp-edge" x1={0} x2={ptsX} y1={y0 - e} y2={y0 - e} style={origin(0)} />
        <line className="sp-edge" x1={0} x2={ptsX} y1={y0 + e} y2={y0 + e} style={origin(0)} />
        <line className="sp-tie" x1={ptsX} x2={ptsX} y1={-10} y2={y0 - 6} />
        <line className="sp-ln" x1={0} x2={ptsX} y1={y0} y2={y0} />
        {tag && (
          <text
            className="sp-hw"
            x={2}
            y={y0 - 3}
            fontSize={fs}
            letterSpacing={tag === 'steady' ? 0.5 : undefined}
            aria-hidden="true"
          >
            {[...TAG_WORD[tag]].map((c, i) => {
              const dy = tag === 'swingy' ? SWING_OFFSETS[i] * fs : 0
              const step = dy - prev
              prev = dy
              return (
                <tspan key={i} dy={step.toFixed(2)} style={{ '--n': i } as CSSProperties}>
                  {c}
                </tspan>
              )
            })}
          </text>
        )}
        {marks}
        <circle className="sp-ring" cx={ptsX} cy={y0} r={5} style={origin(ptsX)} />
        <text className="sp-ev" x={W + (phone ? 7 : 0)} y={y0 - e - 6} textAnchor="end" aria-hidden="true">
          {Math.round(spread.high)}
        </text>
        <text className="sp-ev" x={W + (phone ? 7 : 0)} y={y0 + e + 16} textAnchor="end" aria-hidden="true">
          {Math.round(spread.low)}
        </text>
      </svg>
    </div>
  )
}
