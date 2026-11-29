import { CaretDown, CaretLeft, CaretRight } from '@phosphor-icons/react'
import type { Game, ScoreDay } from '../api/client'
import { tally } from '../lib/ourCall'
import { dayLabel, longDayLabel, nightName, tipOff, usToday } from '../lib/scores'
import { PenRing } from './Pen'
import { ScoresLens, type Lens } from './ScoresLens'
import './ScoresHead.css'
import './ScoresNight.css'

/* Scores, the head (Hard Light): the night by name, where it stands, its figures, and the All | Mine lens.
   Under it the days, as plain words on one line; the open day carries the lamp. Classes are prefixed sh-. */

/** Where the night stands, in a word: live, over, or when the next game tips. */
function nightState(games: Game[]): { state: 'live' | 'final' | 'ahead'; text: string } | null {
  if (!games.length) return null
  if (games.some((g) => g.status === 'live')) return { state: 'live', text: 'Live' }
  if (games.every((g) => g.status === 'final')) return { state: 'final', text: 'Final' }
  const tips = games.filter((g) => g.status === 'scheduled').map((g) => g.start)
  if (!tips.length) return null
  const first = tips.reduce((a, b) => (a < b ? a : b))
  return { state: 'ahead', text: `${tips.length === games.length ? 'First tip' : 'Next tip'} ${tipOff(first)}` }
}

/** Any day of the season, for going further than the strip shows: the date in the head is the picker. */
function DayJump({ data, onPick }: { data: ScoreDay; onPick: (day: number) => void }) {
  const words = (d: { date?: string | null; games: number }) => `${longDayLabel(d.date)} · ${d.games} ${d.games === 1 ? 'game' : 'games'}`
  const open = data.days.find((d) => d.day === data.day)
  return (
    <span className="sh-jump">
      {/* The words as they stand, with the real picker laid over them: a select is as wide as its longest option. */}
      <span aria-hidden="true">{open ? words(open) : longDayLabel(data.date)}</span>
      <CaretDown className="sh-jump-caret" size={12} weight="bold" aria-hidden="true" />
      <select aria-label="Jump to a day" value={data.day} onChange={(e) => onPick(Number(e.target.value))}>
        {data.days.map((d) => (
          <option key={d.day} value={d.day}>
            {words(d)}
          </option>
        ))}
      </select>
    </span>
  )
}

export function ScoresHead({
  data,
  lens,
  onLens,
  mine,
  players,
  pending,
  onPick,
}: {
  data: ScoreDay
  lens: Lens
  onLens: (lens: Lens) => void
  /** Games with a player of yours. */
  mine: number
  /** Your players in action. */
  players: number
  /** The scores are still on their way: who played, and how our calls did, isn't known yet. */
  pending: boolean
  onPick: (day: number) => void
}) {
  const games = data.games
  const state = nightState(games)
  const live = games.filter((g) => g.status === 'live').length
  const final = games.filter((g) => g.status === 'final').length
  const calls = pending ? null : tally(games)
  /* A number over its word; `more` is the part of the word a phone leaves out. */
  const fig = (n: number | string, word: string, more?: string) => (
    <li>
      <b className="num">{n}</b>
      <span>
        {word}
        {more && <i className="sh-more"> {more}</i>}
      </span>
    </li>
  )
  const called = calls && `${calls.right} of ${calls.finals}`
  return (
    <header className="sh">
      <div className="sh-name">
        <h1 className="sh-title">
          {nightName(data.date)}
        </h1>
        <p className="sh-sub">
          {state && (
            <span className="sh-state" data-state={state.state}>
              {state.state === 'live' && <i className="sh-dot" aria-hidden="true" />}
              {state.text}
            </span>
          )}
          <DayJump data={data} onPick={onPick} />
        </p>
      </div>
      <ul className="sh-figs" aria-label="The night in figures">
        {/* Counted only on a mixed night: when every game is live or over, the line under the name says so. */}
        {live > 0 && live < games.length && fig(live, 'live')}
        {final > 0 && final < games.length && fig(final, 'final')}
        {!pending && players > 0 && fig(players, players === 1 ? 'your player' : 'your players')}
        {calls && called && (
          <>
            <li className="sh-called">
              {/* The pen's one ring on this page: we called it. No ring round a night with nothing called. */}
              <b className="num">{calls.right > 0 ? <PenRing seed={3} delay={900}>{called}</PenRing> : called}</b>
              <span>
                <i className="nc-mark" data-mark="hit" aria-hidden="true" />
                <i className="sh-more">our </i>calls right
              </span>
            </li>
            {fig(calls.avg, 'pts off', 'a team')}
          </>
        )}
      </ul>
      <ScoresLens value={lens} onChange={onLens} all={games.length} mine={pending ? null : mine} />
    </header>
  )
}

/** The days round the open one, as words on one line; the open day carries the lamp, tonight its dot. */
export function DayStrip({ data, onPick }: { data: ScoreDay; onPick: (day: number) => void }) {
  const i = data.days.findIndex((d) => d.day === data.day)
  const around = data.days.slice(Math.max(0, i - 2), i + 3)
  const prev = data.days[i - 1]
  const next = data.days[i + 1]
  const today = usToday()
  return (
    <nav className="sh-days" aria-label="Game days">
      <button type="button" className="sh-step" disabled={!prev} onClick={() => prev && onPick(prev.day)} aria-label="Earlier day">
        <CaretLeft size={16} aria-hidden="true" />
      </button>
      {around.map((d) => (
        <button
          key={d.day}
          type="button"
          className="sh-day"
          aria-pressed={d.day === data.day}
          aria-label={`${dayLabel(d.date)}${d.date === today ? ', tonight' : ''}, ${d.games} games`}
          onClick={() => onPick(d.day)}
        >
          <span className="sh-day-name">
            {d.date === today && <i className="sh-dot" aria-hidden="true" />}
            {dayLabel(d.date)}
          </span>
          <span className="sh-day-n num">{d.games}</span>
        </button>
      ))}
      <button type="button" className="sh-step" disabled={!next} onClick={() => next && onPick(next.day)} aria-label="Later day">
        <CaretRight size={16} aria-hidden="true" />
      </button>
    </nav>
  )
}
