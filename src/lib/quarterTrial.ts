import type { QuarterRecord, QuarterRecordSums, QuarterTrial } from './iddaaCompare'

const DAY = 86400e3
const at = (iso: string) => Date.parse(`${iso}T12:00:00Z`)

export interface WaterPoint {
  /** 0-1 across the trial, the start at 0 and the review at 1 */
  x: number
  /** the value picks' running units after this night */
  v: number
}

export interface Water {
  points: WaterPoint[]
  /** 0-1 positions of the days still to come, before the review */
  ahead: number[]
  lo: number
  hi: number
  last: number
}

/** The value picks' running units across the trial, placed on its days: the start sits on the line
 *  at 0, each night one day further, the review at the far end (later if the trial runs past it). */
export function waterOf(trial: QuarterTrial): Water | null {
  const start = at(trial.start)
  const nights = [...trial.series].sort((a, b) => a.date.localeCompare(b.date))
  if (!nights.length || Number.isNaN(start)) return null
  const lastDay = Math.round((at(nights[nights.length - 1].date) - start) / DAY) + 1
  const span = Math.max(Math.round((at(trial.review) - start) / DAY), lastDay, 1)
  let run = 0
  const points: WaterPoint[] = [{ x: 0, v: 0 }]
  for (const n of nights) {
    run += n.edge_returned
    points.push({ x: (Math.round((at(n.date) - start) / DAY) + 1) / span, v: Math.round(run * 100) / 100 })
  }
  const ahead: number[] = []
  for (let d = lastDay + 1; d < span; d++) ahead.push(d / span)
  const vs = points.map((p) => p.v)
  const reach = Math.max(1, ...vs.map(Math.abs))
  // room on both sides of the line, so a climb back above it has somewhere to go
  return {
    points,
    ahead,
    lo: Math.min(...vs, -reach * 0.25),
    hi: Math.max(...vs, reach * 0.25),
    last: points[points.length - 1].v,
  }
}

/** "Dec 8" for an ISO date. */
export function shortDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export const MARKETS: [string, string][] = [
  ['q_total', 'Quarter total'],
  ['q_winner', 'Quarter winner'],
  ['h1_total', '1st-half total'],
  ['h1_margin', '1st-half handicap'],
  ['h1_home', '1st-half home pts'],
  ['h1_away', '1st-half away pts'],
]

export const ODDS: [string, string][] = [
  ['under 1.50', 'Under 1.50'],
  ['1.50-1.79', '1.50–1.79'],
  ['1.80-2.19', '1.80–2.19'],
  ['2.20+', '2.20+'],
]

export interface MarkRow {
  key: string
  label: string
  s: QuarterRecordSums
  won: number
  /** the break-even win rate at their odds (the book's chance when the record predates it) */
  need: number
}

export type MarkSplit = 'market' | 'odds'

/** The rows under the line: value picks first, then each market's (or price band's) value picks,
 *  then every pick. */
export function markRows(rec: QuarterRecord, split: MarkSplit = 'market'): MarkRow[] {
  const row = (key: string, label: string, s: QuarterRecordSums | undefined): MarkRow | null => {
    const need = s?.need ?? s?.book
    return s && s.bets > 0 && s.ours != null && need != null ? { key, label, s, won: s.won / s.bets, need } : null
  }
  const parts = split === 'odds' ? (rec.by_odds ?? {}) : rec.by_market
  const names = split === 'odds' ? ODDS : MARKETS
  return [
    row('edge', 'Value picks', rec.edge),
    ...names.map(([k, label]) => row(k, label, parts[k]?.edge)),
    row('all', 'All picks', rec.all),
  ].filter((r): r is MarkRow => r !== null)
}

/** One chance scale for every row, in whole 5% steps around all their marks. */
export function markScale(rows: MarkRow[]): [number, number] {
  const vs = rows.flatMap((r) => [r.won, r.s.ours ?? r.won, r.need])
  if (!vs.length) return [0.4, 0.7]
  const lo = Math.max(0, Math.floor((Math.min(...vs) - 0.02) * 20) / 20)
  const hi = Math.min(1, Math.ceil((Math.max(...vs) + 0.02) * 20) / 20)
  return [lo, Math.max(hi, lo + 0.1)]
}
