// Every Kupon of the night in one place (Can 2026-11-29, "which Kupon are we gonna rely on?"). The server builds
// the Kupons at every iddaa look and keeps a version of a kind whenever its picks change (POST
// /api/book-compare/kupons). At the first look after the cut (23:30 Istanbul, or the first tip when sooner) one
// last pass saves up to 3 of each kind it still trusts; those lead the slips and count. Before the cut the latest
// version leads, not fixed yet. The record (POST /api/book-compare/kupons/record) is one row per settled
// Kupon; it is banded here, by the Istanbul clock and by the stock the engine had. Comparison only.
import type { components } from '../api/schema'
import { COUPONS, couponOf } from './coupons'
import type { CouponKind, CouponSlot, Leg } from './coupons'
import type { CompareGame, Line, Stat } from './iddaaCompare'

export type KuponNight = components['schemas']['KuponNight']
export type KuponVersion = components['schemas']['KuponVersion']
export type KuponVersionLeg = components['schemas']['KuponLeg']
export type KuponStock = components['schemas']['KuponStock']
export type KuponRecord = components['schemas']['KuponRecord']
export type KuponRow = components['schemas']['KuponRow']
export type LeftOut = NonNullable<KuponVersion['left_out']>

/** The kinds the server builds, in the rail's order (Surprise last). */
export const KINDS = ['safe', 'players', 'surprise'] as const
export type NightKind = (typeof KINDS)[number]

const ms = (iso: string | null | undefined) => (iso ? Date.parse(iso) : NaN)

/** The cut has passed: the slips stop changing. */
export const cutPassed = (night: KuponNight, now: number) => night.cut != null && now >= ms(night.cut)

/** The last pass has run: it saved some versions or left some out (between the cut and the first look after
 *  it, nothing is marked yet). */
/** A Kupon of the night: every version but the empty one that ends a Highest Confidence rank (1-2) line. */
export const isKupon = (v: Pick<KuponVersion, 'legs' | 'rank'>) => v.legs.length > 0 || !v.rank

export const passRan = (night: KuponNight) => night.versions.some((v) => v.saved || v.left_out != null)

/** What a slip leads with. Once the pass has run: the Kupons it saved for the kind, oldest first (1 to 3),
 *  `pick` on the last one built. Before it: the kind's latest version on its own, not fixed. */
export interface Lead {
  kind: NightKind
  versions: KuponVersion[]
  fixed: boolean
  pick: number
  /** Once the pass has run and saved none of the kind: why, from its last version at the cut (untrusted: no
   *  picks worth their price; short: the night couldn't fill it, or what it built didn't hold up). Not
   *  'waiting': the player bets had their time (Nov 30 read "Waiting for player bets" with every game final). */
  none?: 'short' | 'untrusted'
}

export function leadsOf(night: KuponNight, now: number): Lead[] {
  const fixed = cutPassed(night, now) && passRan(night)
  const cut = ms(night.cut)
  return KINDS.map((kind) => {
    const mine = night.versions.filter((v) => v.kind === kind && ms(v.at) <= now)
    if (fixed) {
      const saved = mine.filter((v) => v.saved)
      if (saved.length) return { kind, versions: saved, fixed, pick: Math.max(0, saved.length - 1) }
      const last = mine.filter((v) => !v.rank && ms(v.at) <= cut).pop()
      return { kind, versions: [], fixed, pick: 0, none: last && !last.legs.length && last.why === 'untrusted' ? 'untrusted' : 'short' }
    }
    // between the cut and the pass, the slip holds what it showed at the cut
    const shown = cutPassed(night, now) ? mine.filter((v) => ms(v.at) <= cut) : mine
    // each rank's latest (Highest Confidence keeps up to 3 a look); the best one leads, more ones only with picks
    const latest = new Map<number, KuponVersion>()
    for (const v of shown) latest.set(v.rank ?? 0, v)
    const best = latest.get(0)
    const more = [...latest.entries()]
      .filter(([rank, v]) => rank > 0 && v.legs.length)
      .sort((a, b) => a[0] - b[0])
      .map(([, v]) => v)
    return { kind, versions: best ? (best.legs.length ? [best, ...more] : [best]) : [], fixed: false, pick: 0 }
  })
}

const STATS: Record<string, Stat> = {
  three_pm: '3PM',
  reb: 'REB',
  ast: 'AST',
  stl: 'STL',
  blk: 'BLK',
  pts: 'PTS',
  winner: 'WIN',
  margin: 'MAR',
}
/** A saved match bet (Highest Confidence's winner or handicap): name is the bet in words ("PHI to win",
 *  "BOS +4.5"), team the team it names, n the points that team gets (0 to win, −4.5 giving them). */
export const isMatchLeg = (l: Pick<KuponVersionLeg, 'stat'>) => l.stat === 'winner' || l.stat === 'margin'
/** The page's stat for a leg's ('pts' or 'PTS'). */
export const statOf = (s: string): Stat => STATS[s.toLowerCase()] ?? (s.toUpperCase() as Stat)

/** A leg's key across versions: the same player, stat and rung is the same pick. */
export const pickKey = (l: Pick<KuponVersionLeg, 'game_id' | 'name' | 'stat' | 'n'>) =>
  `${l.game_id}-${l.name}-${l.stat.toLowerCase()}-${l.n}`

/** The page's line for a saved leg (its odds and our chance stay as the version had them). A player whose bets
 *  were pulled since is no longer among the lines: he gets a line of his own on his game. */
function lineOf(l: KuponVersionLeg, lines: Line[], games: CompareGame[]): Line {
  const stat = statOf(l.stat)
  const hit = lines.find(
    (x) => x.kind === 'player' && x.game.game_id === l.game_id && x.stat === stat && (x.playerId === l.player_id || x.name === l.name),
  )
  if (hit) return hit
  const game: CompareGame = games.find((g) => g.game_id === l.game_id) ?? {
    game_id: l.game_id,
    away: '',
    home: l.team,
    tip: l.tip,
    checked: '',
    status: l.result ? 'final' : 'scheduled',
    away_score: null,
    home_score: null,
    markets: [],
    players: [],
  }
  return {
    id: `${l.game_id}-${l.name}-${l.stat.toLowerCase()}`,
    kind: 'player',
    stat,
    name: l.name,
    initials: l.name
      .split(' ')
      .map((w) => w[0])
      .join(''),
    playerId: l.player_id,
    team: l.team,
    game,
    gameLabel: `${game.away} @ ${game.home}`,
    ours: null,
    book: null,
    actual: l.actual,
    gap: null,
    score: 0,
    oursHit: null,
    bookHit: null,
    closer: null,
    by: null,
    band: 0,
    bookTeam: '',
    won: '',
    other: '',
    ladder: [],
    rungs: [],
    shortRungs: 0,
    rungCloser: null,
    price: null,
    barem: null,
    played: l.result == null ? null : l.result !== 'void',
    tipped: game.status !== 'scheduled',
    why: null,
    build: null,
  }
}

/** The page's game line for a saved match bet: the game's winner or handicap row when it still exists, else
 *  one of its own on the game (the bet's words stay as saved). */
function gameLineOf(l: KuponVersionLeg, lines: Line[], games: CompareGame[]): Line {
  const stat = statOf(l.stat)
  const hit = lines.find((x) => x.kind === 'game' && x.game.game_id === l.game_id && x.stat === stat)
  const base = lineOf({ ...l, stat: 'pts' }, [], games)
  const game = hit?.game ?? base.game
  return (
    hit ?? {
      ...base,
      id: `${l.game_id}-${l.stat}-${l.team}`,
      kind: 'game',
      stat,
      name: `${game.away} @ ${game.home}`,
      initials: '',
      playerId: null,
      gameLabel: `${game.away} @ ${game.home}`,
      actual: null,
      played: null,
    }
  )
}

export function legsOf(v: KuponVersion, lines: Line[], games: CompareGame[]): Leg[] {
  return v.legs.map((l) => {
    if (isMatchLeg(l)) {
      const line = gameLineOf(l, lines, games)
      return {
        id: line.id,
        line,
        kind: 'game',
        stat: line.stat,
        gameId: l.game_id,
        bet: l.name,
        at: line.barem?.at ?? 0,
        odd: l.odd,
        chance: l.ours,
        result: l.result ?? null,
      }
    }
    const line = lineOf(l, lines, games)
    return {
      id: `${line.id}-${l.n}`,
      line,
      kind: 'player',
      stat: line.stat,
      gameId: l.game_id,
      bet: `${l.n}+`,
      at: l.n,
      odd: l.odd,
      chance: l.ours,
      result: l.result ?? null,
    }
  })
}

/** A rail slot for one version, in the shape the slips already take. No version: the kind's player bets are
 *  still to come (before the cut) or none was saved (after it). */
export function slotOf(
  kind: NightKind,
  v: KuponVersion | null,
  lines: Line[],
  games: CompareGame[],
  none?: Lead['none'],
): CouponSlot {
  const spec = COUPONS.find((c) => c.kind === kind)!
  if (!v) return { spec, coupon: null, alts: [], why: none ?? 'waiting', same: null }
  if (!v.legs.length) return { spec, coupon: null, alts: [], why: v.why ?? 'short', same: null }
  const coupon = couponOf(spec, legsOf(v, lines, games))
  // the chance as the server built it (its legs are rounded to 0.1%)
  if (v.chance != null) coupon.chance = v.chance
  // more Kupons of the kind are the slip's tabs (its Lead), not alts
  return { spec, coupon, alts: [], why: null, same: (v.same as CouponKind | null) ?? null }
}

// ---------- the night grid: rows by look time, a column per kind ----------

export type PickState = 'kept' | 'new' | 'dropped'
export interface CellPick {
  leg: KuponVersionLeg
  state: PickState
}
export interface Cell {
  v: KuponVersion
  /** Its picks against the kind's version before it: new ones, kept ones, then the ones it dropped. */
  picks: CellPick[]
  /** Built after the cut: it can never be saved. */
  late: boolean
  /** A near copy: the saved version of its kind it copies most. */
  copyOf: KuponVersion | null
  /** Its numbers at the last pass, [odds, chance], when our chance moved DRIFT points or more. */
  drift: [number, number] | null
}
export interface Row {
  at: number
  iso: string
  stock: KuponStock
  /** A look may build several of a kind (Highest Confidence ranks 1-3, Can 2026-11-29 04:05), in build order. */
  cells: Partial<Record<NightKind, Cell[]>>
}
export type MarkKind = 'cut' | 'tip' | 'now'
/** A line across the grid: it sits before row `before` (rows.length: after the last). */
export interface Mark {
  kind: MarkKind
  at: number
  before: number
}

/** Points our chance must move by at the pass to be shown beside a version. */
export const DRIFT = 2

const shared = (a: KuponVersion, b: KuponVersion) => {
  const keys = new Set(a.legs.map(pickKey))
  return b.legs.filter((l) => keys.has(pickKey(l))).length
}

export function gridOf(night: KuponNight, now: number, live: boolean): { rows: Row[]; marks: Mark[] } {
  const cut = ms(night.cut)
  const shown = night.versions.filter((v) => isKupon(v) && ms(v.at) <= now).sort((a, b) => ms(a.at) - ms(b.at) || a.id - b.id)
  const rows: Row[] = []
  // each version is read against its kind and rank's last version of an earlier look (versions of one look are
  // siblings: Highest Confidence's ranks)
  const prev: Record<string, KuponVersion> = {}
  const look: Record<string, KuponVersion> = {}
  let lookAt = NaN
  for (const v of shown) {
    const t = ms(v.at)
    if (t !== lookAt) {
      Object.assign(prev, look)
      lookAt = t
    }
    let row = rows.find((r) => r.at === t)
    if (!row) {
      row = { at: t, iso: v.at, stock: v.stock, cells: {} }
      rows.push(row)
    }
    const kind = v.kind as NightKind
    const line = `${kind}:${v.rank ?? 0}`
    const was = prev[line]
    const before = new Set((was?.legs ?? []).map(pickKey))
    const now_ = new Set(v.legs.map(pickKey))
    const picks: CellPick[] = [
      ...v.legs.map((leg) => ({ leg, state: (was && !before.has(pickKey(leg)) ? 'new' : 'kept') as PickState })),
      // a Kupon that couldn't be filled drops nothing: its slip just has no picks
      ...(v.legs.length ? (was?.legs ?? []).filter((l) => !now_.has(pickKey(l))).map((leg) => ({ leg, state: 'dropped' as PickState })) : []),
    ]
    const copyOf =
      v.left_out === 'copy'
        ? (night.versions
            .filter((o) => o.kind === v.kind && o.saved && !o.same && o.id !== v.id)
            .sort((a, b) => shared(v, b) - shared(v, a))[0] ?? null)
        : null
    // the pass's numbers, when our chance moved by DRIFT points or more (smaller moves are the night's noise)
    const drift =
      v.now && v.chance != null && Math.abs(Math.round(v.now[1] * 100) - Math.round(v.chance * 100)) >= DRIFT
        ? ([v.now[0], v.now[1]] as [number, number])
        : null
    ;(row.cells[kind] ??= []).push({ v, picks, late: Number.isFinite(cut) && t > cut, copyOf, drift })
    if (v.legs.length) look[line] = v
  }
  const marks: Mark[] = []
  const place = (kind: MarkKind, at: number) => {
    if (!Number.isFinite(at)) return
    const i = rows.findIndex((r) => r.at > at)
    marks.push({ kind, at, before: i < 0 ? rows.length : i })
  }
  // the cut shows once it is near (the evening's grid ends at it), the first tip once it has passed
  if (Number.isFinite(cut)) place('cut', cut)
  const tip = ms(night.first_tip)
  if (Number.isFinite(tip) && tip <= now && tip !== cut) place('tip', tip)
  if (live) place('now', now)
  marks.sort((a, b) => a.at - b.at)
  return { rows, marks }
}

/** Saved versions shown tonight (a twin of a saved Kupon counts with its own kind). */
export const savedOf = (night: KuponNight, now: number) =>
  night.versions.filter((v) => v.saved && ms(v.at) <= now)

// ---------- the closed strip: one dot per version along the night ----------

export interface Tick {
  id: number
  x: number // 0-1 along the night
  stack: number // its place among the versions built at the same look
  saved: boolean
  out: boolean
  late: boolean
}
export interface Strip {
  ticks: Tick[]
  cut: number | null
  now: number | null
}

/** The night from its first look to Now (or its last look), with room either side; the cut always inside. */
export function stripOf(night: KuponNight, now: number, live: boolean): Strip {
  const shown = night.versions.filter((v) => isKupon(v) && ms(v.at) <= now)
  const cut = ms(night.cut)
  const times = shown.map((v) => ms(v.at))
  if (Number.isFinite(cut)) times.push(cut)
  if (live) times.push(now)
  if (!times.length) return { ticks: [], cut: null, now: null }
  const Q = 900e3
  const from = Math.floor(Math.min(...times) / Q) * Q - Q
  const to = Math.max(Math.ceil(Math.max(...times) / Q) * Q + Q, from + 16 * Q)
  const x = (t: number) => (t - from) / (to - from)
  const seen = new Map<number, number>()
  const ticks = shown.map((v) => {
    const t = ms(v.at)
    const stack = seen.get(t) ?? 0
    seen.set(t, stack + 1)
    return { id: v.id, x: x(t), stack, saved: v.saved, out: v.left_out != null, late: Number.isFinite(cut) && t > cut }
  })
  return { ticks, cut: Number.isFinite(cut) ? x(cut) : null, now: live ? x(now) : null }
}

// ---------- why the last pass left a version out ----------

/** One word (two at most) for the reason, then the long form for screen readers. */
export const LEFT_OUT: Record<LeftOut, { word: string; long: string }> = {
  game: { word: 'One game', long: "two players of one game: iddaa won't combine them" },
  gone: { word: 'Gone', long: 'a pick was off the board at the pass' },
  odds: { word: 'Odds fell', long: 'its odds fell by the pass' },
  chance: { word: 'Chance fell', long: 'our chance fell by the pass' },
  doubt: { word: 'Injury tag', long: 'a player had an injury tag at the pass' },
  far: { word: 'Book far', long: 'the book read a player far lower than we did' },
  weaker: { word: 'Weaker', long: "its chance was under 90% of the kind's best" },
  untrusted: { word: 'Unfair price', long: 'a pick was priced under what our chance is worth' },
  copy: { word: 'Copy', long: 'a near copy of a saved one' },
  full: { word: 'Full', long: 'three of its kind were already saved' },
}

// ---------- the record: bands by the Istanbul clock and by stock ----------

export type BandBy = 'time' | 'stock'
export interface Band {
  key: string
  label: string
  n: number
  wins: number
  said: number // our mean chance
  won: number // the share that won
  need: number // the share its odds needed to break even: Kupons / their summed odds
  units: number // net at one unit each
}

const IST = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
/** Minutes past midnight on the Istanbul clock. */
export function istanbulMinutes(iso: string): number {
  const [h, m] = IST.format(new Date(iso)).split(':').map(Number)
  return h * 60 + m
}

/** Which clock band a row falls in: before 21:00, 21:00 to the cut, the cut to the first tip, after the tip. */
export function timeBand(r: Pick<KuponRow, 'at' | 'to_cut' | 'to_first_tip'>): string {
  if (r.to_first_tip <= 0) return 'tip'
  if (r.to_cut <= 0) return 'cut'
  const m = istanbulMinutes(r.at)
  // the evening runs from noon; before the cut nothing is built after midnight
  return m >= 12 * 60 && m < 21 * 60 ? 'early' : 'late'
}

/** The share of the open games with player bets posted. */
export const shareOf = (s: KuponStock) => (s.open > 0 ? s.priced / s.open : 0)

export function stockBand(r: Pick<KuponRow, 'stock'>): string {
  const s = shareOf(r.stock)
  return s >= 1 ? 'all' : s >= 0.5 ? 'half' : 'few'
}

const TIME_BANDS: { key: string; label: string }[] = [
  { key: 'early', label: 'Before 21:00' },
  { key: 'late', label: '21:00 to the cut' },
  { key: 'cut', label: 'The cut to the first tip' },
  { key: 'tip', label: 'After the first tip' },
]
const STOCK_BANDS: { key: string; label: string }[] = [
  { key: 'few', label: 'Under half the games' },
  { key: 'half', label: 'Half the games or more' },
  { key: 'all', label: 'Every game' },
]

export function sumOf(key: string, label: string, rows: KuponRow[]): Band {
  const sorted = [...rows].sort((a, b) => a.at.localeCompare(b.at))
  const n = sorted.length
  const wins = sorted.filter((r) => r.result === 'won').length
  const odds = sorted.reduce((a, r) => a + r.odds, 0)
  return {
    key,
    label,
    n,
    wins,
    said: n ? sorted.reduce((a, r) => a + r.chance, 0) / n : 0,
    won: n ? wins / n : 0,
    need: odds > 0 ? n / odds : 0,
    units: sorted.reduce((a, r) => a + (r.result === 'won' ? (r.paid ?? r.odds) - 1 : -1), 0),
  }
}

/** The record's bands, in the night's order; empty bands are left out. */
export function bandsOf(rows: KuponRow[], by: BandBy): Band[] {
  if (by === 'time')
    return TIME_BANDS.map((b) => sumOf(b.key, b.label, rows.filter((r) => timeBand(r) === b.key))).filter((b) => b.n > 0)
  return STOCK_BANDS.map((b) => sumOf(b.key, b.label, rows.filter((r) => stockBand(r) === b.key))).filter((b) => b.n > 0)
}

/** The Kupons that counted: the ones the pass saved. */
export const savedBand = (rows: KuponRow[]): Band => sumOf('saved', 'Saved', rows.filter((r) => r.saved))
