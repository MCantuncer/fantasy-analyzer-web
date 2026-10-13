import type { IndexedPlayer, NbaTeamTonight, TeamFive, TonightPlayer } from '../api/client'

/**
 * The NBA team card's "who plays tonight" (Can 2026-12-01, "Floor Light"): the API's five and
 * roster sorted into what the card shows. Each row ends in a door lit from above: a player who
 * plays gets light down to the floor and no number (a healthy player's chance was never
 * measured), a player in doubt gets light down to his chance, one who sits gets none.
 */

export type RowKind = 'plays' | 'doubt' | 'out' | 'sat' | 'inactive'
export type Own = 'yours' | 'free' | 'taken'

export interface TonightRow {
  id: number
  name: string
  pos: string
  kind: RowKind
  /** 0 to 1, for a player in doubt or out with a comeback chance; null otherwise. */
  chance: number | null
  /** The team's word ("Questionable") or ESPN's ("Day-to-day", "Out"). */
  tag: string | null
  basis: string | null
  news: string | null
  missed: number
  played: number
  games: number
  minutes: number | null
  points: number | null
  own: Own
  ownerId: number | null
  rostered: number
}

export interface TonightGroups {
  five: TonightRow[]
  inactive: TonightRow[]
  doubt: TonightRow[]
  out: TonightRow[]
  bench: TonightRow[]
  deep: TonightRow[]
}

/** A healthy player who sat this many team games in a row is not counted as playing. */
export const SAT_GAMES = 2
/** Free agents rostered in under 1% of ESPN leagues and playing under 12 minutes fold away. */
const DEEP_ROSTERED = 1
const DEEP_MINUTES = 12

const SPOT: Record<string, number> = { PG: 0, G: 1, SG: 1, SF: 2, F: 3, PF: 3, C: 4 }
const OUT_TAGS = new Set(['OUT', 'INJURY_RESERVE', 'SUSPENSION'])

function rowOf(p: TonightPlayer, index: Map<number, IndexedPlayer>, myTeamId: number | null, pos?: string | null) {
  const seen = index.get(p.player_id)
  const owner = seen?.owner_team_id ?? null
  const own: Own = owner == null ? 'free' : owner === myTeamId ? 'yours' : 'taken'
  const play = p.play
  let kind: RowKind = 'plays'
  if (play && play.tag !== 'Available') kind = play.tag === 'Out' ? 'out' : 'doubt'
  else if (!play && p.injury_status && OUT_TAGS.has(p.injury_status)) kind = 'out'
  else if (!play && p.injury_status) kind = 'doubt'
  else if (p.missed_in_a_row >= SAT_GAMES) kind = 'sat'
  return {
    id: p.player_id,
    name: p.name,
    pos: pos || p.position,
    kind,
    // Ruled out is no chance at all: a dark door, no number.
    chance: (kind === 'doubt' || kind === 'out') && play && play.chance > 0 ? play.chance : null,
    tag: play?.tag ?? (p.injury_status ? statusWord(p.injury_status) : null),
    basis: play?.basis ?? null,
    news: play?.news ?? null,
    missed: p.missed_in_a_row,
    played: p.played,
    games: p.games,
    minutes: p.minutes,
    points: p.points,
    own,
    ownerId: owner,
    rostered: seen?.percent_owned ?? 0,
  } satisfies TonightRow
}

/** ESPN's tag in words, for a player with no chance worked out. */
export function statusWord(tag: string): string {
  switch (tag) {
    case 'DAY_TO_DAY':
      return 'Day-to-day'
    case 'OUT':
    case 'INJURY_RESERVE':
      return 'Out'
    case 'SUSPENSION':
      return 'Suspended'
    default:
      return tag.charAt(0) + tag.slice(1).toLowerCase().replace(/_/g, ' ')
  }
}

/** Most minutes over the last ten games first (minutes a game times games played). */
export const byMinutes = (a: TonightRow, b: TonightRow) =>
  (b.minutes ?? -1) * b.played - (a.minutes ?? -1) * a.played || a.name.localeCompare(b.name)

/** The card's groups: the five in position order, then the inactive list, who is in doubt, who is
 * out, the bench by minutes and the deep bench. */
export function tonightGroups(
  data: Pick<NbaTeamTonight, 'five' | 'players'>,
  index: IndexedPlayer[],
  myTeamId: number | null,
): TonightGroups {
  const known = new Map(index.map((p) => [p.player_id, p]))
  const byId = new Map(data.players.map((p) => [p.player_id, p]))
  const five: TonightRow[] = []
  const taken = new Set<number>()
  for (const s of data.five?.starters ?? []) {
    const p = s.player_id != null ? byId.get(s.player_id) : undefined
    if (!p || taken.has(p.player_id)) continue
    taken.add(p.player_id)
    five.push(rowOf(p, known, myTeamId, s.position))
  }
  five.sort((a, b) => (SPOT[a.pos] ?? 9) - (SPOT[b.pos] ?? 9))
  const inactive: TonightRow[] = []
  for (const s of data.five?.inactive ?? []) {
    const p = s.player_id != null ? byId.get(s.player_id) : undefined
    if (!p || taken.has(p.player_id)) continue
    taken.add(p.player_id)
    inactive.push({ ...rowOf(p, known, myTeamId), kind: 'inactive', chance: null })
  }
  const rest = data.players.filter((p) => !taken.has(p.player_id)).map((p) => rowOf(p, known, myTeamId))
  const deepOne = (r: TonightRow) =>
    r.kind !== 'doubt' &&
    r.kind !== 'out' &&
    r.own === 'free' &&
    r.rostered < DEEP_ROSTERED &&
    (r.minutes == null || r.minutes < DEEP_MINUTES)
  return {
    five,
    inactive,
    doubt: rest.filter((r) => r.kind === 'doubt').sort(byMinutes),
    out: rest.filter((r) => r.kind === 'out').sort(byMinutes),
    bench: rest.filter((r) => (r.kind === 'plays' || r.kind === 'sat') && !deepOne(r)).sort(byMinutes),
    deep: rest.filter((r) => (r.kind === 'plays' || r.kind === 'sat') && deepOne(r)).sort(byMinutes),
  }
}

/** How far the light falls in a row's door, 0 to 1. A player who plays gets the whole door. */
export function doorLight(r: Pick<TonightRow, 'kind' | 'chance'>): number {
  if (r.kind === 'plays') return 1
  if ((r.kind === 'doubt' || r.kind === 'out') && r.chance != null) return Math.min(0.99, Math.max(0.01, r.chance))
  return 0
}

/** "62%", never 0% or 100%: a chance is never a certainty. */
export function chanceText(c: number): string {
  return `${Math.min(99, Math.max(1, Math.round(c * 100)))}%`
}

/** The card's two pen marks: an underline on the free agent who starts tonight, a ring on your
 * least likely player. None once the game is under way (no pickup can help then). */
export function penMarks(
  g: TonightGroups,
  live: boolean,
  tonight: boolean,
): { underline: number | null; ring: number | null } {
  if (live) return { underline: null, ring: null }
  const fa = tonight ? g.five.filter((r) => r.own === 'free' && r.kind === 'plays').sort(byMinutes)[0] : undefined
  const mine = [...g.five, ...g.doubt, ...g.out]
    .filter((r) => r.own === 'yours' && r.chance != null)
    .sort((a, b) => a.chance! - b.chance!)[0]
  return { underline: fa?.id ?? null, ring: mine?.id ?? null }
}

export const STAGES: { id: TeamFive['stage']; label: string }[] = [
  { id: 'last_game', label: 'Last game' },
  { id: 'expected', label: 'Expected' },
  { id: 'confirmed', label: 'Confirmed' },
]

/** "10h 05m" until a tip within a day, else null. */
export function untilText(start: string, now: number): string | null {
  const m = Math.max(0, Math.round((Date.parse(start) - now) / 60000))
  if (m >= 24 * 60) return null
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
}

/** Whether a tip-off falls on the viewer's today or the early hours after it (an NBA night seen from
 * Europe): within 20 hours. */
export function isTonight(start: string, now: number): boolean {
  return Date.parse(start) - now < 20 * 3600_000
}

const SUFFIX = /^(jr|sr|ii|iii|iv|v)\.?$/i

/** The name a door shows: his last name, with his first initial when another of the five shares it. */
export function doorName(name: string, five: string[]): string {
  const last = (n: string) => {
    const words = n.trim().split(/\s+/)
    while (words.length > 1 && SUFFIX.test(words[words.length - 1])) words.pop()
    return words.slice(1).join(' ') || words[0]
  }
  const mine = last(name)
  const shared = five.some((other) => other !== name && last(other) === mine)
  return shared ? `${name.trim()[0]}. ${mine}` : mine
}

/** The short word a door's edge carries: "Q", "D", "P", "DTD", "Out". */
export function tagShort(tag: string | null): string {
  switch (tag) {
    case 'Questionable':
      return 'Q'
    case 'Doubtful':
      return 'D'
    case 'Probable':
      return 'P'
    case 'Day-to-day':
      return 'DTD'
    default:
      return tag ?? ''
  }
}

/** How bright the lamp over the five burns: a guess from the last game, nba.com's expected five, the
 * team's word. */
export const STAGE_LAMP: Record<string, number> = { last_game: 0.36, expected: 0.62, confirmed: 1 }
