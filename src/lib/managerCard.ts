import { useSyncExternalStore } from 'react'
import {
  fetchTeamCard,
  type AnalysisReport,
  type FantasyTeamCard,
  type LeagueRef,
  type TeamCardWeek,
  type TradeIdea,
} from '../api/client'
import type { Credentials } from './credentials'
import { lightReach, marginText } from './matchupStage'
import type { PairCell } from './catStrip'
import { CATEGORY_ORDER } from './statOrder'
import type { CheckDeal } from './tradeCheck'

// The team & manager card ("Advance Scout"): a fantasy team of the league, opened from any team name.
// One at a time; a player card opened from it sits on top (card on card). A module store, like the
// player card's, so App doesn't wrap every page in a provider.
let open: number | null = null
let opener: HTMLElement | null = null
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** Opens a fantasy team's card, remembering where focus was so closing it goes back there. */
export function openManagerCard(teamId: number) {
  opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  open = teamId
  emit()
}

export function closeManagerCard() {
  if (open === null) return
  open = null
  emit()
  opener?.focus({ preventScroll: true })
  opener = null
}

/** The open team's id, or null. */
export function useManagerCardOpen(): number | null {
  return useSyncExternalStore(
    subscribe,
    () => open,
    () => null,
  )
}

// Whether a host is mounted (a league is open): outside one, team names stay plain text.
let hosted = false
const hostListeners = new Set<() => void>()

export function setManagerCardHosted(next: boolean) {
  if (hosted === next) return
  hosted = next
  hostListeners.forEach((l) => l())
}

export function useManagerCardHosted(): boolean {
  return useSyncExternalStore(
    (l) => {
      hostListeners.add(l)
      return () => hostListeners.delete(l)
    },
    () => hosted,
    () => false,
  )
}

// Check a Trade lives on the Moves pages (Report): while it is mounted it lends the card a way in.
let checker: ((deal: CheckDeal) => void) | null = null
const checkListeners = new Set<() => void>()

export function setTradeChecker(next: ((deal: CheckDeal) => void) | null) {
  checker = next
  checkListeners.forEach((l) => l())
}

export function useTradeChecker(): ((deal: CheckDeal) => void) | null {
  return useSyncExternalStore(
    (l) => {
      checkListeners.add(l)
      return () => checkListeners.delete(l)
    },
    () => checker,
    () => null,
  )
}

// The League page's own read: moves once a day for totals, live during the week for the score.
export function teamCardQuery(ref: LeagueRef, teamId: number, creds: Credentials | null) {
  return {
    queryKey: ['team-card', ref.leagueId, ref.season, teamId, creds?.swid ?? null],
    queryFn: () => fetchTeamCard(ref, teamId, creds),
    retry: false,
    staleTime: 2 * 60_000,
  }
}

/** One category lane: their wall (a) against yours (b), on season totals. */
export interface Lane {
  cat: string
  lowerBetter: boolean
  theirs: number | null
  mine: number | null
  theirRank: number | null
  myRank: number | null
  /** Who is better this season: 'a' them, 'b' you. */
  leader: 'a' | 'b' | 'tie' | 'none'
  /** How far the leader's light reaches (0 to 1), on the League stage's scale. */
  reach: number
  /** The plain difference from your seat, as on the League stage: "+253", "−.053". */
  margin: string
  /** Whether the margin is good for you (your light), bad (theirs) or neither. */
  good: boolean | null
}

/** The nine lanes, in the site's category order. With no ``mine`` (your own card), only your wall. */
export function lanes(card: FantasyTeamCard, mine: number | null): Lane[] {
  const byCat = new Map(card.categories.map((c) => [c.cat, c]))
  return CATEGORY_ORDER.filter((c) => byCat.has(c)).map((cat) => {
    const c = byCat.get(cat)!
    const lowerBetter = c.lower_better ?? false
    const them = c.teams.find((t) => t.team_id === card.team_id) ?? null
    const me = mine == null || mine === card.team_id ? null : (c.teams.find((t) => t.team_id === mine) ?? null)
    const leader: Lane['leader'] =
      !them || !me ? 'none' : them.rank === me.rank ? 'tie' : them.rank < me.rank ? 'a' : 'b'
    // The League stage's cell, from your seat (a = you), so the margin reads the same on both.
    const cell = {
      stat: cat,
      a: me?.value ?? null,
      b: them?.value ?? null,
      leader: leader === 'a' ? 'b' : leader === 'b' ? 'a' : leader,
    } as PairCell
    return {
      cat,
      lowerBetter,
      theirs: them?.value ?? null,
      mine: me?.value ?? null,
      theirRank: them?.rank ?? null,
      myRank: me?.rank ?? null,
      leader,
      reach: lightReach(cell),
      margin: leader === 'none' ? '' : marginText(cell),
      good: leader === 'b' ? true : leader === 'a' ? false : null,
    }
  })
}

/** Your own card's light: how high you rank, from a sliver (last) to the far wall (first). */
export function rankReach(rank: number | null, teams: number): number {
  if (rank == null || teams < 2) return 0
  return Math.max(0.035, (teams - rank) / (teams - 1))
}

/** "1st", "2nd", "3rd", "11th". */
export function ordinal(n: number): [string, string] {
  const tens = n % 100
  const s = tens >= 11 && tens <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
  return [String(n), s]
}

/** A season total as printed at a wall: ".468" for shooting, "1130" for counts. */
export function totalText(cat: string, v: number | null): string {
  if (v == null) return '–'
  return cat.endsWith('%') ? v.toFixed(3).replace(/^0(?=\.)/, '') : String(Math.round(v))
}

/** Their best ranks own a category, their worst punt it (top and bottom three of the league). */
export function rankWeight(rank: number | null, teams: number): 'own' | 'punt' | null {
  if (rank == null) return null
  if (rank <= 3) return 'own'
  if (rank > teams - 3) return 'punt'
  return null
}

/** "Won 2 in a row", "Lost 1 in a row", or null after a tie or before any finished week. */
export function streakWords(streak: number): { big: string; small: string } | null {
  if (!streak) return null
  return {
    big: `${streak > 0 ? 'Won' : 'Lost'} ${Math.abs(streak)}`,
    small: 'in a row',
  }
}

/** The weeks the rail shows: every finished week, this week and three ahead, ten at most (the latest). */
export function railWeeks(weeks: TeamCardWeek[], ahead = 3, most = 10): TeamCardWeek[] {
  const shown: TeamCardWeek[] = []
  let left = ahead
  for (const w of weeks) {
    if (w.state === 'ahead') {
      if (left-- <= 0) break
    }
    shown.push(w)
  }
  return shown.slice(-most)
}

export type WeekOutcome = 'won' | 'lost' | 'tied' | 'live' | 'ahead'

export function weekOutcome(w: TeamCardWeek): WeekOutcome {
  if (w.state === 'ahead') return 'ahead'
  if (w.state === 'live') return 'live'
  return w.wins > w.losses ? 'won' : w.losses > w.wins ? 'lost' : 'tied'
}

/** Finished weeks won and lost. */
export function weekTally(weeks: TeamCardWeek[]): {
  won: number
  lost: number
  tied: number
} {
  const out = { won: 0, lost: 0, tied: 0 }
  for (const w of weeks) {
    const o = weekOutcome(w)
    if (o === 'won' || o === 'lost' || o === 'tied') out[o]++
  }
  return out
}

/** In how many finished weeks they won a category. */
export function catWeeks(weeks: TeamCardWeek[], cat: string): { won: number; of: number } {
  let won = 0
  let of = 0
  for (const w of weeks) {
    const r = w.cats?.[cat]
    if (!r) continue
    of++
    if (r === 'win') won++
    else if (r === 'tie') won += 0.5
  }
  return { won, of }
}

/** The next week this team meets you, at or after this week; null when it doesn't come. */
export function nextMeeting(card: FantasyTeamCard, mine: number | null): TeamCardWeek | null {
  if (mine == null || mine === card.team_id) return null
  return card.weeks.find((w) => w.opponent_id === mine && w.state !== 'final') ?? null
}

/** Our engine's best trade with this team: the one that lifts your playoff odds most. */
export function bestIdea(report: AnalysisReport | null, teamId: number): TradeIdea | null {
  if (!report) return null
  const all = [...report.trades, ...report.edge_trades, ...(report.vision_trades ?? [])].filter(
    (t) => t.partner_team_id === teamId,
  )
  if (!all.length) return null
  return all.reduce((best, t) =>
    t.playoff_pct_after - t.playoff_pct_before > best.playoff_pct_after - best.playoff_pct_before ? t : best,
  )
}

export interface WinShift {
  cat: string
  before: number
  after: number
}

/** The idea's two biggest gains and two biggest costs in your weekly win chance (a point or more). */
export function winShifts(idea: TradeIdea): {
  gains: WinShift[]
  costs: WinShift[]
} {
  const rows = (idea.category_detail ?? []).map((d) => ({
    cat: d.category,
    before: d.my_win_before,
    after: d.my_win_after,
  }))
  const moved = rows.filter((r) => Math.abs(r.after - r.before) >= 0.01)
  const gains = moved
    .filter((r) => r.after > r.before)
    .sort((x, y) => y.after - y.before - (x.after - x.before))
    .slice(0, 2)
  const costs = moved
    .filter((r) => r.after < r.before)
    .sort((x, y) => x.after - x.before - (y.after - y.before))
    .slice(0, 2)
  return { gains, costs }
}

/** The category the idea helps you most in, for the pen's ring on the stage. */
export function ideaCat(idea: TradeIdea | null): string | null {
  if (!idea) return null
  return winShifts(idea).gains[0]?.cat ?? null
}
