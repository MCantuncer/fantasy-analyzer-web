import type { Game } from '../api/client'
import { band, percent, pick, tally, timesInTen, verdict } from '../lib/ourCall'
import { nickname } from '../lib/scores'
import './OurCall.css'

/* Our call on the Scores page: the score we expected for each side, locked at tip-off. A game's lane
   carries the figures and a mark (ScoresNight); here are the day's tally, the sentence a screen reader
   hears, and the one place it is drawn large, in outline: the box score. */

const AVG_MISS = 9 // a team's score, points: 8.9-9.4 in each of five seasons (api scripts/game_score_backtest.py)

/** The open caret: the outline of the house's solid winner caret, after our pick. */
function OpenCaret({ className = 'open-caret' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 8 10" width="7" height="9" aria-hidden="true">
      <path d="M7.2 1v8L1 5z" />
    </svg>
  )
}

function SolidCaret() {
  return (
    <svg className="win-caret" viewBox="0 0 6 8" width="6" height="8" aria-hidden="true">
      <path d="M6 0v8L0 4z" />
    </svg>
  )
}

/** A game's sentence for screen readers (the figures and the mark in its lane are hidden from them). */
export function CallSentence({ game }: { game: Game }) {
  const c = game.call
  if (!c) return null
  const away = nickname(game.away.name)
  const home = nickname(game.home.name)
  const pair = `${away} ${c.away}, ${home} ${c.home}, ${c.away + c.home} in all, ${percent(c)}% sure of the ${pick(c) === 'home' ? home : away}`
  const v = verdict(game)
  let text = `Our call, locked at tip-off: ${pair}.`
  if (game.status === 'scheduled') text = `Our call: ${pair}. Locks at tip-off.`
  else if (v)
    text += ` ${v.called ? 'Called the winner' : 'Missed the winner'}. Off by at most ${v.off} points for either team.`
  return <span className="sr-only">{text}</span>
}

/** Our calls on the summary row, once a final with a call lands: "Our calls tonight 1 of 1 right ·
    15 pts off a team". Past days read "Our calls". What "Our call" means lives in How this works. */
export function CallTally({ games, today }: { games: Game[]; today: boolean }) {
  const t = tally(games)
  if (!t) return null
  return (
    <span className="call-tally">
      {today ? 'Our calls tonight' : 'Our calls'}{' '}
      <b className="num">
        {t.right} of {t.finals}
      </b>{' '}
      right <span className="dot">·</span> <b className="num">{t.avg}</b> pts off a team
    </span>
  )
}

/** The box score's band: our call drawn large in outline on its plate, the real score below in solid ink. */
export function CallBand({ game }: { game: Game }) {
  const c = game.call
  const a = game.away.score
  const h = game.home.score
  if (!c || a == null || h == null) return null
  const final = game.status === 'final'
  const pct = percent(c)
  const picked = pick(c)
  const lead = a === h ? null : h > a ? 'home' : 'away'
  const v = verdict(game)
  const fig = (side: 'away' | 'home') => (
    <span className={`big solid${lead && lead !== side ? ' trail' : ''}`} role="cell">
      {game[side].score}
      {final && lead === side && <SolidCaret />}
    </span>
  )
  const fav = picked === 'home' ? game.home.abbrev : game.away.abbrev
  const won = lead === 'home' ? game.home.abbrev : game.away.abbrev
  const worst =
    v &&
    (v.misses[0] >= v.misses[1] ? { side: game.away, got: a, ours: c.away } : { side: game.home, got: h, ours: c.home })
  return (
    <div className="callband">
      <div
        className="ledger-mini"
        role="table"
        aria-label={`Our call against the ${final ? 'final' : 'current'} score`}
      >
        <div className="lm-row head" role="row">
          <span role="columnheader">
            <span className="sr-only">Row</span>
          </span>
          <span className="h" role="columnheader">
            {game.away.abbrev}
          </span>
          <span className="h" role="columnheader">
            {game.home.abbrev}
          </span>
        </div>
        <div className="lm-row call-row" role="row">
          <span className="rl" role="rowheader">
            Our call
            <small className="conf-band" data-band={band(pct)}>
              <span className="num">{pct}%</span> sure
            </small>
          </span>
          <span className="big hollow" role="cell">
            {c.away}
            {picked === 'away' && <OpenCaret className="oc" />}
          </span>
          <span className="big hollow" role="cell">
            {c.home}
            {picked === 'home' && <OpenCaret className="oc" />}
          </span>
        </div>
        <div className="lm-gap" aria-hidden="true" />
        <div className="lm-row" role="row">
          <span className="rl" role="rowheader">
            {final ? 'Final' : 'Now'}
          </span>
          {fig('away')}
          {fig('home')}
        </div>
      </div>
      <div className="callnote">
        {v && worst ? (
          <>
            <p className="lead">
              {v.called ? 'Called it' : 'Missed'}. We said {fav} by{' '}
              <span className="num">{Math.abs(c.home - c.away)}</span>, <span className="num">{pct}%</span> sure; {won}{' '}
              won by <span className="num">{Math.abs(h - a)}</span>.
            </p>
            <p>
              Off by <span className="num">{v.off}</span>: the bigger of the two misses, {nickname(worst.side.name)}{' '}
              {worst.got} against our {worst.ours}. Total: <span className="num">{c.away + c.home}</span> called,{' '}
              <span className="num">{a + h}</span> played.
            </p>
            <p className="fine">
              At <span className="num">{pct}%</span>, a pick like this is {v.called ? 'right' : 'wrong'} about{' '}
              {timesInTen(pct, v.called)} times in 10. Our calls miss a team's score by about {AVG_MISS} points on
              average. Locked at tip-off, never corrected.
            </p>
          </>
        ) : (
          <p className="fine">
            Our calls miss a team's score by about {AVG_MISS} points on average and pick the winner in about 2 games of
            3. Locked at tip-off, never corrected.
          </p>
        )}
      </div>
    </div>
  )
}
