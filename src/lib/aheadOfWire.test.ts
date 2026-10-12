import { describe, expect, it } from 'vitest'
import { catRows, coachRuns, firstOpen, lastName, names, rulerScale, shortCause, shortDate, tally, type Riser } from './aheadOfWire'

const mate = (id: number, name: string, status: 'out' | 'day_to_day' | 'back') => ({ id, name, status, minutes: 25 })

function riser(over: Partial<Riser> = {}): Riser {
  return {
    player: { id: 1, name: 'Ousmane Dieng', pro_team: 'MIL', positions: [], injury_status: 'ACTIVE', percent_owned: 4, value: 0, perceived_value: 0, tier: 'droppable' },
    availability: 'FREEAGENT',
    usual_minutes: 17,
    season_minutes: 21.6,
    last_two: 29.5,
    jump: 12.5,
    games: [],
    mates: [],
    coach_dnps: 0,
    history: { bucket: 'none', line: 23.7, played: 25.3, players: 764 },
    drop: null,
    gain_now: 0,
    gain_held: 0,
    verdict: 'watch',
    cats: [],
    ...over,
  } as Riser
}

describe('categories against the drop', () => {
  const rows = catRows([
    { name: 'PTS', his: 10.8, drop: 13.1, reverse: false },
    { name: 'TO', his: 1.5, drop: 0.9, reverse: true },
    { name: 'FG%', his: 0.44, drop: 0.41, reverse: false },
    { name: 'BLK', his: 0.3, drop: 0.3, reverse: false },
  ])

  it('reads in the site order, percentages as points, turnovers lower-is-better', () => {
    expect(rows.map((r) => r.name)).toEqual(['FG%', 'BLK', 'TO', 'PTS'])
    expect(rows[0]).toMatchObject({ his: '44', drop: '41', delta: '+3', good: 1 })
    expect(rows[2]).toMatchObject({ delta: '+0.6', good: -1 })
    expect(rows[3]).toMatchObject({ delta: '−2.3', good: -1 })
    expect(rows[1]).toMatchObject({ delta: '0', good: 0, size: 0 })
  })

  it('counts wins, losses and evens', () => {
    expect(tally(rows)).toEqual({ won: 1, lost: 2, even: 1 })
  })
})

describe('the riser opened first', () => {
  it('is the first Try, else the biggest jump', () => {
    const a = riser({ player: { ...riser().player, id: 1 } })
    const b = riser({ player: { ...riser().player, id: 2 }, verdict: 'try' })
    expect(firstOpen([a, b])).toBe(2)
    expect(firstOpen([a])).toBe(1)
    expect(firstOpen([])).toBeNull()
  })
})

describe('the cause in a few words', () => {
  it('names who is out first, then coach DNPs, then who is back or day-to-day', () => {
    expect(shortCause(riser({ mates: [mate(2, 'Myles Turner', 'out'), mate(3, 'Tyler Herro', 'back')] }))).toEqual({ kind: 'out', text: 'Turner out' })
    expect(shortCause(riser({ coach_dnps: 5, mates: [mate(3, 'Tyler Herro', 'back')] }))).toEqual({ kind: 'coach', text: 'Off 5 coach DNPs' })
    expect(shortCause(riser({ mates: [mate(4, 'Jaime Jaquez Jr.', 'day_to_day')] }))).toEqual({ kind: 'day_to_day', text: 'Jaquez day-to-day' })
    expect(shortCause(riser())).toEqual({ kind: 'none', text: 'No cause found' })
  })

  it('keeps names short', () => {
    expect(lastName('Jaime Jaquez Jr.')).toBe('Jaquez')
    expect(names([mate(1, 'A B', 'out'), mate(2, 'C D', 'out'), mate(3, 'E F', 'out')])).toBe('B +2')
  })
})

describe('the minutes wall', () => {
  it('brackets runs of coach decisions', () => {
    const g = (sat: 'coach' | null) => ({ date: '2026-11-20', minutes: null, sat })
    expect(coachRuns([g('coach'), g('coach'), g(null), g('coach')])).toEqual([
      [0, 2],
      [3, 1],
    ])
  })

  it('writes short dates and a ruler round both history numbers', () => {
    expect(shortDate('2026-11-28')).toBe('Nov 28')
    expect(rulerScale(16.8, 17.3)).toEqual([10, 25])
  })
})
