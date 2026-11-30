import { Target } from '@phosphor-icons/react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { fmtOdds } from '../lib/coupons'
import type { Coupon, CouponSlot } from '../lib/coupons'
import { PICK_KINDS, bestEdge, edgeTag, phaseOf, showGame, useStagedGame } from '../lib/gameStage'
import { clock } from '../lib/iddaaCompare'
import type { CompareGame, Line } from '../lib/iddaaCompare'
import { gameDetails, nowColumn, tipOrder, wireBet, wireNote, wireOf } from '../lib/kuponWires'
import type { PickDetail, PickState, WirePick } from '../lib/kuponWires'
import { linked, lives } from '../lib/linked'
import { isEdge } from '../lib/quarterBets'
import { KuponIco } from './Kupons'
import { NowLine } from './NowLine'
import { PenPage, PenRing, PenUnderline } from './Pen'
import { PlayerInline } from './PlayerInline'
import './KuponWires.css'

/** Our Estimates, the wires (Hard Light). The night's games in tip order are the columns and a Kupon is one
 *  wire strung across them through its picks: solid where current has run, hollow ahead of Now, dead after the
 *  pick that lost it. Under them, each game's own picks. A game's name puts it on the Game picks stage, and
 *  the lamp's light falls down its column. Narrow screens keep the row of games alone: the slips below hold
 *  the picks by name. */
export function KuponWires({
  games,
  lines,
  slots,
  picksNote = null,
}: {
  games: CompareGame[]
  lines: Line[]
  slots: CouponSlot[]
  /** The night over the game picks, said under the foot row's name ("17 bets · 4 no bet"). */
  picksNote?: ReactNode
}) {
  // the phases are read once a minute, so Now steps on without a reload
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(t)
  }, [])
  const order = useMemo(() => tipOrder(games), [games])
  const staged = useStagedGame()
  // a column too narrow for "PHX @ UTAH" on one line stacks its two clubs
  const root = useRef<HTMLElement>(null)
  const [tight, setTight] = useState(false)
  const n = order.length
  useLayoutEffect(() => {
    const el = root.current
    if (!el || !n) return
    const read = () => {
      const game = el.querySelector<HTMLElement>('.kw-game')
      if (game?.offsetWidth) setTight(game.offsetWidth < TIGHT_UNDER)
    }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [n])
  if (!order.length) return null
  const sel = order.findIndex((g) => g.game_id === staged)
  const nowAt = nowColumn(order, now)
  const live = order.some((g) => phaseOf(g, now) === 'live')
  // we called it: the pen rings the pick that landed the first Kupon to come in
  const called = slots.find((s) => s.coupon?.result === 'won')?.spec.kind ?? null
  // a game's head stays lit with a pick played in it, and with a Kupon that plays there
  const holds = new Map<number, string[]>()
  for (const s of slots)
    for (const l of s.coupon?.legs ?? [])
      holds.set(l.gameId, [...new Set([...(holds.get(l.gameId) ?? []), `pick:${l.id}`, `kupon:${s.spec.kind}`])])
  const vars = { '--kw-n': order.length, '--kw-sel': Math.max(0, sel), '--kw-now': nowAt ?? 0 } as CSSProperties
  return (
    <PenPage>
      <section ref={root} className="kw" aria-label="Kupons across the night's games" style={vars} data-tight={tight ? '' : undefined}>
        {sel >= 0 && (
          <i className="kw-beam" aria-hidden="true">
            <i />
          </i>
        )}
        <div className="kw-head">
          <span />
          <div className="kw-games">
            {order.map((g) => (
              <GameHead key={g.game_id} game={g} now={now} on={g.game_id === staged} holds={holds.get(g.game_id)} />
            ))}
          </div>
          <span className="kw-t">Total odds</span>
        </div>
        {slots.map((s) => (
          <WireRow key={s.spec.kind} slot={s} games={order} now={now} ring={s.spec.kind === called} />
        ))}
        <PicksRow games={order} lines={lines} now={now} note={picksNote} />
        {order.slice(1).map((g, i) => (
          <i key={g.game_id} className="kw-rule" style={{ '--kw-i': i + 1 } as CSSProperties} aria-hidden="true" />
        ))}
        {nowAt != null && (
          <div className="kw-now" data-state={live ? 'live' : 'quiet'} aria-hidden="true">
            <b className="num">{clock(now.toISOString())}</b>
            <NowLine state={live ? 'live' : 'quiet'} />
          </div>
        )}
      </section>
    </PenPage>
  )
}

/** A game's column under this many px stacks its two clubs. */
const TIGHT_UNDER = 104
/** Under this the wires give way to the row of games alone (KuponWires.css). */
const NARROW = '(max-width: 959px)'

/** Puts a game on the Game picks stage. With the wires on screen the stage is right under them; without
 *  them it is further down the page, so it is brought into view. */
function stage(id: number) {
  showGame(id)
  if (!window.matchMedia?.(NARROW).matches) return
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>('.ic-gs')
    if (!el) return
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    el.style.scrollMarginTop = '88px'
    el.scrollIntoView?.({ block: 'start', behavior: still ? 'auto' : 'smooth' })
  })
}

/** A column's head: the game and where it stands. Pressing it puts the game on the Game picks stage. */
function GameHead({ game: g, now, on, holds = [] }: { game: CompareGame; now: Date; on: boolean; holds?: string[] }) {
  const phase = phaseOf(g, now)
  const name = (
    <span className="kw-g">
      <span>{g.away}</span>
      <em> @ </em>
      <span>{g.home}</span>
    </span>
  )
  const stands = phase === 'final' ? `final ${g.away_score}-${g.home_score}` : phase === 'live' ? 'live' : `tips ${clock(g.tip)}`
  return (
    <button
      type="button"
      className="kw-game"
      aria-pressed={on}
      aria-label={`${g.away} at ${g.home}, ${stands}`}
      onClick={() => stage(g.game_id)}
      {...lives(`game:${g.game_id}`, ...holds)}
      data-h={`game:${g.game_id}`}
    >
      {on ? <PenUnderline seed={g.game_id % 97}>{name}</PenUnderline> : name}
      {phase === 'final' ? (
        <span className="kw-s num">
          Final<span className="kw-sc"> {g.away_score}-{g.home_score}</span>
        </span>
      ) : phase === 'live' ? (
        <span className="kw-s kw-live">
          <i className="kw-dot" aria-hidden="true" />
          Live
        </span>
      ) : (
        <span className="kw-s num">{clock(g.tip)}</span>
      )}
    </button>
  )
}

const STATE_WORD: Record<PickState, string> = {
  hit: 'won',
  miss: 'lost',
  sat: 'sat out',
  live: 'live',
  wait: 'to come',
  off: 'still open',
}

function WireRow({ slot, games, now, ring }: { slot: CouponSlot; games: CompareGame[]; now: Date; ring: boolean }) {
  const { spec, coupon: c } = slot
  const wire = useMemo(() => (c ? wireOf(c, games, now) : null), [c, games, now])
  const is = !c ? 'none' : c.result === 'won' ? 'won' : c.result === 'lost' ? 'lost' : 'alive'
  return (
    <div className="kw-row" data-is={is} role="group" aria-label={spec.title} {...lives(`kupon:${spec.kind}`)}>
      <div className="kw-nm" data-h={`kupon:${spec.kind}`}>
        <KuponIco k={spec.kind} />
        <div>
          <b>{spec.title}</b>
          {c && (
            <span className="num">
              {c.legs.length} {c.legs.length === 1 ? 'pick' : 'picks'} · {c.legs.map((l) => fmtOdds(l.odd)).join(' × ')}
            </span>
          )}
        </div>
      </div>
      {wire ? <Track wire={wire.picks} segs={wire.segs} kupon={spec.kind} ring={ring} /> : <div className="kw-trk"><i className="kw-wr" data-kind="ghost" style={{ left: 0, width: '100%' }} /></div>}
      <div className="kw-tot">{c ? <Total coupon={c} /> : <span>{slot.why === 'waiting' ? 'Waiting for player bets' : 'Not tonight'}</span>}</div>
    </div>
  )
}

function Total({ coupon: c }: { coupon: Coupon }) {
  const won = c.result === 'won'
  return (
    <>
      <b className="num">{fmtOdds(won ? c.odds : c.listed)}</b>
      <span className="num">{won ? 'Won' : c.result === 'lost' ? 'Lost' : `${Math.round(c.chance * 100)}% to land`}</span>
    </>
  )
}

/** Where a pick's words sit: over or under the wire, and how far they are pushed along it so that two
 *  neighbours never run into each other. */
interface Seat {
  side: 'up' | 'down'
  shift: number
}

const GAP = 10

/** Seats the labels once they can be measured: over the wire where there is room, else under it, else
 *  pushed along until it clears the one before. Until then (and where nothing is laid out) they alternate. */
function useSeats(picks: WirePick[]) {
  const track = useRef<HTMLDivElement>(null)
  const [seats, setSeats] = useState<Seat[] | null>(null)
  const key = picks.map((p) => `${p.leg.id}@${p.x.toFixed(4)}`).join(' ')
  useLayoutEffect(() => {
    const el = track.current
    if (!el) return
    const place = () => {
      const W = el.clientWidth
      if (!W) return
      const right = { up: -Infinity, down: -Infinity }
      const next: Seat[] = []
      el.querySelectorAll<HTMLElement>('.kw-lb').forEach((lb, i) => {
        const w = lb.offsetWidth
        const cx = (picks[i]?.x ?? 0) * W
        const ideal = Math.min(Math.max(cx - w / 2, 0), Math.max(0, W - w))
        const side = ideal >= right.up + GAP ? 'up' : ideal >= right.down + GAP ? 'down' : right.up <= right.down ? 'up' : 'down'
        const left = Math.max(ideal, right[side] + GAP)
        right[side] = left + w
        next.push({ side, shift: Math.round(left - (cx - w / 2)) })
      })
      setSeats((was) => (was && was.length === next.length && was.every((s, i) => s.side === next[i].side && s.shift === next[i].shift) ? was : next))
    }
    place()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(place)
    ro.observe(el)
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  const seat = (i: number): Seat => seats?.[i] ?? { side: i % 2 ? 'down' : 'up', shift: 0 }
  return { track, seat }
}

function Track({ wire: picks, segs, kupon, ring }: { wire: WirePick[]; segs: ReturnType<typeof wireOf>['segs']; kupon: string; ring: boolean }) {
  const { track, seat } = useSeats(picks)
  const last = picks.length - 1
  return (
    <div className="kw-trk" ref={track}>
      {segs.map((s) => (
        <i key={`${s.kind}${s.from}`} className="kw-wr" data-kind={s.kind} style={{ left: `${s.from * 100}%`, width: `${(s.to - s.from) * 100}%` }} aria-hidden="true" />
      ))}
      {picks.map((p, i) => {
        const { leg } = p
        const s = seat(i)
        const mark = <i className="kw-mk" data-state={p.state} aria-hidden="true" />
        return (
          <span
            key={leg.id}
            className="kw-pk"
            data-state={p.state}
            data-side={s.side}
            data-leg={leg.id}
            style={{ left: `${p.x * 100}%`, '--kw-shift': `${s.shift}px` } as CSSProperties}
            {...lives(`pick:${leg.id}`, `game:${leg.gameId}`, `kupon:${kupon}`)}
            data-h={`pick:${leg.id}`}
          >
            <span className="kw-node">{ring && i === last ? <PenRing seed={3}>{mark}</PenRing> : mark}</span>
            <span className="kw-lb">
              <span className="kw-lb-1">
                {leg.kind === 'player' ? (
                  <>
                    <PlayerInline player={{ id: leg.line.playerId ?? 0, name: leg.line.name, pro_team: leg.line.team }} size={18}>
                      {shortName(leg.line.name)}
                    </PlayerInline>{' '}
                    {wireBet(leg)}
                  </>
                ) : (
                  wireBet(leg)
                )}
              </span>
              <small className="num">
                {wireNote(leg)}
                <span className="sr-only">, {STATE_WORD[p.state]}</span>
              </small>
            </span>
          </span>
        )
      })}
    </div>
  )
}

/** "F. Wagner" would need the first name's room: the wire carries the last name ("Wagner", "Jackson Jr."). */
const shortName = (name: string) => name.split(' ').slice(1).join(' ') || name

const KIND_WORD = Object.fromEntries(PICK_KINDS)

/** The foot of the board: each game's own picks, one mark a bet, and a small one for a quarter bet with value.
 *  Pointing at a game's marks spells them out (the bet, then what the game gave it); pressing them puts the
 *  game on the stage. */
function PicksRow({ games, lines, now, note }: { games: CompareGame[]; lines: Line[]; now: Date; note: ReactNode }) {
  const cells = games.map((g) => {
    const bets = PICK_KINDS.flatMap(([stat]) => lines.filter((l) => l.kind === 'game' && l.game.game_id === g.game_id && l.stat === stat && l.barem))
    const picks = gameDetails(g, bets, (g.quarters ?? []).filter(isEdge), KIND_WORD, now)
    const marks = picks.filter((p) => !p.quarter)
    const settled = marks.filter((m) => m.state === 'hit' || m.state === 'miss').length
    // the best quarter value still open (the number the list of matches used to tag a game with)
    const edge = phaseOf(g, now) === 'final' ? null : bestEdge(g.quarters)
    return { g, picks, marks, settled, won: marks.filter((m) => m.state === 'hit').length, edge }
  })
  if (!note && !cells.some((c) => c.picks.length > 0)) return null
  return (
    <div className="kw-row kw-gp" role="group" aria-label="Game picks">
      <div className="kw-nm">
        <Target className="ic-ku-ico" size={20} aria-hidden="true" />
        <div>
          <b>Game picks</b>
          {note && <span className="kw-note">{note}</span>}
        </div>
      </div>
      <div className="kw-cells">
        {cells.map(({ g, picks, marks, settled, won, edge }, i) => {
          const n = picks.length
          if (!n) return <span key={g.game_id} className="kw-cell" {...linked(`game:${g.game_id}`)} />
          const quarters = picks.filter((p) => p.quarter)
          return (
            <button
              key={g.game_id}
              type="button"
              className="kw-cell"
              aria-label={`Game picks, ${g.away} @ ${g.home}: ${picks.map(spoken).join('; ')}${edge != null ? `. Best quarter value ${edgeTag(edge)}` : ''}`}
              onClick={() => stage(g.game_id)}
              {...linked(`game:${g.game_id}`)}
            >
              <span className="kw-ms" aria-hidden="true">
                {marks.map((m) => (
                  <i key={m.id} className="kw-mk" data-state={m.state} />
                ))}
              </span>
              {quarters.length > 0 && (
                <span className="kw-ms kw-qs" aria-hidden="true">
                  {quarters.map((q) => (
                    <i key={q.id} className="kw-mk kw-q" data-state={q.state} />
                  ))}
                </span>
              )}
              <span className="num" aria-hidden="true">
                {settled > 0 && settled === marks.length ? `${won} of ${settled}` : `${n} ${n === 1 ? 'bet' : 'bets'}`}
                {edge != null && <b className="kw-edge"> {edgeTag(edge)}</b>}
              </span>
              <PickSheet game={g} picks={picks} now={now} side={i < games.length / 2 ? 'left' : 'right'} />
            </button>
          )
        })}
      </div>
      <span />
    </div>
  )
}

/** "Handicap MIA −3.5, won, got MIA −5": a pick for a screen reader. */
const spoken = (p: PickDetail) => `${p.kind} ${p.bet}, ${STATE_WORD[p.state]}${p.got ? `, got ${p.got}` : ''}`

/** A game's picks spelled out under its marks: the bet, and what the game gave it (its odds until then). */
function PickSheet({ game: g, picks, now, side }: { game: CompareGame; picks: PickDetail[]; now: Date; side: 'left' | 'right' }) {
  const phase = phaseOf(g, now)
  return (
    <span className="kw-sheet" data-side={side} aria-hidden="true">
      <span className="kw-sh-h">
        <b>
          {g.away} @ {g.home}
        </b>
        <span className="num">{phase === 'final' ? `Final ${g.away_score}-${g.home_score}` : phase === 'live' ? 'Live' : clock(g.tip)}</span>
      </span>
      {picks.map((p, i) => (
        <span key={p.id} className="kw-sh-r" data-state={p.state} data-first={p.quarter && !picks[i - 1]?.quarter ? '' : undefined}>
          <i className={p.quarter ? 'kw-mk kw-q' : 'kw-mk'} data-state={p.state} />
          <span className="kw-sh-k">{p.kind}</span>
          <b className="num">{p.bet}</b>
          <span className="kw-sh-g num">
            {p.got != null ? (
              <>
                <em>Got</em> {p.got}
              </>
            ) : p.odd != null ? (
              <>
                <em>Odds</em> {fmtOdds(p.odd)}
              </>
            ) : null}
          </span>
        </span>
      ))}
    </span>
  )
}
