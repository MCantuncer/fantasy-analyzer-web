import type { FixtureDay, Game, GameLine } from '../api/client'

export interface NightTotals {
  played: number
  pts: number
  reb: number
  ast: number
  stl: number
  blk: number
  tpm: number
  to: number
  fgm: number
  fga: number
  ftm: number
  fta: number
}

/** Your players' combined line for the day, in the league's nine categories. */
export function nightTotals(games: Game[], teamId: number): NightTotals {
  const t: NightTotals = {
    played: 0,
    pts: 0,
    reb: 0,
    ast: 0,
    stl: 0,
    blk: 0,
    tpm: 0,
    to: 0,
    fgm: 0,
    fga: 0,
    ftm: 0,
    fta: 0,
  }
  for (const line of myLines(games, teamId)) {
    t.played += 1
    t.pts += line.pts
    t.reb += line.reb
    t.ast += line.ast
    t.stl += line.stl
    t.blk += line.blk
    t.tpm += line.tpm
    t.to += line.to
    t.fgm += line.fgm
    t.fga += line.fga
    t.ftm += line.ftm
    t.fta += line.fta
  }
  return t
}

export function myLines(games: Game[], teamId: number): GameLine[] {
  return games.flatMap((g) => g.lines.filter((l) => l.owner_team_id === teamId))
}

/** A rough single-number game score, only used to pick who stood out. */
export function impact(l: GameLine): number {
  return l.pts + l.reb + l.ast + 2 * (l.stl + l.blk) + l.tpm - l.to - 0.5 * (l.fga - l.fgm)
}

export function best(lines: GameLine[]): GameLine | undefined {
  return lines.reduce<GameLine | undefined>((top, l) => (!top || impact(l) > impact(top) ? l : top), undefined)
}

/** "36 pts, 12 reb, 5 ast": points always, then the two biggest of rebounds, assists, steals, blocks. */
export function statLine(l: GameLine): string {
  const extras = (
    [
      [l.reb, 'reb'],
      [l.ast, 'ast'],
      [l.stl, 'stl'],
      [l.blk, 'blk'],
    ] as [number, string][]
  )
    .filter(([v]) => v >= 3)
    .sort((a, b) => b[0] - a[0])
    .slice(0, 2)
  return [`${l.pts} pts`, ...extras.map(([v, k]) => `${v} ${k}`)].join(', ')
}

export function ratio(made: number, attempts: number): string {
  return attempts ? (made / attempts).toFixed(3).replace(/^0/, '') : '—'
}

/** "Thu 23" from an ESPN game date (YYYY-MM-DD, the US date of the games). */
export function dayLabel(date: string | null | undefined): string {
  if (!date) return ''
  const [y, m, d] = date.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return `${dt.toLocaleDateString('en-US', { weekday: 'short' })} ${d}`
}

/** Today's US date of games (YYYY-MM-DD, New York time), to mark tonight in the date strip. */
export function usToday(now: Date = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
}

/** Tip-off in the viewer's own time zone. */
export function tipOff(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

export function winner(g: Game): 'away' | 'home' | null {
  if (g.status !== 'final' || g.away.score == null || g.home.score == null || g.away.score === g.home.score) return null
  return g.away.score > g.home.score ? 'away' : 'home'
}

/** Who is ahead right now, live or final; null before tip-off and when level. */
export function leader(g: Game): 'away' | 'home' | null {
  if (g.status === 'scheduled' || g.away.score == null || g.home.score == null || g.away.score === g.home.score)
    return null
  return g.away.score > g.home.score ? 'away' : 'home'
}

/** "Sat 24 Oct", for a longer date label. */
export function longDayLabel(date: string | null | undefined): string {
  if (!date) return ''
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' })
}

const DAY_MS = 86_400_000
const utcDay = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

/** What a day of games is called from today: "Tonight", "Last night", "Tomorrow", or its weekday. */
export function nightName(date: string | null | undefined, today: string = usToday()): string {
  if (!date) return ''
  const diff = Math.round((utcDay(date) - utcDay(today)) / DAY_MS)
  if (diff === 0) return 'Tonight'
  if (diff === -1) return 'Last night'
  if (diff === 1) return 'Tomorrow'
  return new Date(utcDay(date)).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })
}

const OUT = new Set(['OUT', 'INJURY_RESERVE', 'SUSPENSION'])

export function isOut(injuryStatus: string): boolean {
  return OUT.has(injuryStatus)
}

/** Games your healthy players still have this week, counted per player. */
export function gamesLeft(week: FixtureDay[]): number {
  return week.reduce(
    (n, d) => n + d.games.reduce((m, g) => m + g.my_players.filter((p) => !isOut(p.injury_status)).length, 0),
    0,
  )
}

/** "Boston Celtics" → "Celtics", "Portland Trail Blazers" → "Trail Blazers". */
export function nickname(name: string) {
  const words = name.trim().split(/\s+/)
  if (words.length < 2) return name
  return /trail/i.test(words[words.length - 2]) ? words.slice(-2).join(' ') : words[words.length - 1]
}

/** The board's three groups (Can, 2026-11-29, Rundown): live games first, then the ones still to tip, then finals. */
export type GameGroup = 'live' | 'next' | 'final'
export const GROUP_WORD: Record<GameGroup, string> = { live: 'Live', next: 'Up next', final: 'Final' }

/**
 * The night split by state, in the order Live, Up next, Final, keeping the incoming order inside each
 * group (your matchup's games first). Only groups with games are returned. A game moves only when its
 * status changes: a scheduled game past its tip time stays in Up next.
 */
export function groupGames(games: Game[]): { group: GameGroup; games: Game[] }[] {
  const by: Record<GameGroup, Game[]> = { live: [], next: [], final: [] }
  for (const g of games) by[g.status === 'live' ? 'live' : g.status === 'final' ? 'final' : 'next'].push(g)
  return (['live', 'next', 'final'] as const).filter((k) => by[k].length).map((group) => ({ group, games: by[group] }))
}
