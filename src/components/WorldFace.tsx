import type { CSSProperties } from 'react'
import type { BetWorld } from '../lib/iddaaCompare'
import { PlayerHead } from './PlayerHead'
import './KuponWhy.css'

// The teammate who may sit, as a face: his chance as an arc around it, and small pen marks for what
// he does (a strike: he sits; a ring: he played).

/** A pen strike, drawn by hand across a face: he sits. */
export function PenStrike({ size = 30, half = false }: { size?: number; half?: boolean }) {
  return (
    <svg
      className={`ic-kw-pen strike${half ? ' half' : ''}`}
      width={size}
      height={size}
      viewBox="0 0 30 30"
      aria-hidden="true"
    >
      <path
        d={half ? 'M3.5 23.5C7 20.6 10.5 17.8 14.4 14.6' : 'M3.5 23.5C9 19 13.5 15.5 18 11.5 21 9 24 6.6 27 4.8'}
        pathLength={1}
      />
    </svg>
  )
}

/** A pen ring, drawn by hand around a face: this is what happened. */
export function PenRing({ size = 38 }: { size?: number }) {
  return (
    <svg className="ic-kw-pen ring" width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M14.6 3.9C11.7 2.4 5.6 3 3.7 7.6 2 11.9 5.1 16.4 10.2 16.4 15 16.4 17.6 12.7 16.6 8.7 16.1 6.6 14.3 5 12 4.5"
        transform="rotate(38 10 10.2)"
        pathLength={1}
      />
    </svg>
  )
}

/** His face with his chance drawn around it as an arc. */
export function ChanceFace({
  w,
  share,
  struck,
  half,
  bare,
  ringed,
  size = 30,
}: {
  w: BetWorld
  share: number
  struck?: boolean
  half?: boolean
  bare?: boolean
  ringed?: boolean
  size?: number
}) {
  const r = size / 2 + 3
  const c = 2 * Math.PI * r
  return (
    <span className="ic-kw-cf" style={{ '--s': `${size}px` } as CSSProperties}>
      {!bare && (
        <svg
          className="arc"
          width={size + 10}
          height={size + 10}
          viewBox={`0 0 ${size + 10} ${size + 10}`}
          aria-hidden="true"
        >
          <circle className="t" cx={r + 2} cy={r + 2} r={r} />
          <circle
            className="f"
            cx={r + 2}
            cy={r + 2}
            r={r}
            strokeDasharray={`${c * share} ${c}`}
            transform={`rotate(-90 ${r + 2} ${r + 2})`}
          />
        </svg>
      )}
      <PlayerHead player={{ id: w.player_id, name: w.name }} size={size} />
      {struck && <PenStrike size={size < 20 ? size + 2 : size + 6} />}
      {half && <PenStrike size={size + 6} half />}
      {ringed && <PenRing size={size + 20} />}
    </span>
  )
}
