// "Schedule this week" on the player card: his NBA team's games Monday to Sunday of the matchup week,
// laid out as seven US days on one floor (fantasy days follow ESPN's US dates), tip-offs in the viewer's
// own clock. Pure: the card passes the API's week, his game log, his health, the time and the zone.
import type { GameStats, PlayerCard } from '../api/client'

export type CardWeek = NonNullable<PlayerCard['week']>
type ApiGame = NonNullable<CardWeek['days'][number]['game']>

/** US dates: the fantasy day a game counts on. */
export const US_ZONE = 'America/New_York'

export type WeekStatus = 'final' | 'live' | 'scheduled'

export interface WeekGame {
  gameId: number
  opponent: string
  home: boolean
  start: Date
  status: WeekStatus
  backToBack: boolean
  /** Final, and he took the floor: his line from the game log when it has it. */
  played: boolean
  line: GameStats | null
  /** Final and he sat it out. */
  satOut: boolean
  /** Still to come but he is listed out: the next game is the one he is ruled out of. */
  miss: boolean
  /** The next game still to tip off (and he is not ruled out of it). */
  next: boolean
  /** Tip-off in the viewer's clock, "03:00". */
  time: string
  /** The viewer's weekday when the game falls on another day for them than the US day ("Wed"), else null. */
  localDay: string | null
  /** The full pair for the open game: "Tue Dec 1 · 19:00 ET" and the viewer's "Wed 03:00". */
  usWhen: string
  localWhen: string
}

export interface WeekDay {
  date: string
  /** "Mon" */
  weekday: string
  /** Day of the month, "30" */
  dayNum: string
  today: boolean
  game: WeekGame | null
}

export interface WeekBucket {
  games: number
  teams: number
  his: boolean
}

export interface WeekView {
  days: WeekDay[]
  games: WeekGame[]
  /** "Nov 30 – Dec 6" */
  range: string
  total: number
  ahead: number
  buckets: WeekBucket[]
  /** He plays more games than most NBA teams this week: the pen rings his bucket. */
  ring: boolean
  /** Where Now stands: the day's index and how far into the US day (0..1); null outside the week. */
  now: { index: number; at: number } | null
  /** One sentence for screen readers. */
  summary: string
}

const fmt = (zone: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: zone, ...o })

/** YYYY-MM-DD of a moment in a zone. */
export function zoneDate(at: Date, zone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
}

function clock(at: Date, zone: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at)
}

function weekday(at: Date, zone: string): string {
  return fmt(zone, { weekday: 'short' }).format(at)
}

/** Noon UTC of a US date: the same calendar day in every zone from UTC-11 to UTC+11. */
function noon(date: string): Date {
  return new Date(`${date}T12:00:00Z`)
}

/** The viewer's zone, or UTC when the browser won't say. */
export function viewerZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

/** "Istanbul" from "Europe/Istanbul", "New York" from "America/New_York". */
export function zoneCity(zone: string): string {
  const city = zone.split('/').pop() ?? zone
  return city.replace(/_/g, ' ')
}

/** The Next game section's aside: "Tue @ PHI". */
export function nextGameAside(view: WeekView | null): string | null {
  const g = view?.games.find((x) => x.status === 'scheduled' && !x.miss)
  if (!g) return null
  const day = view!.days.find((d) => d.game === g)
  return `${day?.weekday ?? ''} ${g.home ? 'vs' : '@'} ${g.opponent}`.trim()
}

export function weekView(
  week: CardWeek | null | undefined,
  log: PlayerCard['games'],
  injury: string,
  now: Date,
  zone: string,
  team = 'His team',
): WeekView | null {
  if (!week || !week.days.length) return null
  const lines = new Map(log.map((g) => [g.game_id, g]))
  const today = zoneDate(now, US_ZONE)
  const out = injury === 'OUT'
  let ruledOut = false
  let nextSet = false

  const toGame = (g: ApiGame): WeekGame => {
    const start = new Date(g.start)
    const logged = lines.get(g.game_id)
    const final = g.status === 'final'
    const satOut = final && logged?.played === false
    const played = final && !satOut
    let miss = false
    let next = false
    if (g.status === 'scheduled') {
      if (out && !ruledOut) {
        miss = true
        ruledOut = true
      } else if (!nextSet) {
        next = true
        nextSet = true
      }
    }
    const localDiffers = zoneDate(start, zone) !== zoneDate(start, US_ZONE)
    const usDay = fmt(US_ZONE, { weekday: 'short', month: 'short', day: 'numeric' }).format(start)
    return {
      gameId: g.game_id,
      opponent: g.opponent,
      home: g.home,
      start,
      status: g.status,
      backToBack: g.back_to_back,
      played,
      line: played && logged ? logged.stats : null,
      satOut,
      miss,
      next,
      time: clock(start, zone),
      localDay: localDiffers ? weekday(start, zone) : null,
      usWhen: `${usDay.replace(',', '')} · ${clock(start, US_ZONE)} ET`,
      localWhen: `${weekday(start, zone)} ${clock(start, zone)}`,
    }
  }

  const days: WeekDay[] = week.days.map((d) => {
    const at = noon(d.date)
    return {
      date: d.date,
      weekday: fmt('UTC', { weekday: 'short' }).format(at),
      dayNum: fmt('UTC', { day: 'numeric' }).format(at),
      today: d.date === today,
      game: d.game ? toGame(d.game) : null,
    }
  })
  const games = days.flatMap((d) => (d.game ? [d.game] : []))
  const total = games.length
  const ahead = games.filter((g) => g.status === 'scheduled' && !g.miss).length

  const counts = new Map(week.nba.map((s) => [s.games, s.teams]))
  const top = Math.max(4, total, ...week.nba.map((s) => s.games))
  const buckets: WeekBucket[] = []
  for (let n = 1; n <= top; n++) buckets.push({ games: n, teams: counts.get(n) ?? 0, his: n === total })
  const mode = [...week.nba].filter((s) => s.games > 0).sort((a, b) => b.teams - a.teams || a.games - b.games)[0]
  const ring = mode != null && total > mode.games

  const first = noon(days[0].date)
  const last = noon(days[days.length - 1].date)
  const sameMonth = first.getUTCMonth() === last.getUTCMonth()
  const md = (d: Date) => fmt('UTC', { month: 'short', day: 'numeric' }).format(d)
  const range = `${md(first)} – ${sameMonth ? fmt('UTC', { day: 'numeric' }).format(last) : md(last)}`

  const todayIndex = days.findIndex((d) => d.today)
  let nowAt: WeekView['now'] = null
  if (todayIndex >= 0) {
    const parts = fmt(US_ZONE, { hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(now)
    const part = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0)
    nowAt = { index: todayIndex, at: Math.min(1, (part('hour') * 60 + part('minute')) / 1440) }
  }

  const played = games.filter((g) => g.played).length
  const live = games.filter((g) => g.status === 'live').length
  const missed = games.filter((g) => g.miss || g.satOut).length
  const more = week.nba.filter((s) => s.games > total).reduce((a, s) => a + s.teams, 0)
  const fewer = week.nba.filter((s) => s.games < total).reduce((a, s) => a + s.teams, 0)
  const same = Math.max(0, (counts.get(total) ?? 1) - 1)
  const parts = [
    `${played} played`,
    live ? `${live} live` : '',
    `${ahead} to come`,
    missed ? `${missed} missed or likely missed` : '',
  ].filter(Boolean)
  const summary =
    `${team} plays ${total} ${total === 1 ? 'game' : 'games'} this week: ${parts.join(', ')}. ` +
    `${more} NBA teams play more, ${same} the same, ${fewer} fewer. Times are ${zoneCity(zone)} time.`

  return { days, games, range, total, ahead, buckets, ring, now: nowAt, summary }
}
