// Our Estimates: the sportsbook's lines (iddaa) beside ours, and once the games are final, what
// happened. Each side is judged against the result, never by which side of iddaa's line it fell
// (Can 2026-11-21: "we're trying to match the actual score"). The server judges; this file shapes
// its answer into the page's rows.

export type Closer = 'ours' | 'book' | 'tie'

/** Why a settled number landed where it did against ours (the server's app/lostlog.py, Can
 *  2026-11-22: "understand why we couldn't estimate it"): the biggest piece of the miss. */
export interface LossReason {
  cause: 'luck' | 'pace' | 'minutes' | 'late_news' | 'other'
  piece: string
  points: number
  text: string // "NO made 8 of 35 threes (we expected 36%)"
}

interface Judged {
  ours: number | null
  book: number | null
  actual: number | null
  gap: number | null
  ours_hit: boolean | null
  book_hit: boolean | null
  closer: Closer | null
  why?: LossReason | null
}

/** One thing this game moved his number by, for this stat (the server's analysis/gamebox.py). */
export interface BuildReason {
  kind: string
  text: string // "Against BKN", "Miller and Knueppel out"
  minutes: number
  change: number
}

/** How our number for a player's stat was built, saved at his last look before tip (Can 2026-11-28,
 *  a "why" for every Kupon bet): usual + reasons + trees + rest = line, and his last games of it. */
export interface BetBuild {
  line: number
  usual: number | null
  usual_minutes: number | null
  minutes: number | null
  reasons: BuildReason[]
  trees: number
  rest: number
  recent: number[] // newest first
  recent_minutes: number[]
  /** Teammates who may sit and move this stat, most minutes first (absent from older servers). */
  worlds?: BetWorld[]
}

/** A teammate with a day-to-day tag who may sit: our number in his two worlds, everything else as it
 *  is in our number, so line = (1 - sits) x if_plays + sits x if_sits. */
export interface BetWorld {
  player_id: number
  name: string
  sits: number // his chance to sit as seen before tip, 0-1
  if_plays: number
  if_sits: number
  minutes: number // minutes more for this player if he sits
  played: boolean | null // once final: did he play
}

/** One of the book's "n+" rungs: its decimal odds and the chance they read as (margin taken out). */
export interface CompareRung {
  n: number
  odd: number
  book: number
  ours: number | null
  value: number | null
  hit: boolean | null
  /** On rungs ours gives 3% or less: ours with the moonshot watch's shift for his night (shown on the
   *  ladder; value, Kupons and the value picks keep ours). */
  stretched?: number | null
  /** For each of build.worlds, in its order: our chance if he plays and if he sits. */
  worlds?: [number, number][]
}

export interface ComparePlayer extends Judged {
  name: string
  player_id: number | null
  team: string
  stat: 'three_pm' | 'reb' | 'ast' | 'stl' | 'blk' | 'pts'
  played: boolean | null
  ladder: [number, number][]
  /** The same rungs with odds, our chance and value (absent from servers before the rungs). */
  rungs?: CompareRung[]
  best_value?: number | null
  /** Whose rung chances read the result better (Brier score); None until the result. */
  rung_closer?: Closer | null
  /** How our number was built (absent from servers before it, and from nights saved before it). */
  build?: BetBuild | null
}

/** One of the book's prices for a game market, from our pick's side (pick/other) or the line's
 *  (over/under). */
export interface CompareOdd {
  side: 'pick' | 'other' | 'over' | 'under'
  odd: number
}

export interface CompareMarket extends Judged {
  market: 'winner' | 'margin' | 'total' | 'team_pts'
  team: string
  book_team: string
  won: string
  odds?: CompareOdd[]
}

export interface CompareGame {
  game_id: number
  away: string
  home: string
  tip: string
  checked: string
  status: 'scheduled' | 'live' | 'final'
  away_score: number | null
  home_score: number | null
  markets: CompareMarket[]
  players: ComparePlayer[]
  estimates?: CompareEstimate[] // our line for every player expected to play 10+ minutes (the match card)
  /** iddaa's quarter and first-half bets beside our quarter numbers (lib/quarterBets.ts). Older servers send none. */
  quarters?: QuarterBet[]
}

/** One side of a quarter or first-half bet: its price, our chance, the book's (cut taken out), and value. */
export interface QuarterSide {
  side: 'under' | 'over' | 'home' | 'away' | 'tie'
  odd: number
  ours: number
  book: number
  /** our chance x the price, less 1: over 0 is an edge */
  value: number
}

export type QuarterMarket = 'q_total' | 'q_winner' | 'h1_total' | 'h1_margin' | 'h1_home' | 'h1_away'

/** A quarter or first-half bet (POST /api/book-compare, each game's `quarters`). */
export interface QuarterBet {
  market: QuarterMarket
  /** the quarter, 1-4; 0 for the first half */
  period: number
  /** iddaa's main line (the home handicap for h1_margin); none for a winner */
  line: number | null
  /** our number: points, or the home margin for winners and handicaps */
  ours: number
  sides: QuarterSide[]
  /** the side we lean to; none when the book prices it at MIN_ODD or under */
  pick: string | null
  edge: number | null
  actual: number | null
  result: string | null
  hit: boolean | null
}

export interface QuarterRecordSums {
  bets: number
  won: number
  ours: number | null
  book: number | null
  /** units back less units staked, one unit a pick */
  returned: number
  /** how often they had to win to break even at their odds */
  need?: number | null
}

/** One night of the quarter trial: every settled pick, and the value picks alone. */
export interface QuarterNight {
  date: string
  bets: number
  won: number
  returned: number
  edge_bets: number
  edge_won: number
  edge_returned: number
}

/** The Kupons trial: quarter picks stay out of Kupons until the value picks beat the price. */
export interface QuarterTrial {
  start: string
  review: string
  series: QuarterNight[]
}

/** The settled quarter picks across the record's nights: all of them, and the ones with value. */
export interface QuarterRecord {
  all: QuarterRecordSums
  edge: QuarterRecordSums
  by_market: Record<string, { all: QuarterRecordSums; edge: QuarterRecordSums }>
  /** the same by the picked side's price: "under 1.50", "1.50-1.79", "1.80-2.19", "2.20+" */
  by_odds?: Record<string, { all: QuarterRecordSums; edge: QuarterRecordSums }>
  trial?: QuarterTrial | null
}

/** Our line for a player before the book posts a bet on him (its player bets mostly come after 19:00
 *  Turkey time), with what he did once the game is final. */
export interface CompareEstimate {
  name: string
  player_id: number
  team: string
  priced?: boolean // iddaa has a player bet on him
  minutes: number
  pts: number
  reb: number
  ast: number
  stl: number
  blk: number
  three_pm: number
  played: boolean | null
  actual: Record<string, number> | null
}

export interface CompareTally {
  stat: string
  lines: number
  compared: number
  median_gap: number | null
  ours_above: number
  judged: number
  ours_hits: number
  book_hits: number
  ours_closer: number
  book_closer: number
  level: number
  ours_miss: number | null
  book_miss: number | null
  /** Settled player rungs, and each side's Brier score over them (lower is better). */
  rungs?: number
  ours_rung_score?: number | null
  book_rung_score?: number | null
  ours_rung_closer?: number
  book_rung_closer?: number
  /** Settled rungs with value over 0 by our chance, how many landed, and one unit on each: net units. */
  value_picks?: number
  value_hits?: number
  value_return?: number
}

/** POST /api/book-compare/record: the latest saved nights as one record of the player rungs. Written
 *  by hand from the API schema (BookRecord) until the generated schema ships it. */
export interface BookRecord {
  season: number
  /** Saved nights read. */
  nights: number
  /** Settled rungs with both chances. */
  rungs: number
  /** Brier scores over those rungs (lower is better); the book's with its margin taken out. */
  ours_score: number | null
  book_score: number | null
  picks: RecordPicks[]
  calibration: RecordBucket[]
  /** One line per night, oldest first. Optional: older servers send none. */
  series?: RecordNight[]
  /** The quarter and first-half picks, settled. Optional: older servers send none. */
  quarters?: QuarterRecord | null
  /** Seeds dropped from trial whose part of Our Estimates is hidden ('quarter': each game's quarter bets and
   *  the trial strip; api app/seeds.py ON_ESTIMATES). Optional: older servers send none. */
  seeds_off?: string[]
  /** What the book keeps (api #201): each kind of bet's usual payback and every player rung by odds band.
   *  Optional: older servers send none. */
  cut?: BookCut
}

/** The book's cut on the saved nights: game markets by kind, player rungs by odds band. */
export interface BookCut {
  markets: CutMarket[]
  bands: CutBand[]
}

/** One kind of game bet: how many were offered and their middle overround and payback (1 / overround). */
export interface CutMarket {
  /** two_way, three_way, combo, margin_bands, half_full, top_quarter, total_ranges, many. */
  family: string
  markets: number
  overround: number
  payback: number
}

/** Every settled player rung in one odds band, one unit on each at the book's odds. */
export interface CutBand {
  odds_from: number
  /** null: and up. */
  odds_to: number | null
  rungs: number
  hits: number
  /** Our average chance on those rungs. */
  ours: number | null
  /** The chance the odds read as, the cut left in. */
  implied: number | null
  net: number
}

/** Value picks (settled rungs with value over 0 by our chance) for one stat and odds band. */
export interface RecordPicks {
  /** three_pm, reb, ast, stl, blk, pts or all. */
  stat: string
  odds_from: number
  /** null: and up. */
  odds_to: number | null
  picks: number
  hits: number
  /** Our average chance on those picks. */
  said: number
  /** One unit on each at the book's odds: net units. */
  net: number
}

/** One chance bucket for one side: what it said on average and how often the rung was reached. */
export interface RecordBucket {
  side: 'ours' | 'book'
  chance_from: number
  chance_to: number
  rungs: number
  said: number
  happened: number
}

/** One value pick of a night (api: record series legs): the rung he needed, its odds and what he got. */
export interface RecordLeg {
  name: string
  player_id: number | null
  /** ESPN pro team id. */
  team: number | null
  game_id?: number | null
  /** three_pm, reb, ast, stl, blk or pts. */
  stat: string
  /** The rung: he needed n or more. */
  n: number
  odd: number
  ours: number
  hit: boolean
  actual: number | null
}

export interface RecordNight {
  day: number | null
  /** The night has results; false before tip-off. */
  settled: boolean
  picks: number
  hits: number
  net: number
  /** Sum of the picks' value: what our chances expected them to make. */
  marked: number
  players: number
  /** Odds of the biggest pick that landed. */
  top_hit: number | null
  /** Every pick on its own (older servers send none). */
  legs?: RecordLeg[]
}

export interface BookCompare {
  season: number
  day: number | null
  date: string | null
  days: number[]
  nights: { day: number; date?: string | null; games: number }[]
  bands: Record<string, number>
  look: { checked: string | null; ok: boolean | null; error: string | null; games: number; matched: number }
  games: CompareGame[]
  tally: CompareTally[]
}

export type Stat = '3PM' | 'REB' | 'AST' | 'STL' | 'BLK' | 'PTS' | 'WIN' | 'MAR' | 'TOT' | 'TEAM'
export const PLAYER_STATS: Stat[] = ['3PM', 'REB', 'AST', 'STL', 'BLK', 'PTS'] // the site's stat order
export const GAME_STATS: Stat[] = ['WIN', 'MAR', 'TOT', 'TEAM']
export const STAT_NAME: Record<Stat, string> = {
  '3PM': '3PM',
  REB: 'Rebounds',
  AST: 'Assists',
  STL: 'Steals',
  BLK: 'Blocks',
  PTS: 'Points',
  WIN: 'Winner',
  MAR: 'Margin',
  TOT: 'Total',
  TEAM: 'Team points',
}
export const STAT_UNIT: Record<Stat, string> = {
  '3PM': 'threes',
  REB: 'rebounds',
  AST: 'assists',
  STL: 'steals',
  BLK: 'blocks',
  PTS: 'points',
  WIN: '',
  MAR: 'points',
  TOT: 'points',
  TEAM: 'points',
}
const FROM_API: Record<string, Stat> = {
  three_pm: '3PM',
  reb: 'REB',
  ast: 'AST',
  stl: 'STL',
  blk: 'BLK',
  pts: 'PTS',
  winner: 'WIN',
  margin: 'MAR',
  total: 'TOT',
  team_pts: 'TEAM',
}
const BAND_KEY: Record<Stat, string> = {
  '3PM': 'three_pm',
  REB: 'reb',
  AST: 'ast',
  STL: 'stl',
  BLK: 'blk',
  PTS: 'pts',
  WIN: '',
  MAR: 'margin',
  TOT: 'total',
  TEAM: 'team_pts',
}
/** Odds at or under this are the book closing a near-certainty, not a price to show (Can 2026-11-21 set
 *  1.33; Can 2026-12-12: "odds over 1.24", so the surer rungs priced 1.25-1.33 count too). */
export const MIN_ODD = 1.24

/** The book's price beside its number: the rung nearest its line for a player (or its top rung when
 *  ours is past it), and for a game the side we lean to (our pick, or over/under the line). */
export interface Price {
  label: string
  odd: number
  top: boolean // a player's highest priced rung, and our number is past it
  n?: number // a player's rung
  fair?: number | null // game lines: the chance the book's own two prices read as, its cut taken out
}

/** Winner gaps are chances: 20 points of chance count as one band when ranking. */
export const WIN_BAND = 0.2
/** A row's band grows to full width at this share of a band (the same scale on the field). */
export const FULL_AT = 0.6

export function statOf(key: string): Stat {
  return FROM_API[key] ?? 'PTS'
}

export function bandOf(stat: Stat, bands: Record<string, number>): number {
  return stat === 'WIN' ? WIN_BAND : (bands[BAND_KEY[stat]] ?? 1)
}

/** One row of the page: a player's stat or one of a game's markets. */
export interface Line {
  id: string
  kind: 'player' | 'game'
  stat: Stat
  name: string // the player, or "MIL @ PHI"
  initials: string
  playerId: number | null // the ESPN id, for the headshot
  team: string // the player's team; a market's pick or side
  game: CompareGame
  gameLabel: string
  ours: number | null
  book: number | null
  actual: number | null
  gap: number | null
  score: number // gap in bands: what the All tab ranks by
  oursHit: boolean | null
  bookHit: boolean | null
  closer: Closer | null
  by: number | null // how much nearer the closer side was
  band: number
  bookTeam: string // winner: iddaa's favourite
  won: string // winner: who won
  other: string // margin: the other team
  ladder: [number, number][]
  rungs: CompareRung[] // the book's priced rungs, odds over MIN_ODD
  /** The book's rungs at MIN_ODD or under: priced, but too short for a Kupon. */
  shortRungs: number
  /** Whose rung chances read the result better (rung_closer); null before the result. */
  rungCloser: Closer | null
  price: Price | null
  barem: Barem | null // the line the row is settled on
  played: boolean | null
  tipped: boolean
  /** Once final: why the result landed where it did (shown when our bet lost). */
  why: LossReason | null
  /** A player's: how our number was built, and his last games of the stat. */
  build: BetBuild | null
}

/** A player's price: the rung whose threshold (n - 0.5) sits nearest the book's line, or the top
 *  rung when our number is past it, so the page can say we expect more than the book offers. */
export function playerPrice(rungs: CompareRung[], book: number | null, ours: number | null): Price | null {
  if (!rungs.length) return null
  const top = rungs.reduce((a, r) => (r.n > a.n ? r : a))
  // past it: at least half a unit beyond the top rung (Can's case: ours 9.9, the book's top 8+)
  if (ours != null && ours >= top.n + 0.5) return { label: `${top.n}+`, odd: top.odd, top: true, n: top.n }
  if (book == null) return null
  const near = rungs.reduce((a, r) => (Math.abs(r.n - 0.5 - book) < Math.abs(a.n - 0.5 - book) ? r : a))
  return { label: `${near.n}+`, odd: near.odd, top: false, n: near.n }
}

/** A game market's price on the side we lean to: our pick for winner; for the handicap our pick when
 *  ours sees him winning by more than the book, else the other team with the points; over or under
 *  for totals, by which way our number sits from the book's. */
export function marketPrice(m: CompareMarket, other = ''): Price | null {
  const all = m.odds ?? []
  const odds = all.filter((o) => o.odd > MIN_ODD)
  const down = (m.gap ?? 0) < 0
  const want = m.market === 'winner' ? 'pick' : m.market === 'margin' ? (down ? 'other' : 'pick') : down ? 'under' : 'over'
  const o = odds.find((x) => x.side === want)
  if (!o) return null
  const label = want === 'pick' ? m.team : want === 'other' ? other : want === 'over' ? 'Over' : 'Under'
  const facing = { pick: 'other', other: 'pick', over: 'under', under: 'over' }[want]
  return { label, odd: o.odd, top: false, fair: fairChance(o.odd, all.find((x) => x.side === facing)?.odd ?? null) }
}

/** iddaa's usual cut on a two-way game line (1.63 / 1.61: 1/1.63 + 1/1.61 = 1.235), for a side whose
 *  other price is missing. */
export const BOOK_CUT = 1.235

/** The chance a book price reads as with its cut taken out: from the line's two prices, or its usual
 *  cut when only one is there. */
export function fairChance(odd: number, against: number | null): number {
  const p = 1 / odd
  return against != null && against > 1 ? p / (p + 1 / against) : Math.min(p / BOOK_CUT, 0.99)
}

/** How far a game's result lands from our call, one standard deviation, for the chance a game bet
 *  wins: P = Normal-CDF(distance from the book's line / spread). Margin: 13.6, final margin against
 *  the called margin over 5,225 games (2021-22 to 2025-26, the shipped call). Total and team points:
 *  the shipped call's average misses over 28 seasons (about 14 and 8.7) read as a normal spread
 *  (x 1.25). The winner keeps its own chance (Normal-CDF(margin / 12.2), calibrated every season). */
export const GAME_SPREAD: Partial<Record<Stat, number>> = { MAR: 13.6, TOT: 17.5, TEAM: 10.9 }

/** Normal CDF (Abramowitz-Stegun 7.1.26, good to 1e-7). */
export function normal(z: number): number {
  const t = 1 / (1 + 0.3275911 * (Math.abs(z) / Math.SQRT2))
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2)
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2
}

/** "1.95": decimal odds as the book prints them. */
export const odds = (v: number) => v.toFixed(2)

function initials(name: string): string {
  const words = name.replace(/\./g, '').split(/\s+/).filter(Boolean)
  return ((words[0]?.[0] ?? '') + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase()
}

/** Every row of the night, in the server's order; ranking is the list's job. */
export function linesOf(data: BookCompare, now: Date): Line[] {
  const out: Line[] = []
  for (const g of data.games) {
    const gameLabel = `${g.away} @ ${g.home}`
    const tipped = g.status !== 'scheduled' || new Date(g.tip) <= now
    for (const p of g.players) {
      const stat = statOf(p.stat)
      const rungs = (p.rungs ?? []).filter((r) => r.odd > MIN_ODD).sort((a, b) => a.n - b.n)
      out.push(make(`${g.game_id}-${p.name}-${p.stat}`, 'player', stat, p.name, p.team, g, gameLabel, p, data.bands, tipped, {
        ladder: p.ladder ?? [],
        rungs,
        shortRungs: (p.rungs ?? []).length - rungs.length,
        rungCloser: p.rung_closer ?? null,
        price: playerPrice(rungs, p.book, p.ours),
        played: p.played,
        playerId: p.player_id,
        build: p.build ?? null,
      }))
    }
    for (const m of g.markets) {
      const stat = statOf(m.market)
      const other = m.team === g.home ? g.away : g.home
      out.push(
        make(`${g.game_id}-${m.market}-${m.team}`, 'game', stat, gameLabel, m.team, g, gameLabel, m, data.bands, tipped, {
          bookTeam: m.book_team,
          won: m.won,
          other,
          price: marketPrice(m, other),
        }),
      )
    }
  }
  return out
}

/** Why a game line shows no bet, said as it is. Until Dec 3 every game line without a bet read "Odds
 *  1.33 or less", so the held over on CLE @ CHI (iddaa 1.60) looked like a price problem (Can
 *  2026-12-03: "We sure that this over bet is lower than 1.33?"). */
export function gameNoBet(l: Line): string {
  if (l.ours == null) return 'No line yet'
  if (l.stat !== 'WIN') {
    if (l.book == null) return 'No book line'
    const lean = l.ours - l.book
    if (Math.abs(lean) < 0.05) return 'Ours matches the book'
    if (lean > 0 && overHeld(l.stat, l.game.tip)) return `Overs on hold to ${heldUntil()}`
  }
  const short = `odds ${MIN_ODD.toFixed(2)} or less`
  return l.stat === 'WIN' && l.team ? `${l.team} ${short}` : `${short[0].toUpperCase()}${short.slice(1)}`
}

/** "Dec 8": the last day of the overs hold, in the reader's own time. */
const heldUntil = () => new Date(HOLD_OVERS.to).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** The one bet a row takes, and the line it is settled on (Can 2026-11-22: "select a barem with its
 *  oran... a battle, win or lose, no tie"; "we can give minimum X points, rebs, assists"; "target 1
 *  bet for each estimation with confidence score" and "bahsin kendi oranı", the bet's own odds). A
 *  player's is the floor our number backs: the book's highest priced rung at or under ours (ours 12.3
 *  takes 12+), won when he reaches it, with our chance he gets there as the confidence. Odds of MIN_ODD
 *  and under are already gone, so a player whose floors are all that short gets no bet. Game lines
 *  take the side ours leans to on the book's own line (winner: our pick; handicap: our pick giving the
 *  points or the other team taking them; totals: over or under), only when the book prices that side
 *  over MIN_ODD, with our chance it wins from GAME_SPREAD. */
export interface Barem {
  label: string // "12+", "Over 226.5", "PHI −4.5", "PHI to win"
  side: 'over' | 'under'
  at: number // the line itself: 11.5 for a 12+ rung
  odd: number | null // the book's own odds for this bet
  /** Our chance the bet wins. Always the engine's own: the book's price is what a bet is judged
   *  against, never a part of the chance (Can 2026-11-28). Until then a game line's chance was
   *  blended 90% with the book's. */
  sure: number | null
  fair?: number | null // game lines: the book's own chance for this bet, its cut taken out
}

/** Overs on game totals and team points are held for a week from Nov 30 (Can 2026-11-30): over 8 nights
 *  they went 128 bets, said 51%, happened about 35%, while unders happened about 58%, and taking the
 *  shooting luck out did not rescue them. A game tipping inside this window shows no over bet; the
 *  server's lost-bet log still settles each one, so the week is scored on paper. */
export const HOLD_OVERS = { from: '2026-11-30T12:00:00Z', to: '2026-12-08T12:00:00Z' }
export const overHeld = (stat: Stat, tip: string | undefined): boolean =>
  (stat === 'TOT' || stat === 'TEAM') && tip != null && tip >= HOLD_OVERS.from && tip < HOLD_OVERS.to

export function baremOf(
  stat: Stat,
  j: Judged,
  price: Price | null,
  team = '',
  rungs: CompareRung[] = [],
  player = false,
  other = '',
  tip?: string,
): Barem | null {
  if (stat === 'WIN') {
    // our pick to win, at the book's odds for him (whatever its chance reads); settled by the
    // server's pick-won mark
    if (j.ours == null || !price) return null
    return { label: `${team} to win`, side: 'over', at: 0, odd: price.odd, sure: j.ours, fair: price.fair ?? null }
  }
  if (j.ours == null || j.book == null) return null
  if (player) {
    // only the book's own priced rungs: no rung at or under ours, no bet
    const ours = j.ours
    const top = rungs.filter((r) => r.n <= ours).sort((a, b) => b.n - a.n)[0]
    if (!top) return null
    return { label: `${top.n}+`, side: 'over', at: top.n - 0.5, odd: top.odd, sure: top.ours }
  }
  const lean = j.ours - j.book
  if (Math.abs(lean) < 0.05 || !price) return null
  const side = lean > 0 ? 'over' : 'under'
  if (side === 'over' && overHeld(stat, tip)) return null
  const word = side === 'over' ? 'Over' : 'Under'
  const pts = (v: number) => (v > 0 ? `+${num(v)}` : v < 0 ? num(v) : '0')
  const label =
    stat === 'MAR'
      ? side === 'over'
        ? `${team} ${pts(-j.book)}` // he covers: wins by more than the book's margin
        : `${other} ${pts(j.book)}` // the other team with the points
      : stat === 'TEAM'
        ? `${team} ${word.toLowerCase()} ${num(j.book)}`
        : `${word} ${num(j.book)}`
  const spread = GAME_SPREAD[stat]
  const up = spread ? normal(lean / spread) : null
  const sure = up == null ? null : side === 'over' ? up : 1 - up
  return { label, side, at: j.book, odd: price.odd, sure, fair: price.fair ?? null }
}

/** "64%": our confidence in a bet. */
export const sureOf = (b: Barem | null) => (b?.sure == null ? null : `${Math.round(b.sure * 100)}%`)

/** The row settled as a duel on its barem: our side wins or the book does, never both and never level.
 *  Winner keeps the server's pick-won mark. */
export function duel(
  stat: Stat,
  j: Judged,
  barem: Barem | null,
): { oursHit: boolean | null; bookHit: boolean | null; closer: Closer | null } {
  if (stat === 'WIN') return { oursHit: j.ours_hit, bookHit: j.book_hit, closer: j.closer }
  if (!barem || j.actual == null || j.actual === barem.at) return { oursHit: null, bookHit: null, closer: null }
  const won = barem.side === 'over' ? j.actual > barem.at : j.actual < barem.at
  return { oursHit: won, bookHit: !won, closer: won ? 'ours' : 'book' }
}

function make(
  id: string,
  kind: 'player' | 'game',
  stat: Stat,
  name: string,
  team: string,
  game: CompareGame,
  gameLabel: string,
  j: Judged,
  bands: Record<string, number>,
  tipped: boolean,
  extra: Partial<Line>,
): Line {
  const band = bandOf(stat, bands)
  const by = stat === 'WIN' && j.closer && j.ours != null && j.book != null ? Math.abs(j.ours - j.book) : null
  const barem = baremOf(stat, j, extra.price ?? null, team, extra.rungs ?? [], kind === 'player', extra.other ?? '', game.tip)
  const settled = duel(stat, j, barem)
  return {
    id,
    kind,
    stat,
    name,
    initials: kind === 'player' ? initials(name) : '',
    playerId: null,
    team,
    game,
    gameLabel,
    ours: j.ours,
    book: j.book,
    actual: j.actual,
    gap: j.gap,
    score: j.gap == null ? 0 : j.gap / band,
    ...settled,
    by,
    barem,
    band,
    bookTeam: '',
    won: '',
    other: '',
    ladder: [],
    rungs: [],
    shortRungs: 0,
    rungCloser: null,
    price: null,
    played: null,
    tipped,
    why: j.why ?? null,
    build: null,
    ...extra,
  }
}

/** The one line that says why our bet on a row lost ("NO made 8 of 35 threes (we expected 36%)"),
 *  or null: not final, not lost, or nothing explains it. */
export function lostWhy(l: Line): string | null {
  return l.game.status === 'final' && l.oursHit === false && l.why ? l.why.text : null
}

/** Rows with both numbers, split into Ours above iddaa (biggest first) and the rest (biggest the
 *  other way first). All ranks by gap in bands; a single stat by the raw gap. */
// lines with a book line to back come first (Can 2026-11-22: only the book's own lines above MIN_ODD count)
const callable = (l: Line) => (l.stat === 'WIN' || l.barem ? 0 : 1)

export function ranked(lines: Line[], byBands: boolean): { above: Line[]; rest: Line[] } {
  const both = lines.filter((l) => l.gap != null)
  const key = (l: Line) => (byBands ? l.score : (l.gap ?? 0))
  return {
    above: both.filter((l) => (l.gap ?? 0) > 0).sort((a, b) => callable(a) - callable(b) || key(b) - key(a)),
    rest: both.filter((l) => (l.gap ?? 0) <= 0).sort((a, b) => callable(a) - callable(b) || key(a) - key(b)),
  }
}

/** A column the disagree list can be sorted by (Can 2026-11-28). */
export type SortKey = 'player' | 'gap' | 'bet' | 'odds' | 'chance'
export interface ListSort {
  key: SortKey
  desc: boolean
}
/** The list's own order: the biggest gap first. */
export const GAP_SORT: ListSort = { key: 'gap', desc: true }
export const isGapSort = (s: ListSort) => s.key === 'gap' && s.desc
/** A column's first click: names A to Z, numbers biggest first; a second click on it turns it round. */
export const nextSort = (s: ListSort, key: SortKey): ListSort =>
  s.key === key ? { key, desc: !s.desc } : { key, desc: key !== 'player' }

/** One of ranked()'s lists in a column's order. Lines with a bet stay ahead of the ones without, a
 *  line missing the column's number sinks to the end either way, and ties keep the ranked order.
 *  The gap is its size (in bands on All), so the default reads the same on both lists: the biggest
 *  disagreement first. */
export function sortLines(lines: Line[], s: ListSort, byBands: boolean): Line[] {
  const num = (l: Line): number | null => {
    switch (s.key) {
      case 'gap':
        return Math.abs(byBands ? l.score : (l.gap ?? 0))
      case 'bet':
        return l.barem?.at ?? null
      case 'odds':
        return l.barem?.odd ?? null
      case 'chance':
        return l.barem?.sure ?? null
      default:
        return null
    }
  }
  const dir = s.desc ? -1 : 1
  return lines
    .map((l, i) => ({ l, i, v: num(l) }))
    .sort((a, b) => {
      const g = callable(a.l) - callable(b.l)
      if (g) return g
      if (s.key === 'player') return dir * a.l.name.localeCompare(b.l.name) || a.i - b.i
      if (a.v == null || b.v == null) return (a.v == null ? 1 : 0) - (b.v == null ? 1 : 0) || a.i - b.i
      return dir * (a.v - b.v) || a.i - b.i
    })
    .map((x) => x.l)
}

export interface Tally {
  n: number
  judged: number
  ours: number
  book: number
  oursCloser: number
  bookCloser: number
  level: number
  above: number
  oursMiss: number | null
  bookMiss: number | null
}

/** The page's own count over any set of rows (the server's per-stat tally covers whole stats). */
export function tallyOf(lines: Line[]): Tally {
  const t: Tally = { n: 0, judged: 0, ours: 0, book: 0, oursCloser: 0, bookCloser: 0, level: 0, above: 0, oursMiss: null, bookMiss: null }
  let mo = 0
  let mb = 0
  let nm = 0
  for (const l of lines) {
    if (l.gap == null) continue
    t.n++
    if (l.gap > 0) t.above++
    if (l.oursHit == null && l.bookHit == null) continue
    t.judged++
    if (l.oursHit) t.ours++
    if (l.bookHit) t.book++
    if (l.closer === 'ours') t.oursCloser++
    else if (l.closer === 'book') t.bookCloser++
    else if (l.closer === 'tie') t.level++
    if (l.stat !== 'WIN' && l.actual != null && l.ours != null && l.book != null) {
      mo += Math.abs(l.actual - l.ours)
      mb += Math.abs(l.actual - l.book)
      nm++
    }
  }
  if (nm) {
    t.oursMiss = mo / nm
    t.bookMiss = mb / nm
  }
  return t
}

export function median(values: number[]): number {
  if (!values.length) return 0
  const s = [...values].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

const MINUS = '−'

/** A number with one decimal when it has one: 228.5, 12, −3.5. */
export function num(v: number): string {
  const a = Math.abs(v)
  const s = Number.isInteger(Math.round(a * 10) / 10) ? String(Math.round(a)) : (Math.round(a * 10) / 10).toFixed(1)
  return (v < 0 ? MINUS : '') + s
}

/** A gap with its sign always shown: +1.3, −0.4, 0.0; chances in points of chance (+3pp). */
export function signed(v: number, stat: Stat): string {
  if (stat === 'WIN') {
    const pp = Math.round(v * 100)
    return `${pp > 0 ? '+' : pp < 0 ? MINUS : ''}${Math.abs(pp)}pp`
  }
  const r = Math.round(v * 10) / 10
  return `${r > 0 ? '+' : r < 0 ? MINUS : ''}${Math.abs(r).toFixed(1)}`
}

/** 21:00 in the viewer's own time. */
export function clock(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
}

/** "Sat 21 Nov" for a US game date. */
export function nightLabel(date: string | null | undefined): string {
  if (!date) return ''
  const d = new Date(`${date}T12:00:00`)
  if (Number.isNaN(d.getTime())) return date
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

/** Short tab name: "Fri 20". */
export function nightTab(date: string | null | undefined): string {
  const l = nightLabel(date)
  return l.split(' ').slice(0, 2).join(' ')
}

const pct = (v: number) => `${Math.round(v * 100)}%`
const CLOSER: Record<Closer, string> = { ours: 'we won', book: 'the book won', tie: 'both as close' }

/** Who was nearer the result, saying which way we leaned when it was us (Can 2026-11-21: "we gave
 *  higher inputs, we should mention that"). Margins skip the lean: "higher" has no plain side there. */
function nearer(l: Line): string {
  if (!l.closer) return ''
  if (l.barem && l.closer !== 'tie') return `${l.barem.label} ${l.closer === 'ours' ? 'won' : 'lost'}`
  return CLOSER[l.closer]
}

/** One line in plain words, for the row under a name: what we expect against the book before the
 *  game, what happened and who was nearer after it. */
export function plain(l: Line, settled: boolean): string {
  const unit = STAT_UNIT[l.stat]
  if (settled) {
    if (l.stat === 'WIN') return l.won ? `${l.won} won, so our pick was ${l.oursHit ? 'right' : 'wrong'}` : ''
    if (l.actual == null) return l.played === false ? "didn't play" : ''
    const near = l.closer ? `, ${nearer(l)}` : ''
    if (l.stat === 'MAR') return `${l.actual >= 0 ? l.team : l.other} won by ${num(Math.abs(l.actual))}${near}`
    if (l.stat === 'TOT') return `${num(l.actual)} points in all${near}`
    if (l.stat === 'TEAM') return `${l.team} scored ${num(l.actual)}${near}`
    return `finished with ${num(l.actual)} ${l.actual === 1 ? unit.replace(/s$/, '') : unit}${near}`
  }
  if (l.ours == null || l.book == null) return l.ours == null ? 'no number of ours for him' : ''
  const gap = l.gap ?? 0
  switch (l.stat) {
    case 'WIN':
      return l.bookTeam && l.bookTeam !== l.team
        ? `we pick ${l.team} (${pct(l.ours)}), the book picks ${l.bookTeam}`
        : `we give ${l.team} ${pct(l.ours)} to win, the book ${pct(l.book)}`
    case 'MAR': {
      const side = (v: number) => `${v >= 0 ? l.team : l.other} by ${num(Math.abs(v))}`
      const same = l.ours >= 0 === l.book >= 0
      return `we see ${side(l.ours)}, the book ${same ? `by ${num(Math.abs(l.book))}` : side(l.book)}`
    }
    case 'TOT':
      return `we expect ${num(l.ours)} points in all, the book ${num(l.book)}`
    case 'TEAM':
      return `we expect ${l.team} to score ${num(l.ours)}, the book ${num(l.book)}`
    default: {
      if (Math.abs(gap) < 0.05) return `we expect the same as the book`
      const past = l.price?.top ? `, past its top line (${l.price.label})` : ''
      return `we expect ${num(Math.abs(gap))} ${gap > 0 ? 'more' : 'fewer'} ${unit} than the book${past}`
    }
  }
}

/** A game in two or three plain sentences: who wins and by how much, and the total. */
export function gameStory(lines: Line[], settled: boolean): string {
  const get = (s: Stat) => lines.find((l) => l.stat === s)
  const say = (l: Line | undefined) => (l ? plain(l, settled) : '')
  const parts = [say(get('WIN')), say(get('MAR')), say(get('TOT'))].filter(Boolean)
  return parts.map((p) => p[0].toUpperCase() + p.slice(1) + '.').join(' ')
}

// ---- Score Slip: the game picks as our called score and one ticket per game line ----

/** Our called score for a game, from its team-points lines (or its total and margin when those are
 *  missing), with our winner pick and our chance for him. */
export interface GameCallView {
  away: number
  home: number
  pick: string // the team we pick to win
  chance: number | null // our chance for him, 0-1
  margin: number // our pick by
  total: number
}

export function gameCall(g: CompareGame, lines: Line[]): GameCallView | null {
  const mine = lines.filter((l) => l.kind === 'game' && l.game.game_id === g.game_id)
  const get = (s: Stat, team?: string) => mine.find((l) => l.stat === s && (team == null || l.team === team))
  const win = get('WIN')
  let away = get('TEAM', g.away)?.ours ?? null
  let home = get('TEAM', g.home)?.ours ?? null
  const mar = get('MAR')
  const tot = get('TOT')
  if ((away == null || home == null) && mar?.ours != null && tot?.ours != null) {
    const homeBy = mar.team === g.home ? mar.ours : -mar.ours
    home = (tot.ours + homeBy) / 2
    away = (tot.ours - homeBy) / 2
  }
  if (away == null || home == null) return null
  const pick = win?.team || (home >= away ? g.home : g.away)
  return {
    away,
    home,
    pick,
    chance: win?.ours ?? null,
    margin: Math.abs(home - away),
    total: away + home,
  }
}

/** A ticket's face: the small question ("To win", "PHI", "Over") and the big barem ("PHI", "−4.5",
 *  "226.5"), read from the line's fields rather than its label. dot: the team whose club colour marks it. */
export function betFace(l: Line): { q: string; hero: string; num: boolean; dot: string | null } | null {
  const b = l.barem
  if (!b) return null
  const pts = (v: number) => (v > 0 ? `+${num(v)}` : v < 0 ? num(v) : '0')
  switch (l.stat) {
    case 'WIN':
      return { q: 'To win', hero: l.team, num: false, dot: null }
    case 'MAR':
      return b.side === 'over'
        ? { q: l.team, hero: pts(-(l.book ?? 0)), num: true, dot: l.team }
        : { q: l.other, hero: pts(l.book ?? 0), num: true, dot: l.other }
    case 'TEAM':
      return { q: `${l.team} ${b.side === 'over' ? 'over' : 'under'}`, hero: num(l.book ?? 0), num: true, dot: l.team }
    default:
      return { q: b.side === 'over' ? 'Over' : 'Under', hero: num(l.book ?? 0), num: true, dot: null }
  }
}

/** "PHI −6.5": a margin written the way a handicap barem is (Can 2026-11-22: "by" is too much). */
const lead = (team: string, by: number) => (by === 0 ? 'Level' : `${team} ${num(-by)}`)

/** "PHI −6.5": a margin from a line's pick side, said from whoever it favours. */
function byWords(l: Line, v: number): string {
  return lead(v >= 0 ? l.team : l.other, Math.abs(Math.round(v * 10) / 10))
}

/** Our number on the ticket before the game: "Ours PHI −6.5", "Ours +229.3" (our bet is the Over). */
export function oursLine(l: Line, call: GameCallView | null): string | null {
  if (l.stat === 'WIN') return call ? `Ours ${lead(call.pick, Math.round(call.margin))}` : null
  if (l.ours == null) return null
  if (l.stat === 'MAR') return `Ours ${byWords(l, l.ours)}`
  // totals carry the sign of the bet we lock in: + for Over, − for Under (Can 2026-11-22)
  const v = num(Math.round(l.ours * 10) / 10)
  const side = l.barem?.side
  if (side !== 'over' && side !== 'under') return `Ours ${v}`
  return `Ours ${side === 'over' ? '+' : '−'}${v}`
}

/** A game line's two numbers, said the same way so they read side by side: "NY −7.5" and "NY −4" for a
 *  handicap, "213.5" and "216" for the total, "NY 58%" and "NY 63%" for the match result. */
export function marketPair(l: Line): { book: string | null; ours: string | null } {
  if (l.stat === 'WIN') {
    const pct = (v: number | null) => (v == null || !l.team ? null : `${l.team} ${Math.round(v * 100)}%`)
    return { book: pct(l.book), ours: pct(l.ours) }
  }
  if (l.stat === 'MAR')
    return { book: l.book == null ? null : byWords(l, l.book), ours: l.ours == null ? null : byWords(l, l.ours) }
  return { book: l.book == null ? null : num(l.book), ours: l.ours == null ? null : num(Math.round(l.ours)) }
}

/** What the game gave the ticket: "Got PHI by 13", "Got 229". */
export function gotLine(l: Line): string | null {
  const g = l.game
  if (g.status !== 'final') return null
  if (l.stat === 'WIN') {
    if (g.away_score == null || g.home_score == null) return null
    const homeWon = g.home_score > g.away_score
    return `Got ${lead(homeWon ? g.home : g.away, Math.abs(g.home_score - g.away_score))}`
  }
  if (l.actual == null) return null
  if (l.stat === 'MAR') return `Got ${byWords(l, l.actual)}`
  return `Got ${num(l.actual)}`
}

/** One unit on the ticket: what it returned once settled (+0.87, −1.00); null before. */
export function slipReturn(l: Line): number | null {
  if (!l.barem?.odd || l.oursHit == null) return null
  return l.oursHit ? l.barem.odd - 1 : -1
}

/** The chance the book's odds read as, in whole percent (its own cut left in). */
export const implied = (odd: number) => Math.round(100 / odd)

/** The night over the game picks: bets, no-bets, and once settled, winners called, bets won, net. */
export function picksNight(games: CompareGame[], lines: Line[]) {
  const picks = lines.filter((l) => l.kind === 'game' && (l.stat === 'WIN' || l.stat === 'MAR' || l.stat === 'TOT'))
  const mine = picks.filter((l) => games.some((g) => g.game_id === l.game.game_id))
  const bets = mine.filter((l) => l.barem)
  const settled = bets.filter((l) => l.oursHit != null)
  const wins = mine.filter((l) => l.stat === 'WIN' && l.game.status === 'final' && l.oursHit != null)
  return {
    games: games.length,
    bets: bets.length,
    none: mine.length - bets.length,
    settled: settled.length,
    won: settled.filter((l) => l.oursHit).length,
    net: settled.reduce((a, l) => a + (slipReturn(l) ?? 0), 0),
    winners: wins.length,
    called: wins.filter((l) => l.oursHit).length,
  }
}
