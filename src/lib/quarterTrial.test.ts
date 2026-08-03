import { describe, expect, it } from 'vitest'
import { markRows, markScale, waterOf } from './quarterTrial'

const night = (date: string, edge_returned: number) => ({
  date,
  bets: 90,
  won: 47,
  returned: -14,
  edge_bets: 13,
  edge_won: 6,
  edge_returned,
})

describe('the quarter trial water line', () => {
  it('runs the value picks night by night from the start to the review', () => {
    const w = waterOf({
      start: '2026-11-24',
      review: '2026-12-08',
      series: [night('2026-11-25', 2.4), night('2026-11-24', -3.1), night('2026-11-26', -6)],
    })!
    expect(w.points).toEqual([
      { x: 0, v: 0 },
      { x: 1 / 14, v: -3.1 },
      { x: 2 / 14, v: -0.7 },
      { x: 3 / 14, v: -6.7 },
    ])
    expect(w.last).toBe(-6.7)
    expect(w.ahead).toHaveLength(10)
    expect(w.ahead[0]).toBeCloseTo(4 / 14)
    expect(w.lo).toBe(-6.7)
    expect(w.hi).toBeGreaterThan(0)
  })

  it('reaches past the review when the trial runs over, and is empty with no nights', () => {
    const w = waterOf({ start: '2026-11-24', review: '2026-11-26', series: [night('2026-11-27', 1)] })!
    expect(w.points[1].x).toBe(1)
    expect(w.ahead).toEqual([])
    expect(waterOf({ start: '2026-11-24', review: '2026-12-08', series: [] })).toBeNull()
  })
})

describe('the record by market', () => {
  const s = (bets: number, won: number, ours: number | null, book: number | null) => ({ bets, won, ours, book, returned: -1 })
  it('lists value picks, each market with value picks, then all picks on one scale', () => {
    const rows = markRows({
      all: s(454, 236, 0.57, 0.55),
      edge: s(65, 32, 0.6, 0.54),
      by_market: { h1_total: { all: s(44, 23, 0.56, 0.55), edge: s(8, 4, 0.6, 0.54) }, q_total: { all: s(5, 2, 0.5, 0.5), edge: s(0, 0, null, null) } },
    })
    expect(rows.map((r) => r.label)).toEqual(['Value picks', '1st-half total', 'All picks'])
    expect(rows[0].won).toBeCloseTo(32 / 65)
    expect(rows[0].need).toBe(0.54) // the book's chance stands in when the record has no need
    expect(markScale(rows)).toEqual([0.45, 0.65])
    const odds = markRows({ all: s(4, 2, 0.5, 0.5), edge: s(2, 1, 0.6, 0.5), by_market: {}, by_odds: { '2.20+': { all: s(2, 1, 0.5, 0.4), edge: { ...s(2, 1, 0.5, 0.4), need: 0.38 } } } }, 'odds')
    expect(odds.map((r) => [r.label, r.need])).toEqual([['Value picks', 0.5], ['2.20+', 0.38], ['All picks', 0.5]])
  })
})
