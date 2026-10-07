import { describe, expect, it } from 'vitest'
import { game } from '../test/fixtures'
import { GAME_MS, along, gamePanes, halftime, lightDepth, nightScale, wentToOvertime } from './nightClock'

const MIN = 60_000
const TIP = new Date('2026-10-23T23:00:00Z').getTime()
const QUARTERS = { away: [30, 33, 24, 27], home: [26, 27, 34, 23] }

describe('gamePanes', () => {
  it('stands a game that has not started as four hollow panes from its tip', () => {
    const panes = gamePanes(game({ status: 'scheduled' }), TIP - 90 * MIN)
    expect(panes.map((p) => p.kind)).toEqual(['ahead', 'ahead', 'ahead', 'ahead'])
    expect(panes[0].from).toBe(TIP)
    expect(panes[3].to).toBeCloseTo(TIP + GAME_MS)
  })

  it('keeps a late tip ahead of now', () => {
    const now = TIP + 6 * MIN
    expect(gamePanes(game({ status: 'scheduled' }), now)[0].from).toBe(now)
  })

  it('lights a finished game quarter by quarter from its tip', () => {
    const panes = gamePanes(game({ quarters: QUARTERS }), TIP + 600 * MIN)
    expect(panes.map((p) => p.points)).toEqual([
      [30, 26],
      [33, 27],
      [24, 34],
      [27, 23],
    ])
    expect(panes.every((p) => p.kind === 'played')).toBe(true)
    expect(panes[0].from).toBe(TIP)
    expect(panes[3].to).toBe(TIP + GAME_MS)
  })

  it('adds one pane for everything after regulation', () => {
    const g = game({
      away: { pro_team_id: 10, abbrev: 'HOU', name: 'Houston Rockets', score: 125 },
      home: { pro_team_id: 24, abbrev: 'SA', name: 'San Antonio Spurs', score: 121 },
      quarters: QUARTERS,
    })
    const panes = gamePanes(g, TIP + 600 * MIN)
    expect(panes).toHaveLength(5)
    expect(panes[4]).toMatchObject({ overtime: true, points: [11, 11] })
    expect(wentToOvertime(g)).toBe(true)
    expect(wentToOvertime(game({ quarters: QUARTERS }))).toBe(false)
  })

  it('still draws a finished game when the scoreboard gave no quarters', () => {
    const panes = gamePanes(game({}), TIP + 600 * MIN)
    expect(panes).toHaveLength(4)
    expect(panes.every((p) => p.kind === 'played' && p.points == null)).toBe(true)
  })

  it('ends the quarter being played at now, and runs the rest on ahead of it', () => {
    const now = TIP + 80 * MIN
    const g = game({ status: 'live', clock: 'Q3 6:00', quarters: { away: [30, 33, 10], home: [26, 27, 12] } })
    const panes = gamePanes(g, now)
    expect(panes.map((p) => p.kind)).toEqual(['played', 'played', 'played', 'ahead', 'ahead'])
    expect(panes[0].from).toBe(TIP)
    expect(panes[2]).toMatchObject({ to: now, current: true, points: [10, 12] })
    // Two full quarters and half of the third: the third is half as wide as the first.
    expect((panes[2].to - panes[2].from) / (panes[0].to - panes[0].from)).toBeCloseTo(0.5)
    expect(panes[3].from).toBe(now)
    // Six minutes of the third are left, at a normal game's pace.
    expect(panes[3].to - panes[3].from).toBeCloseTo((6 / 48) * GAME_MS)
    expect(panes[4].to - panes[4].from).toBeCloseTo(GAME_MS / 4)
  })

  it('counts a break as a quarter played to its end', () => {
    const now = TIP + 70 * MIN
    const panes = gamePanes(game({ status: 'live', clock: 'Half', quarters: { away: [30, 33], home: [26, 27] } }), now)
    expect(panes.map((p) => p.kind)).toEqual(['played', 'played', 'ahead', 'ahead'])
    expect(panes[1].to).toBe(now)
  })

  it('draws a game from where its clock says it began when that is far from its tip time', () => {
    // Tipped on the hour by the calendar, but four minutes in after forty: it started late.
    const now = TIP + 40 * MIN
    const panes = gamePanes(game({ status: 'live', clock: 'Q1 8:00', quarters: { away: [9], home: [7] } }), now)
    expect(panes[0].from).toBeGreaterThan(TIP + 10 * MIN)
    expect(panes[0].to).toBe(now)
  })

  it('stands a live game with nothing played ahead of now', () => {
    const now = TIP + 3 * MIN
    const panes = gamePanes(game({ status: 'live', clock: 'Q1 12:00' }), now)
    expect(panes.map((p) => p.kind)).toEqual(['ahead', 'ahead', 'ahead', 'ahead'])
    expect(panes[0].from).toBe(now)
  })

  it('puts overtime being played in one pane that ends at now', () => {
    const now = TIP + 150 * MIN
    const g = game({
      status: 'live',
      clock: 'OT 2:00',
      away: { pro_team_id: 10, abbrev: 'HOU', name: 'Houston Rockets', score: 118 },
      home: { pro_team_id: 24, abbrev: 'SA', name: 'San Antonio Spurs', score: 115 },
      quarters: QUARTERS,
    })
    const panes = gamePanes(g, now)
    expect(panes).toHaveLength(6)
    expect(panes[4]).toMatchObject({ overtime: true, current: true, to: now, points: [4, 5] })
    expect(panes[5].kind).toBe('ahead')
  })
})

describe('nightScale', () => {
  const early = game({ id: 1, status: 'scheduled' })
  const late = game({ id: 2, status: 'scheduled', start: '2026-10-24T02:00:00Z' })

  it('runs from a little before the first tip to a little after the last game ends', () => {
    const s = nightScale([late, early], TIP - 600 * MIN)!
    expect(s.from).toBe(TIP - 20 * MIN)
    expect(s.to).toBeCloseTo(TIP + 180 * MIN + GAME_MS + 20 * MIN)
    expect(s.now).toBeNull()
    // Whole hours only, each of them on the axis.
    expect(s.hours.every((h) => h % (60 * MIN) === 0 && h >= s.from && h <= s.to)).toBe(true)
    expect(s.hours[0]).toBe(TIP)
  })

  it('holds now from two hours before the first tip, reaching back for it', () => {
    const now = TIP - 100 * MIN
    const s = nightScale([early, late], now)!
    expect(s.now).toBe(now)
    expect(s.from).toBe(now - 20 * MIN)
    expect(along(s, s.from)).toBe(0)
    expect(along(s, s.to)).toBe(1)
  })

  it('has no now once the night is over', () => {
    expect(nightScale([game({})], TIP + 600 * MIN)!.now).toBeNull()
  })

  it('marks no hours on an axis far wider than a night', () => {
    const s = nightScale([early, game({ id: 3, status: 'scheduled', start: '2099-01-01T00:00:00Z' })], TIP)!
    expect(s.hours).toEqual([])
  })

  it('is nothing without games', () => {
    expect(nightScale([], TIP)).toBeNull()
  })
})

describe('lightDepth', () => {
  it('gives the winner more than half the pane, further with the margin, and never lights a level quarter', () => {
    expect(lightDepth(0)).toBe(0)
    expect(lightDepth(1)).toBeGreaterThan(0.5)
    expect(lightDepth(-2)).toBeGreaterThan(0.5)
    expect(lightDepth(-6)).toBeGreaterThan(lightDepth(1))
    expect(lightDepth(12)).toBe(lightDepth(30))
    expect(lightDepth(30)).toBeLessThan(0.7)
  })
})

describe('halftime', () => {
  it('adds up the first two quarters and stands on the seam after the second', () => {
    const panes = gamePanes(game({ quarters: QUARTERS }), TIP + 600 * MIN)
    expect(halftime(panes)).toEqual({ at: panes[1].to, points: [63, 53] })
  })

  it('shows once the third quarter is on, not before: at the break the score itself is the halftime score', () => {
    const q3 = game({ status: 'live', clock: 'Q3 6:00', quarters: { away: [30, 33, 10], home: [26, 27, 12] } })
    expect(halftime(gamePanes(q3, TIP + 80 * MIN))?.points).toEqual([63, 53])
    const half = game({ status: 'live', clock: 'Half', quarters: { away: [30, 33], home: [26, 27] } })
    expect(halftime(gamePanes(half, TIP + 70 * MIN))).toBeNull()
    const q2 = game({ status: 'live', clock: 'Q2 4:00', quarters: { away: [30, 20], home: [26, 18] } })
    expect(halftime(gamePanes(q2, TIP + 50 * MIN))).toBeNull()
    expect(halftime(gamePanes(game({}), TIP + 600 * MIN))).toBeNull() // no quarters from the scoreboard
  })
})
