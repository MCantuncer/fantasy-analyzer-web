import type { CouponSlot } from './coupons'

/** The night's Kupons counted by where they stand: landed (every pick in), alive (no pick lost yet), lost. */
export interface KuponTally {
  landed: number
  alive: number
  lost: number
}

/** Counts the slips that hold a Kupon; null when none does, so nothing is drawn for a night with no Kupon. */
export function kuponTally(slots: CouponSlot[]): KuponTally | null {
  const built = slots.flatMap((s) => (s.coupon ? [s.coupon] : []))
  if (built.length === 0) return null
  const count = (result: 'won' | 'lost' | null) => built.filter((c) => c.result === result).length
  return { landed: count('won'), alive: count(null), lost: count('lost') }
}
