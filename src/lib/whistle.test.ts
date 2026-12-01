import { describe, expect, it } from 'vitest'
import type { Game } from '../api/client'
import { clockRuns, intoBonus, plateOf, plateSentence } from './whistle'

const side = (fouls: number[], to_give: number, timeouts: number) => ({
  fouls,
  spent: fouls.map(() => to_give === 0),
  to_give,
  timeouts,
})

const game = (clock: string, status: Game['status'] = 'live'): Game =>
  ({
    id: 1,
    start: '2026-12-01T00:00:00Z',
    status,
    clock,
    away: { pro_team_id: 19, abbrev: 'ORL', name: 'Orlando Magic', score: 83 },
    home: { pro_team_id: 8, abbrev: 'DET', name: 'Detroit Pistons', score: 79 },
    lines: [],
    whistle: { away: side([3, 5, 2], 2, 3), home: side([4, 6, 4], 0, 2) },
  }) as Game

describe('the scoreboard plate', () => {
  it('reads the clock', () => {
    expect(clockRuns('Q3 2:40')).toBe(true)
    expect(clockRuns('Q4 48.2')).toBe(true)
    expect(clockRuns('OT 0:48')).toBe(true)
    expect(clockRuns('2OT 3:10')).toBe(true)
    expect(clockRuns('Q2')).toBe(true)
    expect(clockRuns('Half')).toBe(false)
    expect(clockRuns('End Q1')).toBe(false)
    expect(clockRuns(null)).toBe(false)
  })

  it('flags BONUS on the side that shoots, with the fouling side’s count', () => {
    const p = plateOf(game('Q3 2:40'))!
    expect(p.away).toEqual({
      bonus: true,
      fouls: 2,
      oneToGive: false,
      timeouts: 3,
    })
    expect(p.home).toEqual({
      bonus: false,
      fouls: 4,
      oneToGive: false,
      timeouts: 2,
    })
  })

  it('shows timeouts only at a break, and nothing once the game is over', () => {
    const p = plateOf(game('Half'))!
    expect(p.running).toBe(false)
    expect(p.away).toEqual({
      bonus: false,
      fouls: null,
      oneToGive: false,
      timeouts: 3,
    })
    expect(plateOf(game('Q3 2:40', 'final'))).toBeNull()
    expect(plateOf({ ...game('Q3 2:40'), whistle: null })).toBeNull()
  })

  it('marks one foul to give in the last two minutes', () => {
    const g = game('Q4 1:12')
    g.whistle = {
      away: side([2, 4, 3, 3], 1, 2),
      home: side([5, 3, 4, 5], 0, 1),
    }
    const p = plateOf(g)!
    expect(p.away.oneToGive).toBe(true)
    expect(p.away.bonus).toBe(true)
  })

  it('speaks each side, and the turn into the bonus once', () => {
    const g = game('Q3 2:40')
    expect(plateSentence(g, 'away')).toBe(
      'Orlando Magic in the bonus: 2 team fouls this period, 2 to give, 3 timeouts left.',
    )
    expect(plateSentence(g, 'home')).toBe('Detroit Pistons: 4 team fouls this period, none to give, 2 timeouts left.')
    expect(plateSentence(game('Half'), 'home')).toBe('Detroit Pistons: 2 timeouts left.')
    const before = plateOf({
      ...g,
      whistle: { away: side([3, 5, 2], 2, 3), home: side([4, 6, 3], 1, 2) },
    })
    expect(intoBonus(before, plateOf(g))).toEqual(['away'])
    expect(intoBonus(plateOf(g), plateOf(g))).toEqual([])
  })
})
