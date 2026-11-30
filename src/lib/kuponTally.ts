import type { CouponKind, CouponSlot } from './coupons'

/** The night's Kupons counted by where they stand: landed (every pick in), alive (no pick lost yet), lost. */
export interface KuponTally {
  landed: number
  alive: number
  lost: number
  /** Which Kupons each count holds, so a figure can light the ones it counts. */
  kinds: Record<'landed' | 'alive' | 'lost', CouponKind[]>
}

/** Counts the slips that hold a Kupon; null when none does, so nothing is drawn for a night with no Kupon. */
export function kuponTally(slots: CouponSlot[]): KuponTally | null {
  const built = slots.filter((s) => s.coupon)
  if (built.length === 0) return null
  const of = (result: 'won' | 'lost' | null) => built.filter((s) => s.coupon!.result === result).map((s) => s.spec.kind)
  const kinds = { landed: of('won'), alive: of(null), lost: of('lost') }
  return { landed: kinds.landed.length, alive: kinds.alive.length, lost: kinds.lost.length, kinds }
}
