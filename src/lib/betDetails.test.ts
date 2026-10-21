import { describe, expect, it } from 'vitest'
import type { PregameBox } from '../api/client'
import {
  backOf,
  bandFor,
  bandsOf,
  betViewOf,
  holdDays,
  hundredOf,
  marginPieces,
  needOf,
  qnorm,
  tenths,
  totalPieces,
} from './betDetails'
import { linesOf, normal } from './iddaaCompare'
import type { BookCompare, CompareMarket } from './iddaaCompare'

// CLE @ CHI, Dec 3 (Can's screenshot): the numbers as the card and the pre-game box had them
const side = (abbrev: string, call: number, ppt: number): PregameBox['away'] => ({
  pro_team_id: 1,
  abbrev,
  name: abbrev,
  call: Math.round(call),
  call_raw: call,
  parts: {
    ratings: call,
    level: 0,
    home: 0,
    opp_three_luck: 0,
    own_three_luck: 0,
    back_to_back: 0,
    possessions: 103.1,
    offense: ppt,
    defense_allowed: 1.15,
    league: 1.119,
    points_a_game: 115,
  },
  players: [],
  out: [],
  team_line: { shown: 0, rest: 0, total: 0, call, gap: 0 },
  quarters: null,
})
const PREGAME: PregameBox = {
  league_id: 1,
  season: 2027,
  day: 45,
  game_id: 401910087,
  start: '2026-12-04T01:00:00Z',
  status: 'scheduled',
  chance: 0.615,
  pick: 'away',
  margin: 4,
  margin_raw: 3.57,
  terms: [
    { kind: 'matchup', points: 5, raw: 5.04 },
    { kind: 'home_court', points: -2, raw: -1.85 },
    { kind: 'three_point_luck', points: 1, raw: 0.39 },
    { kind: 'back_to_back', points: 0, raw: 0 },
  ],
  away: side('CLE', 121.98, 1.183),
  home: side('CHI', 118.4, 1.148),
}

const market = (m: Partial<CompareMarket> & Pick<CompareMarket, 'market' | 'ours' | 'book' | 'odds'>): CompareMarket => ({
  team: '',
  book_team: '',
  won: '',
  actual: null,
  gap: m.ours != null && m.book != null ? m.ours - m.book : null,
  ours_hit: null,
  book_hit: null,
  closer: null,
  ...m,
})

function night(tip: string): BookCompare {
  return {
    season: 2027,
    day: 45,
    date: '2026-12-03',
    days: [45],
    nights: [{ day: 45, date: '2026-12-03', games: 1 }],
    bands: { pts: 5, reb: 2, ast: 2, stl: 1, blk: 1, three_pm: 1, team_pts: 8, total: 12, margin: 8 },
    look: { checked: null, ok: null, error: null, games: 1, matched: 1 },
    games: [
      {
        game_id: 401910087,
        away: 'CLE',
        home: 'CHI',
        tip,
        checked: '2026-12-03T21:00:00Z',
        status: 'scheduled',
        away_score: null,
        home_score: null,
        players: [],
        markets: [
          market({ market: 'winner', team: 'CLE', book_team: 'CLE', ours: 0.596, book: 0.606, odds: [{ side: 'pick', odd: 1.35 }, { side: 'other', odd: 2.08 }] }),
          market({ market: 'margin', team: 'CLE', ours: 3, book: 4.5, odds: [{ side: 'pick', odd: 1.59 }, { side: 'other', odd: 1.61 }] }),
          market({ market: 'total', ours: 239, book: 236.5, odds: [{ side: 'under', odd: 1.66 }, { side: 'over', odd: 1.6 }] }),
        ],
      },
    ],
    tally: [],
  }
}

describe('the price', () => {
  it('needs 1 / odds and brings back chance x odds', () => {
    expect([needOf(1.61), needOf(1.35), needOf(2)]).toEqual([62, 74, 50])
    expect(backOf(0.544, 1.61)).toBe(88)
    expect(backOf(0.6, 1.35)).toBe(81)
  })
})

describe('100 games like this', () => {
  it('inverts the normal CDF', () => {
    for (const p of [0.01, 0.1, 0.3, 0.5, 0.77, 0.99]) expect(normal(qnorm(p))).toBeCloseTo(p, 6)
  })

  it('lands exactly as many dots on the bet side as the ring says, the line on a column edge', () => {
    for (let pct = 1; pct < 100; pct++) {
      for (const right of [true, false]) {
        const h = hundredOf(-4.5, 13.6, pct / 100, right, 2)
        expect(h.wins).toBe(pct)
        expect(h.dots).toHaveLength(100)
        // the post is a column edge: every dot's column is wholly on one side
        for (const d of h.dots) {
          const lo = h.from + d.col * h.bin
          expect(d.right ? lo >= -4.5 - 1e-9 : lo + h.bin <= -4.5 + 1e-9).toBe(true)
        }
      }
    }
  })

  it('stacks the columns into a bell around the call', () => {
    const h = hundredOf(236.5, 17.5, 0.56, true, 3)
    const heights = new Array(h.cols).fill(0)
    for (const d of h.dots) heights[d.col] = Math.max(heights[d.col], d.row + 1)
    expect(Math.max(...heights)).toBe(h.tallest)
    const peak = heights.indexOf(h.tallest)
    expect(h.from + (peak + 0.5) * h.bin).toBeGreaterThan(230)
    expect(h.from + (peak + 0.5) * h.bin).toBeLessThan(246)
  })
})

describe("our call's pieces", () => {
  it('rounds to tenths that add up', () => {
    expect(tenths([4.23, -1.55, 0.32, 0], 3)).toEqual([4.2, -1.5, 0.3, 0])
    expect(tenths([1.04, 1.04, 1.04], 3.1).reduce((a, b) => a + b, 0)).toBeCloseTo(3.1, 9)
  })

  it('scales the margin pieces to the card and names whom each pushes for', () => {
    const pieces = marginPieces(PREGAME, -3, 'CLE', 'CHI')
    expect(pieces.map((p) => [p.name, p.push])).toEqual([
      ['Matchup', 'CLE +4.2'],
      ['Home court', 'CHI +1.5'],
      ['Threes vs usual', 'CLE +0.3'],
      ['Back-to-back', '0'],
    ])
    expect(pieces.map((p) => p.team)).toEqual(['CLE', 'CHI', 'CLE', null])
    expect(pieces.at(-1)!.to).toBeCloseTo(-3, 9) // the knot is the card's CLE by 3
  })

  it('adds one piece for the move since when the two looks are too far apart to scale', () => {
    const pieces = marginPieces(PREGAME, 2, 'CLE', 'CHI') // the card now has CHI by 2
    expect(pieces).toHaveLength(5)
    expect(pieces[4]).toMatchObject({ kind: 'since', team: 'CHI', to: 2 })
    expect(pieces[3].to).toBeCloseTo(-3.6, 9)
  })

  it("builds the total from the league's points a trip and each team's own", () => {
    const { pieces, trips } = totalPieces(PREGAME, 239)
    expect(trips).toBe(206.2)
    expect(pieces.map((p) => p.name)).toEqual(['League 1.119', 'CLE 1.176', 'CHI 1.142'])
    expect(pieces[0].push).toBe('230.7')
    expect(pieces.at(-1)!.to).toBe(239)
    expect(pieces[1].to - pieces[1].from + pieces[2].to - pieces[2].from).toBeCloseTo(239 - 230.7, 9)
  })
})

describe('how our game bets did lately', () => {
  const bets = [
    [0.52, 0.5, 1],
    [0.53, 0.5, 0],
    [0.57, 0.5, 0],
    [0.58, 0.5, 1],
    [0.59, 0.5, 0],
    [0.61, 0.5, 1],
  ]
  it('groups said and happened by our chance', () => {
    expect(bandsOf(bets)).toEqual([
      { lo: 0.5, hi: 0.55, label: '50–55%', bets: 2, said: 53, happened: 50 },
      { lo: 0.55, hi: 0.6, label: '55–60%', bets: 3, said: 58, happened: 33 },
      { lo: 0.6, hi: 0.65, label: '60–65%', bets: 1, said: 61, happened: 100 },
    ])
  })
  it("reads a chance's band as its ring shows it", () => {
    const bands = bandsOf(bets)
    expect(bandFor(bands, 0.596)?.label).toBe('60–65%')
    expect(bandFor(bands, 0.544)?.label).toBe('50–55%')
    expect(bandFor(bands, 0.9)).toBeNull()
  })
})

describe('a bet as its details draw it', () => {
  const lines = (tip = '2026-12-04T01:00:00Z') => linesOf(night(tip), new Date('2026-12-03T21:30:00Z'))
  const of = (s: string, tip?: string) => lines(tip).find((l) => l.kind === 'game' && l.stat === s)!

  it('the handicap: CHI with the points, the post at CLE by 4.5, home to the right', () => {
    const g = night('x').games[0]
    const v = betViewOf(of('MAR'), { ...g, tip: '2026-12-04T01:00:00Z' }, 'Handicap', -3)!
    expect(v).toMatchObject({ bet: 'CHI +4.5', odd: 1.61, post: -4.5, ours: -3, right: true, need: 62, held: false })
    expect(v.sideNames).toEqual(['CLE by 5+', 'CHI +4.5'])
    expect(v.postLabel).toEqual(['Book ', 'CLE −4.5'])
    expect(v.oursLabel).toEqual(['Ours ', 'CLE by 3'])
    expect(v.gap).toBeCloseTo(1.5, 9)
    expect(Math.round(v.chance * 100)).toBe(54)
  })

  it('the winner: CLE to the left of even, at the card margin', () => {
    const g = night('2026-12-04T01:00:00Z').games[0]
    const v = betViewOf(of('WIN'), g, 'Match result', -3)!
    expect(v).toMatchObject({ bet: 'CLE to win', odd: 1.35, post: 0, ours: -3, right: false, need: 74 })
    expect(v.sideNames).toEqual(['CLE wins', 'CHI wins'])
    expect(betViewOf(of('WIN'), g, 'Match result', null)).toBeNull() // no called score, nothing to draw
  })

  it('a held over still opens, at the price it would have', () => {
    const g = night('2026-12-04T01:00:00Z').games[0]
    const v = betViewOf(of('TOT'), g, 'Total points', -3)!
    expect(v).toMatchObject({ bet: 'Over 236.5', odd: 1.6, held: true, right: true, need: 63 })
    expect(Math.round(v.chance * 100)).toBe(56)
    // after the hold it is a bet like any other
    const later = '2026-12-09T01:00:00Z'
    expect(betViewOf(of('TOT', later), { ...g, tip: later }, 'Total points', -3)).toMatchObject({ held: false, bet: 'Over 236.5' })
  })
})

describe('the overs hold', () => {
  it('runs Nov 30 to Dec 8 with today marked', () => {
    const days = holdDays(new Date(2026, 11, 3, 23, 0))
    expect(days.map((d) => d.day)).toEqual([30, 1, 2, 3, 4, 5, 6, 7, 8])
    expect(days.map((d) => d.month)).toEqual(['Nov', 'Dec', null, null, null, null, null, null, null])
    expect(days.find((d) => d.today)?.day).toBe(3)
    expect(days.filter((d) => d.past).map((d) => d.day)).toEqual([30, 1, 2])
  })
})
