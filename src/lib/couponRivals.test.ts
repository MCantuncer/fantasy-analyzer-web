import { describe, expect, it } from 'vitest'
import { COUPONS, candidates, couponOf, couponsOf, legWords } from './coupons'
import { rivalsOf } from './couponRivals'
import { linesOf } from './iddaaCompare'
import type { BookCompare, CompareGame, ComparePlayer } from './iddaaCompare'

const NOW = new Date('2026-11-22T12:00:00Z')

function scorer(name: string, team: string, rungs: [number, number, number][]): ComparePlayer {
  return {
    name,
    player_id: null,
    team,
    stat: 'pts',
    played: null,
    ladder: [],
    rungs: rungs.map(([n, odd, ours]) => ({ n, odd, book: 0.5, ours, value: null, hit: null })),
    ours: 24,
    book: 22.5,
    actual: null,
    gap: 1.5,
    ours_hit: null,
    book_hit: null,
    closer: null,
  }
}

function game(id: number, away: string, home: string, players: ComparePlayer[]): CompareGame {
  return {
    game_id: id,
    away,
    home,
    tip: '2026-11-23T00:00:00Z',
    checked: '',
    status: 'scheduled',
    away_score: null,
    home_score: null,
    markets: [],
    players,
  }
}

const night = (games: CompareGame[]): BookCompare => ({
  season: 2027,
  day: 35,
  date: '2026-11-22',
  days: [35],
  nights: [{ day: 35, date: '2026-11-22', games: games.length }],
  bands: { pts: 5, reb: 2, ast: 2, stl: 1, blk: 1, three_pm: 1, team_pts: 8, total: 12, margin: 8 },
  look: { checked: null, ok: null, error: null, games: games.length, matched: games.length },
  games,
  tally: [],
})

// Highest Confidence keeps Embiid 20+, Jokic 28+ and Brunson 22+: 1.40 x 2.10 x 1.47 = 4.32 at 39.5%.
const LINES = linesOf(
  night([
    game(1, 'MIA', 'PHI', [
      scorer('Joel Embiid', 'PHI', [
        [20, 1.4, 0.8],
        [25, 1.75, 0.62],
        [30, 2.9, 0.3],
      ]),
    ]),
    game(2, 'LAL', 'DEN', [
      scorer('Nikola Jokic', 'DEN', [
        [22, 1.2, 0.81], // 1.20: too short to use
        [28, 2.1, 0.65],
      ]),
    ]),
    game(3, 'NYK', 'CHA', [
      scorer('Jalen Brunson', 'NYK', [
        [22, 1.47, 0.76],
        [27, 2.2, 0.6],
      ]),
    ]),
    game(7, 'GSW', 'PHX', [
      scorer('Stephen Curry', 'GSW', [[25, 2.0, 0.65]]), // the same chance, 4.12: farther from 4.50
      scorer('Devin Booker', 'PHX', [[27, 2.3, 0.65]]), // the same chance, 4.73: farther too, but nearer than Curry
      scorer('Kevin Durant', 'PHX', [[24, 2.2, 0.6]]), // a lower chance
      scorer('Bradley Beal', 'PHX', [[20, 1.2, 0.9]]), // 1.20: too short to use
      scorer('Ja Morant', 'GSW', [[30, 3.5, 0.6]]), // 7.20 with the other two: out of range
    ]),
  ]),
  NOW,
)

const safe = () => couponsOf(LINES).find((s) => s.spec.kind === 'safe')!.coupon!
const jokic = () => safe().legs.find((l) => l.line.name === 'Nikola Jokic')!

describe('rivals for a Kupon slot', () => {
  it('keeps the Kupon the test expects', () => {
    expect(safe().legs.map(legWords).sort()).toEqual([
      'Jalen Brunson 22+ points',
      'Joel Embiid 20+ points',
      'Nikola Jokic 28+ points',
    ])
  })

  it("ranks rivals the engine's way: chance, then the total nearer the target, then those that can't fit", () => {
    const r = rivalsOf(LINES, safe(), jokic())
    expect(r.total).toBeCloseTo(1.4 * 2.1 * 1.47, 9)
    expect(r.chance).toBeCloseTo(0.8 * 0.65 * 0.76, 9)
    expect(r.rivals.map((x) => [legWords(x.leg), x.why])).toEqual([
      ['Devin Booker 27+ points', 'tie'],
      ['Stephen Curry 25+ points', 'tie'],
      ['Kevin Durant 24+ points', 'worse'],
      ['Joel Embiid 25+ points', 'linked'], // Embiid is already on it
      ['Jalen Brunson 27+ points', 'linked'],
      ['Ja Morant 30+ points', 'range'], // 7.20: over 5.50
    ])
    // Embiid 30+ at 30% is under the pools' floor: never weighed, so no rival
    expect(r.rivals.some((x) => legWords(x.leg) === 'Joel Embiid 30+ points')).toBe(false)
    const [booker, curry, durant] = r.rivals
    // an exact tie on chance: the tie-break is the total nearer 4.50
    expect(booker.chance).toBeCloseTo(r.chance, 12)
    expect(curry.chance).toBeCloseTo(r.chance, 12)
    expect(booker.total).toBeCloseTo(1.4 * 1.47 * 2.3, 9)
    expect(r.miss).toBeLessThan(booker.miss)
    expect(booker.miss).toBeLessThan(curry.miss)
    expect(durant.chance).toBeCloseTo(0.8 * 0.76 * 0.6, 9)
  })

  it('names a pick from a game the Kupon already has all it may from as full', () => {
    const c = safe()
    const booker = rivalsOf(LINES, c, jokic()).rivals.find((x) => x.leg.line.name === 'Devin Booker')!.leg
    const legs = [...c.legs.filter((l) => l.line.name !== 'Nikola Jokic'), booker]
    const embiid = legs.find((l) => l.line.name === 'Joel Embiid')!
    const curryWhy = (perGame: number) =>
      rivalsOf(LINES, couponOf({ ...c.spec, perGame }, legs), embiid).rivals.find(
        (x) => x.leg.line.name === 'Stephen Curry',
      )!.why
    expect(curryWhy(1)).toBe('full') // one pick a game: Booker has GSW @ PHX
    expect(curryWhy(2)).toBe('full') // two picks a game are for match bets: never two players of one game
  })

  it('flags a rival that would have done better than a hand-made Kupon', () => {
    const c = safe()
    const durant = rivalsOf(LINES, c, jokic()).rivals.find((x) => x.leg.line.name === 'Kevin Durant')!.leg
    const worse = couponOf(c.spec, [...c.legs.filter((l) => l.line.name !== 'Nikola Jokic'), durant])
    const r = rivalsOf(LINES, worse, durant)
    expect(r.rivals.find((x) => legWords(x.leg) === 'Nikola Jokic 28+ points')!.why).toBe('better')
  })

  it("weighs Surprise's way across 15: under it, chance x odds^0.8 decides", () => {
    const lines = linesOf(
      night([
        game(11, 'A1', 'A2', [scorer('One', 'A1', [[10, 2.0, 0.6]])]),
        game(12, 'B1', 'B2', [scorer('Two', 'B1', [[10, 2.0, 0.6]])]),
        game(13, 'C1', 'C2', [scorer('Three', 'C1', [[10, 2.0, 0.6]])]),
        game(14, 'D1', 'D2', [scorer('Four', 'D1', [[10, 1.8, 0.5]])]),
        game(15, 'E1', 'E2', [scorer('Five', 'E1', [[10, 2.2, 0.45]])]), // 17.6: over 15
        game(16, 'F1', 'F2', [scorer('Six', 'F1', [[10, 1.75, 0.49]])]), // 14.0: under 15, like the Kupon
      ]),
      NOW,
    )
    const spec = COUPONS.find((c) => c.kind === 'surprise')!
    const pool = candidates(lines)
    const legs = pool.filter((l) => ['One', 'Two', 'Three', 'Four'].includes(l.line.name)) // 14.40 at 10.8%
    const four = legs.find((l) => l.line.name === 'Four')!
    const r = rivalsOf(lines, couponOf(spec, legs), four)
    const why = (name: string) => r.rivals.find((x) => x.leg.line.name === name)!.why
    // Five's Kupon is less likely (9.7%) but over 15: 0.097 x 17.6^0.8 beats 0.108 x 14.4^0.8
    expect(why('Five')).toBe('better')
    expect(why('Six')).toBe('worse') // both under 15: chance decides, 10.6% < 10.8%
    expect(r.rivals[0].leg.line.name).toBe('Five')
  })

  it("sorts tonight's bets into why they never had the slot, adding up to all of them", () => {
    const f = rivalsOf(LINES, safe(), jokic()).field
    // players of one game share a group (only one goes on a slip): Booker beats Curry and Durant (Morant pays more)
    expect(f).toEqual({ all: 12, short: 2, far: 0, none: 0, weak: 1, beaten: 2, searched: 7 })
    const one = couponOf({ ...COUPONS[0], perGame: 1 }, safe().legs)
    const g = rivalsOf(LINES, one, jokic()).field
    expect(g).toEqual({ all: 12, short: 2, far: 0, none: 0, weak: 1, beaten: 2, searched: 7 })
    expect(g.short + g.far + g.none + g.weak + g.beaten + g.searched).toBe(g.all)
  })
})
