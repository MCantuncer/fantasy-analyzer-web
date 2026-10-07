import { useEffect, useMemo, useState } from 'react'
import { couponsOf } from './coupons'
import type { CouponKind, CouponSlot } from './coupons'
import type { BookCompare, Line } from './iddaaCompare'
import { leadsOf, slotOf } from './kuponNight'
import type { KuponNight, Lead } from './kuponNight'

/** The night's Kupons as the page shows them: one slip a kind. Shared by the wires and the slips. */
export interface KuponSlips {
  /** The night as the server kept it, when it did (else the slips are built here from the lines). */
  kept: KuponNight | null
  now: number
  /** What each kind leads with, once the server keeps the night. */
  leads: Lead[] | null
  /** Which of a kind's saved Kupons shows. */
  atOf: (l: Lead) => number
  setPick: (kind: CouponKind, at: number) => void
  /** Every kind, in the rail's order. */
  slots: CouponSlot[]
  /** Matches Only while it has the same picks as Highest Confidence: one slip holds both. */
  twin: CouponSlot | null
  /** The slips on the page: `slots` without the twin. */
  shown: CouponSlot[]
}

/** The night as the server kept it (Can 2026-11-29): before the cut each slip is the kind's latest version,
 *  not fixed yet; once the last pass has run, the Kupons it saved (1 to 3 a kind), the one shown picked on
 *  the slip. Without a kept night the slips are built here. */
export function useKuponSlips(data: BookCompare, lines: Line[], night: KuponNight | null): KuponSlips {
  const kept = night && night.day === data.day && Array.isArray(night.versions) && night.versions.length > 0 ? night : null
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!kept) return
    const t = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(t)
  }, [kept])
  const [pick, setPicks] = useState<Partial<Record<CouponKind, number>>>({})
  const leads = useMemo(() => (kept ? leadsOf(kept, now) : null), [kept, now])
  const atOf = (l: Lead) => Math.min(pick[l.kind] ?? l.pick, Math.max(0, l.versions.length - 1))
  const slots = useMemo(() => {
    if (!leads) return couponsOf(lines)
    const shownAt = (k: string) => {
      const l = leads.find((x) => x.kind === k)
      return l ? l.versions[atOf(l)]?.at : undefined
    }
    return leads.map((l) => {
      const v = l.versions[atOf(l)] ?? null
      const slot = slotOf(l.kind, v, lines, data.games, l.none)
      // a carbon copy only while its original shows the same look; else its picks are printed in full
      if (v && slot.same && shownAt(slot.same) !== v.at) slot.same = null
      return slot
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leads, lines, data.games, pick])
  // Three slips while game bets are out (lib/coupons GAME_LEGS). With them back there are four, and
  // while Matches Only has the same picks as Highest Confidence one slip holds both (Can 2026-11-22),
  // so the rail drops to three and Surprise still ends it.
  const twin = slots.find((s) => s.spec.kind === 'matches' && s.same === 'safe') ?? null
  const shown = twin ? slots.filter((s) => s !== twin) : slots
  return { kept, now, leads, atOf, setPick: (kind, at) => setPicks((p) => ({ ...p, [kind]: at })), slots, twin, shown }
}
