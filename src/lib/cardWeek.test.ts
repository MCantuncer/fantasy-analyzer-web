import { describe, expect, it } from 'vitest'
import type { PlayerCard } from '../api/client'
import { nextGameAside, weekView, zoneCity, type CardWeek } from './cardWeek'
import weeks from './cardWeek.fixture.json'

// Memphis, the real 2026-27 calendar: Nov 23-29 (4 games) and Nov 30 - Dec 6 (3, a back-to-back Tue-Wed).
const MIDWEEK = weeks.midweek as CardWeek
const MONDAY = weeks.monday as CardWeek
const IST = 'Europe/Istanbul'
const stats = (minutes: number, pts: number) => ({
  minutes, pts, reb: 1, ast: 5, stl: 0, blk: 0, tpm: 3, to: 1, fgm: 5, fga: 7, ftm: 11, fta: 11,
})
const LOG = [
  { game_id: 401909321, season: 2027, day: 0, opponent: 'LAC', home: true, played: true, stats: stats(24, 16) },
  { game_id: 401910036, season: 2027, day: 0, opponent: 'CHA', home: false, played: true, stats: stats(21, 24) },
] as PlayerCard['games']

describe('weekView', () => {
  it('lays the week out Monday to Sunday with his played lines and Now on Friday', () => {
    const v = weekView(MIDWEEK, LOG, 'ACTIVE', new Date('2026-11-27T15:10:00Z'), IST)!
    expect(v.days.map((d) => d.weekday)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
    expect(v.range).toBe('Nov 23 – 29')
    expect(v.total).toBe(4)
    expect(v.ahead).toBe(2)
    expect(v.games.map((g) => g.played)).toEqual([true, true, false, false])
    expect(v.games[0].line?.minutes).toBe(21)
    expect(v.games[2].next).toBe(true)
    expect(v.now?.index).toBe(4)
    expect(v.days[4].today).toBe(true)
  })

  it('shows tip-offs in the viewer clock, with their day only when it differs from the US day', () => {
    const v = weekView(MIDWEEK, LOG, 'ACTIVE', new Date('2026-11-27T15:10:00Z'), IST)!
    const fri = v.games[2]
    expect(fri.time).toBe('04:30')
    expect(fri.localDay).toBe('Sat')
    expect(fri.usWhen).toBe('Fri Nov 27 · 20:30 ET')
    const ny = weekView(MIDWEEK, LOG, 'ACTIVE', new Date('2026-11-27T15:10:00Z'), 'America/New_York')!
    expect(ny.games[2].localDay).toBeNull()
    expect(ny.games[2].time).toBe('20:30')
  })

  it('rings his count only when he plays more games than most teams', () => {
    const four = weekView(MIDWEEK, LOG, 'ACTIVE', new Date('2026-11-27T15:10:00Z'), IST)!
    expect(four.buckets.map((b) => [b.games, b.teams])).toEqual([[1, 0], [2, 3], [3, 18], [4, 9]])
    expect(four.buckets.find((b) => b.his)?.games).toBe(4)
    expect(four.ring).toBe(true)
    const three = weekView(MONDAY, [], 'ACTIVE', new Date('2026-11-30T11:40:00Z'), IST)!
    expect(three.ring).toBe(false)
  })

  it('marks the back-to-back and, for a player listed out, strikes only his next game', () => {
    const v = weekView(MONDAY, [], 'OUT', new Date('2026-11-30T11:40:00Z'), IST)!
    expect(v.games.map((g) => g.backToBack)).toEqual([false, true, false])
    expect(v.games.map((g) => g.miss)).toEqual([true, false, false])
    expect(v.games[1].next).toBe(true)
    expect(v.ahead).toBe(2)
    expect(nextGameAside(v)).toBe('Wed @ DET')
    expect(v.summary).toContain('1 missed or likely missed')
  })

  it('names the next game for the Next game section', () => {
    const v = weekView(MONDAY, [], 'ACTIVE', new Date('2026-11-30T11:40:00Z'), IST)
    expect(nextGameAside(v)).toBe('Tue @ PHI')
    expect(nextGameAside(null)).toBeNull()
  })

  it('a final game he sat out is not played', () => {
    const log = [{ ...LOG[1], played: false }] as PlayerCard['games']
    const v = weekView(MIDWEEK, log, 'OUT', new Date('2026-11-27T15:10:00Z'), IST)!
    expect(v.games[0].satOut).toBe(true)
    expect(v.games[0].played).toBe(false)
  })

  it('has nothing to show without a week', () => {
    expect(weekView(null, [], 'ACTIVE', new Date(), IST)).toBeNull()
  })

  it('names the city of a zone', () => {
    expect(zoneCity('Europe/Istanbul')).toBe('Istanbul')
    expect(zoneCity('America/New_York')).toBe('New York')
  })
})
