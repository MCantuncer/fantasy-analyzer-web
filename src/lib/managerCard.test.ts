import { describe, expect, it } from 'vitest'
import type { AnalysisReport, FantasyTeamCard, TeamCardWeek, TradeIdea } from '../api/client'
import {
  bestIdea,
  catWeeks,
  lanes,
  nextMeeting,
  ordinal,
  railWeeks,
  rankReach,
  rankWeight,
  streakWords,
  totalText,
  weekTally,
  winShifts,
} from './managerCard'

function week(n: number, state: TeamCardWeek['state'], wins = 0, losses = 0, opponent_id = 2, cats = {}): TeamCardWeek {
  return { week: n, opponent_id, state, wins, losses, ties: 0, cats }
}

const CARD = {
  team_id: 1,
  name: "Jze's Scary Team",
  categories: [
    {
      cat: 'PTS',
      lower_better: false,
      teams: [
        { team_id: 1, value: 3797, rank: 6 },
        { team_id: 3, value: 3672, rank: 8 },
      ],
    },
    {
      cat: 'FG%',
      lower_better: false,
      teams: [
        { team_id: 1, value: 0.466, rank: 7 },
        { team_id: 3, value: 0.497, rank: 1 },
      ],
    },
    {
      cat: 'TO',
      lower_better: true,
      teams: [
        { team_id: 1, value: 402, rank: 1 },
        { team_id: 3, value: 456, rank: 6 },
      ],
    },
  ],
  weeks: [
    week(1, 'final', 5, 4, 3, { PTS: 'win', 'FG%': 'loss' }),
    week(2, 'final', 4, 5, 4, { PTS: 'tie', 'FG%': 'win' }),
    week(3, 'live', 2, 1, 5),
    week(4, 'ahead', 0, 0, 6),
    week(5, 'ahead', 0, 0, 3),
  ],
} as unknown as FantasyTeamCard

describe('lanes', () => {
  it('reads each category from your seat, in the site order', () => {
    const [fg, to, pts] = lanes(CARD, 3)
    expect([fg.cat, to.cat, pts.cat]).toEqual(['FG%', 'TO', 'PTS'])
    // You lead FG%: your light, good for you.
    expect(fg).toMatchObject({ leader: 'b', good: true, theirRank: 7, myRank: 1 })
    expect(fg.reach).toBeGreaterThan(0)
    // They turn it over less: their light, bad for you.
    expect(to).toMatchObject({ leader: 'a', good: false, lowerBetter: true })
    expect(pts).toMatchObject({ leader: 'a', good: false })
    expect(pts.margin).toContain('125')
  })

  it('has only their wall on your own card', () => {
    const own = lanes(CARD, 1)
    expect(own.every((l) => l.leader === 'none' && l.mine === null && l.margin === '')).toBe(true)
  })
})

describe('small words and numbers', () => {
  it('ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map((n) => ordinal(n).join(''))).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
    ])
  })

  it('totals print like the League page', () => {
    expect(totalText('FG%', 0.4661)).toBe('.466')
    expect(totalText('PTS', 3797.4)).toBe('3797')
    expect(totalText('PTS', null)).toBe('–')
  })

  it('top three own a category, bottom three punt it', () => {
    expect([1, 3, 4, 7, 8, 10].map((r) => rankWeight(r, 10))).toEqual(['own', 'own', null, null, 'punt', 'punt'])
  })

  it('your own light reaches by rank, never to nothing', () => {
    expect(rankReach(1, 10)).toBe(1)
    expect(rankReach(10, 10)).toBeGreaterThan(0)
    expect(rankReach(null, 10)).toBe(0)
  })

  it('streak words', () => {
    expect(streakWords(2)).toEqual({ big: 'Won 2', small: 'in a row' })
    expect(streakWords(-1)).toEqual({ big: 'Lost 1', small: 'in a row' })
    expect(streakWords(0)).toBeNull()
  })
})

describe('weeks', () => {
  it('the rail keeps finished weeks, this week and a few ahead', () => {
    expect(railWeeks(CARD.weeks, 1).map((w) => w.week)).toEqual([1, 2, 3, 4])
    expect(railWeeks(CARD.weeks, 3, 2).map((w) => w.week)).toEqual([4, 5])
  })

  it('tallies finished weeks and one category across them', () => {
    expect(weekTally(CARD.weeks)).toEqual({ won: 1, lost: 1, tied: 0 })
    expect(catWeeks(CARD.weeks, 'PTS')).toEqual({ won: 1.5, of: 2 })
    expect(catWeeks(CARD.weeks, 'FG%')).toEqual({ won: 1, of: 2 })
  })

  it('finds the next week they meet you', () => {
    expect(nextMeeting(CARD, 3)?.week).toBe(5)
    expect(nextMeeting(CARD, 1)).toBeNull()
    expect(nextMeeting(CARD, null)).toBeNull()
  })
})

function idea(partner: number, before: number, after: number, detail: [string, number, number][] = []): TradeIdea {
  return {
    partner_team_id: partner,
    playoff_pct_before: before,
    playoff_pct_after: after,
    category_detail: detail.map(([category, my_win_before, my_win_after]) => ({
      category,
      my_win_before,
      my_win_after,
    })),
  } as unknown as TradeIdea
}

describe('trade idea', () => {
  it('picks the trade with this team that lifts your playoff odds most, from every list', () => {
    const report = {
      trades: [idea(1, 0.7, 0.71), idea(2, 0.7, 0.9)],
      edge_trades: [idea(1, 0.7, 0.74)],
      vision_trades: [idea(1, 0.7, 0.72)],
    } as unknown as AnalysisReport
    expect(bestIdea(report, 1)?.playoff_pct_after).toBe(0.74)
    expect(bestIdea(report, 5)).toBeNull()
    expect(bestIdea(null, 1)).toBeNull()
  })

  it('keeps the two biggest gains and costs of a point or more', () => {
    const t = idea(1, 0.7, 0.72, [
      ['3PM', 0.19, 0.32],
      ['STL', 0.35, 0.4],
      ['AST', 0.5, 0.505],
      ['BLK', 0.4, 0.42],
      ['FG%', 0.85, 0.74],
      ['REB', 0.56, 0.52],
      ['TO', 0.5, 0.49],
    ])
    const { gains, costs } = winShifts(t)
    expect(gains.map((g) => g.cat)).toEqual(['3PM', 'STL'])
    expect(costs.map((c) => c.cat)).toEqual(['FG%', 'REB'])
  })
})
