import { useEffect, useLayoutEffect, useRef, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { CaretDown } from '@phosphor-icons/react'
import type { Game } from '../api/client'
import { along, gamePanes, halftime, hourLabel, lightDepth, type NightScale, type Pane } from '../lib/nightClock'
import { playerKeys, statusOf } from '../lib/onCourt'
import { percent, pick, verdict } from '../lib/ourCall'
import { leader, tipOff } from '../lib/scores'
import { plateOf, plateSpoken } from '../lib/whistle'
import { teamLight } from '../lib/nbaTeams'
import { CallSentence } from './OurCall'
import { NowLine } from './NowLine'
import { PlayerHead, TeamLogo } from './PlayerHead'
import { PlayerLink } from './PlayerCard'
import { ProCall } from './Pro'
import { TeamCrest } from './TeamCrest'
import { BonusNews, TeamBug } from './ScoresBug'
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

const HOUR = 3_600_000

/** Where the night slides to: every lane's panes, the hours over them and the clock behind them. */
function slideTo(root: HTMLElement, x: number, from?: HTMLElement) {
  let max = 0
  root.querySelectorAll<HTMLElement>('.nc-axis').forEach((el) => {
    max = Math.max(max, el.scrollWidth - el.clientWidth)
    if (el !== from && Math.abs(el.scrollLeft - x) > 0.5) el.scrollLeft = x
  })
  root.querySelectorAll<HTMLElement>('.nc-slide').forEach((el) => {
    el.style.transform = x ? `translateX(${-x}px)` : ''
  })
  const more = [x > 1 && 'left', x < max - 1 && 'right'].filter(Boolean).join(' ')
  if (more) root.dataset.more = more
  else delete root.dataset.more
}

/**
 * The night, as one frame. On a phone the clock is wider than the screen, so it slides: the clubs, the
 * score and our call stay put, and a swipe on any lane's panes takes every lane, the hours and Now with it.
 * A new night opens on Now, or on its first tip once it is over.
 */
export function NightFrame({ scale, night, children }: { scale: NightScale; night: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const x = useRef(0)
  const placed = useRef<string | null>(null)

  useEffect(() => {
    const root = ref.current
    if (!root) return
    const onScroll = (e: Event) => {
      const el = e.target
      if (!(el instanceof HTMLElement) || !el.classList.contains('nc-axis')) return
      if (Math.abs(el.scrollLeft - x.current) < 0.5) return
      x.current = el.scrollLeft
      slideTo(root, x.current, el)
    }
    const onResize = () => slideTo(root, x.current)
    root.addEventListener('scroll', onScroll, { capture: true, passive: true })
    window.addEventListener('resize', onResize)
    return () => {
      root.removeEventListener('scroll', onScroll, { capture: true })
      window.removeEventListener('resize', onResize)
    }
  }, [])

  // After every render: a lane that just arrived joins the others where they stand.
  useLayoutEffect(() => {
    const root = ref.current
    const axis = root?.querySelector<HTMLElement>('.nc-axis')
    if (!root || !axis) return
    if (placed.current !== night) {
      placed.current = night
      const wide = axis.scrollWidth
      const room = axis.clientWidth
      x.current =
        wide > room && scale.now != null
          ? Math.round(Math.min(wide - room, Math.max(0, along(scale, scale.now) * wide - room * 0.4)))
          : 0
    }
    slideTo(root, x.current)
  })

  return (
    <div ref={ref} className="nc" style={{ '--nc-span': ((scale.to - scale.from) / HOUR).toFixed(3) } as CSSProperties}>
      {children}
    </div>
  )
}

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
        <span className="nc-slide">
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
      </span>
      <span className="nc-h-who">{matchup ? 'In your matchup' : 'Your players'}</span>
    </div>
  )
}

/** The hours as hairlines down the whole night, and Now across every lane. */
export function NightClock({ scale, live }: { scale: NightScale; live: boolean }) {
  return (
    <div className="nc-clock" aria-hidden="true">
      <div className="nc-slide">
        {scale.hours.map((h) => (
          <i key={h} className="nc-hr" style={{ left: onNight(along(scale, h)) }} />
        ))}
        {scale.now != null && (
          <span
            className="nc-now"
            data-state={live ? 'live' : 'quiet'}
            style={{ left: onNight(along(scale, scale.now)) }}
          >
            <b className="num">{tipOff(new Date(scale.now).toISOString())}</b>
            <NowLine state={live ? 'live' : 'quiet'} />
          </span>
        )}
      </div>
    </div>
  )
}

/** Our call's mark: hollow while the game is open, a green dot when the pick was right, a red cross when not. */
function CallMark({ game }: { game: Game }) {
  const v = verdict(game)
  return <i className="nc-mark" data-mark={v ? (v.called ? 'hit' : 'miss') : 'open'} aria-hidden="true" />
}

/** The game on the clock. It sits beside the lane's button, so on a phone it can slide; a tap still opens the box. */
function Panes({
  panes,
  scale,
  onPick,
}: {
  panes: Pane[]
  scale: NightScale
  onPick?: (e: MouseEvent<HTMLElement>) => void
}) {
  const span = scale.to - scale.from
  const half = halftime(panes)
  return (
    <div className="nc-axis" aria-hidden="true" data-pick={onPick ? '' : undefined} onClick={onPick}>
      <span className="nc-track">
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
        {/* The half: a small stamp on the seam between the second and third quarters, the score at the break. */}
        {half && (
          <i className="nc-half num" style={{ left: pct(along(scale, half.at)) }}>
            <small>HT</small>
            <span>
              <b className={half.points[0] > half.points[1] ? 'won' : undefined}>{half.points[0]}</b>–
              <b className={half.points[1] > half.points[0] ? 'won' : undefined}>{half.points[1]}</b>
            </span>
          </i>
        )}
      </span>
    </div>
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
  onPick: (e: MouseEvent<HTMLElement>) => void
}) {
  const started = game.status !== 'scheduled'
  const call = game.call ?? null
  const openable = started || call != null
  const lead = leader(game)
  const status = statusOf(game)
  const plate = plateOf(game)
  const spoken = plateSpoken(game)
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
        <TeamLogo abbrev={t.abbrev} size={20} />
        {t.abbrev}
        {side === 'home' && <span className="sr-only"> (home)</span>}
        <TeamBug row={plate?.[side]} />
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

  const panes = gamePanes(game, now)
  const half = halftime(panes)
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
        {spoken && <span className="sr-only">{spoken}</span>}
        {half && (
          <span className="sr-only">
            . Halftime {half.points[0]}–{half.points[1]}
          </span>
        )}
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
      <Panes panes={panes} scale={scale} onPick={openable ? onPick : undefined} />
      {plate && <BonusNews game={game} />}
      <span className="nc-players">
        {players.map((p) => (
          <span key={p.player_id} className="nc-player" {...playerKeys(p.player_id)}>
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
