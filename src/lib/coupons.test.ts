import { describe, expect, it } from 'vitest'
import { COUPONS, POOL, TRUSTED_SETS, bestSet, bestSets, bookFar, candidates, couponOf, couponsOf, fmtOdds, gamePools, legWhy, legWords, pays, poolOf, whyNot, worthIt } from './coupons'
import type { Leg } from './coupons'
import { linesOf } from './iddaaCompare'
import type { BookCompare, CompareGame, CompareMarket, ComparePlayer, Line } from './iddaaCompare'

const BANDS = { pts: 5, reb: 2, ast: 2, stl: 1, blk: 1, three_pm: 1, team_pts: 8, total: 12, margin: 8 }
const NOW = new Date('2026-11-22T12:00:00Z')

const win = (team: string, ours: number, pick: number, hit: boolean | null = null): CompareMarket => ({
  market: 'winner',
  team,
  book_team: team,
  won: '',
  ours,
  book: 0.6,
  actual: null,
  gap: ours - 0.6,
  ours_hit: hit,
  book_hit: null,
  closer: null,
  odds: [
    { side: 'pick', odd: pick },
    { side: 'other', odd: 2.4 },
  ],
})

function scorer(name: string, team: string, rungs: [number, number, number][], actual: number | null = null): ComparePlayer {
  return {
    name,
    player_id: null,
    team,
    stat: 'pts',
    played: actual == null ? null : true,
    ladder: [],
    rungs: rungs.map(([n, odd, ours]) => ({ n, odd, book: 0.5, ours, value: null, hit: actual == null ? null : actual >= n })),
    ours: 24,
    book: 22.5,
    actual,
    gap: 1.5,
    ours_hit: null,
    book_hit: null,
    closer: null,
  }
}

function game(id: number, away: string, home: string, markets: CompareMarket[], players: ComparePlayer[] = [], status: CompareGame['status'] = 'scheduled'): CompareGame {
  return { game_id: id, away, home, tip: '2026-11-23T00:00:00Z', checked: '', status, away_score: null, home_score: null, markets, players }
}

function night(games: CompareGame[]): BookCompare {
  return {
    season: 2027,
    day: 35,
    date: '2026-11-22',
    days: [35],
    nights: [{ day: 35, date: '2026-11-22', games: games.length }],
    bands: BANDS,
    look: { checked: null, ok: null, error: null, games: games.length, matched: games.length },
    games,
    tally: [],
  }
}

const SIX = () => [
  game(1, 'MIA', 'PHI', [win('PHI', 0.74, 1.55)], [scorer('Joel Embiid', 'PHI', [[20, 1.4, 0.8], [25, 1.9, 0.55], [30, 2.9, 0.3]])]),
  game(2, 'LAL', 'DEN', [win('DEN', 0.7, 1.45)], [scorer('Nikola Jokic', 'DEN', [[22, 1.42, 0.81], [28, 2.1, 0.5]])]),
  game(3, 'NYK', 'CHA', [win('NYK', 0.66, 1.6)], [scorer('Jalen Brunson', 'NYK', [[22, 1.47, 0.76], [27, 2.2, 0.45]])]),
  game(4, 'SAC', 'HOU', [win('HOU', 0.62, 1.7)]),
  game(5, 'BOS', 'ORL', [win('BOS', 0.58, 1.8)]),
  game(6, 'UTA', 'OKC', [win('OKC', 0.9, 1.1)]), // 1.10: under 1.24, never used
]

// SIX with a player in HOU too: each game's pool holds one rung a player, so four games reach 4.00
const SEVEN = () => {
  const g = SIX()
  g[3] = { ...g[3], players: [scorer('Alperen Sengun', 'HOU', [[18, 1.5, 0.7], [22, 2.0, 0.5]])] }
  return g
}

describe('ready-made coupons', () => {
  it('lists every priced player rung, and no game bet while they are out (GAME_LEGS)', () => {
    const pool = candidates(linesOf(night(SIX()), NOW))
    expect(pool).toHaveLength(7)
    expect(pool.every((c) => c.kind === 'player')).toBe(true)
  })

  it('with game bets back: our one bet on each game line too, never at 1.24 or under', () => {
    const pool = candidates(linesOf(night(SIX()), NOW), true)
    expect(pool.filter((c) => c.kind === 'player')).toHaveLength(7)
    expect(pool.filter((c) => c.kind === 'game').map((c) => c.bet)).toEqual([
      'PHI to win',
      'DEN to win',
      'NYK to win',
      'HOU to win',
      'BOS to win',
    ])
  })

  it("builds Highest Confidence near 4.50 from the games' pools, one per game", () => {
    const slots = couponsOf(linesOf(night(SEVEN()), NOW))
    // game bets are out for now, and Matches Only with them (Can 2026-11-28)
    expect(slots.map((s) => s.spec.kind)).toEqual(['safe', 'players', 'surprise'])
    const [safe, players] = slots
    const c = safe.coupon!
    expect(new Set(c.legs.map((l) => l.gameId)).size).toBe(c.legs.length)
    expect(c.odds).toBeGreaterThanOrEqual(4)
    expect(c.odds).toBeLessThanOrEqual(5.5)
    // each player's pool pick pays most for our chance under 2.15 (Jokic 22+, not the 28+ the whole board took):
    // 1.4 x 1.42 x 1.47 x 1.5 = 4.38 at 34%
    expect(c.legs.map(legWords).sort()).toEqual(['Alperen Sengun 18+ points', 'Jalen Brunson 22+ points', 'Joel Embiid 20+ points', 'Nikola Jokic 22+ points'])
    expect(c.chance).toBeCloseTo(0.8 * 0.81 * 0.76 * 0.7, 6)
    expect(c.implied).toBeCloseTo(1 / c.odds, 9)
    expect(pays(10, c.odds)).toBe(44)
    expect(fmtOdds(1.55 * 1.47 * 1.45 * 1.4)).toBe('4.63')
    expect(players.why).toBeNull()
    expect(c.legs.every((l) => l.kind === 'player')).toBe(true)
    // three players can't reach 4.00 on their pool picks alone: winner bets fill it (Can 2026-12-01)
    const six = couponsOf(linesOf(night(SIX()), NOW))[0].coupon!
    // (BOS to win at 58% is under the pools' floor, so the likelier slip with it is not built)
    expect(six.legs.map(legWords).sort()).toEqual(['HOU to win', 'Jalen Brunson 22+ points', 'Joel Embiid 20+ points', 'Nikola Jokic 22+ points'])
    expect(couponsOf(linesOf(night(SIX()), NOW))[1].why).toBe('short')
  })

  it("each game's pool: per player his surest rung under 2.15, the game's two surest players", () => {
    const g = SIX()
    g[0] = {
      ...g[0],
      players: [
        // Can 2026-12-12, "Surer rungs, real 75-85%": 20+ at 85%, though 25+ pays more for our chance (1.122 vs 1.105)
        scorer('Joel Embiid', 'PHI', [[20, 1.3, 0.85], [25, 1.7, 0.66], [30, 2.9, 0.3]]),
        scorer('Tyrese Maxey', 'PHI', [[18, 1.5, 0.7], [24, 2.1, 0.52]]), // 70% at 18+ (24+ is under the floor)
        scorer('Paul George', 'PHI', [[12, 1.45, 0.7], [16, 2.0, 0.45]]), // 70% too, at shorter odds: third, left out
        scorer('Kelly Oubre', 'PHI', [[14, 2.6, 0.5]]), // 2.60: over the cap
      ],
    }
    // a rung that pays well for a chance under the floor is no pick (Can 2026-12-03: "eliminate weak ones")
    g[4] = { ...g[4], players: [scorer('Jayson Tatum', 'BOS', [[26, 1.9, 0.58]])] } // 1.10, at 58%
    const pool = poolOf(candidates(linesOf(night(g), NOW)))
    const inGame1 = pool.filter((c) => c.gameId === 1).map(legWords)
    expect(POOL).toEqual({ players: 2, hi: 2.15, floor: 0.6, side: 'WIN' })
    expect(pool.every((c) => c.chance >= POOL.floor)).toBe(true)
    expect(inGame1).toEqual(['Joel Embiid 20+ points', 'Tyrese Maxey 18+ points'])
    expect(pool.every((c) => c.odd < POOL.hi)).toBe(true)
    // the page's pools: the player picks, then the side bet and the total
    const games = gamePools(linesOf(night(g), NOW))
    expect(games.get(1)!.players.map(legWords)).toEqual(inGame1)
    expect(games.get(1)!.matches.map((c) => c.bet)).toEqual(['PHI to win'])
    expect(games.get(6)).toBeUndefined() // 1.10: nothing priced worth a pick
    expect(games.get(5)).toBeUndefined() // Tatum 26+ and BOS to win, both at 58%: under the floor, no pick
    expect(games.get(4)!.players).toEqual([])
  })

  it('Players Only is built from the pools, Surprise from every pick', () => {
    const lines = linesOf(night(SEVEN()), NOW)
    const pool = new Set(poolOf(candidates(lines)).map((c) => c.id))
    const slots = couponsOf(lines)
    const players = slots.find((s) => s.spec.kind === 'players')!
    expect(players.coupon!.legs.every((l) => pool.has(l.id))).toBe(true)
    // Surprise chases 12-20, with rungs no pool keeps (odds of 2.15 and up)
    const wide = SEVEN()
    wide[4] = { ...wide[4], players: [scorer('Jayson Tatum', 'BOS', [[26, 1.6, 0.66], [32, 3.2, 0.36]])] }
    const surprise = couponsOf(linesOf(night(wide), NOW)).find((s) => s.spec.kind === 'surprise')!
    expect(surprise.coupon).not.toBeNull()
    expect(surprise.coupon!.legs.some((l) => l.odd >= POOL.hi)).toBe(true)
  })

  it('before player bets, Highest Confidence is built from winner bets; the others wait for player bets', () => {
    const noProps = SIX().map((g) => ({ ...g, players: [] }))
    const slots = couponsOf(linesOf(night(noProps), NOW))
    expect(slots.map((s) => [s.spec.kind, s.why])).toEqual([
      ['safe', null],
      ['players', 'waiting'],
      ['surprise', 'waiting'],
    ])
    expect(slots[0].coupon!.legs.map(legWords)).toEqual(['PHI to win', 'NYK to win', 'HOU to win'])
    // too few games to fill it from winner bets: still waiting for the player bets, not short
    expect(couponsOf(linesOf(night(noProps.slice(0, 2)), NOW))[0].why).toBe('waiting')
  })

  it('Highest Confidence takes winners, never a handicap (Can 2026-12-09) or a total (2026-12-01), one pick a game', () => {
    const mar = (team: string, ours: number, book: number, pick: number, other: number): CompareMarket => ({
      ...win(team, 0, 0),
      market: 'margin',
      ours,
      book,
      gap: ours - book,
      odds: [
        { side: 'pick', odd: pick },
        { side: 'other', odd: other },
      ],
    })
    const tot = (ours: number, book: number): CompareMarket => ({
      ...win('', 0, 0),
      market: 'total',
      ours,
      book,
      gap: ours - book,
      odds: [
        { side: 'under', odd: 1.9 },
        { side: 'over', odd: 1.9 },
      ],
    })
    const g = SIX().map((x) => ({ ...x, players: [] }))
    // game 1: a handicap that pays more for our chance than the winner (DEN wins by 9, the book says 2.5: 68% at
    // 1.85, against 70% at 1.45), and an under that pays even better (226 against 240.5 at 1.9: 80%). The Kupon
    // takes the winner: a handicap we call 60%+ lands about half the time, and no total goes on a Kupon
    g[1] = { ...g[1], markets: [win('DEN', 0.7, 1.45), mar('DEN', 9, 2.5, 1.85, 1.85), tot(226, 240.5)] }
    const safe = couponsOf(linesOf(night(g), NOW))[0]
    const legs = safe.coupon!.legs
    expect(legs.some((l) => l.stat === 'TOT')).toBe(false)
    expect(new Set(legs.map((l) => l.gameId)).size).toBe(legs.length)
    expect(legs.some((l) => l.stat === 'MAR')).toBe(false)
    expect(legs.every((l) => l.stat === 'WIN')).toBe(true)
    // the game's stub shows the winner as its side bet, then the total; the handicap keeps its row only
    expect(gamePools(linesOf(night(g), NOW)).get(2)!.matches.map((c) => c.bet)).toEqual(['DEN to win', 'Under 240.5'])
    // a winner under the floor leaves the stub without a side bet, however sure the handicap reads
    g[1] = { ...g[1], markets: [win('DEN', 0.58, 1.6), mar('DEN', 9, 2.5, 1.85, 1.85), tot(226, 240.5)] }
    expect(gamePools(linesOf(night(g), NOW)).get(2)!.matches.map((c) => c.bet)).toEqual(['Under 240.5'])
    expect(legs.every(worthIt)).toBe(true)
    // Players Only and Surprise stay player bets
    const all = couponsOf(linesOf(night(SEVEN()), NOW))
    expect(all.filter((s) => s.spec.kind !== 'safe').every((s) => (s.coupon?.legs ?? []).every((l) => l.kind === 'player'))).toBe(true)
  })

  it('with game bets back: Matches Only is built, and the order is kept while player bets are still to come', () => {
    const matches = couponsOf(linesOf(night(SIX()), NOW), true).find((s) => s.spec.kind === 'matches')!
    expect(matches.coupon!.legs.every((l) => l.kind === 'game')).toBe(true)
    const noProps = SIX().map((g) => ({ ...g, players: [] }))
    const slots = couponsOf(linesOf(night(noProps), NOW), true)
    expect(slots.map((s) => [s.spec.kind, s.why, s.same])).toEqual([
      ['safe', null, null],
      ['players', 'waiting', null], // keeps its place: the order never changes (Can 2026-11-22)
      ['matches', null, 'safe'], // the same game picks as Highest Confidence until player bets come in
      ['surprise', 'short', null], // five game picks can't reach 12 at 10% or more
    ])
    const two = couponsOf(linesOf(night(noProps.slice(0, 2)), NOW), true)
    // two games can't make 3 legs: it waits for the player bets
    expect(two.find((s) => s.spec.kind === 'safe')!.why).toBe('waiting')
  })

  it('takes the highest combined chance that lands in range, nearer the target on a tie', () => {
    const leg = (id: number, odd: number, chance: number) => ({ id: String(id), gameId: id, odd, chance }) as never
    const pool = [leg(1, 2.2, 0.5), leg(2, 2.1, 0.5), leg(3, 1.5, 0.7), leg(4, 1.5, 0.7), leg(5, 2, 0.48)]
    const spec = { ...COUPONS[0], min: 2, max: 3 }
    // 1.5 x 1.5 x 2.2 = 4.95 at 0.245 beats 2.2 x 2.1 = 4.62 at 0.25? no: 0.25 > 0.245, so the pair wins
    expect(bestSet(pool, spec)!.map((l) => l.id).sort()).toEqual(['1', '2'])
  })

  it('never puts two players of one game on a Kupon, even where a game may give two picks', () => {
    // Can 2026-12-01: iddaa won't combine two players of one match. Nov 30 Players Only was Coulibaly and
    // James, both of WSH @ CHA.
    const leg = (id: string, game: number, name: string, odd: number, chance: number) =>
      ({ id, gameId: game, odd, chance, kind: 'player', line: { name } }) as Leg
    // two games: each has a long rung and a pair of likelier ones from two players
    const pool = [
      leg('c10', 1, 'Cade Cunningham', 1.93, 0.45), leg('c8', 1, 'Cade Cunningham', 1.45, 0.72),
      leg('d20', 1, 'Jalen Duren', 1.5, 0.7),
      leg('j14', 2, 'Nikola Jokic', 2.1, 0.35), leg('j10', 2, 'Nikola Jokic', 1.42, 0.74),
      leg('m6', 2, 'Jamal Murray', 1.45, 0.71),
    ]
    const players = COUPONS.find((c) => c.kind === 'players')!
    const safe = COUPONS.find((c) => c.kind === 'safe')!
    for (const spec of [players, { ...safe, min: 2 }]) {
      const set = bestSet(pool, spec)!
      expect(set.map((l) => l.id).sort()).toEqual(['c10', 'j14'])
    }
    // a third game makes room for three likelier picks, one a game
    const three = bestSet([...pool, leg('b8', 3, 'Devin Booker', 1.9, 0.6)], players)!
    expect(three).toHaveLength(3)
    expect(new Set(three.map((l) => l.gameId)).size).toBe(3)
  })

  it('Surprise: 15+ at 10%+, unless a 12-15 is clearly likelier (12 at 13% beats 15 at 10%)', () => {
    const leg = (id: number, odd: number, chance: number) => ({ id: String(id), gameId: id, odd, chance }) as Leg
    const surprise = COUPONS.find((c) => c.kind === 'surprise')!
    const ids = (s: Leg[] | null) => s!.map((l) => l.id).sort()
    // {1,2,3} = 15.0 at 10.4%; {1,3,4} = 12.0 at 16.1%
    const likelier12 = [leg(1, 3.0, 0.4), leg(2, 2.5, 0.4), leg(3, 2.0, 0.65), leg(4, 2.0, 0.62)]
    expect(ids(bestSet(likelier12, surprise))).toEqual(['1', '3', '4'])
    // the same 12 at only 10.9%: not enough to give up the 15
    const barely = [leg(1, 3.0, 0.4), leg(2, 2.5, 0.4), leg(3, 2.0, 0.65), leg(4, 2.0, 0.42)]
    expect(ids(bestSet(barely, surprise))).toEqual(['1', '2', '3'])
    // nothing at 10% or more: no Surprise tonight
    expect(bestSet([leg(1, 3.0, 0.3), leg(2, 2.5, 0.3), leg(3, 2.0, 0.5)], surprise)).toBeNull()
  })

  it('a second pick from one game only when it barely moves with the first', () => {
    const g = (id: string, game: number, kind: 'player' | 'game', stat: string, name: string, odd: number, chance: number) =>
      ({ id, gameId: game, kind, stat, odd, chance, line: { name } }) as Leg
    const safe = COUPONS.find((c) => c.kind === 'safe')!
    // one game only: winner, handicap, total and its star's points
    const pool = [
      g('win', 1, 'game', 'WIN', 'DEN', 1.45, 0.75),
      g('mar', 1, 'game', 'MAR', 'DEN', 1.6, 0.66),
      g('tot', 1, 'game', 'TOT', 'DEN-CHI', 1.5, 0.62),
      g('jok', 1, 'player', 'pts', 'Nikola Jokic', 1.5, 0.7),
      g('x', 2, 'game', 'WIN', 'BOS', 2.0, 0.7),
    ]
    const set = bestSet(pool, { ...safe, min: 3 })!
    const inGame1 = set.filter((l) => l.gameId === 1).map((l) => l.id).sort()
    expect(inGame1).toEqual(['tot', 'win']) // the total beside the winner is fine
    expect(inGame1).not.toEqual(['mar', 'win']) // never winner with handicap
    expect(inGame1.some((id) => id === 'jok') && inGame1.length === 2).toBe(false) // never a line with its player
  })

  it('Highest Confidence takes only legs worth their price, and stays empty rather than fall back', () => {
    expect(worthIt({ chance: 0.69, odd: 1.45 })).toBe(true) // 1.0005
    expect(worthIt({ chance: 0.6, odd: 1.45 })).toBe(false) // Claxton 6+ reb, Nov 28: 0.87
    expect(COUPONS.filter((c) => c.trusted).map((c) => c.kind)).toEqual(['safe'])
    // Nov 28's shape: likely legs, every one under its price (winner bets too)
    const under = SIX().map((g, i) => ({
      ...g,
      markets: g.markets.map((m) => ({ ...m, ours: 0.55 })),
      players: i < 3 ? [scorer(`P${i}`, g.home, [[10, 1.62, 0.6], [12, 1.9, 0.45]])] : g.players,
    }))
    const slots = couponsOf(linesOf(night(under), NOW))
    const safe = slots.find((s) => s.spec.kind === 'safe')!
    expect([safe.coupon, safe.alts, safe.why]).toEqual([null, [], 'untrusted'])
    const players = slots.find((s) => s.spec.kind === 'players')!
    expect(players.coupon).not.toBeNull() // the other Kupons keep the whole pool
    expect(players.same).toBeNull() // never read as a copy of an empty Highest Confidence
    // the usual night: every Highest Confidence leg pays at least what our chance says
    const [usual] = couponsOf(linesOf(night(SEVEN()), NOW))
    expect(usual.coupon!.legs.every(worthIt)).toBe(true)
  })

  it('shows up to three Highest Confidence Kupons, likeliest first, never a near copy', () => {
    const leg = (id: number, odd: number, chance: number) => ({ id: String(id), gameId: id, odd, chance }) as never
    const safe = COUPONS.find((c) => c.kind === 'safe')!
    const pool = [
      leg(1, 1.6, 0.66),
      leg(2, 1.6, 0.65),
      leg(3, 1.7, 0.62),
      leg(4, 1.7, 0.61),
      leg(5, 1.8, 0.58),
      leg(6, 1.8, 0.57),
      leg(7, 1.9, 0.55),
    ]
    const sets = bestSets(pool, safe, TRUSTED_SETS)
    expect(sets).toHaveLength(3)
    const chance = (x: { chance: number }[]) => x.reduce((a, l) => a * l.chance, 1)
    expect(chance(sets[0])).toBeGreaterThanOrEqual(chance(sets[1]))
    expect(chance(sets[1])).toBeGreaterThanOrEqual(chance(sets[2]))
    const ids = sets.map((x) => new Set(x.map((l: { id: string }) => l.id)))
    for (let a = 0; a < 3; a++)
      for (let b = a + 1; b < 3; b++) {
        const shared = [...ids[a]].filter((id) => ids[b].has(id)).length
        expect(Math.min(ids[a].size, ids[b].size) - shared).toBeGreaterThanOrEqual(2 - Math.abs(ids[a].size - ids[b].size))
      }
    expect(sets[0]).toEqual(bestSet(pool, safe)) // the first is always the one it showed before
    expect(bestSets(pool.slice(0, 3), safe, TRUSTED_SETS)).toHaveLength(1) // three legs make one set only
  })

  it('settles: a lost leg sinks the coupon, a player who sat out counts 1.00', () => {
    const games = SEVEN().map((g) => ({ ...g, status: 'final' as const, away_score: 100, home_score: 110 }))
    games[3].players[0] = scorer('Alperen Sengun', 'HOU', [[18, 1.5, 0.7], [22, 2.0, 0.5]], 20)
    games[0].players[0] = { ...scorer('Joel Embiid', 'PHI', [[20, 1.4, 0.8], [25, 1.9, 0.55], [30, 2.9, 0.3]]), played: false }
    games[1].players[0] = scorer('Nikola Jokic', 'DEN', [[22, 1.42, 0.81], [28, 2.1, 0.5]], 30)
    games[2].players[0] = scorer('Jalen Brunson', 'NYK', [[22, 1.47, 0.76], [27, 2.2, 0.45]], 19)
    const pool = candidates(linesOf(night(games), NOW))
    const of = (id: string) => pool.find((c) => c.id.endsWith(id))!.result
    expect([of('Joel Embiid-pts-20'), of('Nikola Jokic-pts-22'), of('Jalen Brunson-pts-22')]).toEqual(['void', 'won', 'lost'])
    const [safe] = couponsOf(linesOf(night(games), NOW))
    expect(safe.coupon!.result).toBe('lost')
    expect(safe.coupon!.broke.map(legWords)).toEqual(['Jalen Brunson 22+ points'])
    // a sat-out leg pays at 1.00 while the listed odds and our chance stay as built
    const legs = pool.filter((c) => /Embiid-pts-20|Jokic-pts-22/.test(c.id))
    const c = couponOf(COUPONS[1], legs)
    expect([fmtOdds(c.listed), fmtOdds(c.odds), c.result, c.voided.length]).toEqual(['1.99', '1.42', 'won', 1])
    expect(c.chance).toBeCloseTo(0.8 * 0.81, 9)
  })
})

describe('why a lost leg lost', () => {
  const why = { cause: 'pace' as const, piece: 'pace', points: -14, text: 'Game ran 7 possessions slower than we called (91 vs 98)' }
  const leg = (kind: Leg['kind'], result: Leg['result'], ours: number, actual: number) =>
    ({ kind, result, line: { why, ours, actual } }) as unknown as Leg

  it('gives the reason on a lost game leg', () => {
    expect(legWhy(leg('game', 'lost', 227.5, 205))).toBe(why.text)
    expect(legWhy(leg('game', 'won', 227.5, 240))).toBeNull()
    expect(legWhy({ ...leg('game', 'lost', 227.5, 205), line: { why: null } } as unknown as Leg)).toBeNull()
  })

  it('on a player leg, only when he came in under our number', () => {
    expect(legWhy(leg('player', 'lost', 24, 17))).toBe(why.text)
    // a lost rung while he beat our number: the reason explains a different miss, so say nothing
    expect(legWhy(leg('player', 'lost', 24, 26))).toBeNull()
  })

  it('Why not: one rung per player, 2.50+, 20%+ and 5 points over what the odds need, best value first', () => {
    const rung = (n: number, odd: number, ours: number) => ({ n, odd, ours, book: 1 / odd, value: ours * odd - 1, hit: null })
    const player = (name: string, game: number, rungs: ReturnType<typeof rung>[]) =>
      ({
        kind: 'player',
        stat: 'AST',
        name,
        playerId: game * 10,
        game: { game_id: game, status: 'scheduled', tip: '2026-11-23T01:30:00Z' },
        rungs,
        played: null,
        actual: null,
      }) as unknown as Line
    const lines = [
      // Pritchard: 9+ is the best value but under 20%, so 8+ (24% vs 17% needed) is his one pick
      player('Payton Pritchard', 1, [rung(6, 2.3, 0.5), rung(7, 3.56, 0.36), rung(8, 5.99, 0.24), rung(9, 10.85, 0.14)]),
      player('Long Shot', 2, [rung(3, 30, 0.05)]), // a 1-in-20 never counts
      player('Short Price', 3, [rung(2, 2.0, 0.6)]), // under 2.50
      player('Thin Edge', 4, [rung(4, 3.0, 0.36)]), // 36% vs 33% needed: not clear enough
    ]
    const picks = whyNot(lines)
    expect(picks.map((l) => [l.line.name, l.bet, l.odd])).toEqual([['Payton Pritchard', '8+', 5.99]])
  })

  it('leaves out a player whose line sits far over the book\'s own (Ingram back from his Achilles)', () => {
    const rung = (n: number, odd: number, ours: number) => ({ n, odd, ours, book: 1 / odd, value: ours * odd - 1, hit: null })
    const line = (name: string, id: number, game: number, stat: string, ours: number, book: number, rungs: ReturnType<typeof rung>[]) =>
      ({
        kind: 'player',
        stat,
        name,
        playerId: id,
        ours,
        book,
        game: { game_id: game, status: 'scheduled', tip: '2026-11-24T01:30:00Z' },
        rungs,
        played: null,
        actual: null,
      }) as unknown as Line
    const lines = [
      // the night of 2026-11-23: ours 21 pts and 4.5 ast at full minutes, the book 13.7 and 2.5
      line('Brandon Ingram', 1, 1, 'PTS', 21, 13.7, [rung(17, 2.09, 0.73), rung(25, 5.9, 0.31)]),
      line('Brandon Ingram', 1, 1, 'AST', 4.5, 2.5, [rung(4, 2.38, 0.65), rung(6, 6.86, 0.32)]),
      // 20% over the book (the widest on the saved nights after Ingram) stays in
      line('Tyrese Proctor', 2, 2, 'PTS', 11.9, 9.9, [rung(13, 2.6, 0.45)]),
      // far over in ratio but under 2 apart (small counts): stays in
      line('Donovan Clingan', 3, 3, 'BLK', 2.2, 1.2, [rung(3, 3.0, 0.4)]),
    ]
    expect([...bookFar(lines)]).toEqual(['id:1'])
    expect(candidates(lines).map((c) => c.line.name)).toEqual(['Tyrese Proctor', 'Donovan Clingan'])
    expect(whyNot(lines).map((l) => l.line.name)).toEqual(['Donovan Clingan', 'Tyrese Proctor'])
  })
})
