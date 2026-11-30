// The Kupon wires of Our Estimates (Hard Light): the night's games in tip order are columns, and a Kupon is
// one wire strung across them through its picks. Current runs as far as its picks have landed, stops dead at
// a pick that lost, and is a hollow promise ahead of Now.
import type { Coupon, Leg } from './coupons'
import { phaseOf } from './gameStage'
import { gotLine } from './iddaaCompare'
import type { CompareGame, Line, QuarterBet, Stat } from './iddaaCompare'
import { gotText, pickSide, quarterLabel, sideLabel } from './quarterBets'

/** hit / miss: settled. sat: the player sat out, so the pick counts 1.00 and the current runs on.
 *  live: his game is on. wait: still to tip. off: still open, on a Kupon another pick already lost. */
export type PickState = 'hit' | 'miss' | 'sat' | 'live' | 'wait' | 'off'

export interface WirePick {
  leg: Leg
  /** Where it sits along the wire, 0 to 1 across the night's games. */
  x: number
  state: PickState
}

export interface WireSeg {
  from: number
  to: number
  /** run: current has run here. ghost: still to come. dead: after the pick that lost it. */
  kind: 'run' | 'ghost' | 'dead'
}

export interface Wire {
  picks: WirePick[]
  segs: WireSeg[]
}

/** The night's games in tip order (the columns), the night's own order kept between equal tips. */
export function tipOrder(games: CompareGame[]): CompareGame[] {
  return [...games].sort((a, b) => new Date(a.tip).getTime() - new Date(b.tip).getTime())
}

/** Where Now stands between the columns: how many of the games (in tip order) have tipped. Null once
 *  every game is final: the night is over and has no Now. */
export function nowColumn(games: CompareGame[], now: Date = new Date()): number | null {
  if (!games.length || games.every((g) => phaseOf(g, now) === 'final')) return null
  return games.filter((g) => phaseOf(g, now) !== 'next').length
}

function stateOf(leg: Leg, lost: boolean, game: CompareGame, now: Date): PickState {
  if (leg.result === 'won') return 'hit'
  if (leg.result === 'lost') return 'miss'
  if (leg.result === 'void') return 'sat'
  if (lost) return 'off'
  return phaseOf(game, now) === 'next' ? 'wait' : 'live'
}

/** One Kupon as a wire over `games` (tip order). Picks of the same game share its column, evenly spaced. */
export function wireOf(coupon: Coupon, games: CompareGame[], now: Date = new Date()): Wire {
  const n = games.length
  const col = (l: Leg) => games.findIndex((g) => g.game_id === l.gameId)
  const legs = coupon.legs.filter((l) => col(l) >= 0)
  const picks: WirePick[] = legs
    .map((leg) => {
      const c = col(leg)
      const mates = legs.filter((l) => col(l) === c)
      const x = (c + (mates.indexOf(leg) + 1) / (mates.length + 1)) / n
      return { leg, x, state: stateOf(leg, coupon.result === 'lost', games[c], now) }
    })
    .sort((a, b) => a.x - b.x)

  const nowX = (nowColumn(games, now) ?? n) / n
  const segs: WireSeg[] = []
  const seg = (from: number, to: number, kind: WireSeg['kind']) => {
    if (to - from < 1e-9) return
    const last = segs[segs.length - 1]
    if (last && last.kind === kind && Math.abs(last.to - from) < 1e-9) last.to = to
    else segs.push({ from, to, kind })
  }
  let x0 = 0
  let dead = false
  let pending = false
  const stops: { x: number; state: PickState | 'end' }[] = [...picks, { x: 1, state: 'end' }]
  for (const p of stops) {
    if (dead) seg(x0, p.x, 'dead')
    else if (pending) seg(x0, p.x, 'ghost')
    else if (p.state === 'wait' || p.state === 'off' || (p.state === 'end' && coupon.result !== 'won')) {
      // current has run up to Now, never past the pick it still waits on
      const mid = Math.min(Math.max(nowX, x0), p.x)
      seg(x0, mid, 'run')
      seg(mid, p.x, 'ghost')
    } else seg(x0, p.x, 'run')
    if (p.state === 'miss') dead = true
    if (p.state === 'live' || p.state === 'wait' || p.state === 'off') pending = true
    x0 = p.x
  }
  return { picks, segs }
}

const SHORT: Partial<Record<Stat, string>> = { PTS: 'pts', REB: 'reb', AST: 'ast', STL: 'stl', BLK: 'blk', '3PM': '3pm' }

/** "15+ pts", "CHA to win": the bet as it is written on a wire. */
export function wireBet(leg: Leg): string {
  const unit = leg.kind === 'player' ? SHORT[leg.stat] : null
  return unit ? `${leg.bet} ${unit}` : leg.bet
}

/** Under the bet: what the game gave it ("22 pts", "112-116", "sat out"), or our chance while it is open. */
export function wireNote(leg: Leg): string {
  const line: Line = leg.line
  const g = line.game
  if (leg.result === 'void') return 'sat out'
  if (leg.kind === 'game') {
    if (g.away_score != null && g.home_score != null && (g.status !== 'scheduled' || leg.result != null))
      return `${g.away_score}-${g.home_score}`
  } else if (leg.result != null && line.actual != null) {
    return `${Math.round(line.actual * 10) / 10} ${SHORT[leg.stat] ?? ''}`.trim()
  }
  return `${Math.round(leg.chance * 100)}%`
}

/** The game picks of one game for the foot of the board: its three bets (hit, miss, live or still to
 *  tip), then one small mark for every quarter bet with value. */
export function gameMarks(game: CompareGame, bets: Line[], now: Date = new Date()): PickState[] {
  const phase = phaseOf(game, now)
  const open: PickState = phase === 'next' ? 'wait' : phase === 'live' ? 'live' : 'off'
  return bets.map((l) => (l.oursHit == null ? open : l.oursHit ? 'hit' : 'miss'))
}

/** One game pick, spelled out: what was bet, at what price, and what the game gave it. */
export interface PickDetail {
  id: string
  state: PickState
  /** The market: "Handicap", "Total points", "1st quarter winner". */
  kind: string
  /** The bet as the book writes it: "MIA −3.5", "Over 224.5", "MIA to win". */
  bet: string
  odd: number | null
  /** What the game gave it, once played: "MIA −5", "243". */
  got: string | null
  /** A quarter or first-half bet with value (the small marks). */
  quarter: boolean
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** A game's picks in the order of its marks: its bets by market (`kinds` names each), then every quarter
 *  bet with value. */
export function gameDetails(
  game: CompareGame,
  bets: Line[],
  quarters: QuarterBet[],
  kinds: Partial<Record<Stat, string>>,
  now: Date = new Date(),
): PickDetail[] {
  const phase = phaseOf(game, now)
  const open: PickState = phase === 'next' ? 'wait' : phase === 'live' ? 'live' : 'off'
  const said = (got: string | null) => got?.replace(/^Got (a )?/, '') ?? null
  return [
    ...gameMarks(game, bets, now).map((state, i): PickDetail => {
      const l = bets[i]
      return {
        id: `${l.stat}${i}`,
        state,
        kind: kinds[l.stat] ?? l.stat,
        bet: l.barem?.label ?? '',
        odd: l.barem?.odd ?? null,
        got: state === 'hit' || state === 'miss' ? said(gotLine(l)) : null,
        quarter: false,
      }
    }),
    ...quarters.map((b, i): PickDetail => {
      const { when, what } = quarterLabel(b, game)
      return {
        id: `q${i}`,
        state: b.hit == null ? open : b.hit ? 'hit' : 'miss',
        kind: cap(`${when} ${what}`),
        bet: b.pick ? sideLabel(b, b.pick, game) : '',
        odd: pickSide(b)?.odd ?? null,
        got: b.hit == null ? null : said(gotText(b, game)),
        quarter: true,
      }
    }),
  ]
}
