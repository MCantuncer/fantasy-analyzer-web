import { describe, expect, it } from 'vitest'
import type { Leg } from './coupons'
import { answerOf, curve, spreadOf, zOf } from './kuponWhy'

const leg = (over: Partial<Leg> = {}, line: Record<string, unknown> = {}): Leg =>
  ({
    id: 'cade-ast-8',
    kind: 'player',
    stat: 'AST',
    at: 8,
    chance: 0.7,
    line: {
      stat: 'AST',
      ours: 9.6,
      book: 8.5,
      build: { recent: [9, 11, 6, 8, 10, 7, 12, 9, 8, 10, 4] }, // newest first, 11 games
      ...line,
    },
    ...over,
  }) as unknown as Leg

describe('zOf', () => {
  it('inverts the normal distribution', () => {
    expect(zOf(0.5)).toBeCloseTo(0, 6)
    expect(zOf(0.975)).toBeCloseTo(1.96, 2)
    expect(zOf(0.025)).toBeCloseTo(-1.96, 2)
    expect(zOf(0.001)).toBeCloseTo(-3.09, 2)
  })
})

describe('spreadOf', () => {
  it('finds the spread whose share past the rung is our chance', () => {
    // 1.6 over the rung at 70%: sd = 1.6 / z(0.7) ≈ 3.05
    expect(spreadOf('AST', 9.6, 8, 0.7)).toBeCloseTo(1.6 / zOf(0.7), 6)
  })

  it("falls back to the stat's spread when the two can't fix one", () => {
    expect(spreadOf('AST', 8, 8, 0.7)).toBe(2.4) // rung on our number
    expect(spreadOf('PTS', 24, 22, 0.5)).toBe(6) // a coin flip
    expect(spreadOf('REB', 7, 9, 0.6)).toBe(2.8) // under the rung, yet over 50%
  })

  it('keeps the spread within reach of the stat', () => {
    expect(spreadOf('STL', 1.05, 1, 0.99)).toBeCloseTo(0.9 * 0.3, 6)
    expect(spreadOf('STL', 3, 1, 0.55)).toBeCloseTo(0.9 * 2.5, 6)
  })
})

describe('answerOf', () => {
  it("draws a player's rung: cushion, last 10 oldest first and hits", () => {
    const a = answerOf(leg())!
    expect(a.rung).toBe(8)
    expect(a.ours).toBe(9.6)
    expect(a.book).toBe(8.5)
    expect(a.cushion).toBe(1.6)
    expect(a.recent).toEqual([10, 8, 9, 12, 7, 10, 8, 6, 11, 9])
    expect(a.hits).toBe(8)
  })

  it('reads a rung over our number as a negative cushion', () => {
    expect(answerOf(leg({ at: 11, chance: 0.31 }))!.cushion).toBe(-1.4)
  })

  it('counts only the games there are', () => {
    const a = answerOf(leg({}, { build: { recent: [9, 5, 8] } }))!
    expect(a.recent).toEqual([8, 5, 9])
    expect(a.hits).toBe(2)
    expect(answerOf(leg({}, { build: null }))!.recent).toEqual([])
  })

  it('has no answer for a game bet or a line without our number', () => {
    expect(answerOf(leg({ kind: 'game' }))).toBeNull()
    expect(answerOf(leg({}, { ours: null }))).toBeNull()
  })
})

describe('curve', () => {
  it('peaks at our number and spans both it and the rung', () => {
    const a = answerOf(leg())!
    const c = curve(a, 440, 30, 104)
    expect(c.lo).toBeLessThan(a.rung)
    expect(c.hi).toBeGreaterThan(a.ours)
    expect(c.x(c.lo)).toBe(0)
    expect(c.x(c.hi)).toBeCloseTo(440, 6)
    expect(c.y(a.ours)).toBeCloseTo(30, 6)
    expect(c.pts).toHaveLength(81)
  })
})
