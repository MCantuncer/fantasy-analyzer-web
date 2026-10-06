import { useState, type CSSProperties } from 'react'
import type { FixtureDay, Game } from '../api/client'
import { nbaAbbrev } from '../lib/filmRoom'
import { clubScore, courtRows, playerKeys, statusOf, type CourtRow } from '../lib/onCourt'
import { statLine } from '../lib/statLine'
import { initialName } from '../lib/todayMatchup'
import { PlayerHead } from './PlayerHead'
import { PlayerLink } from './PlayerCard'
import type { MatchupSides } from './ScoresMatchup'
import { StatHead, StatRow, StatSheet, StatWho } from './StatSheet'
import { TeamCrest } from './TeamCrest'
import './ScoresOnCourt.css'

/* Scores: your matchup, on court (Hard Light). One stat sheet for every player of yours and your rival's
   whose game has started: his line, where his game stands, and the players of yours who are not in it.
   A row is tied to his name beside the night's lanes; a column to its category in the ledger. oc- prefix. */

type FixturePlayer = FixtureDay['games'][number]['my_players'][number]

/** Where his game stands, and his club's side of the score. */
function Standing({ row }: { row: CourtRow }) {
  const g = row.game
  const live = g.status === 'live'
  const s = statusOf(g)
  const score = clubScore(row)
  if (!row.line)
    return (
      <>
        <span className={row.out ? 'oc-out' : undefined}>{row.out ? 'OUT' : live ? 'Not in yet' : 'Did not play'}</span>
        {score && <span>{score}</span>}
      </>
    )
  return (
    <span className={live ? 'oc-live' : undefined}>
      {live && <i aria-hidden="true" />}
      {s.spoken ? (
        <>
          <span aria-hidden="true">{s.text}</span>
          <span className="sr-only">{s.spoken}</span>
        </>
      ) : (
        s.text
      )}
      {score && ` · ${score}`}
    </span>
  )
}

export function ScoresOnCourt({
  games,
  upcoming,
  teamId,
  sides,
}: {
  games: Game[]
  /** Your players on each game's fixture, by game id: who is missing from a game that has started. */
  upcoming: Map<number, FixturePlayer[]>
  teamId: number
  sides: MatchupSides
}) {
  const rival = sides.rival
  const court = courtRows(games, teamId, rival?.id ?? null, upcoming)
  // One team at a time, with the box score's team switch (Can, 2026-12-01: "Also here needs 'team toggle'"):
  // yours first, theirs a tap away. A side with nobody on court yet can't be picked.
  const [picked, setPicked] = useState<'you' | 'rival' | null>(null)
  if (!court.you.length && !court.rival.length) return null
  const want = rival ? (picked ?? 'you') : 'you'
  const shown = want === 'rival' ? (court.rival.length ? 'rival' : 'you') : court.you.length || !rival ? 'you' : 'rival'
  const group = (name: string, colour: string, rows: CourtRow[]) =>
    rows.length > 0 && (
      <div className="oc-group" role="rowgroup" aria-label={name}>
        {!rival && (
          <div className="oc-team" role="row">
            <span role="cell">
              <TeamCrest name={name} colour={colour} size={20} />
              {name}
            </span>
          </div>
        )}
        {rows.map((r, i) => {
          const player = { id: r.player_id, name: r.name }
          return (
            <StatRow
              key={r.player_id}
              who={
                <PlayerLink player={player} className="oc-pick">
                  <StatWho
                    face={<PlayerHead player={player} size={32} team={r.pro_team_id != null ? nbaAbbrev(r.pro_team_id) : null} />}
                    name={initialName(r.name)}
                    sub={<Standing row={r} />}
                  />
                </PlayerLink>
              }
              line={r.line ? statLine(r.line) : null}
              className={r.game.status === 'live' && r.line ? 'oc-on' : undefined}
              style={{ '--i': i } as CSSProperties}
              {...playerKeys(r.player_id)}
            />
          )
        })}
      </div>
    )
  return (
    <section className="oc" aria-labelledby="oc-title">
      <header className="oc-head">
        <h2 id="oc-title">{rival ? 'Your matchup, on court' : 'Your players, on court'}</h2>
        <p>
          <b className="num">{court.you.length}</b> of yours
          {rival && (
            <>
              {' · '}
              <b className="num">{court.rival.length}</b> of theirs
            </>
          )}
        </p>
      </header>
      {rival && (
        <div className="oc-switch-row">
          <div className="segmented oc-switch" role="group" aria-label="Team">
            {(
              [
                ['you', sides.you, court.you.length],
                ['rival', rival, court.rival.length],
              ] as const
            ).map(([key, team, count]) => (
              <button
                key={key}
                type="button"
                aria-pressed={shown === key}
                disabled={count === 0}
                onClick={() => setPicked(key)}
                style={{ '--tl': team.colour } as CSSProperties}
              >
                <TeamCrest name={team.name} colour={team.colour} size={20} />
                <span className="oc-switch-name">{team.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <StatSheet label={rival ? 'Your matchup, on court' : 'Your players, on court'} className="oc-sheet">
        <StatHead linked />
        {shown === 'you' && group(sides.you.name, sides.you.colour, court.you)}
        {rival && shown === 'rival' && group(rival.name, rival.colour, court.rival)}
      </StatSheet>
    </section>
  )
}
