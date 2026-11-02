import { describe, expect, it } from 'vitest'
import type { CrazyMoonshot, CrazyWatch } from '../api/client'
import {
  MAX_NIGHTS,
  alsoOf,
  chanceText,
  dotRadius,
  gridLayout,
  minutesRate,
  moonKey,
  moonWindow,
  nearestDot,
  popPlace,
  rangeText,
  shortDate,
  signedInt,
  tallies,
  topMoons,
  landedIn,
  triedIn,
  topWatch,
  watchRecord,
  watchRings,
  watchScale,
} from './crazyMoonshots'

function moon(over: Partial<CrazyMoonshot> = {}): CrazyMoonshot {
  return {
    day: 34,
    game_id: 401,
    player: 4871145,
    name: 'Josh Giddey',
    team: 'CHI',
    opponent: 'DEN',
    home: true,
    stat: 'ast',
    line: 8.8,
    got: 22,
    chance: 0.00004,
    minutes_line: 29.7,
    minutes: 41,
    called: false,
    watched: false,
    ...over,
  }
}

// Nov 2026: the 23rd is a Monday
const iso = (d: number) => `2026-11-${String(d).padStart(2, '0')}`

describe('chanceText', () => {
  it('writes under a thousandth as <0.1%', () => {
    expect(chanceText(0)).toBe('<0.1%')
    expect(chanceText(0.00099)).toBe('<0.1%')
  })
  it('keeps two decimals under 1% and one above', () => {
    expect(chanceText(0.0013)).toBe('0.13%')
    expect(chanceText(0.005)).toBe('0.5%')
    expect(chanceText(0.024)).toBe('2.4%')
    expect(chanceText(0.03)).toBe('3.0%')
  })
})

describe('dotRadius', () => {
  it('grows as the chance falls, on a log scale from 3% to 0.03%', () => {
    expect(dotRadius(0.03, 8)).toBeCloseTo(1.6)
    expect(dotRadius(0.0003, 8)).toBeCloseTo(8)
    expect(dotRadius(0, 8)).toBeCloseTo(8)
    const r1 = dotRadius(0.01, 8)
    const r01 = dotRadius(0.001, 8)
    expect(r1).toBeGreaterThan(1.6)
    expect(r01).toBeGreaterThan(r1)
    expect(r01).toBeLessThan(8)
  })
  it('never goes under its floor on a narrow grid', () => {
    expect(dotRadius(0.03, 3)).toBeCloseTo(1.3)
  })
})

describe('moonWindow', () => {
  it('keeps the latest nights and only their moonshots', () => {
    const days = Array.from({ length: MAX_NIGHTS + 3 }, (_, i) => i + 1)
    const dates = days.map((d) => `2026-10-${String(d).padStart(2, '0')}`)
    const w = moonWindow({ days, dates, moonshots: [moon({ day: 1 }), moon({ day: 4 }), moon({ day: 45 })] })
    expect(w.days).toHaveLength(MAX_NIGHTS)
    expect(w.days[0]).toBe(4)
    expect(w.dates[0]).toBe(dates[3])
    expect(w.rows.map((m) => m.day)).toEqual([4, 45])
  })
  it('reads without dates', () => {
    expect(moonWindow({ days: [1, 2], moonshots: [] }).dates).toEqual([])
  })
})

describe('tallies', () => {
  it('counts moonshots and his catches by stat and in all', () => {
    const t = tallies([
      moon({ stat: 'pts', called: true }),
      moon({ stat: 'pts' }),
      moon({ stat: 'reb', called: true }),
      moon({ stat: 'three_pm' }),
    ])
    expect(t.all).toEqual({ count: 4, called: 2 })
    expect(t.by.pts).toEqual({ count: 2, called: 1 })
    expect(t.by.reb).toEqual({ count: 1, called: 1 })
    expect(t.by.three_pm).toEqual({ count: 1, called: 0 })
    expect(t.by.blk).toEqual({ count: 0, called: 0 })
  })
})

describe('topMoons', () => {
  const rows = [
    moon({ day: 30, player: 1, chance: 0.0001, stat: 'pts', line: 17, got: 51 }),
    moon({ day: 33, player: 2, chance: 0.0001, stat: 'pts', line: 15.7, got: 50 }),
    moon({ day: 20, player: 3, chance: 0.00001, stat: 'blk', line: 0.4, got: 5 }),
    moon({ day: 34, player: 4, chance: 0.02, stat: 'ast' }),
    moon({ day: 34, player: 5, chance: 0.0005, stat: 'ast' }),
    moon({ day: 10, player: 6, chance: 0.0002, stat: 'reb' }),
    moon({ day: 12, player: 7, chance: 0.0003, stat: 'stl' }),
    moon({ day: 14, player: 8, chance: 0.0004, stat: 'three_pm' }),
  ]
  it('takes the least likely six and shows them newest night first', () => {
    const top = topMoons(rows)
    expect(top.map((m) => m.player)).toEqual([2, 1, 3, 8, 7, 6])
  })
  it('breaks a tie on chance toward the bigger jump over the line', () => {
    const top = topMoons(rows, null, 2)
    expect(top.map((m) => m.player)).toEqual([2, 3])
  })
  it("takes a stat's own least likely when one is picked", () => {
    expect(topMoons(rows, 'ast').map((m) => m.player)).toEqual([5, 4])
    expect(topMoons(rows, 'blk').map((m) => m.player)).toEqual([3])
  })
  it('leaves the rows as they came', () => {
    const before = rows.map((m) => m.player)
    topMoons(rows)
    expect(rows.map((m) => m.player)).toEqual(before)
  })
})

describe('popPlace', () => {
  const card = { w: 300, h: 200 }
  it('sits right of the dot when there is room, centred on it', () => {
    const p = popPlace({ x: 400, y: 500, r: 4 }, card, { w: 1280, h: 900 })
    expect(p).toEqual({ side: 'right', left: 416, top: 400, tip: 100 })
  })
  it('flips left near the right edge', () => {
    const p = popPlace({ x: 1150, y: 500, r: 4 }, card, { w: 1280, h: 900 })
    expect(p.side).toBe('left')
    expect(p.left).toBe(1150 - 16 - 300)
  })
  it('stays on screen beside a dot near the bottom, the tip still on the dot', () => {
    const p = popPlace({ x: 400, y: 860, r: 4 }, card, { w: 1280, h: 900 })
    expect(p.top).toBe(900 - 200 - 12)
    expect(p.tip).toBe(860 - p.top)
  })
  it('goes above the dot on a phone, kept inside the screen', () => {
    const p = popPlace({ x: 40, y: 500, r: 4 }, card, { w: 390, h: 844 })
    expect(p).toEqual({ side: 'above', left: 12, top: 500 - 16 - 200, tip: 28 })
  })
  it('goes below when the dot is too near the top', () => {
    const p = popPlace({ x: 200, y: 150, r: 4 }, card, { w: 390, h: 844 })
    expect(p.side).toBe('below')
    expect(p.top).toBe(166)
  })
})

describe('alsoOf', () => {
  it("finds the same player's least likely other moonshot that night", () => {
    const m = moon()
    const reb = moon({ stat: 'reb', chance: 0.002 })
    const pts = moon({ stat: 'pts', chance: 0.01 })
    expect(alsoOf(m, [m, pts, reb, moon({ stat: 'reb', day: 33 }), moon({ stat: 'reb', player: 2 })])).toBe(reb)
    expect(alsoOf(m, [m])).toBeNull()
  })
})

describe('minutesRate', () => {
  it('splits the jump into minutes and rate per minute that multiply back to it', () => {
    const m = moon({ line: 8.8, got: 22, minutes_line: 29.7, minutes: 41 })
    const s = minutesRate(m)
    expect(s.minutesFactor).toBeCloseTo(41 / 29.7)
    expect(s.rateFactor).toBeCloseTo(22 / 41 / (8.8 / 29.7))
    expect(s.minutesFactor * s.rateFactor).toBeCloseTo(22 / 8.8)
    expect(s.rateFactor.toFixed(1)).toBe('1.8')
    expect([s.from, s.to, s.delta]).toEqual([30, 41, 11])
    const L = Math.log10(14)
    expect(s.mn).toBeCloseTo(Math.log10(41 / 29.7) / L)
    expect(s.mn + s.rt).toBeCloseTo(Math.log10(22 / 8.8) / L)
  })
  it('leaves it all to the rate when he played fewer minutes than the line', () => {
    const s = minutesRate(moon({ line: 10, got: 30, minutes_line: 36, minutes: 30 }))
    expect(s.mn).toBe(0)
    expect(s.rt).toBeCloseTo(Math.log10(3) / Math.log10(14))
    expect(s.delta).toBe(-6)
    expect(s.rateFactor).toBeCloseTo(3.6)
  })
  it('keeps the bar inside its track on a huge jump', () => {
    const s = minutesRate(moon({ line: 0.3, got: 6, minutes_line: 20, minutes: 40 }))
    expect(s.mn + s.rt).toBeCloseTo(1)
    expect(s.mn).toBeGreaterThan(0)
  })
})

describe('words', () => {
  it('writes signed whole numbers with a real minus', () => {
    expect(signedInt(12)).toBe('+12')
    expect(signedInt(0)).toBe('+0')
    expect(signedInt(-3)).toBe('−3')
  })
  it('writes dates and a range the way the grid does', () => {
    expect(shortDate('2026-11-22')).toBe('Nov 22')
    expect(shortDate('')).toBe('')
    expect(rangeText(['2026-10-25', '2026-10-26', '2026-11-25'])).toBe('Oct 25 – Nov 25')
    expect(rangeText(['2026-11-25'])).toBe('Nov 25')
    expect(rangeText([])).toBe('')
  })
  it('keys a moonshot by night, player and stat', () => {
    expect(moonKey(moon())).toBe('34:4871145:ast')
  })
})

describe('gridLayout', () => {
  const days = [20, 21, 22, 23, 24]
  const dates = days.map(iso)
  it('puts each moonshot in its night column and stat row, with a gap before the blind slab', () => {
    const g = gridLayout(
      [moon({ day: 22, stat: 'pts', player: 1 }), moon({ day: 24, stat: 'ast', player: 2 })],
      days,
      dates,
      { width: 500, rowH: 48 },
    )
    expect(g.cw).toBe(100)
    expect(g.height).toBe(6 * 48 + 6)
    const [pts, ast] = g.dots
    expect([pts.x, pts.y, pts.row, pts.col]).toEqual([250, 24, 0, 2])
    expect([ast.x, ast.y, ast.row, ast.col]).toEqual([450, 2 * 48 + 6 + 24, 2, 4])
  })
  it('spreads a crowded cell down the row, likelier on top', () => {
    const g = gridLayout(
      [
        moon({ day: 20, stat: 'reb', player: 1, chance: 0.0001 }),
        moon({ day: 20, stat: 'reb', player: 2, chance: 0.02 }),
      ],
      days,
      dates,
      { width: 500, rowH: 48 },
    )
    const [a, b] = g.dots
    expect(a.m.player).toBe(2)
    expect(a.y).toBe(48 + 8)
    expect(b.y).toBe(96 - 8)
    expect(b.r).toBeGreaterThan(a.r)
  })
  it('skips moonshots outside the shown nights', () => {
    expect(gridLayout([moon({ day: 2 })], days, dates, { width: 500, rowH: 48 }).dots).toHaveLength(0)
  })
  it('marks Mondays with a week line and a date', () => {
    const g = gridLayout([], days, dates, { width: 500, rowH: 48 })
    expect(g.weeks).toEqual([300])
    expect(g.ticks).toEqual([{ x: 350, text: 'Nov 23' }])
  })
})

describe('nearestDot', () => {
  const days = [20, 21, 22, 23, 24]
  const g = gridLayout(
    [
      moon({ day: 21, stat: 'pts', player: 1 }),
      moon({ day: 23, stat: 'pts', player: 2 }),
      moon({ day: 21, stat: 'blk', player: 3 }),
    ],
    days,
    days.map(iso),
    { width: 100, rowH: 44 },
  )
  it('picks the nearest dot in the tapped row, anywhere in its height', () => {
    expect(nearestDot(g, 32, 2, 44)?.m.player).toBe(1)
    expect(nearestDot(g, 66, 40, 44)?.m.player).toBe(2)
    expect(nearestDot(g, 30, g.rowY(4) + 10, 44)?.m.player).toBe(3)
  })
  it('picks nothing outside the rows or in an empty row', () => {
    expect(nearestDot(g, 30, g.height + 20, 44)).toBeNull()
    expect(nearestDot(g, 30, g.rowY(1) + 20, 44)).toBeNull()
  })
})

function flag(over: Partial<CrazyWatch> = {}): CrazyWatch {
  return {
    day: 40,
    game_id: 501,
    player: 1,
    name: 'Tyler Herro',
    team: 'MIA',
    opponent: 'PHI',
    home: true,
    stat: 'pts',
    bar: 34,
    chance: 0.052,
    ours: 0.027,
    line: 19.5,
    got: null,
    ...over,
  }
}

describe('the moonshot watch', () => {
  const size = { width: 440, rowH: 48 }

  it('makes room for a Tonight column past the last night and keeps dates clear of its label', () => {
    const days = [30, 31, 32, 33]
    const dates = ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26']
    const plain = gridLayout([], days, dates, size)
    const withTonight = gridLayout([], days, dates, size, true)
    expect(plain.tonightX).toBeNull()
    expect(withTonight.cw).toBeLessThan(plain.cw)
    expect(withTonight.tonightX!).toBeGreaterThan(days.length * withTonight.cw)
    expect(withTonight.tonightX!).toBeLessThan(size.width)
    expect(plain.ticks.map((t) => t.text)).toEqual(['Nov 23'])
    const mondayLast = ['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23']
    const phone = { width: 130, rowH: 48 }
    expect(gridLayout([], days, mondayLast, phone).ticks).toHaveLength(1)
    expect(gridLayout([], days, mondayLast, phone, true).ticks).toEqual([]) // "Tonight" is there
  })

  it("rings a stat's likeliest flags side by side in its own row of the Tonight column", () => {
    const grid = gridLayout([], [30, 31], ['2026-11-23', '2026-11-24'], size, true)
    const watch = [
      ...Array.from({ length: 7 }, (_, i) => flag({ player: i + 1, chance: 0.04 + i / 1000 })),
      flag({ player: 9, stat: 'reb', chance: 0.05 }),
    ]
    const rings = watchRings(watch, grid, size.rowH)
    const pts = rings.filter((r) => r.w.stat === 'pts')
    expect(pts).toHaveLength(5)
    expect(pts[0].w.player).toBe(7) // likeliest first
    expect(pts.every((r) => r.y === size.rowH / 2 && r.x > 2 * grid.cw && r.x < size.width)).toBe(true)
    const [reb] = rings.filter((r) => r.w.stat === 'reb')
    expect(reb.x).toBe(grid.tonightX)
    expect(reb.y).toBe(grid.rowY(1) + size.rowH / 2)
    const phone = gridLayout(
      [],
      Array.from({ length: 42 }, (_, i) => i),
      [],
      { width: 250, rowH: 44 },
      true,
    )
    expect(watchRings(watch, phone, 44).filter((r) => r.w.stat === 'pts')).toHaveLength(1)
    expect(watchRings(watch, gridLayout([], [30], ['2026-11-23'], size), size.rowH)).toEqual([])
  })

  it('lists the likeliest flags on a scale that keeps both chances apart', () => {
    const rows = topWatch([flag({ player: 2, chance: 0.04 }), flag({ player: 3, chance: 0.071 }), flag()])
    expect(rows.map((w) => w.player)).toEqual([3, 1, 2])
    expect(watchScale(rows)).toBe(0.08)
    expect(watchScale([flag({ chance: 0.031 })])).toBe(0.06)
  })

  it('says its record in plain numbers', () => {
    const r = watchRecord({ stat: 'pts', nights: 3, picks: 40, hits: 2, said: 0.046, ours: 0.027 })
    expect(r.happened).toBe(0.05)
    expect(r.text).toBe('2 of 40')
    expect(chanceText(r.said)).toBe('4.6%')
  })
})

describe('his calls on the grid', () => {
  it('counts the calls he made on the shown nights and his first such night', () => {
    const night = (day: number, n: number) => ({ day, caught: 0, expected: 0.1, picks: Array(n).fill({}) })
    const record = { by_night: [night(26, 10), night(36, 10), night(37, 9)] }
    expect(triedIn(record as never, [35, 36, 37])).toEqual({ count: 19, from: 36 })
    expect(triedIn(null, [35])).toEqual({ count: 0, from: null })
  })

  it('counts what landed over the same nights it counts what he called', () => {
    // a call that landed before his record starts keeps its ring, and stays out of "landed"
    const rows = [moon({ day: 39, called: true }), moon({ day: 43, called: true }), moon({ day: 44 })]
    expect(landedIn(rows, 43)).toBe(1)
    expect(landedIn(rows, null)).toBe(2)
  })
})
