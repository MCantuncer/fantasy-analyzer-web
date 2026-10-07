import type { Game } from '../api/client'

/* A live game's scoreboard plate (Can 2026-12-01: "I would like to see BONUS for the team when each foul
   they faced will send them to free throw line... more tv scoreboard with timeouts, foul counts, bonus flag").
   The API reads team fouls and timeouts from ESPN's play-by-play and applies the NBA's limits; this turns a
   game into what the plate shows for each side. */

export type Whistle = NonNullable<Game['whistle']>
export type Side = 'away' | 'home'

/** Whether a live game's clock is running ("Q3 2:40", "OT 0:48", "2OT 3:10") or at a break ("Half", "End Q1"). */
export function clockRuns(clock: string | null | undefined): boolean {
  return /^(?:Q\d|\d*OT)(?:\s+\d|$)/.test(String(clock ?? '').trim())
}

export interface PlateRow {
  /** Every foul this side faces from here sends it to the line: the other side has none left to give. */
  bonus: boolean
  /** This side's team fouls this period; null at a break, when they reset. */
  fouls: number | null
  /** One foul left to give (only in the last two minutes of a period). */
  oneToGive: boolean
  /** Timeouts it can still call (the API applies the 4th quarter and overtime limits). */
  timeouts: number
}

export interface Plate {
  running: boolean
  away: PlateRow
  home: PlateRow
}

/** What a live game's plate shows; null for a game that isn't live or has no whistle. */
export function plateOf(game: Game): Plate | null {
  const w = game.whistle
  if (game.status !== 'live' || !w) return null
  const running = clockRuns(game.clock)
  const row = (side: Side): PlateRow => {
    const s = w[side]
    const o = w[side === 'away' ? 'home' : 'away']
    return {
      bonus: running && o.to_give === 0,
      fouls: running ? (s.fouls[s.fouls.length - 1] ?? 0) : null,
      oneToGive: running && s.to_give === 1,
      timeouts: s.timeouts,
    }
  }
  return { running, away: row('away'), home: row('home') }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** What a screen reader hears for one side of the plate. */
export function plateSentence(game: Game, side: Side): string {
  const p = plateOf(game)
  const w = game.whistle
  if (!p || !w) return ''
  const r = p[side]
  const name = game[side].name
  const timeouts = `${plural(r.timeouts, 'timeout', 'timeouts')} left.`
  if (r.fouls == null) return `${name}: ${timeouts}`
  const give = w[side].to_give
  return `${name}${r.bonus ? ' in the bonus' : ''}: ${plural(r.fouls, 'team foul', 'team fouls')} this period, ${give === 0 ? 'none' : give} to give, ${timeouts}`
}

/** The sides that just went into the bonus between two polls (said aloud once). */
export function intoBonus(before: Plate | null, now: Plate | null): Side[] {
  if (!before || !now) return []
  return (['away', 'home'] as const).filter((s) => now[s].bonus && !before[s].bonus)
}

/** Each club's plate for a screen reader, read on the lane's own button. */
export function plateSpoken(game: Game): string {
  if (!plateOf(game)) return ''
  return `. ${plateSentence(game, 'away')} ${plateSentence(game, 'home')}`
}
