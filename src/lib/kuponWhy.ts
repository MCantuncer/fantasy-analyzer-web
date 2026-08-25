// A Kupon bet's why (Can 2026-11-28, "Back of the Slip"): the numbers the Why tab draws. Pure, so the
// drawing stays a picture of these and the tests can check them.
import type { Leg } from './coupons'
import type { BetBuild } from './iddaaCompare'

/** The answer to "why is this bet our chance?", for a player's rung. */
export interface BetAnswer {
  rung: number // n of "n+"
  ours: number // our number for the stat
  chance: number // ours, 0-1
  book: number | null // the book's own line for the stat
  cushion: number // ours less the rung: how far our number sits past it (− when under)
  sd: number // the spread the curve is drawn with: its share past the rung is our chance
  recent: number[] // his last games of the stat, oldest first (as drawn, left to right)
  hits: number // of those, the games he reached the rung
  minutes: (number | null)[] // his minutes in each, oldest first (null when not saved)
}

/** Inverse of the standard normal's distribution (Acklam), close enough to draw with. */
export function zOf(p: number): number {
  const a = [
    -39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239,
  ]
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572]
  const c = [
    -0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968,
    2.938163982698783,
  ]
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416]
  const q = p - 0.5
  if (Math.abs(q) <= 0.47575) {
    const r = q * q
    return (
      (q * (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5])) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
    )
  }
  const r = Math.sqrt(-2 * Math.log(q < 0 ? p : 1 - p))
  const x =
    (((((c[0] * r + c[1]) * r + c[2]) * r + c[3]) * r + c[4]) * r + c[5]) /
    ((((d[0] * r + d[1]) * r + d[2]) * r + d[3]) * r + 1)
  return q < 0 ? x : -x
}

/** A typical spread when the rung sits on our number and the chance can't give one (sd per stat,
 *  roughly what a game swings around a line). */
const SPREAD: Record<string, number> = {
  PTS: 6,
  REB: 2.8,
  AST: 2.4,
  '3PM': 1.4,
  STL: 0.9,
  BLK: 1.0,
}

/** The spread whose share past the rung is our chance: chance = P(X >= rung) for X ~ N(ours, sd). Falls
 *  back to the stat's typical spread when the two can't fix one (rung on our number, 50%, or a
 *  chance and a cushion pointing opposite ways). */
export function spreadOf(stat: string, ours: number, rung: number, chance: number): number {
  const fallback = SPREAD[stat] ?? 3
  const z = zOf(Math.min(0.995, Math.max(0.005, chance)))
  const gap = ours - rung
  if (Math.abs(z) < 0.05 || Math.abs(gap) < 0.05 || Math.sign(z) !== Math.sign(gap)) return fallback
  const sd = gap / z
  return Math.min(fallback * 2.5, Math.max(fallback * 0.3, sd))
}

const round1 = (v: number) => Math.round(v * 10) / 10

/** The Why answer for a player leg; null for a game leg or a player without our number. */
export function answerOf(leg: Leg): BetAnswer | null {
  const l = leg.line
  if (leg.kind !== 'player' || l.ours == null) return null
  const rung = leg.at
  const recent = (l.build?.recent ?? []).slice(0, 10).reverse()
  const mins = l.build?.recent_minutes ?? []
  const minutes = recent.map((_, i) => mins[recent.length - 1 - i] ?? null)
  return {
    rung,
    ours: l.ours,
    chance: leg.chance,
    book: l.book,
    cushion: round1(l.ours - rung),
    sd: spreadOf(l.stat, l.ours, rung, leg.chance),
    recent,
    hits: recent.filter((v) => v >= rung).length,
    minutes,
  }
}

/** The curve's points over [lo, hi], scaled to a box W wide with its baseline at `base` and its peak
 *  at `top`, plus the x of a value. */
export function curve(a: BetAnswer, W: number, top: number, base: number, steps = 80) {
  const lo = Math.min(a.rung, a.ours) - 1.6 * a.sd
  const hi = Math.max(a.rung, a.ours) + 1.4 * a.sd
  const x = (v: number) => ((v - lo) / (hi - lo)) * W
  const y = (v: number) => base - (base - top) * Math.exp(-(((v - a.ours) / a.sd) ** 2) / 2)
  const pts: [number, number][] = []
  for (let i = 0; i <= steps; i++) {
    const v = lo + ((hi - lo) * i) / steps
    pts.push([x(v), y(v)])
  }
  return { lo, hi, x, y, pts }
}

/** One block of the build: a reason (or the trees, or the team fit) that moves our number from his
 *  usual night, standing where the last one ended. */
export interface BuildStep {
  key: string
  kind: string // a reason's kind, or 'more', 'fit', 'trees'
  text: string // the API's own words, for screen readers
  minutes: number
  v: number // how far it moves our number
  from: number
  to: number
}

/** The build as the waterfall draws it: his usual night, each block, and ours. */
export interface BuildChart {
  start: number
  end: number
  startMinutes: number | null
  endMinutes: number | null
  steps: BuildStep[]
}

/** The reasons drawn one by one; the rest share one "more" block, so a phone keeps its columns. */
export const MAX_REASONS = 4
/** Smaller than this, a block is left out (it can't be seen at this scale). */
const TINY = 0.05

/** The waterfall of a bet's build: usual + each reason + the team fit + the trees = ours. Null without
 *  his usual night (a line saved without its game context). */
export function buildChartOf(build: BetBuild | null | undefined): BuildChart | null {
  if (!build || build.usual == null) return null
  const shown = build.reasons.slice(0, MAX_REASONS)
  const left = build.reasons.slice(MAX_REASONS)
  const pieces: Omit<BuildStep, 'from' | 'to'>[] = shown.map((r, i) => ({
    key: `${r.kind}-${i}`,
    kind: r.kind,
    text: r.text,
    minutes: r.minutes,
    v: r.change,
  }))
  if (left.length) {
    const v = left.reduce((s, r) => s + r.change, 0)
    if (Math.abs(v) >= TINY)
      pieces.push({
        key: 'more',
        kind: 'more',
        text: left.map((r) => r.text).join(', '),
        minutes: left.reduce((s, r) => s + r.minutes, 0),
        v,
      })
  }
  // What's left once the reasons and the trees are counted: his team's lines fitted to its score.
  if (Math.abs(build.rest) >= TINY)
    pieces.push({ key: 'fit', kind: 'fit', text: 'Team fit', minutes: 0, v: build.rest })
  if (Math.abs(build.trees) >= TINY)
    pieces.push({ key: 'trees', kind: 'trees', text: 'Our past misses', minutes: 0, v: build.trees })
  let at = build.usual
  const steps = pieces.map((p) => {
    const from = at
    at += p.v
    return { ...p, from, to: at }
  })
  return {
    start: build.usual,
    end: build.line,
    startMinutes: build.usual_minutes,
    endMinutes: build.minutes,
    steps,
  }
}

/** His stat a minute over his last games (oldest first), and his usual rate: the form block's picture.
 *  Games without minutes are left out. */
export function rateOf(build: BetBuild | null | undefined): { rates: number[]; usual: number | null } {
  if (!build) return { rates: [], usual: null }
  const rates: number[] = []
  const n = Math.min(build.recent.length, build.recent_minutes.length, 10)
  for (let i = n - 1; i >= 0; i--) {
    const m = build.recent_minutes[i]
    if (m > 0) rates.push(build.recent[i] / m)
  }
  const usual = build.usual != null && build.usual_minutes ? build.usual / build.usual_minutes : null
  return { rates, usual }
}
