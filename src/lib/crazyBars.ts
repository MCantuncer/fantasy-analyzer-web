import type { CrazyBoom, CrazyBoomRecord, CrazyOne } from '../api/client'

/* Two bars on every call (Can 2026-12-05, "1 hit in 30"): beside its moon bar (about twice the line, Our
   chance 3% or less) a call carries a near bar, the smallest number Our chance gives 15% or less (api
   app/booms.py near). On the page the near bar leads: it is the number he "goes off" at, with both chances
   of it and its own record. The moon bar rides along as `moon`, with its chances and its own count. A call
   without a near bar (a night before the two bars) reads as it always did. */

/** A call's moon bar once its near bar leads: the number, both chances of it, and whether he got there. */
export interface MoonBar {
  bar: number
  ours: number
  crazy: number
  hit: boolean | null
}

/** A call as the page reads it: `bar`, `ours`, `crazy` and `boom` speak of the near bar when it has one. */
export type Call = CrazyBoom & { moon?: MoonBar }

type RecordPick = CrazyBoomRecord['by_night'][number]['picks'][number]
export type CallPick = RecordPick & { moon?: MoonBar }

/** His record as the page reads it: the near bars lead, the moon bars keep their own count. */
export type CallRecord = Omit<CrazyBoomRecord, 'by_night'> & {
  /** What his own chances said would go off. */
  said?: number
  moon?: { caught: number; expected: number }
  by_night: (Omit<CrazyBoomRecord['by_night'][number], 'picks'> & { moon_caught?: number; picks: CallPick[] })[]
}

/** A call with its near bar leading. The watch's push is how far he leans past Our chance at that bar. */
export function twoBars(b: CrazyBoom): Call {
  const near = b.near
  if (!near) return b
  return {
    ...b,
    bar: near.bar,
    ours: near.ours,
    crazy: near.crazy,
    boom: near.hit ?? null,
    moon: { bar: b.bar, ours: b.ours, crazy: b.crazy, hit: b.boom ?? null },
    beliefs: b.beliefs.map((x) =>
      x.belief === 'watch' ? { ...x, value: near.crazy, push: Math.round((near.crazy - near.ours) * 1000) / 1000 } : x,
    ),
  }
}

function pickBars(p: RecordPick): CallPick {
  const near = p.near
  if (!near) return p
  return {
    ...p,
    bar: near.bar,
    ours: near.ours,
    crazy: near.crazy,
    boom: near.hit ?? false,
    moon: { bar: p.bar, ours: p.ours, crazy: p.crazy, hit: p.boom },
  }
}

/** A record with its near bars leading: went off and expected count the near bars, `moon` the far ones. */
export function recordBars(r: CrazyBoomRecord): CallRecord {
  const near = r.near
  if (!near) return r
  return {
    ...r,
    caught: near.caught,
    expected: near.expected,
    edge: near.edge,
    edge_low: near.edge_low,
    edge_high: near.edge_high,
    leading: near.leading,
    said: near.said,
    moon: { caught: r.caught, expected: r.expected },
    by_night: r.by_night.map((n) => ({
      ...n,
      caught: n.near_caught,
      moon_caught: n.caught,
      picks: n.picks.map(pickBars),
    })),
  }
}

/** The night with every call and record read near bar first. */
export function nightBars<T extends Pick<CrazyOne, 'booms' | 'boom_record'>>(
  data: T,
): T & { booms: Call[]; boom_record: CallRecord | null } {
  return {
    ...data,
    booms: (data.booms ?? []).map(twoBars),
    boom_record: data.boom_record ? recordBars(data.boom_record) : null,
  }
}

/** Whether these calls carry two bars. */
export function hasMoon(calls: { moon?: MoonBar }[]): boolean {
  return calls.some((c) => c.moon != null)
}

/** How a settled call ended: short of both bars, past the near one, or all the way to the moon. */
export type Ending = 'miss' | 'off' | 'moon'
export function ending(c: { boom?: boolean | null; moon?: MoonBar }): Ending | null {
  if (c.boom == null) return null
  if (c.moon?.hit) return 'moon'
  return c.boom ? 'off' : 'miss'
}

export const ENDING_WORD: Record<Ending, string> = { miss: 'He behaved', off: 'Told you', moon: 'To the moon' }
