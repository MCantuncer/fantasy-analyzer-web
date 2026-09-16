// The matchup stage (League → your matchup): how far each category's light reaches across the floor and
// the signed margin printed at its edge. Pure, next to lib/catStrip, which reads the figures.

import { isRatio } from './league'
import type { PairCell } from './catStrip'

/** The lead that carries the light to the far wall: a fifth of the bigger number, or .100 in shooting. */
const FAR_WALL = 0.2
const FAR_WALL_RATIO = 0.1
/** The shortest light that still reads as light: the narrowest lead keeps a sliver. */
const SLIVER = 0.035
/** From here the light is nearly at the far wall, so its number is printed inside it. */
export const DEEP = 0.86

/** How far the leader's light reaches across the floor, from a sliver (0.035) to the far wall (1); 0 with no leader. */
export function lightReach(cell: PairCell): number {
  if (cell.a == null || cell.b == null || (cell.leader !== 'a' && cell.leader !== 'b')) return 0
  const gap = Math.abs(cell.a - cell.b)
  const top = Math.max(Math.abs(cell.a), Math.abs(cell.b))
  const share = isRatio(cell.stat) ? gap / FAR_WALL_RATIO : top === 0 ? 0 : gap / top / FAR_WALL
  return Math.min(1, Math.max(SLIVER, share))
}

/**
 * The margin from the first side's seat, as printed at the light's edge: "+.021", "−7", "=" for a tie and
 * "" with nothing to compare. It is the plain difference, so a turnover lead reads "−9".
 */
export function marginText(cell: PairCell): string {
  if (cell.a == null || cell.b == null || cell.leader === 'none') return ''
  if (cell.leader === 'tie') return '='
  const d = cell.a - cell.b
  const size = isRatio(cell.stat) ? Math.abs(d).toFixed(3).replace(/^0(?=\.)/, '') : String(Math.round(Math.abs(d)))
  return `${d > 0 ? '+' : '−'}${size}`
}

/** Where a category can still land, on the stage: whose side of the floor, how far from that side's wall
 *  (the same scale as the light: a fifth of the bigger total reaches the far wall) and the margin as printed. */
export interface Landing {
  side: 'a' | 'b'
  reach: number
  text: string
}

/** ``lands`` is the margin from a's side and ``scale`` the bigger projected total; level lands nowhere. */
export function landing(lands: number, scale: number): Landing | null {
  const whole = Math.round(lands)
  if (whole === 0 || !(scale > 0)) return null
  const reach = Math.min(1, Math.max(0.035, Math.abs(lands) / scale / 0.2))
  return { side: whole > 0 ? 'a' : 'b', reach, text: `${whole > 0 ? '+' : '−'}${Math.abs(whole)}` }
}
