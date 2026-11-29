import { describe, expect, it } from 'vitest'
import type { LineupSpot } from '../api/client'
import { game, line } from '../test/fixtures'
import { benchLine, gameWords, hasPlayed, isOut, lineupCounts, lineupGroups, wallParts } from './lineupSheet'
import { buildRows } from './myPlayers'
import { STAT_COLUMNS, statCategory } from './statOrder'

const spot = (player_id: number, slot: string, game_id: number | null, over: Partial<LineupSpot> = {}): LineupSpot => ({
  player_id,
  name: `Player ${player_id}`,
  pro_team_id: 10,
  slot,
  slot_id: 0,
  starting: slot !== 'BE' && slot !== 'IR',
  injury_status: 'ACTIVE',
  game_id,
  eligible: ['UTIL'],
  ...over,
})

// One night: game 1 is over, game 2 is on, game 3 tips later, game 4 tips before it.
const GAMES = [
  game({
    id: 1,
    status: 'final',
    lines: [
      line({ player_id: 1, minutes: 30, pts: 13, reb: 5, ast: 4, tpm: 0, fgm: 2, fga: 8, ftm: 9, fta: 10 }),
      line({ player_id: 9, minutes: 28, pts: 14, reb: 3, ast: 5, tpm: 2, stl: 0, blk: 0 }),
      line({ player_id: 10, minutes: 12, pts: 20, reb: 0, ast: 0, tpm: 0, stl: 0, blk: 0 }),
    ],
  }),
  game({
    id: 2,
    status: 'live',
    clock: 'Q1 11:42',
    away: { pro_team_id: 10, abbrev: 'HOU', name: 'Houston Rockets', score: 0 },
    home: { pro_team_id: 24, abbrev: 'SA', name: 'San Antonio Spurs', score: 0 },
    lines: [line({ player_id: 2, minutes: 1, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, tpm: 0, to: 0, fgm: 0, fga: 0, ftm: 0, fta: 0 })],
  }),
  game({ id: 3, status: 'scheduled', start: '2026-11-30T03:30:00Z' }),
  game({ id: 4, status: 'scheduled', start: '2026-11-30T00:00:00Z' }),
]

const ROWS = buildRows(
  [
    spot(2, 'SF', 2),
    spot(1, 'SG', 1),
    spot(3, 'UTIL', 3),
    spot(4, 'PG', 4),
    spot(5, 'C', 2, { injury_status: 'OUT' }),
    spot(6, 'PF', null),
    spot(7, 'F', 1),
    spot(8, 'BE', null),
    spot(9, 'BE', 1),
    spot(10, 'BE', 1),
    spot(11, 'BE', 3),
    spot(12, 'IR', null, { injury_status: 'OUT' }),
  ],
  GAMES,
)
const ids = (rows: { spot: LineupSpot }[]) => rows.map((r) => r.spot.player_id)
const row = (id: number) => ROWS.find((r) => r.spot.player_id === id)!

describe('lineupGroups', () => {
  const g = lineupGroups(ROWS)

  it('puts finished starters first and whoever is still playing last, next to Now', () => {
    expect(ids(g.played)).toEqual([1, 2])
  })

  it('lists who is still to come by tip-off', () => {
    expect(ids(g.soon)).toEqual([4, 3])
  })

  it('sets apart the starters who give nothing: ruled out, no game, did not play', () => {
    expect(ids(g.rest)).toEqual([5, 6, 7])
    expect(isOut(row(5))).toBe(true)
    expect(hasPlayed(row(7))).toBe(false)
  })

  it('leads the bench with whoever played, best scorer first, then to play, then no game, and keeps IR apart', () => {
    expect(ids(g.benchPlayed)).toEqual([10, 9])
    expect(ids(g.bench)).toEqual([11, 8])
    expect(ids(g.ir)).toEqual([12])
  })

  it('counts the day for the head', () => {
    expect(lineupCounts(g)).toBe('1 live · 1 done · 2 to come')
    expect(lineupCounts(lineupGroups(buildRows([spot(6, 'PF', null)], GAMES)))).toBe('no starters play')
  })
})

describe('wallParts', () => {
  const walls = wallParts(lineupGroups(ROWS).played)
  const col = (c: (typeof STAT_COLUMNS)[number]) => walls[STAT_COLUMNS.indexOf(c)]

  it('cuts each column by who brought the number, in the rows order', () => {
    expect(col('MIN')).toEqual([
      { id: 1, value: 30, live: false },
      { id: 2, value: 1, live: true },
    ])
    expect(col('PTS')).toEqual([{ id: 1, value: 13, live: false }])
  })

  it('cuts shooting by makes and leaves a column nobody added to closed', () => {
    expect(col('FG')).toEqual([{ id: 1, value: 2, live: false }])
    expect(col('FT')).toEqual([{ id: 1, value: 9, live: false }])
    expect(col('3PM')).toEqual([])
  })
})

describe('statCategory', () => {
  it('names the category each column counts toward; minutes count toward none', () => {
    expect(STAT_COLUMNS.map(statCategory)).toEqual([null, 'FG%', 'FT%', '3PM', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PTS'])
  })
})

describe('benchLine', () => {
  it('says a bench line in words, biggest first, without the points', () => {
    expect(benchLine(row(9).line!)).toBe('5 ast · 3 reb · 2 3pm')
  })

  it('says nothing for a line that is points only', () => {
    expect(benchLine(row(10).line!)).toBe('')
  })
})

describe('gameWords', () => {
  const NOW = new Date('2026-11-29T22:00:00Z').getTime()

  it('reads a finished game as its result from his side', () => {
    expect(gameWords(row(1), NOW)).toEqual({ words: 'Final · W 114–110', live: false, out: false })
    expect(gameWords(row(7), NOW).words).toBe('Did not play · W 114–110')
  })

  it('reads a game that is on as its clock and score', () => {
    expect(gameWords(row(2), NOW)).toEqual({ words: 'Q1 11:42 · HOU 0–0', live: true, out: false })
  })

  it('says his team plays without him when he is ruled out', () => {
    expect(gameWords(row(5), NOW)).toEqual({ words: 'HOU playing', live: false, out: true })
  })

  it('counts down inside the last hour before the tip, and gives the time before that', () => {
    const soon = new Date('2026-11-29T23:45:00Z').getTime()
    expect(gameWords(row(4), soon).words).toBe('Tips in 15 min @ SA')
    expect(gameWords(row(4), NOW).words).toMatch(/^\d{1,2}:\d{2} [AP]M @ SA$/)
  })

  it('names the next game when there is none today, and says so when it does not know one', () => {
    expect(gameWords(row(6), NOW).words).toBe('No game')
    const next = buildRows(
      [spot(6, 'PF', null, { next_game: { start: '2026-12-01T12:00:00Z', home: false, opponent: { abbrev: 'CLE' } } as LineupSpot['next_game'] })],
      GAMES,
    )[0]
    expect(gameWords(next, NOW).words).toBe('Tue @ CLE')
  })
})
