import { describe, expect, it } from 'vitest'
import type { Coupon, Leg } from './coupons'
import type { CompareGame, Line, QuarterBet } from './iddaaCompare'
import { gameDetails, gameMarks, nowColumn, tipOrder, wireBet, wireNote, wireOf } from './kuponWires'

const NOW = new Date('2026-11-29T01:00:00Z')

const game = (id: number, tip: string, status: CompareGame['status'] = 'scheduled'): CompareGame => ({
  game_id: id,
  away: `A${id}`,
  home: `H${id}`,
  tip,
  checked: '',
  status,
  away_score: status === 'final' ? 101 : null,
  home_score: status === 'final' ? 99 : null,
  markets: [],
  players: [],
})

/** Four games in tip order: one final, one live, two to come. Now stands after the second. */
const GAMES = [
  game(1, '2026-11-28T22:00:00Z', 'final'),
  game(2, '2026-11-29T00:30:00Z', 'live'),
  game(3, '2026-11-29T02:00:00Z'),
  game(4, '2026-11-29T03:00:00Z'),
]

const leg = (id: string, gameId: number, result: Leg['result'], over: Partial<Leg> = {}): Leg => ({
  id,
  line: { name: 'Desmond Bane', actual: result ? 22 : null, game: GAMES.find((g) => g.game_id === gameId)! } as Line,
  kind: 'player',
  stat: 'PTS',
  gameId,
  bet: '15+',
  at: 15,
  odd: 1.7,
  chance: 0.6,
  result,
  ...over,
})

const coupon = (legs: Leg[]): Coupon => {
  const lost = legs.some((l) => l.result === 'lost')
  const open = legs.some((l) => l.result == null)
  return { legs, result: lost ? 'lost' : open ? null : 'won' } as Coupon
}

const shape = (c: Coupon) => wireOf(c, GAMES, NOW).segs.map((s) => `${s.kind} ${s.from.toFixed(3)}-${s.to.toFixed(3)}`)

describe('the night as columns', () => {
  it('puts the games in tip order', () => {
    expect(tipOrder([GAMES[2], GAMES[0], GAMES[3], GAMES[1]]).map((g) => g.game_id)).toEqual([1, 2, 3, 4])
  })

  it('stands Now after the games that have tipped, and has none once all are final', () => {
    expect(nowColumn(GAMES, NOW)).toBe(2)
    expect(nowColumn([GAMES[2], GAMES[3]], NOW)).toBe(0) // nothing has tipped: Now stands before the first game
    expect(nowColumn([GAMES[0]], NOW)).toBeNull()
    expect(nowColumn([], NOW)).toBeNull()
  })
})

describe('a Kupon as a wire', () => {
  it('seats a pick in the middle of its game, and two picks of a game a third apart', () => {
    const w = wireOf(coupon([leg('a', 1, 'won'), leg('b', 1, 'won'), leg('c', 3, null)]), GAMES, NOW)
    expect(w.picks.map((p) => p.x.toFixed(3))).toEqual(['0.083', '0.167', '0.625'])
    expect(w.picks.map((p) => p.state)).toEqual(['hit', 'hit', 'wait'])
  })

  it('runs solid from end to end once it has landed', () => {
    expect(shape(coupon([leg('a', 1, 'won'), leg('b', 2, 'won')]))).toEqual(['run 0.000-1.000'])
  })

  it('runs as far as Now, then is a hollow promise to the pick it waits on and beyond', () => {
    // a pick in game 1 is in; the next is in game 4, still to tip: current up to Now (2 of 4), hollow after
    expect(shape(coupon([leg('a', 1, 'won'), leg('b', 4, null)]))).toEqual(['run 0.000-0.500', 'ghost 0.500-1.000'])
  })

  it('stops at a live pick: nothing past it has run', () => {
    const w = wireOf(coupon([leg('a', 2, null), leg('b', 4, null)]), GAMES, NOW)
    expect(w.picks.map((p) => p.state)).toEqual(['live', 'wait'])
    expect(shape(coupon([leg('a', 2, null), leg('b', 4, null)]))).toEqual(['run 0.000-0.375', 'ghost 0.375-1.000'])
  })

  it('is dead after the pick that lost it, and a pick still open on it is off', () => {
    const c = coupon([leg('a', 1, 'lost'), leg('b', 4, null)])
    expect(wireOf(c, GAMES, NOW).picks.map((p) => p.state)).toEqual(['miss', 'off'])
    expect(shape(c)).toEqual(['run 0.000-0.125', 'dead 0.125-1.000'])
  })

  it('runs on through a pick whose player sat out', () => {
    const c = coupon([leg('a', 1, 'void'), leg('b', 2, 'won')])
    expect(wireOf(c, GAMES, NOW).picks.map((p) => p.state)).toEqual(['sat', 'hit'])
    expect(shape(c)).toEqual(['run 0.000-1.000'])
  })

  it('leaves out a pick whose game is not on the night', () => {
    expect(wireOf(coupon([leg('a', 99, null)]), GAMES, NOW).picks).toEqual([])
  })
})

describe('the words on a wire', () => {
  it('writes a player bet with its short unit and a game bet as it is', () => {
    expect(wireBet(leg('a', 1, null))).toBe('15+ pts')
    expect(wireBet(leg('a', 1, null, { stat: '3PM', bet: '2+' }))).toBe('2+ 3pm')
    expect(wireBet(leg('a', 1, null, { kind: 'game', stat: 'WIN', bet: 'H1 to win' }))).toBe('H1 to win')
  })

  it('notes our chance while the pick is open, then what the game gave it', () => {
    expect(wireNote(leg('a', 3, null))).toBe('60%')
    expect(wireNote(leg('a', 1, 'won'))).toBe('22 pts')
    expect(wireNote(leg('a', 1, 'void'))).toBe('sat out')
    expect(wireNote(leg('a', 1, 'won', { kind: 'game', stat: 'WIN', bet: 'A1 to win' }))).toBe('101-99')
    expect(wireNote(leg('a', 3, null, { kind: 'game', stat: 'WIN', bet: 'A3 to win' }))).toBe('60%')
  })
})

describe("a game's own picks", () => {
  const bet = (hit: boolean | null) => ({ oursHit: hit }) as Line

  it('marks each bet hit or miss once settled, live while the game is on, hollow before', () => {
    expect(gameMarks(GAMES[0], [bet(true), bet(false), bet(true)], NOW)).toEqual(['hit', 'miss', 'hit'])
    expect(gameMarks(GAMES[1], [bet(null), bet(null)], NOW)).toEqual(['live', 'live'])
    expect(gameMarks(GAMES[2], [bet(null)], NOW)).toEqual(['wait'])
  })

  it('spells each pick out: its market, the bet, its price, and what the game gave it once played', () => {
    const line = (stat: Line['stat'], label: string, hit: boolean | null, actual: number | null) =>
      ({ stat, game: { ...GAMES[0], status: 'final' }, team: GAMES[0].home, other: GAMES[0].away, barem: { label, odd: 1.8 }, oursHit: hit, actual }) as Line
    const quarter = { market: 'q_total', period: 2, line: 55.5, ours: 58, sides: [{ side: 'over', odd: 1.7 }], pick: 'over', edge: 0.1, actual: 51, result: 'lost', hit: false } as QuarterBet
    const got = gameDetails(GAMES[0], [line('MAR', 'H1 −3.5', true, 6), line('TOT', 'Under 220.5', null, null)], [quarter], { MAR: 'Handicap', TOT: 'Total points' }, NOW)
    expect(got.map((p) => [p.state, p.kind, p.bet, p.odd, p.got, p.quarter])).toEqual([
      ['hit', 'Handicap', 'H1 −3.5', 1.8, `${GAMES[0].home} −6`, false],
      ['off', 'Total points', 'Under 220.5', 1.8, null, false],
      ['miss', '2nd quarter total', 'Over 55.5', 1.7, '51', true],
    ])
  })
})
