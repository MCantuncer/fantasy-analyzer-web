// The League lineup (Your matchup → Today) as the stat sheet reads it: who has played, who is still to
// come, who gives nothing today, and the bench. Pure, so the page only draws.

import type { Game, GameLine } from '../api/client'
import { isBench, isIR } from './myPlayers'
import type { PlayerRow } from './myPlayers'
import { tipOff } from './scores'
import { STAT_COLUMNS } from './statOrder'
import type { StatColumn } from './statOrder'

const MINUTE = 60_000
const OUT = new Set(['OUT', 'INJURY_RESERVE', 'SUSPENSION'])

export const hasPlayed = (r: PlayerRow) => !!r.line && r.line.minutes > 0
/** Ruled out, with no minutes to say otherwise. */
export const isOut = (r: PlayerRow) => !hasPlayed(r) && OUT.has(r.spot.injury_status)

export interface LineupGroups {
  /** Starters with minutes: the finished games first, whoever is still playing last (next to Now). */
  played: PlayerRow[]
  /** Starters whose game is today and who have not played yet. */
  soon: PlayerRow[]
  /** Starters who give nothing today: no game, ruled out, or did not play. */
  rest: PlayerRow[]
  /** Bench players who played anyway, best scorer first. */
  benchPlayed: PlayerRow[]
  /** The rest of the bench: to play today first, then no game. */
  bench: PlayerRow[]
  ir: PlayerRow[]
}

export function lineupGroups(rows: PlayerRow[]): LineupGroups {
  const starters = rows.filter((r) => r.spot.starting)
  const played = starters.filter(hasPlayed).sort((a, b) => Number(a.state === 'live') - Number(b.state === 'live'))
  const waits = (r: PlayerRow) => !hasPlayed(r) && !isOut(r) && (r.state === 'later' || r.state === 'live')
  const soon = starters.filter(waits).sort((a, b) => (a.game!.start < b.game!.start ? -1 : a.game!.start > b.game!.start ? 1 : 0))
  const rest = starters.filter((r) => !hasPlayed(r) && !waits(r))
  const bench = rows.filter((r) => isBench(r.spot))
  const benchPlayed = bench.filter(hasPlayed).sort((a, b) => b.line!.pts - a.line!.pts)
  const idle = (r: PlayerRow) => Number(r.state === 'idle' || isOut(r))
  return {
    played,
    soon,
    rest,
    benchPlayed,
    bench: bench.filter((r) => !hasPlayed(r)).sort((a, b) => idle(a) - idle(b)),
    ir: rows.filter((r) => isIR(r.spot)),
  }
}

/** A starter's part of one column's total. */
export interface WallPart {
  id: number
  value: number
  /** His game is still on: the part is still growing. */
  live: boolean
}

function made(l: GameLine, c: StatColumn): number {
  switch (c) {
    case 'MIN':
      return l.minutes
    case 'FG':
      return l.fgm
    case 'FT':
      return l.ftm
    case '3PM':
      return l.tpm
    case 'REB':
      return l.reb
    case 'AST':
      return l.ast
    case 'STL':
      return l.stl
    case 'BLK':
      return l.blk
    case 'TO':
      return l.to
    case 'PTS':
      return l.pts
  }
}

/**
 * The wall under the totals, column by column: who brought each number, in the rows' order. Shooting is
 * cut by makes. A column nobody has added to is an empty list (the wall stays closed there).
 */
export function wallParts(played: PlayerRow[]): WallPart[][] {
  return STAT_COLUMNS.map((c) =>
    played
      .map((r) => ({ id: r.spot.player_id, value: made(r.line!, c), live: r.state === 'live' }))
      .filter((p) => p.value > 0),
  )
}

/** A bench line in words, without its points (they are printed beside it): "5 ast · 3 reb · 2 3pm". */
export function benchLine(l: GameLine): string {
  const parts: [number, string][] = [
    [l.reb, 'reb'],
    [l.ast, 'ast'],
    [l.tpm, '3pm'],
    [l.stl, 'stl'],
    [l.blk, 'blk'],
  ]
  return parts
    .filter(([v]) => v > 0)
    .sort((a, b) => b[0] - a[0])
    .slice(0, 4)
    .map(([v, w]) => `${v} ${w}`)
    .join(' · ')
}

function sides(r: PlayerRow, g: Game) {
  return g.home.pro_team_id === r.spot.pro_team_id ? [g.home, g.away] : [g.away, g.home]
}

const versus = (r: PlayerRow, g: Game) => `${g.home.pro_team_id === r.spot.pro_team_id ? 'vs' : '@'} ${sides(r, g)[1].abbrev}`

function result(r: PlayerRow, g: Game): string {
  const [a, b] = sides(r, g)
  if (a.score == null || b.score == null) return ''
  return `${a.score > b.score ? 'W' : 'L'} ${a.score}–${b.score}`
}

export interface GameWords {
  words: string
  /** His game is on and he is part of it: the words are the clock, in gold. */
  live: boolean
  /** Ruled out: the row says OUT before the words. */
  out: boolean
}

/**
 * What a player's day is, in a few words: "Final · L 91–116", "Q1 11:42 · HOU 0–0", "10:00 PM vs ORL",
 * "Tips in 15 min vs ORL", "OKC playing" (he is out), "Did not play · W 110–98". With no game today:
 * his next one ("Mon @CLE") when the lineup knows it, else "No game".
 */
export function gameWords(r: PlayerRow, now: number): GameWords {
  const g = r.game
  const out = isOut(r)
  if (!g) {
    const n = r.spot.next_game
    if (!n) return { words: 'No game', live: false, out }
    const day = new Date(n.start).toLocaleDateString('en-US', { weekday: 'short' })
    return { words: `${day} ${n.home ? 'vs' : '@'} ${n.opponent.abbrev}`, live: false, out }
  }
  if (out && (r.state === 'later' || r.state === 'live')) return { words: `${sides(r, g)[0].abbrev} playing`, live: false, out }
  if (r.state === 'later') {
    const mins = Math.ceil((new Date(g.start).getTime() - now) / MINUTE)
    return { words: `${mins > 0 && mins <= 60 ? `Tips in ${mins} min` : tipOff(g.start)} ${versus(r, g)}`, live: false, out }
  }
  if (r.state === 'live') {
    const [a, b] = sides(r, g)
    return { words: `${g.clock ?? 'Live'} · ${a.abbrev} ${a.score ?? 0}–${b.score ?? 0}`, live: true, out }
  }
  const score = result(r, g)
  const word = r.state === 'dnp' ? 'Did not play' : 'Final'
  return { words: score ? `${word} · ${score}` : word, live: false, out }
}

/** What the lineup's head says after "today": "1 live · 1 done", "3 to come", "no starters play". */
export function lineupCounts(g: LineupGroups): string {
  const live = g.played.filter((r) => r.state === 'live').length
  const done = g.played.length - live
  const parts = [
    live > 0 ? `${live} live` : '',
    done > 0 ? `${done} done` : '',
    g.soon.length > 0 ? `${g.soon.length} to come` : '',
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : 'no starters play'
}
