import { describe, expect, it } from 'vitest'
import { game, line } from '../test/fixtures'
import { best, dayLabel, groupGames, leader, nightName, nightTotals, ratio, statLine, usToday, winner } from './scores'

describe('scores helpers', () => {
  it("dates tonight in New York time, so a late game still counts as the evening's", () => {
    expect(usToday(new Date('2026-11-10T03:30:00Z'))).toBe('2026-11-09')
    expect(usToday(new Date('2026-11-10T18:00:00Z'))).toBe('2026-11-10')
  })

  it('adds up only my players, with shooting from makes and attempts', () => {
    const games = [
      game({
        lines: [
          line({ player_id: 1, owner_team_id: 3, pts: 20, fgm: 9, fga: 15 }),
          line({ player_id: 2, owner_team_id: 5, pts: 29 }),
        ],
      }),
      game({ id: 2, lines: [line({ player_id: 3, owner_team_id: 3, pts: 36, fgm: 15, fga: 26 })] }),
    ]
    const t = nightTotals(games, 3)
    expect(t.played).toBe(2)
    expect(t.pts).toBe(56)
    expect(ratio(t.fgm, t.fga)).toBe('.585')
    expect(ratio(0, 0)).toBe('—')
  })

  it('names the standout and writes a short line', () => {
    const giannis = line({ name: 'Giannis Antetokounmpo', pts: 36, reb: 12, ast: 5, stl: 2 })
    expect(best([line({}), giannis])).toBe(giannis)
    expect(statLine(giannis)).toBe('36 pts, 12 reb, 5 ast')
  })

  it('shows who leads while a game is on, but not before tip-off or when level', () => {
    expect(leader(game({ status: 'live' }))).toBe('away')
    expect(leader(game({ status: 'scheduled' }))).toBeNull()
  })

  it('shows the winner only once a game is final', () => {
    expect(winner(game({}))).toBe('away')
    expect(winner(game({ status: 'live' }))).toBeNull()
  })

  it('labels a game day by its US date, whatever the viewer time zone', () => {
    expect(dayLabel('2026-10-23')).toMatch(/^[A-Z][a-z]{2} 23$/)
    expect(dayLabel(null)).toBe('')
  })

  it('splits the night into Live, Up next and Final, keeping the order inside each group', () => {
    const g = (id: number, status: 'scheduled' | 'live' | 'final', clock = '') => game({ id, status, clock })
    const night = [g(1, 'final'), g(2, 'scheduled'), g(3, 'live', 'Half'), g(4, 'live', ''), g(5, 'scheduled'), g(6, 'live', 'Q2 3:41')]
    const groups = groupGames(night)
    expect(groups.map((x) => [x.group, x.games.map((y) => y.id)])).toEqual([
      ['live', [3, 4, 6]],
      ['next', [2, 5]],
      ['final', [1]],
    ])
    // Only the groups that have games: a night of finals is one group.
    expect(groupGames([g(1, 'final'), g(2, 'final')]).map((x) => x.group)).toEqual(['final'])
    expect(groupGames([])).toEqual([])
  })
})

describe('nightName', () => {
  it('names a day of games from today', () => {
    expect(nightName('2026-11-28', '2026-11-28')).toBe('Tonight')
    expect(nightName('2026-11-27', '2026-11-28')).toBe('Last night')
    expect(nightName('2026-11-29', '2026-11-28')).toBe('Tomorrow')
    expect(nightName('2026-11-25', '2026-11-28')).toBe('Wednesday')
    expect(nightName('2026-12-01', '2026-11-30')).toBe('Tomorrow')
    expect(nightName(null)).toBe('')
  })
})
