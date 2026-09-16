import { describe, expect, it } from 'vitest'
import type { MatchupProjection, PickupIdea, StartsLeft } from '../api/client'
import { addsText, signedWhole, weekPlan } from './weekPlan'

const cat = (stat: string, mine: number, theirs: number, chance?: number) => ({
  stat,
  mine,
  theirs,
  winner: (mine >= theirs ? 'me' : 'them') as 'me' | 'them',
  close: false,
  ...(chance == null ? {} : { chance }),
})
const left = (id: number, name: string, starts: number, ast: number, pts = 10): StartsLeft => ({
  id,
  name,
  starts,
  totals: { AST: ast, PTS: pts },
})
const MINE = [left(1, 'Davion Mitchell', 2, 7.9), left(2, 'Jayson Tatum', 1, 6.1), left(3, 'Cam Spencer', 1, 5.7), left(4, 'Jarrett Allen', 1, 1.8)]
const THEIRS = [left(9, 'Tyrese Maxey', 2, 12.4), left(8, 'Josh Hart', 1, 4)]
const proj = (categories: ReturnType<typeof cat>[], more: Partial<MatchupProjection> = {}) =>
  ({
    opponent_id: 6,
    wins: 5,
    losses: 4,
    categories,
    my_crowded: [],
    their_crowded: [],
    my_left: MINE,
    their_left: THEIRS,
    ...more,
  }) as MatchupProjection
const CATS = [
  cat('FG%', 0.5, 0.49, 0.52),
  cat('TO', 60, 61, 0.51),
  cat('PTS', 595, 579, 0.71),
  cat('AST', 140, 144, 0.38),
  cat('REB', 214, 191, 0.93),
]
const WEEK = {
  mine: [
    { stat: 'AST', value: 106 },
    { stat: 'PTS', value: 468 },
  ],
  theirs: [
    { stat: 'AST', value: 108 },
    { stat: 'PTS', value: 449 },
  ],
}
const pickup = (name: string, ast: number | null, more: Partial<PickupIdea> = {}): PickupIdea =>
  ({
    add: { id: 50, name, pro_team: 'DET', positions: ['C'], injury_status: 'ACTIVE' },
    drop: { id: 51, name: 'Cameron Johnson', pro_team: 'DEN', positions: ['SF'], injury_status: 'ACTIVE' },
    open_spot_by_trade: false,
    availability: 'WAIVERS',
    timing: ast == null ? null : { next_week: false, week_adds: { AST: ast, PTS: 3 } },
    ...more,
  }) as unknown as PickupIdea

describe('weekPlan', () => {
  it('picks the counting category the engine has nearest a coin flip, never a percentage or turnovers', () => {
    const plan = weekPlan(proj(CATS), WEEK)!
    expect(plan.stat).toBe('AST')
    expect(plan.now).toEqual({ mine: 106, theirs: 108 })
    expect(plan.asIs).toBe(-4)
    expect(plan.scale).toBe(144)
  })

  it('without the chance, the smallest margin as a share of the bigger total', () => {
    const plan = weekPlan(proj([cat('PTS', 595, 579), cat('AST', 140, 144), cat('REB', 214, 191)]), WEEK)!
    expect(plan.stat).toBe('PTS')
  })

  it('names the three who add most, sums the rest and both sides', () => {
    const plan = weekPlan(proj(CATS), WEEK)!
    expect(plan.rows.map((r) => r.name)).toEqual(['Davion Mitchell', 'Jayson Tatum', 'Cam Spencer'])
    expect(plan.rows[0]).toMatchObject({ starts: 2, adds: 7.9 })
    expect(plan.more).toEqual({ starts: 1, adds: 1.8 })
    expect(plan.mine.starts).toBe(5)
    expect(plan.mine.adds).toBeCloseTo(21.5)
    expect(plan.theirs).toEqual({ starts: 3, adds: 16.4 })
  })

  it('as is, a deficit that stays a deficit does not flip', () => {
    const plan = weekPlan(proj(CATS), WEEK)!
    expect(plan.add).toBeNull()
    expect(plan.lands).toBe(-4)
    expect(plan.flips).toBe(false)
  })

  it('takes the pickup that adds most to the category this week, and says where that lands', () => {
    const plan = weekPlan(proj(CATS), WEEK, [pickup('Tre Jones', 3.1), pickup('Paul Reed', 6.2), pickup('Late Add', null)])!
    expect(plan.add?.idea.add.name).toBe('Paul Reed')
    expect(plan.add?.adds).toBe(6.2)
    expect(plan.lands).toBeCloseTo(2.2)
    expect(plan.flips).toBe(true)
  })

  it('skips a pickup for next week, one that needs a trade, and one that adds next to nothing', () => {
    const next = pickup('Next Week', 9)
    next.timing!.next_week = true
    const plan = weekPlan(proj(CATS), WEEK, [next, pickup('By Trade', 9, { open_spot_by_trade: true }), pickup('Barely', 0.3)])!
    expect(plan.add).toBeNull()
  })

  it('a landing that rounds to level is not a flip', () => {
    const plan = weekPlan(proj(CATS), WEEK, [pickup('Paul Reed', 4.2)])!
    expect(plan.lands).toBeCloseTo(0.2)
    expect(plan.flips).toBe(false)
  })

  it('has nothing to say without the starts left, a projection or an open category', () => {
    expect(weekPlan(null, WEEK)).toBeNull()
    expect(weekPlan(proj(CATS, { my_left: undefined }), WEEK)).toBeNull()
    expect(weekPlan(proj(CATS, { my_left: [], their_left: [] }), WEEK)).toBeNull()
    expect(weekPlan(proj([cat('FG%', 0.5, 0.49, 0.5)]), WEEK)).toBeNull()
  })
})

describe('the plan in print', () => {
  it('margins are whole and signed, adds keep one decimal', () => {
    expect(signedWhole(2.6)).toBe('+3')
    expect(signedWhole(-2.2)).toBe('−2')
    expect(signedWhole(0.3)).toBe('0')
    expect(addsText(6.15)).toMatch(/^\+6\.[12]$/)
    expect(addsText(-1.1)).toBe('−1.1')
  })
})
