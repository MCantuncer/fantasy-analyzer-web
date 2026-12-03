// A game bet's details (Can 2026-12-03: "bet details when clicked, it shows WHYs instead of only saying
// 60% probability"; design "A Hundred Like This", /mnt/project-files/bet-details/final/). Everything
// here is worked out from what the card already shows (the bet, its odds, our number, the book's line)
// plus Our call piece by piece (the pre-game box) and how our game bets did lately (the lost-bet log).
// The book's own chance never enters: a bet is our chance against its odds.

import type { PregameBox } from '../api/client'
import { GAME_SPREAD, HOLD_OVERS, normal, overHeld } from './iddaaCompare'
import type { CompareGame, Line, Stat } from './iddaaCompare'

/** How far games swing around our call, in points: the winner's chance is Normal(margin / 12.2), the
 *  handicap's and the total's GAME_SPREAD (the same spreads the chances are made with). */
export const WIN_SPREAD = 12.2
export const spreadOf = (stat: Stat): number => (stat === 'WIN' ? WIN_SPREAD : (GAME_SPREAD[stat] ?? WIN_SPREAD))

/** The chance a price needs to pay back: 1 / odds, as a whole percent. */
export const needOf = (odd: number): number => Math.round(100 / odd)

/** 100 bets like this at these odds: what comes back, in units (100 staked). */
export const backOf = (chance: number, odd: number): number => Math.round(chance * odd * 100)

/** Inverse of the normal CDF (Acklam's rational approximation, good to about 1e-9). */
export function qnorm(p: number): number {
  const a = [-39.6968302866538, 220.946098424521, -275.928510446969, 138.357751867269, -30.6647980661472, 2.50662827745924]
  const b = [-54.4760987982241, 161.585836858041, -155.698979859887, 66.8013118877197, -13.2806815528857]
  const c = [-0.00778489400243029, -0.322396458041136, -2.40075827716184, -2.54973253934373, 4.37466414146497, 2.93816398269878]
  const d = [0.00778469570904146, 0.32246712907004, 2.445134137143, 3.75440866190742]
  const lo = 0.02425
  const tail = (q: number) =>
    (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  if (p < lo) return tail(Math.sqrt(-2 * Math.log(p)))
  if (p > 1 - lo) return -tail(Math.sqrt(-2 * Math.log(1 - p)))
  const q = p - 0.5
  const r = q * q
  return (
    ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
  )
}

/** One of 100 games like this one: which column of the strip it lands in, its height in that
 *  column, and whether the bet wins in it. */
export interface Dot {
  col: number
  row: number
  wins: boolean
  right: boolean // it ends on the right of the book's line (the home side, or over)
}

export interface Hundred {
  dots: Dot[]
  cols: number
  /** The strip's left edge and column width, in the axis' own points. */
  from: number
  bin: number
  wins: number
  /** The tallest column, for the strip's height. */
  tallest: number
}

/** 100 games like this: the 100 middle quantiles of a normal spread around the call, placed so that
 *  exactly as many land on the bet's side as the ring's chance says (the dot count is the ring), and
 *  binned so the book's line is a column edge. `right`: the bet wins to the right of the line. */
export function hundredOf(post: number, sd: number, chance: number, right: boolean, bin: number): Hundred {
  // a centre that puts `chance` of the spread on the bet's side of the line
  const p = Math.min(0.995, Math.max(0.005, chance))
  const centre = post + (right ? 1 : -1) * sd * qnorm(p)
  const values = Array.from({ length: 100 }, (_, i) => centre + sd * qnorm((i + 0.5) / 100))
  const span = 2.7 * sd
  const left = Math.floor((centre - span - post) / bin)
  const cols = Math.ceil((centre + span - post) / bin) - left
  const from = post + left * bin
  const heights = new Array<number>(cols).fill(0)
  const dots = values.map((v) => {
    const col = Math.max(0, Math.min(cols - 1, Math.floor((v - from) / bin)))
    const isRight = v > post
    return { col, row: heights[col]++, wins: isRight === right, right: isRight }
  })
  return { dots, cols, from, bin, wins: dots.filter((d) => d.wins).length, tallest: Math.max(...heights) }
}

/** Round to tenths so the pieces add up to the total exactly (largest remainder). */
export function tenths(values: number[], total: number): number[] {
  const want = Math.round(total * 10)
  const floors = values.map((v) => Math.floor(v * 10))
  let left = want - floors.reduce((a, b) => a + b, 0)
  const order = values.map((v, i) => [v * 10 - floors[i], i] as const).sort((a, b) => b[0] - a[0])
  const out = [...floors]
  for (let k = 0; left !== 0 && order.length > 0; k = (k + 1) % order.length) {
    const i = order[k][1]
    out[i] += left > 0 ? 1 : -1
    left += left > 0 ? -1 : 1
  }
  return out.map((v) => v / 10)
}

export type PieceKind = 'matchup' | 'home_court' | 'three_point_luck' | 'back_to_back' | 'league' | 'team' | 'since'

/** One piece of our call: where it starts and ends on the axis, and whom it pushes for. */
export interface Piece {
  kind: PieceKind
  name: string
  team: string | null // the club the piece pushes for (or the team a totals row is), null for none
  from: number
  to: number
  push: string // "CLE +4.2", "+5.7", "0"
}

const TERM_NAMES: Record<string, string> = {
  matchup: 'Matchup',
  home_court: 'Home court',
  three_point_luck: 'Threes vs usual',
  back_to_back: 'Back-to-back',
}

const one = (v: number) => (Math.abs(v) < 0.05 ? '0' : v.toFixed(1).replace(/\.0$/, ''))

/** Our margin's pieces in home terms (home to the right, as the card draws the duel), from the
 *  pre-game box, scaled to the card's own margin so the knot lands on the number the card shows. When
 *  the two looks disagree too much to scale (a sign flip, or more than twice apart), the pieces stand
 *  as the box has them and one more piece carries the move since. */
export function marginPieces(pg: PregameBox, ours: number, away: string, home: string): Piece[] {
  const sign = pg.pick === 'home' ? 1 : -1
  const raw = pg.terms.map((t) => sign * t.raw)
  const sum = raw.reduce((a, b) => a + b, 0)
  const ratio = Math.abs(sum) > 0.05 ? ours / sum : 0
  const scale = ratio >= 0.5 && ratio <= 2
  const vals = scale ? tenths(raw.map((v) => v * ratio), ours) : tenths(raw, sum)
  const pieces: Piece[] = []
  let at = 0
  pg.terms.forEach((t, i) => {
    const v = vals[i]
    pieces.push({
      kind: t.kind,
      name: TERM_NAMES[t.kind] ?? t.kind,
      team: Math.abs(v) < 0.05 ? null : v > 0 ? home : away,
      from: at,
      to: at + v,
      push: Math.abs(v) < 0.05 ? '0' : `${v > 0 ? home : away} +${one(Math.abs(v))}`,
    })
    at += v
  })
  const rest = Math.round((ours - at) * 10) / 10
  if (Math.abs(rest) >= 0.1)
    pieces.push({
      kind: 'since',
      name: 'Since',
      team: rest > 0 ? home : away,
      from: at,
      to: ours,
      push: `${rest > 0 ? home : away} +${one(Math.abs(rest))}`,
    })
  return pieces
}

/** Our total's pieces: the league's points a trip over both teams' trips, then each team's own points a
 *  trip past the league's, scaled so they add up to the card's total. */
export function totalPieces(pg: PregameBox, ours: number): { pieces: Piece[]; trips: number } {
  const trips = pg.away.parts.possessions
  const lg = pg.away.parts.league
  const raw = pg.away.call_raw + pg.home.call_raw
  const k = raw > 0 ? ours / raw : 1
  const start = lg * trips * 2
  const [a, h] = tenths([pg.away.call_raw * k - lg * trips, pg.home.call_raw * k - lg * trips], ours - start)
  const perTrip = (side: number) => (side / trips).toFixed(3)
  const startR = Math.round(start * 10) / 10
  const signed = (v: number) => (v > 0 ? `+${one(v)}` : v < 0 ? `−${one(-v)}` : '0')
  return {
    trips: Math.round(trips * 2 * 10) / 10,
    pieces: [
      { kind: 'league', name: `League ${lg.toFixed(3)}`, team: null, from: startR, to: startR, push: one(startR) },
      {
        kind: 'team',
        name: `${pg.away.abbrev} ${perTrip(pg.away.call_raw * k)}`,
        team: pg.away.abbrev,
        from: startR,
        to: startR + a,
        push: signed(a),
      },
      {
        kind: 'team',
        name: `${pg.home.abbrev} ${perTrip(pg.home.call_raw * k)}`,
        team: pg.home.abbrev,
        from: startR + a,
        to: ours,
        push: signed(h),
      },
    ],
  }
}

/** How our game bets did lately, by our chance: "said 57, happened 42" over 136 bets. */
export interface Band {
  lo: number
  hi: number
  label: string
  bets: number
  said: number
  happened: number
}

const BANDS: [number, number, string][] = [
  [0, 0.5, 'Under 50%'],
  [0.5, 0.55, '50–55%'],
  [0.55, 0.6, '55–60%'],
  [0.6, 0.65, '60–65%'],
  [0.65, 0.7, '65–70%'],
  [0.7, 1.01, '70%+'],
]

/** Settled game bets ([our chance, book's, won 1/0], the lost-bet log's game_bets) by our chance. */
export function bandsOf(bets: number[][]): Band[] {
  return BANDS.map(([lo, hi, label]) => {
    const inside = bets.filter(([p]) => p >= lo && p < hi)
    const n = inside.length
    return {
      lo,
      hi,
      label,
      bets: n,
      said: n ? Math.round((100 * inside.reduce((a, [p]) => a + p, 0)) / n) : 0,
      happened: n ? Math.round((100 * inside.reduce((a, b) => a + (b[2] ?? 0), 0)) / n) : 0,
    }
  }).filter((b) => b.bets > 0)
}

/** The band a chance falls in, read as the ring shows it (59.6% is the ring's 60%: the 60–65 band). */
export const bandFor = (bands: Band[], chance: number): Band | null => {
  const shown = Math.round(chance * 100) / 100
  return bands.find((b) => shown >= b.lo && shown < b.hi) ?? null
}

/** What the lost-bet log measured sinks lost game bets, as each one's share of the miss (app/lostlog.py,
 *  five seasons 2021-22..2025-26): threes most of all, pace on totals only. */
export const SINKS: Record<'margin' | 'total', { kind: 'three' | 'pace' | 'ft' | 'else'; name: string; lo: number; hi: number }[]> = {
  margin: [
    { kind: 'three', name: 'Threes', lo: 50, hi: 63 },
    { kind: 'ft', name: 'Free throws', lo: 2, hi: 3 },
    { kind: 'else', name: 'Everything else', lo: 32, hi: 38 },
  ],
  total: [
    { kind: 'three', name: 'Threes', lo: 35, hi: 39 },
    { kind: 'pace', name: 'Pace', lo: 25, hi: 31 },
    { kind: 'ft', name: 'Free throws', lo: 2, hi: 3 },
    { kind: 'else', name: 'Everything else', lo: 32, hi: 38 },
  ],
}

/** The overs hold as days to draw: each day from its start to its end, with today's marked. */
export function holdDays(now: Date): { day: number; month: string | null; past: boolean; today: boolean }[] {
  const from = new Date(HOLD_OVERS.from)
  const to = new Date(HOLD_OVERS.to)
  const local = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const first = local(from)
  const last = local(to)
  const today = local(now).getTime()
  const out: { day: number; month: string | null; past: boolean; today: boolean }[] = []
  for (let d = first, i = 0; d <= last && i < 40; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1), i++) {
    out.push({
      day: d.getDate(),
      month: i === 0 || d.getDate() === 1 ? d.toLocaleDateString('en-US', { month: 'short' }) : null,
      past: d.getTime() < today,
      today: d.getTime() === today,
    })
  }
  return out
}

/** A game bet as its details draw it, on one axis: the home side's margin (home to the right, as the
 *  card's duel) for the handicap and the winner, points for the total. */
export interface BetView {
  stat: Stat
  market: string
  bet: string // "CHI +4.5", "CLE to win", "Over 236.5"
  odd: number
  chance: number // 0..1, the ring's
  need: number // whole percent
  back: number
  held: boolean
  post: number // the book's line on the axis (0 for the winner)
  ours: number // our number on the axis
  sd: number
  right: boolean // the bet wins to the right of the post
  /** The club each side of the post backs: [left, right]; null on a total. */
  sides: [string | null, string | null]
  sideNames: [string, string]
  postLabel: [string, string] // ["Book ", "CLE −4.5"]
  oursLabel: [string, string] // ["Ours ", "CLE by 3"]
  gap: number // |ours − post|
  sinks: 'margin' | 'total'
}

const by = (v: number, away: string, home: string) =>
  Math.abs(v) < 0.05 ? 'even' : `${v > 0 ? home : away} by ${one(Math.abs(v))}`

/** The details a game line can open, or null when it has nothing to show (no line, no price). A held
 *  over opens too: its chance and price as they would be, under the hold. */
export function betViewOf(l: Line, g: CompareGame, market: string, callMargin: number | null): BetView | null {
  if (l.ours == null) return null
  const held = !l.barem && l.stat !== 'WIN' && l.book != null && l.ours - l.book >= 0.05 && overHeld(l.stat, g.tip)
  const odd = l.barem?.odd ?? (held ? (l.price?.odd ?? null) : null)
  if (odd == null) return null
  const sd = spreadOf(l.stat)
  const { away, home } = g
  if (l.stat === 'WIN') {
    if (callMargin == null) return null
    const chance = l.barem?.sure ?? l.ours
    const right = l.team === home
    return {
      stat: l.stat,
      market,
      bet: `${l.team} to win`,
      odd,
      chance,
      need: needOf(odd),
      back: backOf(chance, odd),
      held: false,
      post: 0,
      ours: callMargin,
      sd,
      right,
      sides: [away, home],
      sideNames: [`${away} wins`, `${home} wins`],
      postLabel: ['', 'even'],
      oursLabel: ['Ours ', by(callMargin, away, home)],
      gap: Math.abs(callMargin),
      sinks: 'margin',
    }
  }
  if (l.book == null) return null
  if (l.stat === 'MAR') {
    const homeTerms = (v: number) => (l.team === home ? v : -v)
    const post = homeTerms(l.book) // the book's margin, home to the right
    const ours = homeTerms(l.ours)
    const side = l.barem?.side ?? (l.ours > l.book ? 'over' : 'under')
    const right = (side === 'over') === (l.team === home) // over: l.team beats the book's margin
    const chance = l.barem?.sure ?? normal(Math.abs(l.ours - l.book) / sd)
    const favHome = post > 0 || (post === 0 && l.team === home)
    const fav = favHome ? home : away
    const dog = favHome ? away : home
    const line = num1(Math.abs(l.book))
    // the two sides of the post: the favourite covering, or the other team with the points
    const favSide = `${fav} by ${Math.floor(Math.abs(l.book)) + 1}+`
    const dogSide = `${dog} +${line}`
    return {
      stat: l.stat,
      market,
      bet: l.barem?.label ?? (right === favHome ? `${fav} −${line}` : dogSide),
      odd,
      chance,
      need: needOf(odd),
      back: backOf(chance, odd),
      held: false,
      post,
      ours,
      sd,
      right,
      sides: [away, home],
      sideNames: favHome ? [dogSide, favSide] : [favSide, dogSide],
      postLabel: ['Book ', `${fav} −${line}`],
      oursLabel: ['Ours ', by(ours, away, home)],
      gap: Math.abs(ours - post),
      sinks: 'margin',
    }
  }
  // the total
  const lean = l.ours - l.book
  const chance = l.barem?.sure ?? normal(Math.abs(lean) / sd)
  const right = (l.barem?.side ?? (lean > 0 ? 'over' : 'under')) === 'over'
  return {
    stat: l.stat,
    market,
    bet: l.barem?.label ?? `${right ? 'Over' : 'Under'} ${num1(l.book)}`,
    odd,
    chance,
    need: needOf(odd),
    back: backOf(chance, odd),
    held,
    post: l.book,
    ours: l.ours,
    sd,
    right,
    sides: [null, null],
    sideNames: ['under', 'over'],
    postLabel: ['Book ', num1(l.book)],
    oursLabel: ['Ours ', num1(l.ours)],
    gap: Math.abs(lean),
    sinks: 'total',
  }
}

const num1 = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1))
