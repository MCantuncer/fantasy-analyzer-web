import { describe, expect, it } from 'vitest'
import type { CrazyBoom, CrazyBoomRecord } from '../api/client'
import { ending, hasMoon, nightBars, recordBars, twoBars } from './crazyBars'
import { boomVoice } from './crazyBooms'

// Klay on a 13.3 points line: his big night is 17+, the moon 28+ (api app/booms.py near)
const klay: CrazyBoom = {
  day: 45,
  player: 6475,
  name: 'Klay Thompson',
  team: 'MIA',
  game_id: 401910086,
  opponent: 'WSH',
  home: true,
  tip: '2026-12-04T00:30:00+00:00',
  stat: 'pts',
  line: 13.3,
  bar: 28,
  ours: 0.0242,
  crazy: 0.03,
  beliefs: [{ belief: 'watch', value: 0.03, push: 0.006 }],
  got: 18,
  boom: false,
  near: { bar: 17, ours: 0.293, crazy: 0.313, hit: true },
}
const pick = (over: Partial<CrazyBoom> = {}) => {
  const b = { ...klay, ...over }
  return {
    player: b.player,
    name: b.name,
    team: b.team,
    game_id: b.game_id,
    opponent: b.opponent,
    home: b.home,
    stat: b.stat,
    line: b.line,
    bar: b.bar,
    ours: b.ours,
    crazy: b.crazy,
    got: b.got ?? 0,
    boom: b.boom ?? false,
    near: b.near,
  }
}
const record: CrazyBoomRecord = {
  nights: 1,
  picks: 2,
  caught: 1,
  expected: 0.05,
  edge: null,
  edge_low: null,
  edge_high: null,
  leading: false,
  near: { nights: 1, picks: 2, caught: 2, expected: 0.57, said: 0.61, edge: null, edge_low: null, edge_high: null, leading: false },
  by_night: [
    {
      day: 45,
      caught: 1,
      expected: 0.05,
      near_caught: 2,
      picks: [pick(), pick({ got: 29, boom: true })],
    },
  ],
}

describe('two bars on every call', () => {
  it('leads with the near bar and keeps the moon bar beside it', () => {
    const call = twoBars(klay)
    expect([call.bar, call.ours, call.crazy, call.boom]).toEqual([17, 0.293, 0.313, true])
    expect(call.moon).toEqual({ bar: 28, ours: 0.0242, crazy: 0.03, hit: false })
    // the watch's push is his lean at the bar that leads
    expect(call.beliefs[0]).toEqual({ belief: 'watch', value: 0.313, push: 0.02 })
    expect(ending(call)).toBe('off')
    expect(ending(twoBars({ ...klay, got: 29, boom: true }))).toBe('moon')
    expect(ending(twoBars({ ...klay, got: 9, near: { ...klay.near!, hit: false } }))).toBe('miss')
    expect(ending(twoBars({ ...klay, got: null, boom: null, near: { ...klay.near!, hit: null } }))).toBeNull()
  })

  it('leaves a call without a near bar as it was', () => {
    const old = { ...klay, near: null }
    expect(twoBars(old)).toBe(old)
    expect(hasMoon([twoBars(old)])).toBe(false)
    expect(ending(twoBars(old))).toBe('miss')
    expect(recordBars({ ...record, near: null })).toEqual({ ...record, near: null })
  })

  it('counts the record by the near bars, the moon bars on their own', () => {
    const r = recordBars(record)
    expect([r.caught, r.expected, r.said]).toEqual([2, 0.57, 0.61])
    expect(r.moon).toEqual({ caught: 1, expected: 0.05 })
    expect([r.by_night[0].caught, r.by_night[0].moon_caught]).toEqual([2, 1])
    expect(r.by_night[0].picks.map((p) => [p.bar, p.boom, p.moon?.hit])).toEqual([
      [17, true, false],
      [17, true, true],
    ])
  })

  it('reads the whole night near bar first', () => {
    const night = nightBars({ booms: [klay], boom_record: record })
    expect(night.booms[0].bar).toBe(17)
    expect(night.boom_record?.caught).toBe(2)
    expect(nightBars({ booms: [], boom_record: null }).boom_record).toBeNull()
  })

  it('speaks of calls that go off, and of the moon as the far one', () => {
    const open = twoBars({ ...klay, got: null, boom: null, near: { ...klay.near!, hit: null } })
    expect(boomVoice(Array.from({ length: 10 }, () => open))).toBe(
      'Ten calls tonight. About three should go off; one reaches the moon about every 3 nights.',
    )
    expect(boomVoice([open])).toBe('One call tonight. One goes off about every 3 nights; one reaches the moon about every 33 nights.')
    const off = twoBars(klay)
    const moon = twoBars({ ...klay, got: 29, boom: true })
    const miss = twoBars({ ...klay, got: 9, near: { ...klay.near!, hit: false } })
    expect(boomVoice([off, miss, miss])).toBe('1 of my 3 calls went off.')
    expect(boomVoice([off, moon, miss])).toBe('2 of my 3 calls went off, 1 to the moon.')
    expect(boomVoice([moon, miss])).toBe('1 of my 2 calls went off, all the way to the moon.')
    expect(boomVoice([miss, miss])).toBe('None of my calls went off this night.')
  })
})
