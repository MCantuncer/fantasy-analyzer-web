// The Game plan (League → your matchup): the one counting category most in play this week, where it
// stands now, where it lands as is, where it lands with the best pickup, and who still plays for it.
// Pure: read from the matchup projection (analysis/projection.py) and the report's pickups.

import type { MatchupProjection, PickupIdea, StartsLeft } from '../api/client'
import type { StatValue } from './catStrip'
import { isRatio, lowerIsBetter } from './league'

/** A pickup has to add at least this much to the category to be named. */
const ADD_MIN = 0.5
/** The players named one by one; the rest are summed. */
const NAMED = 3

export interface PlanRow {
  id: number
  name: string
  starts: number
  /** What his starts left are expected to add to the category. */
  adds: number
}

export interface PlanSide {
  starts: number
  adds: number
}

export interface WeekPlan {
  stat: string
  /** The week so far, when both sides have a figure. */
  now: { mine: number; theirs: number } | null
  /** Projected margin from your side with today's rosters. */
  asIs: number
  /** Your players with starts left, most for the category first, at most three. */
  rows: PlanRow[]
  /** Everyone of yours past ``rows``. */
  more: PlanSide
  mine: PlanSide
  theirs: PlanSide
  /** The pickup that adds most to the category this week, and the margin it leads to. */
  add: { idea: PickupIdea; adds: number; lands: number } | null
  /** Where the category can still land: with the pickup when there is one, as is otherwise. */
  lands: number
  /** That landing is on the other side from where the category stands now. */
  flips: boolean
  /** The bigger projected total: the scale a margin is read against. */
  scale: number
}

const side = (rows: StartsLeft[], stat: string): PlanSide => ({
  starts: rows.reduce((n, r) => n + r.starts, 0),
  adds: rows.reduce((n, r) => n + (r.totals[stat] ?? 0), 0),
})

/** A margin as the plan prints it: whole, signed, "0" when level. */
export function signedWhole(v: number): string {
  const r = Math.round(v)
  return r === 0 ? '0' : `${r > 0 ? '+' : '−'}${Math.abs(r)}`
}

/** What starts add, as the plan prints it: "+6.1". */
export const addsText = (v: number) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(1)}`

/**
 * The week's plan, or null when there is nothing to plan with: no projection, no starts left on either
 * side, or an API that does not say who still plays. The category is the counting one where more is
 * better (so a pickup can only help) that the engine has nearest a coin flip.
 */
export function weekPlan(
  proj: MatchupProjection | null | undefined,
  week: { mine: StatValue[]; theirs: StatValue[] },
  pickups: PickupIdea[] = [],
): WeekPlan | null {
  const mineLeft = proj?.my_left
  const theirLeft = proj?.their_left
  if (!proj || !mineLeft || !theirLeft || mineLeft.length + theirLeft.length === 0) return null
  const open = proj.categories.filter((c) => !isRatio(c.stat) && !lowerIsBetter(c.stat) && Math.max(c.mine, c.theirs) > 0)
  if (!open.length) return null
  // Most open: the engine's chance nearest a coin flip. An API that does not say it: the smallest margin
  // as a share of the bigger total.
  const said = open.every((c) => c.chance != null)
  const gap = (c: (typeof open)[number]) =>
    said ? Math.abs(c.chance! - 0.5) : Math.abs(c.mine - c.theirs) / Math.max(c.mine, c.theirs)
  const cat = open.reduce((best, c) => (gap(c) < gap(best) ? c : best))
  const stat = cat.stat

  const ranked = mineLeft
    .map((r) => ({ id: r.id, name: r.name, starts: r.starts, adds: r.totals[stat] ?? 0 }))
    .sort((a, b) => b.adds - a.adds || a.name.localeCompare(b.name))
  const rows = ranked.slice(0, NAMED)
  const rest = ranked.slice(NAMED)
  const asIs = cat.mine - cat.theirs

  let add: WeekPlan['add'] = null
  for (const idea of pickups) {
    const t = idea.timing
    const adds = t?.week_adds?.[stat]
    if (!t || t.next_week || idea.open_spot_by_trade || adds == null || adds < ADD_MIN) continue
    if (!add || adds > add.adds) add = { idea, adds, lands: asIs + adds }
  }

  const a = week.mine.find((v) => v.stat === stat)?.value
  const b = week.theirs.find((v) => v.stat === stat)?.value
  const now = a != null && b != null ? { mine: a, theirs: b } : null
  const lands = add ? add.lands : asIs
  const stands = now ? Math.sign(now.mine - now.theirs) : 0
  const landing = Math.sign(Math.round(lands))
  return {
    stat,
    now,
    asIs,
    rows,
    more: { starts: rest.reduce((n, r) => n + r.starts, 0), adds: rest.reduce((n, r) => n + r.adds, 0) },
    mine: side(mineLeft, stat),
    theirs: side(theirLeft, stat),
    add,
    lands,
    flips: now != null && landing !== 0 && landing !== stands,
    scale: Math.max(cat.mine, cat.theirs),
  }
}
