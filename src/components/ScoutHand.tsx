// Steady or Swingy (PlayerRef.pts_tag): how far he lands from our points line, night after night.
// The scout's verdict written by hand on our line: a thin rule that ends in a hollow ring (his next
// game, still to come). Steady stands level on it; Swingy lands over and under it, the way his nights
// do. One ink for both: no colour, no fill, no capsule. The same sign on FA rows, in the card's
// header and at the start of the card's spread (Spread.tsx draws its own in SVG).
import type { CSSProperties } from 'react'
import '@fontsource-variable/host-grotesk/wght-italic.css'
import { TAG_WORD, type PtsTag } from '../lib/scoutHand'
import './ScoutHand.css'

export function ScoutHand({ tag, className }: { tag: PtsTag; className?: string }) {
  return (
    <span className={className ? `hand ${className}` : 'hand'} data-k={tag} aria-hidden="true">
      <span className="hand-w">
        {[...TAG_WORD[tag]].map((c, n) => (
          <i key={n} style={{ '--n': n } as CSSProperties}>
            {c}
          </i>
        ))}
      </span>
    </span>
  )
}
