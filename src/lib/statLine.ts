import type { GameLine } from '../api/client'
import type { Totals } from './myPlayers'

/** The ten figures of one line. */
export interface StatLine {
  min: number
  fgm: number
  fga: number
  ftm: number
  fta: number
  tpm: number
  reb: number
  ast: number
  stl: number
  blk: number
  to: number
  pts: number
}

/** A game line or a lineup total as the sheet's ten figures. */
export function statLine(l: GameLine | Totals): StatLine {
  const { fgm, fga, ftm, fta, tpm, reb, ast, stl, blk, to, pts } = l
  return { min: 'minutes' in l ? l.minutes : l.min, fgm, fga, ftm, fta, tpm, reb, ast, stl, blk, to, pts }
}
