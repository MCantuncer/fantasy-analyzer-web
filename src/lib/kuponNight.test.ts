import { describe, expect, it } from 'vitest'
import {
  bandsOf,
  cutPassed,
  gridOf,
  istanbulMinutes,
  leadsOf,
  passRan,
  savedBand,
  shareOf,
  slotOf,
  statOf,
  stockBand,
  sumOf,
  timeBand,
} from './kuponNight'
import type { KuponNight, KuponRow, KuponVersion, KuponVersionLeg } from './kuponNight'

// The fixture night: first tip 02:45 Istanbul (23:45Z), the cut 23:30 Istanbul (20:30Z).
const T = (h: number) => new Date(Date.parse('2026-11-28T23:45:00Z') + h * 3600e3).toISOString()
const STOCK = { games: 5, open: 5, priced: 4, players: 11, rungs: 24 }
const leg = (name: string, n: number, over: Partial<KuponVersionLeg> = {}): KuponVersionLeg => ({
  game_id: 1,
  player_id: name.length,
  name,
  team: 'CHA',
  stat: 'ast',
  n,
  odd: 1.6,
  ours: 0.7,
  tip: T(0),
  result: null,
  actual: null,
  ...over,
})
let id = 0
const ver = (h: number, kind: KuponVersion['kind'], legs: KuponVersionLeg[], over: Partial<KuponVersion> = {}): KuponVersion => ({
  id: ++id,
  at: T(h),
  kind,
  rank: 0,
  why: null,
  same: null,
  stock: STOCK,
  legs,
  odds: 4.1,
  chance: 0.3,
  locks: T(0),
  result: null,
  paid: null,
  saved: false,
  left_out: null,
  now: null,
  ...over,
})
const night = (versions: KuponVersion[]): KuponNight => ({
  season: 2027,
  day: 41,
  date: '2026-11-28',
  days: [41],
  first_tip: T(0),
  cut: T(-3.25),
  versions,
})

describe('Highest Confidence ranks: up to 3 Kupons a look (Can 2026-11-29)', () => {
  const best = ver(-6, 'safe', [leg('A', 6), leg('B', 8)])
  const second = ver(-6, 'safe', [leg('C', 6), leg('D', 8)], { rank: 1 })
  const third = ver(-6, 'safe', [leg('E', 6), leg('F', 8)], { rank: 2 })
  const best2 = ver(-5, 'safe', [leg('A', 6), leg('G', 8)])
  const ended = ver(-5, 'safe', [], { rank: 2, why: 'short' })

  it('before the cut a slip holds each rank\'s latest, best first, and drops a rank that ended', () => {
    const l = leadsOf(night([best, second, third]), Date.parse(T(-5.5)))
    expect(l[0].versions.map((v) => v.id)).toEqual([best.id, second.id, third.id])
    const after = leadsOf(night([best, second, third, best2, ended]), Date.parse(T(-4.5)))
    expect(after[0].versions.map((v) => v.id)).toEqual([best2.id, second.id])
  })

  it('no Highest Confidence at all: the empty best one alone says why', () => {
    const none = ver(-4, 'safe', [], { why: 'untrusted' })
    const l = leadsOf(night([best, second, none]), Date.parse(T(-3.5)))
    expect(l[0].versions.map((v) => v.id)).toEqual([none.id])
  })

  it('the grid reads each rank against its own line, and an ended rank is no Kupon', () => {
    const { rows } = gridOf(night([best, second, third, best2, ended]), Date.parse(T(-4.5)), true)
    expect(rows).toHaveLength(2)
    const [cell] = rows[1].cells.safe ?? []
    expect(rows[1].cells.safe).toHaveLength(1)
    expect(cell.v.id).toBe(best2.id)
    // against the best one before it (A, B), not the rank 2 one (E, F)
    expect(cell.picks.map((p) => [p.leg.name, p.state])).toEqual([
      ['A', 'kept'],
      ['G', 'new'],
      ['B', 'dropped'],
    ])
  })
})

describe('leadsOf: which Kupon a slip leads with', () => {
  const a = ver(-7, 'safe', [leg('A', 6), leg('B', 8)], { saved: true })
  const b = ver(-5, 'safe', [leg('A', 6), leg('C', 8)], { left_out: 'copy' })
  const c = ver(-4, 'safe', [leg('D', 6), leg('E', 8)], { saved: true })
  const late = ver(-1, 'safe', [leg('F', 6)])
  const n = night([a, b, c, late])

  it('before the cut: the latest version on its own, not fixed', () => {
    const before = night([{ ...a, saved: false }, { ...b, left_out: null }])
    const l = leadsOf(before, Date.parse(T(-4.5)))
    expect(l[0]).toMatchObject({ kind: 'safe', fixed: false, pick: 0 })
    expect(l[0].versions.map((v) => v.id)).toEqual([b.id])
    expect(l[1].versions).toEqual([])
  })

  it('after the pass: every saved one, oldest first, picking the last built; later versions never replace them', () => {
    const l = leadsOf(n, Date.parse(T(-0.5)))
    expect(l[0].fixed).toBe(true)
    expect(l[0].versions.map((v) => v.id)).toEqual([a.id, c.id])
    expect(l[0].pick).toBe(1)
  })

  it('after the pass with none saved of a kind: why from its last version at the cut, never waiting', () => {
    // Nov 30: Highest Confidence was untrusted all evening and Surprise short, yet both read "Waiting for player bets"
    const hc = ver(-6, 'safe', [], { why: 'untrusted' })
    const po = ver(-6, 'players', [leg('A', 6), leg('B', 8)], { left_out: 'odds' })
    const su = ver(-6, 'surprise', [], { why: 'short' })
    const l = leadsOf(night([hc, po, su, a]), Date.parse(T(-0.5)))
    expect(l.map((x) => [x.kind, x.versions.length, x.none])).toEqual([
      ['safe', 1, undefined],
      ['players', 0, 'short'],
      ['surprise', 0, 'short'],
    ])
    const untrusted = leadsOf(night([hc, { ...po, saved: true }]), Date.parse(T(-0.5)))
    expect(untrusted[0].none).toBe('untrusted')
    expect(slotOf('safe', null, [], [], untrusted[0].none).why).toBe('untrusted')
    expect(slotOf('safe', null, [], []).why).toBe('waiting')
  })

  it('between the cut and the pass: what the slip showed at the cut, not fixed yet', () => {
    const pending = night([a, b, c, late].map((v) => ({ ...v, saved: false, left_out: null })))
    expect(passRan(pending)).toBe(false)
    expect(cutPassed(pending, Date.parse(T(-0.5)))).toBe(true)
    const l = leadsOf(pending, Date.parse(T(-0.5)))
    expect(l[0]).toMatchObject({ fixed: false })
    expect(l[0].versions.map((v) => v.id)).toEqual([c.id])
  })
})

describe('slotOf: a version in the slips shape', () => {
  it('keeps the frozen odds and chance, and the legs results', () => {
    const v = ver(-4, 'players', [leg('A B', 6, { result: 'won', actual: 9 }), leg('C D', 8, { result: 'lost', stat: 'three_pm' })], {
      chance: 0.312,
    })
    const s = slotOf('players', v, [], [])
    expect(s.coupon?.chance).toBe(0.312)
    expect(s.coupon?.result).toBe('lost')
    expect(s.coupon?.legs.map((l) => l.stat)).toEqual(['AST', '3PM'])
    expect(s.coupon?.legs[0].line.name).toBe('A B')
  })
  it("reads Highest Confidence's match bets back as game legs, in the bet's own words", () => {
    const v = ver(-4, 'safe', [
      leg('PHI to win', 0, { player_id: null, team: 'PHI', stat: 'winner', odd: 1.55, ours: 0.74, result: 'won', actual: 6 }),
      leg('BOS +4.5', 4.5, { game_id: 2, player_id: null, team: 'BOS', stat: 'margin', odd: 1.8, ours: 0.6 }),
      leg('A B', 6),
    ])
    const s = slotOf('safe', v, [], [])
    const by = (stat: string) => s.coupon!.legs.find((l) => l.stat === stat)!
    const [win, mar, p] = [by('WIN'), by('MAR'), by('AST')]
    expect([win.kind, win.stat, win.bet, win.result]).toEqual(['game', 'WIN', 'PHI to win', 'won'])
    expect([mar.kind, mar.stat, mar.bet, mar.odd, mar.chance]).toEqual(['game', 'MAR', 'BOS +4.5', 1.8, 0.6])
    expect([p.kind, p.bet]).toEqual(['player', '6+'])
    expect(statOf('winner')).toBe('WIN')
    expect(statOf('margin')).toBe('MAR')
  })
  it('an empty version is a quiet slip with its reason', () => {
    expect(slotOf('surprise', ver(-4, 'surprise', [], { why: 'short' }), [], []).why).toBe('short')
    expect(statOf('pts')).toBe('PTS')
  })
})

describe('gridOf: rows by look time, a column per kind', () => {
  const a = ver(-7, 'safe', [leg('A', 6), leg('B', 8)])
  const p = ver(-7, 'players', [leg('A', 6), leg('X', 8)])
  const b = ver(-5, 'safe', [leg('A', 6), leg('C', 8)], { saved: true, now: [4.1, 0.27] })
  const cp = ver(-4, 'safe', [leg('A', 6), leg('C', 10)], { left_out: 'copy' })
  const late = ver(-1, 'safe', [leg('D', 6)])
  const n = night([a, p, b, cp, late])

  it('one row per look, the kinds side by side', () => {
    const { rows } = gridOf(n, Date.parse(T(-0.5)), true)
    expect(rows.map((r) => r.iso)).toEqual([T(-7), T(-5), T(-4), T(-1)])
    expect(Object.keys(rows[0].cells)).toEqual(['safe', 'players'])
  })

  it('marks picks against the kind before: new, kept, then dropped', () => {
    const { rows } = gridOf(n, Date.parse(T(-0.5)), true)
    const c = rows[1].cells.safe![0]
    expect(c.picks.map((x) => [x.leg.name, x.state])).toEqual([
      ['A', 'kept'],
      ['C', 'new'],
      ['B', 'dropped'],
    ])
    // the first version of a kind is all kept
    expect(rows[0].cells.safe![0].picks.every((x) => x.state === 'kept')).toBe(true)
  })

  it('a near copy names the saved one it copies; drift shows from 2 points; late versions are late', () => {
    const { rows } = gridOf(n, Date.parse(T(-0.5)), true)
    expect(rows[2].cells.safe![0].copyOf?.id).toBe(b.id)
    expect(rows[1].cells.safe![0].drift).toEqual([4.1, 0.27])
    expect(rows[3].cells.safe![0].late).toBe(true)
    expect(rows[1].cells.safe![0].late).toBe(false)
  })

  it('holds several of a kind built at one look, each read against the look before', () => {
    const r1 = ver(-5, 'safe', [leg('A', 6), leg('C', 8)])
    const r2 = ver(-5, 'safe', [leg('D', 6), leg('E', 8)], { left_out: 'untrusted' })
    const g = gridOf(night([a, r1, r2]), Date.parse(T(-4)), true)
    expect(g.rows).toHaveLength(2)
    expect(g.rows[1].cells.safe!.map((c) => c.v.id)).toEqual([r1.id, r2.id])
    expect(g.rows[1].cells.safe![1].picks.map((x) => [x.leg.name, x.state])).toEqual([
      ['D', 'new'],
      ['E', 'new'],
      ['A', 'dropped'],
      ['B', 'dropped'],
    ])
  })

  it('places the cut, the first tip and Now as lines between rows', () => {
    const { marks } = gridOf(n, Date.parse(T(0.5)), true)
    expect(marks.map((m) => [m.kind, m.before])).toEqual([
      ['cut', 3],
      ['tip', 4],
      ['now', 4],
    ])
    // the night is over: no Now line
    expect(gridOf(n, Date.parse(T(30)), false).marks.map((m) => m.kind)).toEqual(['cut', 'tip'])
    // before the cut, the cut sits after the last row
    expect(gridOf(n, Date.parse(T(-6)), true).marks.map((m) => [m.kind, m.before])).toEqual([
      ['now', 1],
      ['cut', 1],
    ])
  })
})

describe('the record: bands by the Istanbul clock and by stock', () => {
  const row = (h: number, over: Partial<KuponRow> = {}): KuponRow => ({
    day: 41,
    kind: 'safe',
    at: T(h),
    to_first_tip: -h,
    to_cut: -3.25 - h,
    stock: STOCK,
    legs: 3,
    odds: 4,
    chance: 0.3,
    result: 'lost',
    paid: null,
    saved: false,
    ...over,
  })

  it('reads the clock in Istanbul', () => {
    expect(istanbulMinutes(T(-7))).toBe(19 * 60 + 45)
    expect(istanbulMinutes(T(0))).toBe(2 * 60 + 45)
  })

  it('bands: before 21:00, 21:00 to the cut, the cut to the first tip, after it', () => {
    expect(timeBand(row(-7))).toBe('early') // 19:45
    expect(timeBand(row(-5.75))).toBe('late') // 21:00
    expect(timeBand(row(-3.5))).toBe('late') // 23:15
    expect(timeBand(row(-1))).toBe('cut') // 01:45
    expect(timeBand(row(0))).toBe('tip')
    expect(timeBand(row(1))).toBe('tip')
    // an early night: the cut is the first tip (22:00), so 21:30 is still before it
    expect(timeBand({ at: '2026-11-26T18:30:00Z', to_cut: 0.5, to_first_tip: 0.5 })).toBe('late')
  })

  it('stock: the share of open games with player bets', () => {
    expect(shareOf({ ...STOCK, priced: 2 })).toBe(0.4)
    expect(stockBand(row(-7, { stock: { ...STOCK, priced: 2 } }))).toBe('few')
    expect(stockBand(row(-7, { stock: { ...STOCK, priced: 3 } }))).toBe('half')
    expect(stockBand(row(-7, { stock: { ...STOCK, priced: 5 } }))).toBe('all')
    expect(stockBand(row(-7, { stock: { ...STOCK, open: 0, priced: 0 } }))).toBe('few')
  })

  it('said, happened, needed and units: needed is Kupons over their summed odds, units net at one each', () => {
    const b = sumOf('x', 'X', [row(-7, { result: 'won', paid: 4.5, odds: 4.5, chance: 0.2 }), row(-6, { odds: 5.5, chance: 0.4 })])
    expect(b.n).toBe(2)
    expect(b.wins).toBe(1)
    expect(b.said).toBeCloseTo(0.3)
    expect(b.won).toBe(0.5)
    expect(b.need).toBeCloseTo(2 / 10)
    expect(b.units).toBeCloseTo(3.5 - 1)
  })

  it('a void leg pays less: units read what was paid', () => {
    expect(sumOf('x', 'X', [row(-7, { result: 'won', paid: 2.8, odds: 4.2 })]).units).toBeCloseTo(1.8)
  })

  it('leaves empty bands out, keeps the order, and sums the saved ones apart', () => {
    const rows = [row(-1), row(-7, { saved: true, result: 'won', paid: 4 }), row(0.5)]
    expect(bandsOf(rows, 'time').map((b) => [b.key, b.n])).toEqual([
      ['early', 1],
      ['cut', 1],
      ['tip', 1],
    ])
    expect(bandsOf(rows, 'stock').map((b) => b.key)).toEqual(['half'])
    expect(savedBand(rows)).toMatchObject({ n: 1, wins: 1, units: 3 })
  })
})
