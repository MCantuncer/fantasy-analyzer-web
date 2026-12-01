import { describe, expect, it } from 'vitest'
import { COUPONS, gamePools } from './coupons'
import type { Coupon, CouponKind, CouponSlot, Leg } from './coupons'
import type { CompareGame, Line } from './iddaaCompare'
import { hangsOf, stubsOf } from './kuponPools'

const game = (id: number): CompareGame =>
  ({ game_id: id, away: 'A', home: 'H', tip: `2026-11-29T0${id}:00:00Z`, status: 'scheduled', away_score: null, home_score: null, markets: [], players: [] }) as unknown as CompareGame
const GAMES = [game(1), game(2)]

const player = (id: number, gameId: number, odd: number, ours: number) =>
  ({
    id: `p${id}`,
    kind: 'player',
    stat: 'PTS',
    name: `Player ${id}`,
    playerId: id,
    ours: null,
    book: null,
    game: GAMES[gameId - 1],
    rungs: [{ n: 10, odd, ours, book: 1 / odd, value: ours * odd - 1, hit: null }],
    played: null,
    actual: null,
  }) as unknown as Line

// game 1: three players, the pool takes 1 (1.8 x 70%) and 2 (1.9 x 60%); 3 (1.6 x 60%) is out of it
const LINES = [player(1, 1, 1.8, 0.7), player(2, 1, 1.9, 0.6), player(3, 1, 1.6, 0.6), player(4, 2, 1.7, 0.65)]
const POOL = gamePools(LINES)
const leg = (gameId: number, i: number) => POOL.get(gameId)!.players[i]

const slot = (kind: CouponKind, legs: Leg[]): CouponSlot => {
  const spec = COUPONS.find((c) => c.kind === kind)!
  return { spec, coupon: { spec, legs, listed: 3, odds: 3, chance: 0.3, result: null } as Coupon, alts: [], why: null, same: null }
}

describe("a game's stub", () => {
  it('holds its pool, each pick with the pooled Kupons that carry it', () => {
    const [one] = stubsOf(GAMES, LINES, [slot('safe', [leg(1, 0)]), slot('players', [leg(1, 0), leg(1, 1)])])
    expect(one.players.map((p) => [p.leg.line.name, p.kupons])).toEqual([
      ['Player 1', ['safe', 'players']],
      ['Player 2', ['players']],
    ])
  })

  it('shows a held Kupon pick the pool has moved on from, in place of the lowest pick no Kupon carries', () => {
    // the Kupon was built when player 3 was in the pool; tonight's pool has 1 and 2
    const held = { ...leg(1, 0), id: 'p3-10', line: LINES[2], odd: 1.6, chance: 0.6 }
    const [one] = stubsOf(GAMES, LINES, [slot('safe', [held]), slot('players', [leg(1, 0)])])
    expect(one.players.map((p) => p.leg.line.name)).toEqual(['Player 1', 'Player 3'])
  })

  it('shows the match bet Highest Confidence took in its stub, with its mark', () => {
    const win = { id: 'g1-winner', kind: 'game', stat: 'WIN', gameId: 1, bet: 'H to win', at: 0, odd: 1.5, chance: 0.72, result: null, line: { name: 'A @ H' } } as unknown as Leg
    const [one, two] = stubsOf(GAMES, LINES, [slot('safe', [win, leg(2, 0)])])
    expect(one.matches.map((m) => [m.leg.bet, m.kupons, m.worth])).toEqual([['H to win', ['safe'], true]])
    expect(two.matches).toEqual([])
  })

  it('leaves Surprise out of the marks: it is not built from the pools', () => {
    const [one] = stubsOf(GAMES, LINES, [slot('surprise', [leg(1, 1)])])
    expect(one.players.map((p) => p.kupons)).toEqual([[], []])
  })
})

describe('the hanging picks', () => {
  it('hangs each pick once under its game, with every pooled Kupon that took it, in column order', () => {
    const hangs = hangsOf(GAMES, [slot('safe', [leg(2, 0), leg(1, 0)]), slot('players', [leg(1, 0)])])
    expect(hangs.map((h) => [h.leg.line.name, h.col, h.kupons])).toEqual([
      ['Player 1', 0, ['safe', 'players']],
      ['Player 4', 1, ['safe']],
    ])
  })
})
