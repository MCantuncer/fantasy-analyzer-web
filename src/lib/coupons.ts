// Ready-made iddaa coupons for a night (Can 2026-11-22): a few picks whose odds multiply, built from
// iddaa's own priced player rungs and our chance for each; Highest Confidence also takes winner bets
// (spec.games; the other kinds stay player bets, GAME_LEGS). Comparison only: nothing here feeds the model.
//
// Rules: only the book's own lines with odds over MIN_ODD; one player pick per game (iddaa won't take two
// players of one match on a slip, Can 2026-12-01); a second pick from a game only as a match bet beside a
// match bet (the total beside the winner, spec.perGame; Surprise keeps one), so their chances can be
// multiplied; the coupon's chance is our chances multiplied. Among the sets whose total odds land in the coupon's range, the engine keeps the one with
// the highest combined chance.
import { MIN_ODD, STAT_UNIT } from './iddaaCompare'
import type { Line, Stat } from './iddaaCompare'

export type CouponKind = 'safe' | 'surprise' | 'players' | 'matches'

export interface CouponSpec {
  kind: CouponKind
  title: string
  target: number // total odds aimed at
  lo: number
  hi: number
  min: number // legs
  max: number
  only: 'player' | 'game' | null
  /** A floor on our combined chance: no set under it is shown. */
  minChance?: number
  /** Total odds the set should reach when it can (Surprise: 15). Below it, down to lo, a set only wins
   *  when our chance times its odds is higher, so a 12 has to be clearly likelier than a 15. */
  aimFrom?: number
  /** Picks allowed from one game (default 1). Can 2026-11-22: "add a 3rd, 4th or 5th bet if needed" on
   *  every Kupon but Surprise. A second pick from a game is only the total beside a winner or handicap
   *  pick (iddaa takes "CHA wins and Over 221.5" as one bet). Never two players of one game (Can
   *  2026-12-01: iddaa won't combine them, and on Nov 30 Players Only was two players of WSH @ CHA,
   *  "kupons made by only 1 match is sad"), never a game line with a player from that game, never winner
   *  with handicap. */
  perGame?: number
  /** Only legs whose price is worth it by our chance: chance x odds of at least 1 (Can 2026-11-29, "never
   *  fill Highest Confidence if not trusted enough"). Nov 22-28: iddaa's short player bets (odds 1.80 or
   *  less) needed 65.5% and landed 48.1%; the legs that sank the Nov 28 Highest Confidence (Claxton 6+ reb
   *  60% at 1.45, VanVleet 5+ ast 64% at 1.40, Sion James 6+ pts 58% at 1.60) were all under their price.
   *  With too few such legs the slip stays empty (why 'untrusted'); it never falls back. */
  trusted?: boolean
  /** The match bets this kind may take while game bets are off the other Kupons (GAME_LEGS). Highest
   *  Confidence takes the winner (Can 2026-12-01: "we should be also good at match predictions... even
   *  better"), and its trusted rule keeps only those worth their price. It took the handicap too until
   *  2026-12-09 (Can: "Winner replaces the handicap", see POOL): a Kupon is built from the games' stubs, and a
   *  handicap we call 60%+ lands about half the time. Totals stay out until they earn it (they said 57% and
   *  won 41%; Can: "leave totals out... we should include them too when we find that little tiny Pandora
   *  box"). */
  games?: Stat[]
}

/** Safest to boldest, the order the page shows them in. */
export const COUPONS: CouponSpec[] = [
  {
    kind: 'safe',
    title: 'Highest Confidence',
    target: 4.5,
    lo: 4,
    hi: 5.5,
    min: 3,
    max: 5,
    only: null,
    perGame: 2,
    trusted: true,
    games: ['WIN'],
  },
  { kind: 'players', title: 'Players Only', target: 4.5, lo: 4, hi: 5.5, min: 2, max: 5, only: 'player' },
  { kind: 'matches', title: 'Matches Only', target: 4.5, lo: 4, hi: 5.5, min: 2, max: 5, only: 'game', perGame: 2 },
  // Surprise: 15+ at 10%+ when it can, a likelier 12-15 when that is the better bet (Can 2026-11-22)
  { kind: 'surprise', title: 'Surprise', target: 15, lo: 12, hi: 20, min: 3, max: 7, only: null, minChance: 0.1, aimFrom: 15 },
]

/** One pick on a coupon. */
export interface Leg {
  id: string
  line: Line
  kind: 'player' | 'game'
  stat: Stat
  gameId: number
  /** "22+", "PHI to win", "PHI −4.5", "Over 226.5" */
  bet: string
  /** For a player rung: the threshold n (22 for 22+); for a game line: the line. */
  at: number
  odd: number
  chance: number // ours, 0-1
  /** won / lost once settled; void when the player sat out (iddaa counts the leg at 1.00). */
  result: 'won' | 'lost' | 'void' | null
}

export interface Coupon {
  spec: CouponSpec
  legs: Leg[] // in tip-off order
  listed: number // total odds as built: every leg's odds multiplied
  odds: number // what it pays on: void legs count 1.00 once settled
  chance: number // ours as built, every leg's chance multiplied
  implied: number // what the listed odds read as: 1 / listed
  /** won once every leg is in, lost at the first leg that loses, null while any is open. */
  result: 'won' | 'lost' | null
  broke: Leg[] // the legs that lost it, in tip-off order
  voided: Leg[] // players who sat out
}

const GAME_PICKS: Stat[] = ['WIN', 'MAR', 'TOT']

/** Game bets on every Kupon: off (Can 2026-11-28, "Engine chance, out of Kupons"); Highest Confidence takes
 *  its own (spec.games, Can 2026-12-01). A game bet's chance
 *  is the engine's own now, and on the bets it becomes it reads too sure: winner bets of 2021-22 to
 *  2024-25 said 59-61% and won 59, 56, 53 and 56%; the 203 live game bets of Nov 21-27 said 57% and
 *  won 45%. A Kupon multiplies its chances, so one that is too sure spoils the whole slip. Game bets
 *  stay on the page and on the record with that chance; they come back here (and Matches Only with
 *  them) once the record shows said and won agree. */
export const GAME_LEGS = false

/** How far over the book's own line ours may sit before we take it that the book knows something we
 *  don't (Can's rule, 2026-11-23: when we disagree strongly with the book, the book is usually right).
 *  Case: Brandon Ingram's first game back from his Achilles, 2026-11-23. Our line held last season's
 *  34.5 minutes (21 pts, 4.5 ast); the book's lines were 13.7 and 2.5, a minutes limit. Every rung of
 *  his read as a gift, so he filled Why not and two Kupons. On the saved iddaa nights no other player
 *  came near this: the widest was 20% over (Proctor, 11.9 vs 9.9 pts). */
export const BOOK_FAR = { ratio: 1.35, min: 2 }

const who = (l: Line) => (l.playerId ? `id:${l.playerId}` : `n:${l.name}`)

/** Players with any line far over the book's own (BOOK_FAR): none of their rungs are used. */
export function bookFar(lines: Line[]): Set<string> {
  const out = new Set<string>()
  for (const l of lines) {
    if (l.kind !== 'player' || l.ours == null || l.book == null || l.book <= 0) continue
    if (l.ours >= l.book * BOOK_FAR.ratio && l.ours - l.book >= BOOK_FAR.min) out.add(who(l))
  }
  return out
}

/** Every pick the engine may use: for players every rung iddaa prices (not just our usual bet), each
 *  with our chance for it; players the book plainly reads differently (bookFar) are left out. With
 *  `games`, our one bet on each game line too (GAME_LEGS). */
export function candidates(lines: Line[], games = GAME_LEGS): Leg[] {
  const out: Leg[] = []
  const far = bookFar(lines)
  for (const l of lines) {
    if (l.kind === 'game') {
      const b = l.barem
      if (!games || !GAME_PICKS.includes(l.stat) || !b || b.odd == null || b.odd <= MIN_ODD || b.sure == null) continue
      out.push({
        id: l.id,
        line: l,
        kind: 'game',
        stat: l.stat,
        gameId: l.game.game_id,
        bet: b.label,
        at: b.at,
        odd: b.odd,
        chance: b.sure,
        result: l.oursHit == null ? null : l.oursHit ? 'won' : 'lost',
      })
      continue
    }
    if (far.has(who(l))) continue
    for (const r of l.rungs) {
      if (r.ours == null || r.odd <= MIN_ODD || r.ours <= 0 || r.ours >= 1) continue
      const settled = l.game.status === 'final'
      out.push({
        id: `${l.id}-${r.n}`,
        line: l,
        kind: 'player',
        stat: l.stat,
        gameId: l.game.game_id,
        bet: `${r.n}+`,
        at: r.n,
        odd: r.odd,
        chance: r.ours,
        result: !settled
          ? null
          : l.played === false
            ? 'void'
            : r.hit != null
              ? r.hit
                ? 'won'
                : 'lost'
              : l.actual != null
                ? l.actual >= r.n
                  ? 'won'
                  : 'lost'
                : null,
      })
    }
  }
  return out
}

/** A pick this kind may take: its only-kind, and a match bet only while game bets are on (GAME_LEGS) or the
 *  kind takes that bet itself (spec.games). */
export const takes = (spec: CouponSpec, c: Leg, games = GAME_LEGS) =>
  (!spec.only || c.kind === spec.only) && (c.kind === 'player' || games || (spec.games ?? []).includes(c.stat))

const PER_GAME = 8 // the most picks a game keeps for the search

/** A game's picks worth searching: those no other pick beats on both chance and odds (any set using a
 *  beaten pick does at least as well with the one that beats it), likeliest first. */
export function frontier(cs: Leg[]): Leg[] {
  const sorted = [...cs].sort((a, b) => b.chance - a.chance || b.odd - a.odd)
  const out: Leg[] = []
  for (const c of sorted) if (!out.some((o) => o.odd >= c.odd && o.chance >= c.chance)) out.push(c)
  return out.slice(0, PER_GAME)
}
const BUDGET = 400_000 // search steps, a safety net on big nights

/** The set of legs (one per game unless spec.perGame) with the highest combined chance whose total odds sit in
 *  [lo, hi]; ties go to the total nearer the target. Branch and bound: adding a leg only ever lowers
 *  the chance and raises the odds, so a branch stops once it can't beat the best or is past hi. */
export function bestSet(pool: Leg[], spec: CouponSpec): Leg[] | null {
  if (spec.aimFrom != null && spec.aimFrom > spec.lo) {
    // the likeliest set from aimFrom up and the likeliest just under it; the balance leans a little to
    // probability (odds count at the power 0.8), so 12 at 13% beats 15 at 10% (Can 2026-11-22) while
    // 12 at 11% does not
    const up = floored(likeliest(pool, { ...spec, lo: spec.aimFrom }), spec)
    const under = floored(likeliest(pool, { ...spec, hi: spec.aimFrom - 1e-6 }), spec)
    const score = (s: Leg[] | null) => (s ? product(s.map((l) => l.chance * l.odd ** BALANCE)) : -1)
    return under && score(under) > score(up) + 1e-12 ? under : up
  }
  return floored(likeliest(pool, spec), spec)
}

export const BALANCE = 0.8

const floored = (set: Leg[] | null, spec: CouponSpec) =>
  set && spec.minChance != null && product(set.map((l) => l.chance)) < spec.minChance - 1e-9 ? null : set

/** What a pick is about inside its game: a player, the side (winner and handicap), or the total. */
export const subject = (c: Leg) => (c.kind === 'player' ? `p:${c.line.name}` : c.stat === 'TOT' ? 'total' : 'side')

/** A second pick from a game only as a match bet beside a match bet on another subject (see perGame):
 *  never two players of one game. */
export const fits = (c: Leg, taken: Leg[]) =>
  taken.every((t) => t.kind === 'game' && c.kind === 'game' && subject(t) !== subject(c))

/** The search's group for a pick: its game, or for a match bet its game and subject when a game may give
 *  more than one pick (players of one game share a group: only one of them can go on a slip). */
export const groupOf = (c: Leg, perGame = 1) =>
  perGame > 1 && c.kind === 'game' ? `${c.gameId}:${subject(c)}` : String(c.gameId)

function likeliest(pool: Leg[], spec: CouponSpec, avoid?: (set: Leg[]) => boolean): Leg[] | null {
  const perGame = spec.perGame ?? 1
  const byGroup = new Map<string, Leg[]>()
  for (const c of pool) byGroup.set(groupOf(c, perGame), [...(byGroup.get(groupOf(c, perGame)) ?? []), c])
  // with sets to avoid, a beaten pick may be the one that makes a new set, so every pick stays in
  const keep = avoid ? (cs: Leg[]) => [...cs].sort((a, b) => b.chance - a.chance || b.odd - a.odd) : frontier
  const groups = [...byGroup.values()].map(keep).sort((a, b) => b[0].chance - a[0].chance)
  const logHi = Math.log(spec.hi)
  const logLo = Math.log(spec.lo)
  const logT = Math.log(spec.target)
  let best: Leg[] | null = null
  let bestP = -Infinity
  let bestMiss = Infinity
  let steps = 0
  const pick: Leg[] = []
  const used = new Map<number, Leg[]>() // picks taken from each game
  const walk = (gi: number, logP: number, logO: number) => {
    if (++steps > BUDGET) return
    if (pick.length >= spec.min && logO >= logLo - 1e-9 && !avoid?.(pick)) {
      const miss = Math.abs(logO - logT)
      if (logP > bestP + 1e-9 || (Math.abs(logP - bestP) <= 1e-9 && miss < bestMiss)) {
        best = [...pick]
        bestP = logP
        bestMiss = miss
      }
    }
    if (pick.length >= spec.max) return
    for (let g = gi; g < groups.length; g++) {
      const game = groups[g][0].gameId
      const taken = used.get(game) ?? []
      if (taken.length >= perGame) continue
      for (const c of groups[g]) {
        const p = logP + Math.log(c.chance)
        const o = logO + Math.log(c.odd)
        if (o > logHi + 1e-9 || p <= bestP || !fits(c, taken)) continue
        pick.push(c)
        used.set(game, [...taken, c])
        walk(g + 1, p, o)
        used.set(game, taken)
        pick.pop()
      }
    }
  }
  walk(0, 0, 0)
  return best
}

const product = (xs: number[]) => xs.reduce((a, x) => a * x, 1)

export function couponOf(spec: CouponSpec, legs: Leg[]): Coupon {
  const sorted = [...legs].sort((a, b) => a.line.game.tip.localeCompare(b.line.game.tip) || b.chance - a.chance)
  const listed = product(sorted.map((l) => l.odd))
  const open = sorted.some((l) => l.result == null)
  const broke = sorted.filter((l) => l.result === 'lost')
  return {
    spec,
    legs: sorted,
    listed,
    odds: product(sorted.map((l) => (l.result === 'void' ? 1 : l.odd))),
    chance: product(sorted.map((l) => l.chance)),
    implied: 1 / listed,
    result: broke.length ? 'lost' : open ? null : 'won',
    broke,
    voided: sorted.filter((l) => l.result === 'void'),
  }
}

/** A leg whose odds pay at least what our chance says they should (chance x odds >= 1). */
export const worthIt = (l: Pick<Leg, 'chance' | 'odd'>) => l.chance * l.odd >= 1

/** How many Kupons of a trusted kind a night may show (Can 2026-11-29: "2-3 Highest Confidence"). */
export const TRUSTED_SETS = 3

/** Two sets are near copies when all but one pick is the same (the server's 23:30 pass uses the same). */
const nearCopy = (a: Leg[], b: Leg[]) => {
  const ids = new Set(b.map((l) => l.id))
  return a.filter((l) => !ids.has(l.id)).length <= 1 && b.length - a.filter((l) => ids.has(l.id)).length <= 1
}

/** Up to ``n`` sets for one spec, likeliest first: the best set (bestSet), then each next likeliest set
 *  in range that is not a near copy of one already kept. For specs without aimFrom (Highest Confidence). */
export function bestSets(pool: Leg[], spec: CouponSpec, n: number): Leg[][] {
  const first = bestSet(pool, spec)
  const kept: Leg[][] = first ? [first] : []
  while (first && kept.length < n) {
    const next = floored(
      likeliest(pool, spec, (set) => kept.some((k) => nearCopy(k, set))),
      spec,
    )
    if (!next) break
    kept.push(next)
  }
  return kept
}

export interface CouponSlot {
  spec: CouponSpec
  coupon: Coupon | null
  /** More Kupons of a trusted kind, likeliest first after ``coupon`` (none for other kinds). */
  alts: Coupon[]
  /** waiting: no player bets posted yet; short: the night can't fill it; untrusted: it could, but too few
   *  legs are worth their price to fill a trusted kind. */
  why: 'waiting' | 'short' | 'untrusted' | null
  /** The kind of an earlier coupon with exactly the same picks (Matches Only before player bets). */
  same: CouponKind | null
}

/** Each game's own pool (Can 2026-11-30): every match shows its own picks, 2 players and 2 match bets, and
 *  Players Only and Highest Confidence are chosen from them; Surprise goes its own path.
 *  Player picks: per player his surest rung under POOL.hi odds (Can 2026-12-12, see surer), then the game's
 *  POOL.players surest players. Until then the rung that paid most for our chance (chance x odds). Tested on the settled
 *  nights of Nov 22-27 (5 nights) against the whole board: Players Only landed 3 of 5 both ways (slips said 23% vs
 *  25%), Highest Confidence the same one slip. Ranking by our chance alone landed 0 of 5, a 2.65 cap 2 of
 *  5. Match bets: the winner and the total. The side bet was the winner or the handicap, whichever paid
 *  more for our chance, until 2026-12-09 (Can: "Winner replaces the handicap"). That rule favoured the handicap,
 *  and a handicap or a total line is set to be a coin flip: we reach 60% there only by sitting 3.5 points or
 *  more from the line, and the result keeps about a sixth of that. Every game of 2017-18 to 2026-27 replayed
 *  against real closing lines, our own chance: handicaps called 60%+ said 64% and landed 51% (2,013; nine in
 *  ten the underdog getting points), winners called 60%+ at odds over 1.33 said 66% and landed 62.5% (2,649,
 *  56 to 68% by season); Dec 3-8 the stubs' match bets went 3 of 21. The handicap keeps its row on the game's
 *  card and in the list. Totals called 60%+ said 64% and landed 53% (2,153) and stay while the search goes on
 *  (/mnt/project-files/match-bets-dig).
 *  Floor (Can 2026-12-03: "eliminate weak ones and filter through", then "we can go with 60%"; he had believed
 *  a 59% stub, Queta 7+ rebounds, as a candidate): a pick enters a pool only when our own chance is POOL.floor
 *  or more, player or match bet. A player's pick is his surest such rung; a game with none shows none. Nov 22 to
 *  Dec 2, every player rung iddaa priced: ours 50-60% said 54% and landed 54% (783, a coin flip the board
 *  showed as a pick), 60%+ said 64% and landed 56% (151), 70%+ 7 of 9. On the five settled nights of Nov 22-27
 *  the pools went from 80 picks (said 59%, landed 53%) to 57 (said 63%, landed 58%); Players Only landed 2 of
 *  4 both ways. Surprise goes its own path and keeps its longer picks. */
export const POOL: { players: number; hi: number; floor: number; side: Stat } = { players: 2, hi: 2.15, floor: 0.6, side: 'WIN' }

/** Above 0 when a is the surer pick (Can 2026-12-12, "Surer rungs, real 75-85%"): our higher chance, the longer
 *  odds on a tie. Until then a player's pick was the rung that paid most for our chance (chance x odds), which
 *  drifts to the boldest rung just over the floor: 60%+ picks said 62% and landed 48% (Dec 3-10). Replay,
 *  2018-19 to 2026-27, each season scored on a table built without it: the surest rung in 75-85% said 82.9%
 *  and landed 82.8% (every season within 1.7 points; /mnt/project-files/surer-picks). */
const surer = (a: Leg, b: Leg) => a.chance - b.chance || a.odd - b.odd

/** A pick we call likely enough for a pool (POOL.floor). */
export const strong = (c: Pick<Leg, 'chance'>) => c.chance >= POOL.floor - 1e-9

/** A Kupon built from the games' pools: every kind but Surprise, which goes its own path. */
export const pooled = (spec: Pick<CouponSpec, 'kind'>) => spec.kind !== 'surprise'

/** The player picks of every game's pool, from the engine's candidates (game legs pass through); only picks
 *  at POOL.floor or likelier. */
export function poolOf(cs: Leg[]): Leg[] {
  const byGame = new Map<number, Map<string, Leg>>()
  const out: Leg[] = []
  for (const c of cs) {
    if (!strong(c)) continue
    if (c.kind !== 'player') {
      out.push(c)
      continue
    }
    if (c.odd >= POOL.hi) continue
    const game = byGame.get(c.gameId) ?? new Map<string, Leg>()
    byGame.set(c.gameId, game)
    const had = game.get(who(c.line))
    if (!had || surer(c, had) > 1e-12) game.set(who(c.line), c)
  }
  for (const game of byGame.values()) out.push(...[...game.values()].sort((a, b) => surer(b, a)).slice(0, POOL.players))
  return out
}

export interface GamePool {
  gameId: number
  /** Up to POOL.players player picks, best first. */
  players: Leg[]
  /** The winner and the total, when the book prices them and we call them POOL.floor or likelier. */
  matches: Leg[]
}

/** Every game's pool, for the page: its player picks (poolOf) and its two match bets. Game ids with no
 *  priced pick are left out. */
export function gamePools(lines: Line[]): Map<number, GamePool> {
  const out = new Map<number, GamePool>()
  const at = (id: number) => out.get(id) ?? (out.set(id, { gameId: id, players: [], matches: [] }).get(id) as GamePool)
  const all = poolOf(candidates(lines, true))
  for (const c of all) if (c.kind === 'player') at(c.gameId).players.push(c)
  const games = all.filter((c) => c.kind === 'game')
  for (const id of new Set(games.map((c) => c.gameId))) {
    const mine = games.filter((c) => c.gameId === id)
    const side = mine.find((c) => c.stat === POOL.side)
    const total = mine.find((c) => c.stat === 'TOT')
    at(id).matches = [side, total].filter((c): c is Leg => c != null)
  }
  return out
}

/** The night's coupons, always in the same order (Can 2026-11-22: Surprise stays last); one the night
 *  can't fill keeps its place, with why. Highest Confidence and Players Only are built from the games'
 *  pools (poolOf), Surprise from every pick. Without `games` (GAME_LEGS) a kind takes only its own match
 *  bets (spec.games: Highest Confidence's winners) and Matches Only is not built. */
export function couponsOf(lines: Line[], games = GAME_LEGS): CouponSlot[] {
  const every = candidates(lines, true)
  const inPools = poolOf(every)
  const players = every.some((c) => c.kind === 'player')
  const out: CouponSlot[] = COUPONS.filter((spec) => games || spec.only !== 'game').map((spec) => {
    const pool = pooled(spec) ? inPools : every
    const kind = pool.filter((c) => takes(spec, c, games))
    const mixed = kind.some((c) => c.kind === 'game')
    // a Kupon of player bets waits for them; one that takes match bets too is built from those alone until
    // the player bets come, and waits only while it can't fill a slip with them
    const waiting = !players && (spec.only === 'player' || !mixed)
    if (waiting) return { spec, coupon: null, alts: [], why: 'waiting', same: null }
    if (spec.trusted) {
      const [set, ...more] = bestSets(kind.filter(worthIt), spec, TRUSTED_SETS)
      return {
        spec,
        coupon: set ? couponOf(spec, set) : null,
        alts: more.map((m) => couponOf(spec, m)),
        // before player bets, still waiting for them; untrusted only when the whole pool could have filled it:
        // otherwise the night is just short
        why: set ? null : !players ? 'waiting' : bestSet(kind, spec) ? 'untrusted' : 'short',
        same: null,
      }
    }
    const set = bestSet(kind, spec)
    return { spec, coupon: set ? couponOf(spec, set) : null, alts: [], why: set ? null : 'short', same: null }
  })
  const key = (c: Coupon) => c.legs.map((l) => l.id).join('|')
  out.forEach((slot, i) => {
    const twin = slot.coupon && out.slice(0, i).find((o) => o.coupon && key(o.coupon) === key(slot.coupon!))
    if (twin) slot.same = twin.spec.kind
  })
  return out
}

/** The key a Kupon leg is known by: a game line's own id, or a player's rung (`${line.id}-${n}`). */
export const kuponKey = (line: Pick<Line, 'id' | 'kind'>, n?: number | null) =>
  line.kind === 'player' && n != null ? `${line.id}-${n}` : line.id

/** Every leg on tonight's Kupons, by kuponKey, with the titles of the Kupons that carry it (in the
 *  page's order). A slip with the same picks as an earlier one adds its title too. */
export const kuponPicksOf = (slots: CouponSlot[]): Map<string, string[]> => {
  const out = new Map<string, string[]>()
  for (const s of slots)
    for (const leg of s.coupon?.legs ?? []) {
      const had = out.get(leg.id)
      if (!had) out.set(leg.id, [s.spec.title])
      else if (!had.includes(s.spec.title)) had.push(s.spec.title)
    }
  return out
}

/** Total odds as iddaa prints them: two decimals. */
export const fmtOdds = (x: number) => (Math.round(x * 100) / 100).toFixed(2)

/** What a stake pays if the coupon wins: 10 TL at 4.62 pays 46 TL. */
export const pays = (stake: number, odds: number) => Math.round(stake * odds)

/** "Brunson 22+ points", "PHI to win": a leg in words. */
export function legWords(l: Leg): string {
  if (l.kind === 'game') return l.bet
  return `${l.line.name} ${l.bet} ${STAT_UNIT[l.stat]}`
}

/** Why a lost leg lost, in one line (the server's reason for its row), or null. A player rung above
 *  our line can lose while he beat our line: the row's reason explains the other way, so it stays out. */
export function legWhy(l: Leg): string | null {
  if (l.result !== 'lost' || !l.line.why) return null
  if (l.kind === 'player' && (l.line.actual == null || l.line.ours == null || l.line.actual >= l.line.ours)) return null
  return l.line.why.text
}

/** "Why not" (Can 2026-11-22): single long shots worth a try, where our chance is clearly above the
 *  chance the odds need (1 / odds). Kept to ones we can stand behind: player rungs only (our rung
 *  chances matched what happened on the settled nights), at least a 1-in-5 chance, odds of 2.50 or
 *  more, and at least 5 points over what the odds need. One per player (his best value), the best
 *  WHY_NOT_MAX by value, so one player's night is never four picks. Players far over the book's own
 *  line (bookFar) never show: a gap that wide is news we don't have, not value. */
export const WHY_NOT = { minOdd: 2.5, minChance: 0.2, minEdge: 0.05 }
export const WHY_NOT_MAX = 4

export function whyNot(lines: Line[]): Leg[] {
  const value = (l: Leg) => l.chance * l.odd - 1
  const best = new Map<string, Leg>()
  for (const c of candidates(lines)) {
    if (c.kind !== 'player' || c.odd < WHY_NOT.minOdd - 1e-9 || c.chance < WHY_NOT.minChance) continue
    if (c.chance - 1 / c.odd < WHY_NOT.minEdge - 1e-9) continue
    const key = who(c.line)
    const had = best.get(key)
    if (!had || value(c) > value(had) + 1e-9 || (Math.abs(value(c) - value(had)) <= 1e-9 && c.chance > had.chance)) best.set(key, c)
  }
  return [...best.values()].sort((a, b) => value(b) - value(a)).slice(0, WHY_NOT_MAX)
}
