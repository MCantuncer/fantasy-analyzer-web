import { describe, expect, it } from 'vitest'
import { COUPONS } from './coupons'
import type { Coupon, CouponSlot } from './coupons'
import { kuponTally } from './kuponTally'

const slot = (result: Coupon['result'] | 'none'): CouponSlot =>
  ({ spec: COUPONS[0], coupon: result === 'none' ? null : ({ result } as Coupon), alts: [], why: null, same: null })

describe('kuponTally', () => {
  it('counts the Kupons that landed, are alive and lost', () => {
    expect(kuponTally([slot('won'), slot(null), slot('lost'), slot('lost')])).toEqual({ landed: 1, alive: 1, lost: 2 })
  })

  it('leaves out a slip the night could not fill', () => {
    expect(kuponTally([slot(null), slot('none')])).toEqual({ landed: 0, alive: 1, lost: 0 })
  })

  it('is nothing for a night with no Kupon', () => {
    expect(kuponTally([slot('none'), slot('none')])).toBeNull()
    expect(kuponTally([])).toBeNull()
  })
})
