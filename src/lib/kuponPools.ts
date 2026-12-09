// Each game's own pool on the Our Estimates board (Can 2026-11-30, "The Pull"): a game's stub holds its two
// player picks and its two match bets, and a pick a Kupon took is pulled out of its stub onto that Kupon's wire.
import { gamePools, subject, worthIt } from './coupons'
import type { CouponKind, CouponSlot, Leg } from './coupons'
import type { CompareGame, Line } from './iddaaCompare'

/** The Kupons drawn as wires under the pools, in the page's order. Surprise takes any pick: its own lane. */
export const POOL_KINDS: CouponKind[] = ['safe', 'players']

export interface PoolPick {
  leg: Leg
  /** The pooled Kupons that carry it, in the page's order. */
  kupons: CouponKind[]
  /** Its odds pay at least what our chance says they should (chance x odds >= 1): what Highest Confidence takes. */
  worth: boolean
}

export interface Stub {
  game: CompareGame
  /** Its player picks: the pool's two, with a pick a Kupon still holds taking the place of a lower one. */
  players: PoolPick[]
  /** The book prices player bets on this game. With none of them a pick, they all sit under the pools' floor
   *  (or over its odds cap): the stub says so, not that the bets are still to come. */
  priced: boolean
  /** Its winner and its total, when the book prices them and we call them 60% or likelier; a handicap a Kupon
   *  still holds from before 2026-12-09 stands in for the winner until that Kupon lets go. */
  matches: PoolPick[]
}

/** A leg's key across rebuilds: the server's Kupons and the page's pools build their own Leg objects. */
const keyOf = (l: Leg) => l.id

/** Every game's stub, in the order given (tip order), from the night's lines and the Kupons shown. A Kupon's
 *  leg missing from its game's pool (a held Kupon: the pool moved on since it was built) is shown in the stub
 *  in place of the lowest pick no Kupon carries, so every taken pick is in its stub. */
export function stubsOf(games: CompareGame[], lines: Line[], slots: CouponSlot[]): Stub[] {
  const pools = gamePools(lines)
  const carried = new Map<string, { leg: Leg; kupons: CouponKind[] }>()
  for (const kind of POOL_KINDS)
    for (const leg of slots.find((s) => s.spec.kind === kind)?.coupon?.legs ?? []) {
      const had = carried.get(keyOf(leg))
      if (had) had.kupons.push(kind)
      else carried.set(keyOf(leg), { leg, kupons: [kind] })
    }
  const pick = (leg: Leg): PoolPick => ({ leg, kupons: carried.get(keyOf(leg))?.kupons ?? [], worth: worthIt(leg) })
  return games.map((game) => {
    const pool = pools.get(game.game_id)
    const players = (pool?.players ?? []).map(pick)
    const held = [...carried.values()].filter((c) => c.leg.gameId === game.game_id && c.leg.kind === 'player' && !players.some((p) => keyOf(p.leg) === keyOf(c.leg)))
    for (const h of held) {
      const free = players.map((p, i) => (p.kupons.length ? -1 : i)).filter((i) => i >= 0)
      const at = free.length ? free[free.length - 1] : -1
      const next = { leg: h.leg, kupons: h.kupons, worth: worthIt(h.leg) }
      if (at >= 0) players[at] = next
      else players.push(next)
    }
    // a match bet a Kupon took shows in its stub: in place of the pool's bet on the same subject (a held or saved
    // Highest Confidence may still carry a handicap from before the pool's side became the winner)
    const matches = (pool?.matches ?? []).map(pick)
    for (const c of carried.values()) {
      if (c.leg.gameId !== game.game_id || c.leg.kind !== 'game' || matches.some((m) => keyOf(m.leg) === keyOf(c.leg))) continue
      const at = matches.findIndex((m) => subject(m.leg) === subject(c.leg))
      const next = { leg: c.leg, kupons: c.kupons, worth: worthIt(c.leg) }
      if (at >= 0) matches[at] = next
      else matches.push(next)
    }
    const priced = lines.some((l) => l.kind === 'player' && l.game.game_id === game.game_id && l.rungs.length > 0)
    return { game, players, priced, matches }
  })
}

/** Where a Kupon's pick hangs under the stubs: its game's column, and whether the other pooled Kupon carries it
 *  too (then it hangs between the two wires). */
export interface Hang {
  leg: Leg
  col: number
  kupons: CouponKind[]
}

/** The picks of the pooled Kupons, each once, in column order. */
export function hangsOf(games: CompareGame[], slots: CouponSlot[]): Hang[] {
  const out = new Map<string, Hang>()
  for (const kind of POOL_KINDS)
    for (const leg of slots.find((s) => s.spec.kind === kind)?.coupon?.legs ?? []) {
      const col = games.findIndex((g) => g.game_id === leg.gameId)
      if (col < 0) continue
      const had = out.get(keyOf(leg))
      if (had) had.kupons.push(kind)
      else out.set(keyOf(leg), { leg, col, kupons: [kind] })
    }
  return [...out.values()].sort((a, b) => a.col - b.col)
}
