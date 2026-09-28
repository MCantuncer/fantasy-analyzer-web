import type { CSSProperties, MouseEvent, ReactNode } from 'react'
import { CaretDown } from '@phosphor-icons/react'
import type { Game } from '../api/client'
import { parseClock, periodSpoken } from '../lib/gameClock'
import { along, gamePanes, hourLabel, lightDepth, wentToOvertime, type NightScale, type Pane } from '../lib/nightClock'
import { percent, pick, verdict } from '../lib/ourCall'
import { leader, tipOff } from '../lib/scores'
import { teamLight } from '../lib/nbaTeams'
import { CallSentence } from './OurCall'
import { NowLine } from './NowLine'
import { PlayerHead } from './PlayerHead'
import { PlayerLink } from './PlayerCard'
import { ProCall } from './Pro'
import { TeamCrest } from './TeamCrest'
import './ScoresNight.css'

/* Scores, the night (Hard Light): Live, Up next and Final on one wall clock. A game is a lane: its two
   clubs, the score, our call, and four quarter panes standing on the clock from its tip. A played quarter
   is lit from the side of the club that won it; what is still ahead is hollow. Classes are prefixed nc-. */

/** A player of yours or your rival's in a game. */
export interface LanePlayer {
  player_id: number
  name: string
  side: 'you' | 'rival'
  /** Points so far, once the game has a box score. */
  pts?: number
  out?: boolean
}

export interface LaneSides {
  you: { name: string; colour: string }
  rival: { name: string; colour: string } | null
}

const pct = (x: number) => `${(x * 100).toFixed(3)}%`
/** Where a share of the axis sits across the whole night (the axis is one column of it). */
const onNight = (x: number) => `calc(var(--nc-ax0) + (100% - var(--nc-ax0) - var(--nc-ax1)) * ${x.toFixed(5)})`

/** The column heads over the lanes, with the night's hours as the axis's own head. */
export function NightHead({ scale, calls, matchup }: { scale: NightScale; calls: boolean; matchup: boolean }) {
  const now = scale.now == null ? null : along(scale, scale.now)
  return (
    <div className="nc-head" aria-hidden="true">
      <span />
      <span className="nc-h-score">Score</span>
      <span className="nc-h-call">
        {calls && (
          <>
            Our call
            <i className="nc-mark" data-mark="open" />
          </>
        )}
      </span>
      <span className="nc-hours num">
        {scale.hours.map((h, i) => {
          const x = along(scale, h)
          const gap = now == null ? 1 : Math.abs(x - now)
          return (
            <span
              key={h}
              className="nc-hour"
              data-edge={x < 0.05 ? 'first' : x > 0.95 ? 'last' : undefined}
              data-end={i === 0 ? 'first' : i === scale.hours.length - 1 ? 'last' : undefined}
              data-near={gap < 0.07 ? 'now' : gap < 0.3 ? 'by' : undefined}
              style={{ left: pct(x) }}
            >
              {hourLabel(h)}
            </span>
          )
        })}
      </span>
      <span className="nc-h-who">{matchup ? 'In your matchup' : 'Your players'}</span>
    </div>
  )
}

/** The hours as hairlines down the whole night, and Now across every lane. */
export function NightClock({ scale, live }: { scale: NightScale; live: boolean }) {
  return (
    <div className="nc-clock" aria-hidden="true">
      {scale.hours.map((h) => (
        <i key={h} className="nc-hr" style={{ left: onNight(along(scale, h)) }} />
      ))}
      {scale.now != null && (
        <span className="nc-now" data-state={live ? 'live' : 'quiet'} style={{ left: onNight(along(scale, scale.now)) }}>
          <b className="num">{tipOff(new Date(scale.now).toISOString())}</b>
          <NowLine state={live ? 'live' : 'quiet'} />
        </span>
      )}
    </div>
  )
}

/** A game's state in words, and the same for a screen reader. */
function statusOf(game: Game): { text: string; spoken?: string } {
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

/** Our call's mark: hollow while the game is open, a green dot when the pick was right, a red cross when not. */
function CallMark({ game }: { game: Game }) {
  const v = verdict(game)
  return <i className="nc-mark" data-mark={v ? (v.called ? 'hit' : 'miss') : 'open'} aria-hidden="true" />
}

function Panes({ panes, scale }: { panes: Pane[]; scale: NightScale }) {
  const span = scale.to - scale.from
  return (
    <span className="nc-axis" aria-hidden="true">
      {panes.map((p, i) => {
        const m = p.points ? p.points[0] - p.points[1] : 0
        const x = along(scale, p.from)
        return (
          <i
            key={i}
            className="nc-pane"
            data-kind={p.kind}
            data-current={p.current ? '' : undefined}
            style={{ left: pct(x), width: `calc(${pct((p.to - p.from) / span)} + 1px)`, '--x': Math.round(x * 100) } as CSSProperties}
          >
            {p.points && (
              <>
                {m !== 0 && (
                  <i className="nc-light" data-side={m > 0 ? 'away' : 'home'} style={{ '--m': lightDepth(m).toFixed(3) } as CSSProperties} />
                )}
                <b className={`num nc-qa${m > 0 ? ' won' : ''}`}>{p.points[0]}</b>
                <b className={`num nc-qh${m < 0 ? ' won' : ''}`}>{p.points[1]}</b>
              </>
            )}
          </i>
        )
      })}
    </span>
  )
}

/** Whose players are in the game, as crests with a count: the phone's stand-in for the names. */
function OwnerCounts({ players, sides }: { players: LanePlayer[]; sides: LaneSides }) {
  const yours = players.filter((p) => p.side === 'you').length
  const theirs = players.length - yours
  if (!players.length) return null
  return (
    <span className="nc-own" aria-hidden="true">
      {yours > 0 && (
        <span>
          <TeamCrest name={sides.you.name} colour={sides.you.colour} size={14} />
          <span className="num">{yours}</span>
        </span>
      )}
      {theirs > 0 && sides.rival && (
        <span>
          <TeamCrest name={sides.rival.name} colour={sides.rival.colour} size={14} />
          <span className="num">{theirs}</span>
        </span>
      )}
    </span>
  )
}

const shortName = (name: string) => {
  const parts = name.trim().split(/\s+/)
  return parts.length > 1 ? `${parts[0][0]}. ${parts.slice(1).join(' ')}` : name
}

export function GameLane({
  game,
  scale,
  now,
  players,
  sides,
  open,
  pending = false,
  proCall = false,
  index,
  onPick,
}: {
  game: Game
  scale: NightScale
  now: number
  /** Yours and your rival's in this game, yours first. */
  players: LanePlayer[]
  sides: LaneSides
  /** Its box is open under it. */
  open: boolean
  /** The scores are still on their way. */
  pending?: boolean
  /** A Free account: where our call would be says so. */
  proCall?: boolean
  /** Its place in the night, for the order the lanes arrive in. */
  index: number
  onPick: (e: MouseEvent<HTMLButtonElement>) => void
}) {
  const started = game.status !== 'scheduled'
  const call = game.call ?? null
  const openable = started || call != null
  const lead = leader(game)
  const status = statusOf(game)
  const a = game.away.score
  const h = game.home.score
  const total = started && !pending && a != null && h != null ? a + h : null
  const fav = call ? pick(call) : null
  const who = [
    players.some((p) => p.side === 'you') &&
      `${players.filter((p) => p.side === 'you').length} of your players: ${players
        .filter((p) => p.side === 'you')
        .map((p) => p.name)
        .join(', ')}`,
    players.some((p) => p.side === 'rival') &&
      `${players.filter((p) => p.side === 'rival').length} of your opponent's: ${players
        .filter((p) => p.side === 'rival')
        .map((p) => p.name)
        .join(', ')}`,
  ]
    .filter(Boolean)
    .join('. ')

  const team = (side: 'away' | 'home') => {
    const t = game[side]
    return (
      <span
        className={`nc-team${lead === side ? ' lead' : ''}`}
        style={{ '--tc': teamLight(t.abbrev) ?? 'var(--ghost)' } as CSSProperties}
        title={side === 'home' ? `${t.name} (home)` : t.name}
      >
        {t.abbrev}
        {side === 'home' && <span className="sr-only"> (home)</span>}
      </span>
    )
  }
  const score = (side: 'away' | 'home') => (
    <b className={lead === side ? 'lead' : undefined}>
      {!started ? '' : pending ? <span className="nc-wait">–</span> : (game[side].score ?? '')}
      {game.status === 'final' && lead === side && <span className="sr-only">, won</span>}
    </b>
  )
  const ours = (side: 'away' | 'home') =>
    call && (
      <span className={fav === side ? 'fav' : undefined}>
        <b>{call[side]}</b>
        {fav === side && (
          <>
            <em>{percent(call)}%</em>
            <CallMark game={game} />
          </>
        )}
      </span>
    )

  const body: ReactNode = (
    <>
      <span className="nc-teams">
        {team('away')}
        {team('home')}
      </span>
      <span className="nc-status num" data-live={game.status === 'live' ? '' : undefined}>
        {game.status === 'live' && <i className="nc-dot" />}
        <span aria-hidden={status.spoken ? true : undefined}>{status.text}</span>
        {status.spoken && <span className="sr-only">{status.spoken}</span>}
        {who && <span className="sr-only">. {who}</span>}
        {openable && <CaretDown className="nc-caret" weight="bold" aria-hidden="true" />}
      </span>
      <span className="nc-scores num">
        {score('away')}
        {score('home')}
      </span>
      <span className="nc-calls num" aria-hidden="true">
        {ours('away')}
        {ours('home')}
      </span>
      {/* The sum under a short rule: the game's total, the real one beside ours. */}
      {call && (
        <>
          <span className="nc-sum nc-sum-real num" aria-hidden="true">
            {total ?? ''}
          </span>
          <span className="nc-sum nc-sum-call num" aria-hidden="true">
            {call.away + call.home}
          </span>
        </>
      )}
      <Panes panes={gamePanes(game, now)} scale={scale} />
      <OwnerCounts players={players} sides={sides} />
      <CallSentence game={game} />
    </>
  )

  return (
    <div
      className={`nc-lane${open ? ' is-open' : ''}${players.length ? ' has-stake' : ''}`}
      data-status={game.status}
      style={{ '--i': index } as CSSProperties}
    >
      {openable ? (
        <button
          type="button"
          className="nc-main"
          data-game={game.id}
          aria-expanded={open}
          aria-controls={open ? 'box' : undefined}
          onClick={onPick}
        >
          {body}
        </button>
      ) : (
        <div className="nc-main" data-game={game.id}>
          {body}
          {proCall && <ProCall />}
        </div>
      )}
      <span className="nc-players">
        {players.map((p) => (
          <span key={p.player_id} className="nc-player">
            <PlayerHead player={{ id: p.player_id, name: p.name }} size={24} />
            <TeamCrest
              name={p.side === 'you' ? sides.you.name : (sides.rival?.name ?? '')}
              colour={p.side === 'you' ? sides.you.colour : sides.rival?.colour}
              size={14}
            />
            <span className="nc-player-name">
              <PlayerLink player={{ id: p.player_id, name: p.name }}>{shortName(p.name)}</PlayerLink>
            </span>
            {p.out ? <span className="nc-out">OUT</span> : p.pts != null && <span className="num nc-pts">{p.pts}</span>}
          </span>
        ))}
      </span>
    </div>
  )
}
