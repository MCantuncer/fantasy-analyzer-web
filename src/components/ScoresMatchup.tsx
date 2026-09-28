import { Fragment, type CSSProperties } from 'react'
import type { Game } from '../api/client'
import { formatStat, signedMargin } from '../lib/league'
import { catKey, linked } from '../lib/linked'
import { best, myLines, nightName, nightTotals, statLine } from '../lib/scores'
import { PlayerHead } from './PlayerHead'
import { PlayerLink } from './PlayerCard'
import { TeamCrest } from './TeamCrest'
import './ScoresMatchup.css'

/* Scores, the night in your matchup (Hard Light): one ledger beside the night's clock. A category is a
   line: yours, the margin signed for you, theirs. The side that leads is in full ink. Before your rival
   has played the ledger is your column alone. Classes are prefixed sm-. */

export interface MatchupSides {
  you: { name: string; colour: string }
  rival: { id: number; name: string; colour: string } | null
}

type Totals = ReturnType<typeof nightTotals>

/** The night's nine category figures for one fantasy team, from its players' box score lines. */
function nightFigures(t: Totals): { stat: string; value: number }[] {
  const pct = (m: number, a: number) => (a ? m / a : 0)
  return [
    { stat: 'FG%', value: pct(t.fgm, t.fga) },
    { stat: 'FT%', value: pct(t.ftm, t.fta) },
    { stat: '3PM', value: t.tpm },
    { stat: 'REB', value: t.reb },
    { stat: 'AST', value: t.ast },
    { stat: 'STL', value: t.stl },
    { stat: 'BLK', value: t.blk },
    { stat: 'TO', value: t.to },
    { stat: 'PTS', value: t.pts },
  ]
}

const leads = (stat: string, a: number, b: number) => (stat === 'TO' ? a < b : a > b)

export function ScoresMatchup({
  games,
  date,
  teamId,
  sides,
}: {
  games: Game[]
  /** The day of games, for its name: "Tonight", "Last night", its weekday. */
  date: string | null | undefined
  teamId: number
  sides: MatchupSides
}) {
  const t = nightTotals(games, teamId)
  if (t.played === 0) return null
  const rival = sides.rival
  const o = rival ? nightTotals(games, rival.id) : null
  const top = best(myLines(games, teamId))
  const mine = nightFigures(t)
  // Only compare once they have played; an empty side isn't a contest.
  const theirs = rival && o && o.played > 0 ? nightFigures(o) : null
  const rows = mine.map((m, i) => {
    const th = theirs ? theirs[i].value : null
    const lead = th == null || m.value === th ? 'level' : leads(m.stat, m.value, th) ? 'you' : 'them'
    return { stat: m.stat, mine: m.value, theirs: th, lead }
  })
  const w = rows.filter((r) => r.lead === 'you').length
  const l = rows.filter((r) => r.lead === 'them').length
  const tie = rows.length - w - l
  const live = games.some((g) => g.status === 'live')
  const verdict = w > l ? 'W' : w < l ? 'L' : 'T'
  const verdictText = live
    ? { W: 'Ahead so far', L: 'Behind so far', T: 'Level so far' }[verdict]
    : { W: 'Won the night', L: 'Lost the night', T: 'Split the night' }[verdict]
  const record = tie ? [w, l, tie] : [w, l]
  const night = nightName(date)
  return (
    <aside
      className={`sm${theirs ? ' versus' : ''}`}
      aria-labelledby="sm-title"
      style={rival ? ({ '--rival': rival.colour } as CSSProperties) : undefined}
    >
      <h2 className="sm-title" id="sm-title">
        {rival ? `${night} in your matchup` : `Your night${live ? ' so far' : ''}`}
        {rival && <span className="sr-only">, against {rival.name}</span>}
      </h2>
      {theirs ? (
        <p className="sm-score">
          <span className="num sm-big" aria-label={`${w} won, ${l} lost${tie ? `, ${tie} tied` : ''}`}>
            {record.map((n, i) => (
              <Fragment key={i}>
                {i > 0 && <i aria-hidden="true">–</i>}
                {n}
              </Fragment>
            ))}
          </span>
          <span className={`sm-verdict ${verdict}`}>{verdictText}</span>
        </p>
      ) : (
        rival && <p className="sm-wait">They haven't played {night === 'Tonight' ? 'tonight' : 'yet'}</p>
      )}
      <div className="sm-ledger" role="table" aria-label={theirs ? 'The night by category' : 'Your categories'}>
        {theirs && rival && (
          <div className="sm-row sm-head" role="row">
            <span role="columnheader">
              <span className="sr-only">Category</span>
            </span>
            <span role="columnheader" title={sides.you.name}>
              <TeamCrest name={sides.you.name} colour={sides.you.colour} size={28} />
              <span className="sr-only">You</span>
            </span>
            <span role="columnheader">
              <span className="sr-only">Margin</span>
            </span>
            <span role="columnheader" title={rival.name}>
              <TeamCrest name={rival.name} colour={rival.colour} size={28} />
              <span className="sr-only">{rival.name}</span>
            </span>
          </div>
        )}
        {rows.map((r) => (
          <div key={r.stat} className="sm-row" role="row" data-lead={r.lead} {...linked(catKey(r.stat))}>
            <span className="sm-cat" role="rowheader">
              {r.stat}
            </span>
            <span className="num sm-you" role="cell">
              {formatStat(r.stat, r.mine)}
            </span>
            {r.theirs != null && (
              <>
                <span className="num sm-d" role="cell">
                  {r.lead === 'level' ? '=' : signedMargin(r.stat, r.mine, r.theirs)}
                </span>
                <span className="num sm-them" role="cell">
                  {formatStat(r.stat, r.theirs)}
                </span>
              </>
            )}
          </div>
        ))}
      </div>
      {top && (
        <p className="sm-lead">
          <PlayerLink player={{ id: top.player_id, name: top.name }} decorative>
            <PlayerHead player={{ id: top.player_id, name: top.name }} size={28} />
          </PlayerLink>
          <span>
            <PlayerLink player={{ id: top.player_id, name: top.name }} /> led with {statLine(top)}
          </span>
        </p>
      )}
    </aside>
  )
}
