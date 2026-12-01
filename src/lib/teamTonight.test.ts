import { describe, expect, it } from 'vitest'
import type { IndexedPlayer, TonightPlayer } from '../api/client'
import { chanceText, doorLight, doorName, penMarks, tonightGroups, untilText } from './teamTonight'

function tp(player_id: number, name: string, extra: Partial<TonightPlayer> = {}): TonightPlayer {
  return {
    player_id,
    name,
    position: 'G',
    injury_status: null,
    minutes: 20,
    points: 10,
    played: 10,
    games: 10,
    missed_in_a_row: 0,
    play: null,
    ...extra,
  }
}

const ix = (player_id: number, owner_team_id: number | null, percent_owned = 50) =>
  ({ player_id, owner_team_id, percent_owned }) as IndexedPlayer

describe('tonightGroups', () => {
  const players = [
    tp(1, 'Starter One', { minutes: 34 }),
    tp(2, 'Doubt Two', {
      minutes: 30,
      play: { tag: 'Questionable', chance: 0.55, basis: 'b', news: null, upgraded: false },
    }),
    tp(3, 'Out Three', { minutes: 28, play: { tag: 'Out', chance: 0, basis: 'b', news: null, upgraded: false } }),
    tp(4, 'Sat Four', { minutes: 18, missed_in_a_row: 2 }),
    tp(5, 'Tagged Five', { minutes: 12, injury_status: 'OUT' }),
    tp(6, 'Deep Six', { minutes: 5 }),
    tp(7, 'Bench Seven', { minutes: 22 }),
  ]
  const index = [ix(1, 3), ix(2, 4), ix(3, 3), ix(4, null, 20), ix(5, null), ix(6, null, 0.4), ix(7, null, 5)]
  const g = tonightGroups(
    {
      five: {
        stage: 'expected',
        date: '',
        starters: [
          { player_id: 2, name: '', position: 'SG' },
          { player_id: 1, name: '', position: 'PG' },
        ],
        inactive: [],
      },
      players,
    },
    index,
    3,
  )

  it('puts the five in position order and sorts the rest', () => {
    expect(g.five.map((r) => r.id)).toEqual([1, 2])
    expect(g.five[0].own).toBe('yours')
    expect(g.five[1]).toMatchObject({ kind: 'doubt', chance: 0.55, own: 'taken' })
    expect(g.out.map((r) => r.id)).toEqual([3, 5])
    expect(g.bench.map((r) => r.id)).toEqual([7, 4])
    expect(g.deep.map((r) => r.id)).toEqual([6])
  })

  it('a healthy player who sat two in a row is not counted as playing', () => {
    expect(g.bench.find((r) => r.id === 4)?.kind).toBe('sat')
  })

  it('ruled out has no chance at all', () => {
    expect(g.out[0].chance).toBeNull()
    expect(doorLight(g.out[0])).toBe(0)
  })

  it('rings your least likely player and underlines a free agent who starts', () => {
    expect(penMarks(g, false, true)).toEqual({ underline: null, ring: null })
    const fa = { ...g, five: [{ ...g.five[0], own: 'free' as const }, g.five[1]] }
    expect(penMarks(fa, false, true).underline).toBe(1)
    expect(penMarks(fa, true, true).underline).toBeNull()
  })
})

describe('door light and words', () => {
  it('lights a player who plays to the floor and never shows 0% or 100%', () => {
    expect(doorLight({ kind: 'plays', chance: null })).toBe(1)
    expect(doorLight({ kind: 'doubt', chance: 0.999 })).toBe(0.99)
    expect(doorLight({ kind: 'sat', chance: null })).toBe(0)
    expect(chanceText(0.999)).toBe('99%')
    expect(chanceText(0.001)).toBe('1%')
  })

  it('names a door by last name, with an initial when two share it', () => {
    expect(doorName('Jaime Jaquez Jr.', ['Jaime Jaquez Jr.', 'Bam Adebayo'])).toBe('Jaquez')
    expect(doorName('Jalen Williams', ['Jalen Williams', 'Jaylin Williams'])).toBe('J. Williams')
  })

  it('counts down only within a day', () => {
    const now = Date.parse('2026-12-01T10:00:00Z')
    expect(untilText('2026-12-02T00:05:00Z', now)).toBe('14h 05m')
    expect(untilText('2026-12-03T00:00:00Z', now)).toBeNull()
  })
})
