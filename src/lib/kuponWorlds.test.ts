import { describe, expect, it } from 'vitest'
import type { Leg } from './coupons'
import { buildChartOf } from './kuponWhy'
import { happenedOf, legIn, worldOf } from './kuponWorlds'

const stewart = {
  player_id: 7,
  name: 'Isaiah Stewart',
  sits: 0.44,
  if_plays: 11.2,
  if_sits: 12.8,
  minutes: 2.5,
  played: null,
}

const build = {
  line: 11.9,
  usual: 10.9,
  usual_minutes: 29.5,
  minutes: 30.6,
  reasons: [
    { kind: 'teammate_doubt', text: 'Stewart may sit', minutes: 1.1, change: 0.7 },
    { kind: 'opponent', text: 'Against MIL', minutes: 0, change: 0.3 },
  ],
  trees: -0.1,
  rest: 0.1,
  recent: [13, 9, 12],
  recent_minutes: [31, 28, 30],
  worlds: [stewart],
}

const leg = (b: Record<string, unknown> | null, worlds: [number, number][] | undefined = [[0.64, 0.8]]): Leg =>
  ({
    id: 'duren-reb-10',
    kind: 'player',
    stat: 'REB',
    at: 10,
    bet: '10+',
    chance: 0.72,
    odd: 1.5,
    line: {
      stat: 'REB',
      name: 'Jalen Duren',
      ours: 11.9,
      book: 10.5,
      rungs: [{ n: 10, odd: 1.5, book: 0.62, ours: 0.72, value: 0.08, hit: null, worlds }],
      game: { away: 'MIL', home: 'DET' },
      build: b,
    },
  }) as unknown as Leg

const sum = (l: Leg) => {
  const b = l.line.build!
  return b.usual! + b.reasons.reduce((s, r) => s + r.change, 0) + b.trees + b.rest
}

describe('worldOf', () => {
  it('is the teammate who may sit, for a player bet with two worlds', () => {
    expect(worldOf(leg(build))?.name).toBe('Isaiah Stewart')
    expect(worldOf(leg({ ...build, worlds: [] }))).toBeNull()
    expect(worldOf(leg({ ...build, worlds: undefined }))).toBeNull() // an older server
    expect(worldOf(leg(null))).toBeNull()
    expect(worldOf({ ...leg(build), kind: 'game' })).toBeNull()
  })

  it('knows which world happened once the game is over', () => {
    expect(happenedOf(stewart)).toBeNull()
    expect(happenedOf({ ...stewart, played: true })).toBe('plays')
    expect(happenedOf({ ...stewart, played: false })).toBe('sits')
    expect(happenedOf(null)).toBeNull()
  })
})

describe('legIn', () => {
  it('leaves our call as it is', () => {
    const l = leg(build)
    expect(legIn(l, 'ours')).toBe(l)
    expect(legIn(leg(null), 'sits').line.ours).toBe(11.9) // one world: nothing to turn
  })

  it('where he sits: our number and chance there, and "may sit" becomes "out" at its full size', () => {
    const l = legIn(leg(build), 'sits')
    expect(l.line.ours).toBe(12.8)
    expect(l.chance).toBe(0.8) // the API's chance at the rung in that world
    const b = l.line.build!
    expect(b.line).toBe(12.8)
    expect(b.minutes).toBe(32) // 30.6 + 56% of his 2.5
    expect(b.reasons[0]).toEqual({ kind: 'teammates_out', text: 'Stewart out', minutes: 2.5, change: 1.6 })
    expect(b.reasons).toHaveLength(2)
    expect(sum(l)).toBeCloseTo(12.8, 5) // the pieces still add up
    expect(buildChartOf(b)!.end).toBe(12.8)
  })

  it('where he plays: the block leaves', () => {
    const l = legIn(leg(build), 'plays')
    expect(l.line.ours).toBe(11.2)
    expect(l.chance).toBe(0.64)
    const b = l.line.build!
    expect(b.reasons.map((r) => r.kind)).toEqual(['opponent'])
    expect(b.minutes).toBe(29.5)
    expect(sum(l)).toBeCloseTo(11.2, 5)
  })

  it('keeps what another teammate who may sit adds, under his name', () => {
    const harris = {
      ...stewart,
      player_id: 8,
      name: 'Tobias Harris',
      sits: 0.4,
      if_plays: 11.5,
      if_sits: 12.5,
      minutes: 1.5,
    }
    const two = {
      ...build,
      line: 12.3, // 10.9 + 0.7 + 0.4 + 0.3 - 0.1 + 0.1
      reasons: [
        { kind: 'teammate_doubt', text: 'Stewart and Harris may sit', minutes: 1.7, change: 1.1 },
        build.reasons[1],
      ],
      worlds: [{ ...stewart, if_plays: 11.6, if_sits: 13.2 }, harris],
    }
    const sits = legIn(leg(two), 'sits').line.build!
    expect(sits.reasons.slice(0, 2)).toEqual([
      { kind: 'teammates_out', text: 'Stewart out', minutes: 2.5, change: 1.6 },
      { kind: 'teammate_doubt', text: 'Harris may sit', minutes: 0.6, change: 0.4 },
    ])
    const plays = legIn(leg(two), 'plays')
    expect(plays.line.build!.reasons[0]).toEqual({
      kind: 'teammate_doubt',
      text: 'Harris may sit',
      minutes: 0.6,
      change: 0.4,
    })
    expect(sum(plays)).toBeCloseTo(11.6, 5)
  })

  it('moves the rest when the block was too small to be listed', () => {
    const quiet = { ...build, reasons: [build.reasons[1]], rest: 0.8 }
    const l = legIn(leg(quiet), 'plays')
    expect(l.line.build!.rest).toBe(0.1)
    expect(sum(l)).toBeCloseTo(11.2, 5)
  })

  it('reads the chance off the curve when the server sent none for the rung', () => {
    const plays = legIn(leg(build, undefined), 'plays').chance
    const sits = legIn(leg(build, undefined), 'sits').chance
    expect(plays).toBeLessThan(0.72)
    expect(sits).toBeGreaterThan(0.72)
  })
})
