import type { FixtureDay, Game, GameLine } from '../api/client'
import { parseClock, periodSpoken } from './gameClock'
import { catKey, lives } from './linked'
import { wentToOvertime } from './nightClock'
import { isOut, tipOff } from './scores'
import { STAT_COLUMNS, statCategory } from './statOrder'

/* Your matchup, on court (Scores): every player of yours and your rival's whose game has started, with his
   line, and the players of yours who are not in it. */

type FixturePlayer = FixtureDay['games'][number]['my_players'][number]

export interface CourtRow {
  player_id: number
  name: string
  pro_team_id: number | null
  game: Game
  /** His box score line; null when his club is playing without him. */
  line: GameLine | null
  /** Ruled out, when there is no line. */
  out: boolean
}

export interface Court {
  you: CourtRow[]
  rival: CourtRow[]
}

/**
 * The rows of the sheet. A started game gives a row for each line of yours and your rival's; a player of
 * yours on the game's fixture with no line is a row without figures (out, or not used). Scorers first.
 * Your rival's absent players are not known, so only who has a line is listed for them.
 */
export function courtRows(
  games: Game[],
  teamId: number,
  rivalId: number | null,
  upcoming: Map<number, FixturePlayer[]>,
): Court {
  const you: CourtRow[] = []
  const rival: CourtRow[] = []
  for (const game of games) {
    if (game.status === 'scheduled') continue
    const seen = new Set<number>()
    for (const line of game.lines) {
      const row = { player_id: line.player_id, name: line.name, pro_team_id: line.pro_team_id, game, line, out: false }
      if (line.owner_team_id === teamId) {
        you.push(row)
        seen.add(line.player_id)
      } else if (rivalId != null && line.owner_team_id === rivalId) rival.push(row)
    }
    for (const p of upcoming.get(game.id) ?? [])
      if (!seen.has(p.player_id))
        you.push({
          player_id: p.player_id,
          name: p.name,
          pro_team_id: p.pro_team_id ?? null,
          game,
          line: null,
          out: isOut(p.injury_status),
        })
  }
  const order = (a: CourtRow, b: CourtRow) =>
    Number(b.line != null) - Number(a.line != null) || (b.line?.pts ?? 0) - (a.line?.pts ?? 0) || (b.line?.minutes ?? 0) - (a.line?.minutes ?? 0)
  return { you: you.sort(order), rival: rival.sort(order) }
}

/** His club's side of the score: "CHA 116–112", his club's points first. Null when the club is not in the game. */
export function clubScore(row: CourtRow): string | null {
  const g = row.game
  const side = g.away.pro_team_id === row.pro_team_id ? 'away' : g.home.pro_team_id === row.pro_team_id ? 'home' : null
  if (!side) return null
  const own = g[side]
  const other = g[side === 'away' ? 'home' : 'away']
  if (own.score == null || other.score == null) return own.abbrev
  return `${own.abbrev} ${own.score}–${other.score}`
}

const CAT_KEYS = STAT_COLUMNS.flatMap((c) => statCategory(c) ?? []).map(catKey)

/**
 * A player wherever he shows on Scores (beside his game's lane, on the sheet): pointed at, he lights
 * himself everywhere; he stays lit whichever category is pointed at.
 */
export function playerKeys(playerId: number) {
  const key = `p:${playerId}`
  return { ...lives(key, ...CAT_KEYS), 'data-h': key }
}

/** A game's state in words, and the same for a screen reader. */
export function statusOf(game: Game): { text: string; spoken?: string } {
  if (game.status === 'scheduled') return { text: tipOff(game.start) }
  if (game.status === 'final') return { text: wentToOvertime(game) ? 'Final · OT' : 'Final' }
  const c = parseClock(game.clock)
  if (!c) return { text: !game.away.score && !game.home.score ? 'Tip-off' : 'Live' }
  if (c.isBreak)
    return {
      text: c.word ?? 'Break',
      spoken: `Live, ${c.word === 'Half' ? 'halftime' : `end of the ${periodSpoken(c.period)}`}`,
    }
  return { text: `${c.label} ${c.time}`, spoken: `Live, ${c.time} left in the ${periodSpoken(c.period)}` }
}
