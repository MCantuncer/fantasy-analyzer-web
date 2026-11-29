import { describe, expect, it } from 'vitest'
import type { GameLine } from '../api/client'
import { floorKnown, nextSort, sortLines, splitFloor, splitStarters } from './boxSort'

function line(name: string, s: Partial<GameLine> = {}): GameLine {
  return {
    player_id: name.length,
    name,
    pro_team_id: 1,
    position: '',
    minutes: 20,
    pts: 0,
    reb: 0,
    ast: 0,
    stl: 0,
    blk: 0,
    tpm: 0,
    to: 0,
    fgm: 0,
    fga: 0,
    ftm: 0,
    fta: 0,
    starter: false,
    ...s,
  }
}

const names = (ls: GameLine[]) => ls.map((l) => l.name)

describe('nextSort', () => {
  it('goes highest first, then lowest first, then back to the game order', () => {
    const one = nextSort(null, 'reb')
    expect(one).toEqual({ cat: 'reb', dir: 'desc' })
    const two = nextSort(one, 'reb')
    expect(two).toEqual({ cat: 'reb', dir: 'asc' })
    expect(nextSort(two, 'reb')).toBeNull()
  })

  it('starts a new category highest first', () => {
    expect(nextSort({ cat: 'reb', dir: 'asc' }, 'ast')).toEqual({ cat: 'ast', dir: 'desc' })
  })
})

describe('sortLines', () => {
  const lines = [line('A', { reb: 2 }), line('B', { reb: 9 }), line('C', { reb: 2 }), line('D', { reb: 5 })]

  it('keeps the game order with no sort', () => {
    expect(names(sortLines(lines, null))).toEqual(['A', 'B', 'C', 'D'])
  })

  it('sorts both ways and keeps the game order on ties', () => {
    expect(names(sortLines(lines, { cat: 'reb', dir: 'desc' }))).toEqual(['B', 'D', 'A', 'C'])
    expect(names(sortLines(lines, { cat: 'reb', dir: 'asc' }))).toEqual(['A', 'C', 'D', 'B'])
  })

  it('sorts shooting by makes, fewer misses first on a tie', () => {
    const shots = [
      line('one', { fgm: 1, fga: 1 }),
      line('nine', { fgm: 9, fga: 16 }),
      line('nineB', { fgm: 9, fga: 12 }),
    ]
    expect(names(sortLines(shots, { cat: 'fg', dir: 'desc' }))).toEqual(['nineB', 'nine', 'one'])
  })

  it('does not change the list it was given', () => {
    sortLines(lines, { cat: 'reb', dir: 'desc' })
    expect(names(lines)).toEqual(['A', 'B', 'C', 'D'])
  })
})

describe('splitStarters', () => {
  const team = [
    line('Bench Big', { minutes: 30 }),
    line('Starter A', { minutes: 34, starter: true }),
    line('Bench Guard', { minutes: 12 }),
    line('Starter B', { minutes: 24, starter: true }),
    line('Garbage', { minutes: 2 }),
  ]

  it('puts the starters first and the bench after, each by minutes', () => {
    const split = splitStarters(team, null)!
    expect(names(split.starters)).toEqual(['Starter A', 'Starter B'])
    expect(names(split.bench)).toEqual(['Bench Big', 'Bench Guard', 'Garbage'])
  })

  it('drops the split once a category is sorted', () => {
    expect(splitStarters(team, { cat: 'pts', dir: 'desc' })).toBeNull()
  })

  it('drops the split when nobody is marked as a starter', () => {
    expect(splitStarters(team.map((l) => ({ ...l, starter: false })), null)).toBeNull()
  })
})

describe('splitFloor', () => {
  const team = [
    line('Allen', { position: 'C', on_court: true, minutes: 18 }),
    line('Merrill', { position: 'SG', on_court: false, minutes: 22, pts: 12 }),
    line('Mitchell', { position: 'SG', on_court: true, minutes: 20, pts: 16 }),
    line('Harden', { position: 'PG', on_court: true, minutes: 19, pts: 9 }),
    line('Tyson', { position: 'SF', on_court: false, minutes: 0 }),
    line('Mobley', { position: 'PF', on_court: true, minutes: 17, pts: 6 }),
    line('Watson', { position: 'SF', on_court: true, minutes: 12, pts: 4 }),
    line('Bryant', { position: 'C', on_court: false, minutes: 8, pts: 2 }),
  ]

  it('lists the five on the floor as a lineup, PG to C, then the rest by minutes', () => {
    const { floor, bench } = splitFloor(team, null)
    expect(names(floor)).toEqual(['Harden', 'Mitchell', 'Watson', 'Mobley', 'Allen'])
    expect(names(bench)).toEqual(['Merrill', 'Bryant', 'Tyson'])
  })

  it('ranks by the sorted category inside each block', () => {
    const { floor, bench } = splitFloor(team, { cat: 'pts', dir: 'desc' })
    expect(names(floor)).toEqual(['Mitchell', 'Harden', 'Mobley', 'Watson', 'Allen'])
    expect(names(bench)).toEqual(['Merrill', 'Bryant', 'Tyson'])
  })

  it('puts a player with no known position after the others, by minutes', () => {
    const five = team.map((l) => (l.name === 'Harden' ? { ...l, position: '' } : l))
    expect(names(splitFloor(five, null).floor)).toEqual(['Mitchell', 'Watson', 'Mobley', 'Allen', 'Harden'])
  })

  it('shows the flags while the game is live, also when some of the five have no line', () => {
    expect(floorKnown(team, true)).toBe(true)
    expect(floorKnown(team, false)).toBe(false)
    // Two of the five are two-way players with no fantasy line: the three we list still count.
    expect(floorKnown(team.filter((l) => !['Allen', 'Harden'].includes(l.name)), true)).toBe(true)
    expect(floorKnown(team.map((l) => ({ ...l, on_court: null })), true)).toBe(false)
    expect(floorKnown(team.map((l) => ({ ...l, on_court: false })), true)).toBe(false)
  })
})
