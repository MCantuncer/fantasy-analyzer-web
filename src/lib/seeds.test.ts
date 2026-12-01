import { describe, expect, it } from 'vitest'
import {
  dayIndex,
  labelAt,
  needFromHere,
  nextVerdict,
  nightsPlanned,
  nightsSettled,
  pairRoot,
  inUnit,
  pathOf,
  pct,
  rateRoot,
  rootsOf,
  seedsOf,
  signed,
  totals,
  wilson,
  type Seed,
  type SeedNight,
  type SeedsBody,
} from './seeds'

const night = (date: string, n: number, w: number, said: number, extra: Partial<SeedNight> = {}): SeedNight => ({
  date,
  n,
  w,
  said,
  marks: [],
  ...extra,
})

const seed = (over: Partial<Seed>): Seed =>
  ({
    id: 's',
    name: 'S',
    change: '',
    change_long: '',
    bar: '',
    kind: 'rate',
    unit: '%',
    said_label: 'said',
    happened_label: 'happened',
    start: '2026-11-28',
    verdict: '2026-12-08',
    state: 'trial',
    state_date: null,
    nights: [],
    facts: [],
    points: [],
    ...over,
  }) as Seed

describe('days', () => {
  it('counts nights from today and labels them', () => {
    expect(dayIndex('2026-11-28', '2026-12-01')).toBe(-3)
    expect(dayIndex('2026-12-08', '2026-12-01')).toBe(7)
    expect(labelAt(-1, '2026-12-01')).toBe('Nov 30')
  })
})

describe('wilson', () => {
  it('is wide on a few bets and narrows as they come in', () => {
    const [lo2, hi2] = wilson(2, 2)
    const [lo200, hi200] = wilson(200, 200)
    expect(hi2 - lo2).toBeGreaterThan(hi200 - lo200)
    expect(lo2).toBeLessThan(0.6)
    const [lo, hi] = wilson(50, 100)
    expect(lo).toBeLessThan(0.5)
    expect(hi).toBeGreaterThan(0.5)
  })
})

describe('rateRoot', () => {
  it('runs the gap in whole points and only calls it firm when the band clears the bar', () => {
    const few = rateRoot([night('2026-11-30', 2, 1, 0.6)], '2026-12-01')!
    expect(few.tip.gap).toBe(-10)
    expect(few.firm).toBe(false)
    const many = rateRoot([night('2026-11-29', 100, 30, 0.6), night('2026-11-30', 100, 30, 0.6)], '2026-12-01')!
    expect(many.points.map((p) => p.d)).toEqual([-2, -1])
    expect(many.tip.n).toBe(200)
    expect(many.tip.gap).toBe(-30)
    expect(many.firm).toBe(true)
  })

  it('skips empty nights and has no root without bets', () => {
    expect(rateRoot([night('2026-11-30', 0, 0, 0.5)], '2026-12-01')).toBeNull()
  })
})

describe('pairRoot', () => {
  it('weighs the new way against the old on the same nights', () => {
    const r = pairRoot([night('2026-11-22', 3, 3, 0, { a_n: 3, a_w: 2 })], '2026-12-01')!
    expect(r.tip.gap).toBe(100 - 67)
    expect(r.firm).toBe(false)
  })
})

describe('seeds', () => {
  it('fills the lists the server may leave out', () => {
    const body = {
      season: 2027,
      today: '2026-12-01',
      seeds: [{ ...seed({}), nights: [{ date: '2026-11-30', n: 1, w: 1 }], facts: [{ label: 'x', n: 1, said: 0, happened: 1 }] }],
    } as unknown as SeedsBody
    const [s] = seedsOf(body)
    expect(s.nights[0].marks).toEqual([])
    expect(s.facts[0].unit).toBe('%')
  })

  it('splits a groups seed into one root per group', () => {
    const s = seed({
      kind: 'groups',
      verdict: null,
      nights: [night('2026-11-30', 4, 3, 0.6, { group: 'Winners' }), night('2026-11-30', 2, 1, 0.55, { group: 'Totals' })],
    })
    expect(rootsOf(s, '2026-12-01').map((r) => r.label)).toEqual(['Winners', 'Totals'])
    expect(nightsSettled(s)).toBe(1)
    expect(nightsPlanned(s)).toBeNull()
  })

  it('a dropped idea judged on seasons has no root', () => {
    expect(rootsOf(seed({ kind: 'ghost', state: 'dropped' }), '2026-12-01')).toEqual([])
  })

  it('says what a trailing seed needs from here, at its own pace', () => {
    const s = seed({ nights: [night('2026-11-29', 10, 4, 0.6), night('2026-11-30', 10, 4, 0.6)] })
    const root = rateRoot(s.nights, '2026-12-01')!
    // 2 nights of 10 bets, 8 nights left (Dec 1..8): 80 bets to reach 60% of 100
    expect(needFromHere(s, root, '2026-12-01')).toBeCloseTo((60 - 8) / 80, 5)
    const ahead = seed({ nights: [night('2026-11-30', 10, 9, 0.6)] })
    expect(needFromHere(ahead, rateRoot(ahead.nights, '2026-12-01')!, '2026-12-01')).toBeNull()
    // a seed dropped early needs nothing more: its trial is over
    const stopped = { ...s, state: 'dropped' as const, state_date: '2026-11-30' }
    expect(needFromHere(stopped, root, '2026-12-01')).toBeNull()
  })

  it('picks the next verdict among trials only', () => {
    const list = [
      seed({ verdict: '2026-12-13' }),
      seed({ verdict: '2026-12-08' }),
      seed({ state: 'sprouted', verdict: '2026-12-02' }),
    ]
    expect(nextVerdict(list)).toBe('2026-12-08')
  })

  it('adds nights up, units only when sent', () => {
    expect(totals([night('a', 2, 1, 0.5), night('b', 2, 2, 0.7, { units: 1.5 })])).toEqual({
      n: 4,
      w: 3,
      said: 0.6,
      an: 0,
      aw: 0,
      units: 1.5,
    })
  })
})

describe('numbers', () => {
  it('writes small chances with a decimal and signs with a real minus', () => {
    expect(pct(0.088)).toBe('8.8%')
    expect(pct(0.52)).toBe('52%')
    expect(signed(-3)).toBe('−3')
    expect(signed(12)).toBe('+12')
    expect(signed(0)).toBe('0')
  })
})

describe('pathOf', () => {
  const pts = (vals: number[]) => vals.map((value, i) => ({ label: `${15 + i}-${16 + i}`, value, helped: value > 0 }))

  it('runs the average against the line it needed, wide on one season and narrower after', () => {
    const p = pathOf(seed({ kind: 'ghost', state: 'dropped', need: 0, points: pts([-0.3, -0.1, -0.6, -0.1]) }))!
    expect(p.steps.map((s) => s.run)).toEqual([-0.3, -0.2, expect.closeTo(-1 / 3, 5), -0.275])
    expect(p.steps[0].hi - p.steps[0].lo).toBeGreaterThan(p.steps[3].hi - p.steps[3].lo)
    expect(p.firm).toBe(true)
    expect(p.steps.every((s) => !s.helped)).toBe(true)
  })

  it('measures from the line a night had to beat', () => {
    const p = pathOf(seed({ kind: 'ghost', state: 'dropped', need: 0.5, points: [{ label: '2026-11-24', value: 0.1, helped: false, n: 12 }] }))!
    expect(p.steps[0].gap).toBeCloseTo(-0.4, 5)
    expect(p.steps[0].n).toBe(12)
    expect(p.firm).toBe(false)
  })

  it('has no path without points', () => {
    expect(pathOf(seed({}))).toBeNull()
  })

  it('writes a path number in its own unit', () => {
    expect(inUnit(-0.65, 'pts')).toBe('−0.65 pts')
    expect(inUnit(0.234, '%')).toBe('+0.23%')
    expect(inUnit(-0.001, 'ast')).toBe('0.00 ast')
  })
})
