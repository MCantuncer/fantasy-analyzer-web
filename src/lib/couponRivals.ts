// Why this bet and not another (Can 2026-11-28, "Back of the Slip" Rivals): for one slot of a Kupon,
// every other bet tonight that could have taken it, what the Kupon would be with it (total odds and
// our chance), and the one reason the engine kept this bet. The same rules as the engine (coupons.ts):
// it keeps the set with the highest combined chance in the odds range, ties to the total nearer the
// target. Never value: the engine doesn't rank by it.
import { BALANCE, GAME_LEGS, bookFar, candidates, fits, frontier, groupOf, pooled, strong, subject, takes } from './coupons'
import type { Coupon, Leg } from './coupons'
import { MIN_ODD } from './iddaaCompare'
import type { Line, Stat } from './iddaaCompare'

/** Why a rival isn't in the slot:
 *  - worse: the Kupon's chance would drop
 *  - tie: the same chance, but its total sits farther from the target (the engine's tie-break)
 *  - range: the total odds would leave the Kupon's range
 *  - full: its game already gives the Kupon all the picks it may (or one that moves with it)
 *  - linked: the same player (or game side) is already on the Kupon
 *  - better: it would have done better; the search keeps a few picks a game, so it never tried it */
export type RivalWhy = 'worse' | 'tie' | 'range' | 'full' | 'linked' | 'better'

export interface Rival {
  leg: Leg
  why: RivalWhy
  total: number // the Kupon's total odds with this bet in the slot
  chance: number // its chance, ours
  miss: number // how far the total sits from the target, in log odds (the tie-break)
}

/** The night's bets, sorted into why most never had a chance at the slot (they add up to all). */
export interface Field {
  all: number // every priced rung and game bet
  short: number // odds too short to use (MIN_ODD or under)
  far: number // players the book reads very differently (bookFar)
  none: number // rungs we have no chance for
  weak: number // bets we call less likely than the pools' floor (POOL.floor); none for Surprise
  beaten: number // another bet in its game is both likelier and pays more
  searched: number // the rest: every one the engine weighed
}

export interface Rivals {
  /** Rivals that could take the slot, best first (as the engine ranks: chance, then nearer the target),
   *  then those that can't (range, full, linked), likeliest first. */
  rivals: Rival[]
  field: Field
  /** The Kupon as built. */
  total: number
  chance: number
  miss: number
}

const EPS = 1e-9
const product = (xs: number[]) => xs.reduce((a, x) => a * x, 1)

/** The rivals for `slot` (one of the Kupon's legs) among tonight's lines. */
export function rivalsOf(lines: Line[], coupon: Coupon, slot: Leg, games = GAME_LEGS): Rivals {
  const spec = coupon.spec
  // a Kupon built from the pools never weighs a bet under their floor (Surprise takes every pick)
  const taken = candidates(lines, true).filter((c) => takes(spec, c, games))
  const pool = pooled(spec) ? taken.filter(strong) : taken
  const others = coupon.legs.filter((l) => l.id !== slot.id)
  const base = { odds: product(others.map((l) => l.odd)), chance: product(others.map((l) => l.chance)) }
  const missOf = (total: number) => Math.abs(Math.log(total) - Math.log(spec.target))
  const total = base.odds * slot.odd
  const chance = base.chance * slot.chance
  const miss = missOf(total)
  const onKupon = new Set(coupon.legs.map((l) => l.id))
  const perGame = spec.perGame ?? 1

  // The engine's order (coupons.ts bestSet): the higher chance, then the total nearer the target. Surprise
  // aims from 15: a set under it beats one over it only on chance x odds^0.8, and the other way round.
  const aims = spec.aimFrom != null && spec.aimFrom > spec.lo
  const over = (t: number) => t >= spec.aimFrom! - EPS
  const ahead = (p: number, t: number, m: number, q: number, u: number, n: number) => {
    if (aims && over(t) !== over(u)) return p * t ** BALANCE - q * u ** BALANCE
    return Math.abs(p - q) > EPS ? p - q : n - m
  }

  const rivals: Rival[] = []
  for (const x of pool) {
    if (onKupon.has(x.id)) continue
    const t = base.odds * x.odd
    const p = base.chance * x.chance
    const m = missOf(t)
    const inGame = others.filter((o) => o.gameId === x.gameId)
    let why: RivalWhy
    if (others.some((o) => o.gameId === x.gameId && subject(o) === subject(x))) why = 'linked'
    else if (inGame.length >= perGame || !fits(x, inGame)) why = 'full'
    else if (t < spec.lo - EPS || t > spec.hi + EPS) why = 'range'
    else {
      // an exact tie on chance goes to the total nearer the target: lost there, it's a tie, not worse
      const level = !(aims && over(t) !== over(total)) && Math.abs(p - chance) <= EPS
      const d = ahead(p, t, m, chance, total, miss)
      why = d > EPS ? 'better' : level ? 'tie' : 'worse'
    }
    rivals.push({ leg: x, why, total: t, chance: p, miss: m })
  }
  const open = (r: Rival) => r.why === 'better' || r.why === 'tie' || r.why === 'worse'
  rivals.sort((a, b) => {
    if (open(a) !== open(b)) return open(a) ? -1 : 1
    const d = open(a) ? ahead(b.chance, b.total, b.miss, a.chance, a.total, a.miss) : b.chance - a.chance
    return Math.abs(d) > EPS ? d : a.leg.id.localeCompare(b.leg.id)
  })
  const stats = games ? null : (spec.games ?? [])
  const field = fieldOf(lines, pool, spec.only, perGame, games || stats!.length > 0, stats, taken.length - pool.length)
  return { rivals, field, total, chance, miss }
}

/** Where tonight's bets went before the search: too short, the book far from us, no chance of ours, under
 *  the pools' floor, beaten in their own game (or, when a game may give two match bets, by the other bet on that subject),
 *  or searched. The groups are the engine's own (coupons.ts likeliest). */
export function fieldOf(
  lines: Line[],
  pool: Leg[],
  only: 'player' | 'game' | null,
  perGame = 1,
  games = GAME_LEGS,
  /** The match bets counted when only some are taken (spec.games); null: every one. */
  stats: Stat[] | null = null,
  /** The bets left out of `pool` for sitting under the pools' floor. */
  weak = 0,
): Field {
  const far = bookFar(lines)
  let all = 0
  let short = 0
  let farN = 0
  let none = 0
  for (const l of lines) {
    if (l.kind === 'player') {
      if (only === 'game') continue
      all += l.shortRungs
      short += l.shortRungs
      for (const r of l.rungs) {
        all++
        if (r.odd <= MIN_ODD) short++
        else if (far.has(l.playerId ? `id:${l.playerId}` : `n:${l.name}`)) farN++
        else if (r.ours == null || r.ours <= 0 || r.ours >= 1) none++
      }
    } else if (games && only !== 'player' && l.barem?.odd != null && (!stats || stats.includes(l.stat))) {
      all++
      if (l.barem.odd <= MIN_ODD) short++
    }
  }
  const groups = new Map<string, Leg[]>()
  for (const c of pool) groups.set(groupOf(c, perGame), [...(groups.get(groupOf(c, perGame)) ?? []), c])
  let searched = 0
  for (const cs of groups.values()) searched += frontier(cs).length
  return { all, short, far: farN, none, weak, beaten: pool.length - searched, searched }
}
