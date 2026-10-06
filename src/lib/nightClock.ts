import type { Game } from '../api/client'
import { parseClock } from './gameClock'

/* The night on one clock (Hard Light, Scores): every game sits on the same time axis from its tip. A game is
   four quarter panes, lit once played and hollow while still ahead. Pure geometry: times in, shares of the
   axis out. */

const MIN = 60_000
const HOUR = 60 * MIN
/** A regulation game on the wall clock: 2 h 20 min. */
export const GAME_MS = 140 * MIN
/** Wall-clock time one minute of basketball takes. */
const RATE = GAME_MS / 48
const QUARTER = 12
const OVERTIME = 5

export interface Pane {
  /** Wall-clock start and end, ms. */
  from: number
  to: number
  /** Played (all of it, or up to now), or still ahead. */
  kind: 'played' | 'ahead'
  /** Points in it, away then home; absent when the scoreboard gave none. */
  points?: [number, number]
  /** The period being played right now. */
  current?: boolean
  /** Everything after regulation, as one pane. */
  overtime?: boolean
}

const tipOf = (g: Game) => new Date(g.start).getTime()

/**
 * The score at halftime and where the half falls on the clock (Can, 2026-12-01: "let us understand this is
 * halftime result"): the first two quarters added up, once the third has begun. Null before that (at the
 * break the score itself is the halftime score), or when the scoreboard gave no points for either.
 */
export function halftime(panes: Pane[]): { at: number; points: [number, number] } | null {
  const [q1, q2] = panes
  if (!q1?.points || !q2?.points || q2.kind !== 'played' || q2.current || q2.overtime) return null
  return { at: q2.to, points: [q1.points[0] + q2.points[0], q1.points[1] + q2.points[1]] }
}

/** Points by quarter as pairs, as far as both sides have them. */
function quarterPairs(g: Game): [number, number][] {
  const q = g.quarters
  if (!q) return []
  const n = Math.min(q.away.length, q.home.length, 4)
  return Array.from({ length: n }, (_, i) => [q.away[i], q.home[i]] as [number, number])
}

/** What was scored after regulation, or null when the game ended (or stands) in four quarters. */
function overtimePoints(g: Game, pairs: [number, number][]): [number, number] | null {
  if (pairs.length < 4 || g.away.score == null || g.home.score == null) return null
  const a = g.away.score - pairs.reduce((n, p) => n + p[0], 0)
  const h = g.home.score - pairs.reduce((n, p) => n + p[1], 0)
  return a > 0 || h > 0 ? [Math.max(0, a), Math.max(0, h)] : null
}

/** True when a game went past regulation, as far as the quarter points can tell. */
export function wentToOvertime(g: Game): boolean {
  return g.status === 'final' && overtimePoints(g, quarterPairs(g)) != null
}

/**
 * A game's panes on the wall clock.
 *  - not started: four hollow panes from its tip (from now, when the tip is late);
 *  - final: four played panes from its tip, one more for overtime;
 *  - live: the played quarters fill the time since the tip, so the current one ends at now, and what is
 *    left runs on at a normal game's pace.
 */
export function gamePanes(g: Game, now: number): Pane[] {
  const tip = tipOf(g)
  const out: Pane[] = []
  const ahead = (from: number, minutes: number) => {
    if (minutes > 0.01) out.push({ from, to: from + minutes * RATE, kind: 'ahead' })
    return from + minutes * RATE
  }
  if (g.status === 'scheduled') {
    // A late tip: the game is still ahead, never behind the Now line.
    let t = now > tip && now < tip + GAME_MS ? now : tip
    for (let i = 0; i < 4; i++) t = ahead(t, QUARTER)
    return out
  }
  const pairs = quarterPairs(g)
  if (g.status === 'final') {
    const w = GAME_MS / 4
    for (let i = 0; i < 4; i++) out.push({ from: tip + i * w, to: tip + (i + 1) * w, kind: 'played', points: pairs[i] })
    const ot = overtimePoints(g, pairs)
    if (ot) out.push({ from: tip + GAME_MS, to: tip + GAME_MS + OVERTIME * RATE, kind: 'played', points: ot, overtime: true })
    return out
  }
  const clock = parseClock(g.clock)
  if (!clock) {
    // Live with no clock to read: nothing is known to be played, the game stands ahead of now.
    let t = Math.min(tip, now)
    if (now - t > GAME_MS) t = now
    for (let i = 0; i < 4; i++) t = ahead(t, QUARTER)
    return out
  }
  const k = clock.period
  const inPeriod = k <= 4 ? QUARTER : OVERTIME
  const left = clock.isBreak ? 0 : (clock.minutesLeft ?? 0)
  const before = k <= 4 ? QUARTER * (k - 1) : 4 * QUARTER + OVERTIME * (k - 5)
  const played = before + inPeriod - left
  if (played <= 0) {
    let t = now
    for (let i = 0; i < 4; i++) t = ahead(t, QUARTER)
    return out
  }
  // The start it is drawn from: the tip, unless the clock says it began earlier, or far later, than that.
  const start = Math.min(Math.max(tip, now - played * RATE * 2), now - played * RATE * 0.75)
  const per = (now - start) / played
  let t = start
  const lastQuarter = Math.min(k, 4)
  for (let i = 1; i <= lastQuarter; i++) {
    const current = i === k
    const to = current ? now : t + QUARTER * per
    if (to - t > 0) out.push({ from: t, to, kind: 'played', points: pairs[i - 1], current: current || undefined })
    t = to
  }
  if (k > 4) {
    out.push({ from: t, to: now, kind: 'played', points: overtimePoints(g, pairs) ?? undefined, current: true, overtime: true })
    ahead(now, left)
    return out
  }
  t = ahead(now, left)
  for (let i = k + 1; i <= 4; i++) t = ahead(t, QUARTER)
  return out
}

export interface NightScale {
  /** The axis, wall clock ms. */
  from: number
  to: number
  /** Every whole hour on it, in the viewer's own time. */
  hours: number[]
  /** Now, when it falls on the axis. */
  now: number | null
}

const hourCeil = (t: number) => {
  const d = new Date(t)
  d.setMinutes(0, 0, 0)
  return d.getTime() === t ? t : d.getTime() + HOUR
}

/**
 * The axis for a day of games: from a little before the first tip to a little after the last game ends.
 * Now is on it from two hours before the first tip (the axis reaches back to hold it) until the night
 * is over; on any other day there is no Now.
 */
export function nightScale(games: Game[], now: number): NightScale | null {
  if (!games.length) return null
  const spans = games.map((g) => {
    const p = gamePanes(g, now)
    return [Math.min(tipOf(g), p[0]?.from ?? Infinity), p[p.length - 1]?.to ?? tipOf(g) + GAME_MS] as const
  })
  const first = Math.min(...spans.map((s) => s[0]))
  const last = Math.max(...spans.map((s) => s[1]))
  const to = last + 20 * MIN
  const on = now >= first - 2 * HOUR && now <= to
  const from = Math.min(first, on ? now : first) - 20 * MIN
  const hours: number[] = []
  // A day's games sit hours apart; anything wider is not a night and gets no hour marks.
  if (to - from <= 36 * HOUR) for (let h = hourCeil(from); h <= to; h += HOUR) hours.push(h)
  return { from, to, hours, now: on ? now : null }
}

/** Where a time sits on the axis, 0..1. */
export const along = (s: NightScale, t: number) => (t - s.from) / (s.to - s.from)

/**
 * How far the light reaches into a pane from the winner's side, as a share of its height. The winner always
 * holds more than half, so the bigger score never sits in the smaller part (Can, 2026-12-01: a 29 looked
 * smaller than a 27); every point of margin carries it further, up to twelve. A level quarter is dark.
 */
export function lightDepth(margin: number): number {
  const m = Math.abs(margin)
  return m ? (33 + (Math.min(m, 12) / 12) * 10) / 64 : 0
}

const twelveHour = () => {
  try {
    return new Intl.DateTimeFormat([], { hour: 'numeric' }).resolvedOptions().hour12 === true
  } catch {
    return false
  }
}

/** An hour on the axis in the viewer's own way of writing it, as tip times are written: "22:00", or "10 PM". */
export function hourLabel(t: number): string {
  const d = new Date(t)
  return twelveHour()
    ? d.toLocaleTimeString([], { hour: 'numeric' })
    : d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}
