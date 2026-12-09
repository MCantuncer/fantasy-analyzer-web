import { Prohibit, Target } from '@phosphor-icons/react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { POOL, fmtOdds, worthIt } from '../lib/coupons'
import type { Coupon, CouponKind, CouponSlot, Leg } from '../lib/coupons'
import { phaseOf, showGame, useStagedGame } from '../lib/gameStage'
import { clock } from '../lib/iddaaCompare'
import type { CompareGame, Line } from '../lib/iddaaCompare'
import { hangsOf, stubsOf } from '../lib/kuponPools'
import type { Hang, PoolPick, Stub } from '../lib/kuponPools'
import { fitSteps, nowColumn, shortName, tipOrder, wireBet, wireNote, wireOf } from '../lib/kuponWires'
import type { PickState } from '../lib/kuponWires'
import { lives } from '../lib/linked'
import { matchBetParts } from '../lib/matchBet'
import { KuponIco } from './Kupons'
import { NowLine } from './NowLine'
import { MatchBet } from './MatchBet'
import { PenPage, PenRing, PenUnderline } from './Pen'
import { PlayerInline } from './PlayerInline'
import './KuponWires.css'

/** Our Estimates, the board ("The Pull", Can 2026-11-30). The night's games in tip order are the columns, and
 *  each game's stub holds its own pool: its two player picks, a tear line, then its two match bets. Highest
 *  Confidence and Players Only are built from those pools only: a pick a Kupon took is pulled down out of its
 *  stub on a string and hangs on that Kupon's wire, which runs to its total odds. Surprise takes any pick, so it
 *  has a lane of its own under the board, with no strings. A game's name puts it on the Game picks stage and the
 *  lamp's light falls down its column. Narrow screens stack the stubs; the slips come before them. */
export function KuponWires({
  games,
  lines,
  slots,
  picksNote = null,
}: {
  games: CompareGame[]
  lines: Line[]
  slots: CouponSlot[]
  /** The night over the game picks, said under the pools' name ("17 bets · 4 no bet"). */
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
  const stubs = useMemo(() => stubsOf(order, lines, slots), [order, lines, slots])
  const hangs = useMemo(() => hangsOf(order, slots), [order, slots])
  const n = order.length
  // a column is never narrower than a pick's card: a long night scrolls inside the board
  const root = useRef<HTMLElement>(null)
  const [cw, setCw] = useState(MIN_COL)
  const [wide, setWide] = useState(false)
  useLayoutEffect(() => {
    const el = root.current
    if (!el || !n) return
    const read = () => {
      const W = el.clientWidth
      if (!W) return
      const s = getComputedStyle(el)
      const side = parseFloat(s.getPropertyValue('--kw-nm')) + parseFloat(s.getPropertyValue('--kw-tot'))
      const room = W - (Number.isFinite(side) ? side : 0)
      // A night too long for the room shows as many whole games as fit, sharing the room exactly, so no game is
      // ever half under the pinned total; scrolling then stops on a game's edge (KuponWires.css).
      const fit = Math.max(1, Math.floor(room / MIN_COL))
      const next = n <= fit ? Math.floor(room / n) : Math.floor((room / fit) * 100) / 100
      setCw((was) => (was === next ? was : next))
      setWide(n > fit)
    }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [n])
  if (!n) return null
  const sel = order.findIndex((g) => g.game_id === staged)
  const nowAt = nowColumn(order, now)
  const live = order.some((g) => phaseOf(g, now) === 'live')
  const slot = (k: CouponKind) => slots.find((s) => s.spec.kind === k) ?? null
  // we called it: the pen rings the total of the first Kupon to come in
  const called = slots.find((s) => s.coupon?.result === 'won')?.spec.kind ?? null
  const vars = { '--kw-n': n, '--kw-cw': `${cw}px`, '--kw-sel': Math.max(0, sel), '--kw-now': nowAt ?? 0 } as CSSProperties
  return (
    <PenPage>
      <section ref={root} className="kw" aria-label="Each game's picks and the Kupons built from them" style={vars} data-wide={wide ? '' : undefined}>
        <div className="kw-scroll">
          <div className="kw-in">
            {sel >= 0 && (
              <i className="kw-beam" aria-hidden="true">
                <i />
              </i>
            )}
            {nowAt != null && (
              <div className="kw-now" data-state={live ? 'live' : 'quiet'} aria-hidden="true">
                <b className="num">{clock(now.toISOString())}</b>
                <NowLine state={live ? 'live' : 'quiet'} />
              </div>
            )}
            <div className="kw-grid kw-pools" role="group" aria-label="Game picks">
              <div className="kw-nm kw-rail">
                <Target className="ic-ku-ico" size={20} aria-hidden="true" />
                <div>
                  <b>Game picks</b>
                  {picksNote && <span className="kw-note">{picksNote}</span>}
                </div>
              </div>
              {stubs.map((s, i) => (
                <StubCard key={s.game.game_id} stub={s} now={now} on={s.game.game_id === staged} i={i} />
              ))}
              <span />
            </div>
            <Hangs hangs={hangs} safe={slot('safe')} players={slot('players')} games={order} now={now} cw={cw} called={called} />
            <SurpriseLane slot={slot('surprise')} games={order} now={now} cw={cw} called={called === 'surprise'} />
          </div>
        </div>
      </section>
    </PenPage>
  )
}

/** The pools' floor as the stub says it: a game whose player bets all sit under it shows none. */
const FLOOR = Math.round(POOL.floor * 100)
/** The narrowest a game's column gets (a pick's card: face, last name, bet, odds and its bar). */
const MIN_COL = 128
/** Under this the board stacks: each game's stub on its own, the slips before them (KuponWires.css). */
const NARROW = '(max-width: 1099px)'
/** A hanging card's height, and the room around it on its wire's row. */
const CARD = 76
const ROW = 96
const STACK_GAP = 8

/** Puts a game on the Game picks stage. With the board drawn wide the stage is right under it; stacked, it is
 *  further down the page, so it is brought into view. */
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

const STATE_WORD: Record<PickState, string> = {
  hit: 'won',
  miss: 'lost',
  sat: 'sat out',
  live: 'live',
  wait: 'to come',
  off: 'still open',
}

/** A pick's state on its own (not as part of a Kupon): settled, live, or still to tip. */
function stateOf(leg: Leg, now: Date): PickState {
  if (leg.result === 'won') return 'hit'
  if (leg.result === 'lost') return 'miss'
  if (leg.result === 'void') return 'sat'
  return phaseOf(leg.line.game, now) === 'next' ? 'wait' : 'live'
}

/** A game's stub: its name and where it stands (pressing it stages the game), its player picks, the tear line,
 *  its match bets. With no player bets yet the top of the stub says so; so it does when the book prices them
 *  but we call none of them likely enough for a pick (POOL.floor). */
function StubCard({ stub: s, now, on, i }: { stub: Stub; now: Date; on: boolean; i: number }) {
  const g = s.game
  const phase = phaseOf(g, now)
  const stands = phase === 'final' ? `final ${g.away_score}-${g.home_score}` : phase === 'live' ? 'live' : `tips ${clock(g.tip)}`
  const name = (
    <span className="kw-g">
      <span>{g.away}</span>
      <em> @ </em>
      <span>{g.home}</span>
    </span>
  )
  const holds = [...s.players, ...s.matches].flatMap((p) => [`pick:${p.leg.id}`, ...p.kupons.map((k) => `kupon:${k}`)])
  return (
    <div className="kw-stub" data-lit={on ? '' : undefined} style={{ '--kw-i': i } as CSSProperties} {...lives(`game:${g.game_id}`, ...holds)}>
      <button
        type="button"
        className="kw-game"
        aria-pressed={on}
        aria-label={`${g.away} at ${g.home}, ${stands}`}
        onClick={() => stage(g.game_id)}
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
      {s.players.length ? (
        <div className="kw-pl">
          {s.players.map((p) => (
            <PickCard key={p.leg.id} pick={p} state={stateOf(p.leg, now)} marks />
          ))}
          {s.players.length === 1 && <span className="kw-pk kw-pk-gap" aria-hidden="true" />}
        </div>
      ) : (
        <div className="kw-void" data-why={s.priced ? 'weak' : 'waiting'}>
          <Prohibit size={18} aria-hidden="true" />
          <span>{s.priced ? `None at ${FLOOR}%+` : 'No player bets yet'}</span>
        </div>
      )}
      <i className="kw-perf" data-bare={s.matches.length ? undefined : ''} aria-hidden="true" />
      <div className="kw-mbs">
        {s.matches.map((p) => (
          <BetRow key={p.leg.id} pick={p} state={stateOf(p.leg, now)} />
        ))}
      </div>
    </div>
  )
}

/** Our chance (the fill) against what the odds need (the tick at 1 / odds). Gold when the odds pay at least
 *  what our chance says they should. */
function ChanceBar({ leg, worth }: { leg: Leg; worth: boolean }) {
  return (
    <span className="kw-cb" data-worth={worth ? '' : undefined} aria-hidden="true">
      <i style={{ width: `${Math.round(leg.chance * 100)}%` }} />
      <s style={{ left: `${Math.min(100, Math.round((100 / leg.odd) * 10) / 10)}%` }} />
    </span>
  )
}

/** What sits under the odds: our chance while open, what the game gave once it is in. */
const noteOf = (leg: Leg) => wireNote(leg)

/** A player pick: face and name (both open his card), the bet and its odds, our chance against the price. In a
 *  stub it carries the mark of each Kupon that took it. */
function PickCard({ pick: p, state, marks = false }: { pick: PoolPick; state: PickState; marks?: boolean }) {
  const { leg } = p
  const line = leg.line
  return (
    <div
      className="kw-pk"
      data-state={state}
      data-worth={p.worth ? '' : undefined}
      data-leg={leg.id}
      {...lives(`pick:${leg.id}`, ...p.kupons.map((k) => `kupon:${k}`))}
      data-h={`pick:${leg.id}`}
    >
      <span className="kw-pk-nm">
        {leg.kind === 'player' ? (
          <PlayerInline player={{ id: line.playerId ?? 0, name: line.name, pro_team: line.team }} size={22}>
            <FitName name={shortName(line.name)} />
          </PlayerInline>
        ) : matchBetParts(leg.bet).team ? (
          // a match bet on a wire (Highest Confidence's winner; a handicap on a Kupon saved before 2026-12-09): the team's logo where a face would be
          <MatchBet bet={leg.bet} size={22} team />
        ) : (
          <span className="kw-pk-gm">{line.gameLabel}</span>
        )}
      </span>
      <span className="kw-pk-bt">{leg.kind === 'player' ? wireBet(leg) : matchBetParts(leg.bet).rest}</span>
      <b className="kw-od num">{fmtOdds(leg.odd)}</b>
      <span className="kw-pk-cb">
        {marks && p.kupons.length > 0 && (
          <span className="kw-pk-mk" aria-hidden="true">
            {p.kupons.map((k) => (
              <span key={k} data-kp={k}>
                <KuponIco k={k} size={12} bold />
              </span>
            ))}
          </span>
        )}
        <ChanceBar leg={leg} worth={p.worth} />
      </span>
      <small className="kw-ch num">
        {noteOf(leg)}
        <span className="sr-only">
          , {STATE_WORD[state]}
          {p.kupons.length ? `, on ${p.kupons.map((k) => KUPON_TITLE[k]).join(' and ')}` : ''}
        </span>
      </small>
    </div>
  )
}

const KUPON_TITLE: Record<CouponKind, string> = { safe: 'Highest Confidence', players: 'Players Only', matches: 'Matches Only', surprise: 'Surprise' }

/** A match bet in its stub: the bet as the book writes it, its odds, our chance against the price. Lighter than
 *  a player pick while no Kupon takes it; Highest Confidence may take a winner (Can 2026-12-01), which then
 *  carries its mark and full ink like a taken player pick. */
function BetRow({ pick: p, state }: { pick: PoolPick; state: PickState }) {
  const { leg } = p
  const taken = p.kupons.length > 0
  return (
    <div
      className="kw-mb"
      data-state={state}
      data-worth={p.worth ? '' : undefined}
      data-taken={taken ? '' : undefined}
      data-leg={leg.id}
      {...lives(`pick:${leg.id}`, ...p.kupons.map((k) => `kupon:${k}`))}
      data-h={`pick:${leg.id}`}
    >
      <span className="kw-mb-bt">{leg.bet}</span>
      <b className="kw-od num">{fmtOdds(leg.odd)}</b>
      {taken ? (
        <span className="kw-mb-cb">
          <span className="kw-pk-mk" aria-hidden="true">
            {p.kupons.map((k) => (
              <span key={k} data-kp={k}>
                <KuponIco k={k} size={12} bold />
              </span>
            ))}
          </span>
          <ChanceBar leg={leg} worth={p.worth} />
        </span>
      ) : (
        <ChanceBar leg={leg} worth={p.worth} />
      )}
      <small className="kw-ch num">
        {noteOf(leg)}
        <span className="sr-only">
          , {STATE_WORD[state]}
          {taken ? `, on ${p.kupons.map((k) => KUPON_TITLE[k]).join(' and ')}` : ''}
        </span>
      </small>
    </div>
  )
}

function FitName({ name }: { name: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => {
      for (const step of fitSteps(name)) {
        if (step) el.dataset.fit = step
        else delete el.dataset.fit
        if (el.scrollWidth <= el.clientWidth + 0.5) return
      }
    }
    fit()
    // the face font may land after the first layout
    document.fonts?.ready.then(fit).catch(() => {})
  }, [name])
  return (
    <span ref={ref} className="kw-pk-who">
      {name}
    </span>
  )
}

/** Where each hanging card sits, in px inside the hang area. */
interface Seat {
  hang: Hang
  top: number
  /** Which wire it is strung from: one Kupon, or both when both took it. */
  on: 'safe' | 'players' | 'both'
}

/** The pooled Kupons' rows: each pick a Kupon took hangs on its wire under its game, on a string from its stub;
 *  a pick both took hangs between the two wires. */
function Hangs({
  hangs,
  safe,
  players,
  games,
  now,
  cw,
  called,
}: {
  hangs: Hang[]
  safe: CouponSlot | null
  players: CouponSlot | null
  games: CompareGame[]
  now: Date
  cw: number
  called: CouponKind | null
}) {
  // each column's hanging cards by wire: one Kupon's own, or both Kupons' (hung across the two wires)
  const on = (h: Hang): Seat['on'] => (h.kupons.length > 1 ? 'both' : (h.kupons[0] as 'safe' | 'players'))
  const group = new Map<string, Hang[]>()
  for (const h of hangs) group.set(`${on(h)}:${h.col}`, [...(group.get(`${on(h)}:${h.col}`) ?? []), h])
  const tall = (k: number) => k * CARD + (k - 1) * STACK_GAP
  const most = (w: Seat['on']) => Math.max(0, ...[...group.entries()].filter(([key]) => key.startsWith(`${w}:`)).map(([, v]) => v.length))
  // a row is as tall as its deepest column; cards both took reach half into each row
  const half = tall(most('both')) / 2
  const h1 = Math.max(ROW, tall(most('safe')) + (ROW - CARD), half * 2 + (ROW - CARD) / 2)
  const h2 = Math.max(ROW, tall(most('players')) + (ROW - CARD), half * 2 + (ROW - CARD) / 2)
  const seats: Seat[] = []
  for (const [key, hs] of group) {
    const w = key.split(':')[0] as Seat['on']
    const top0 = w === 'both' ? h1 - tall(hs.length) / 2 : (w === 'safe' ? 0 : h1) + ((w === 'safe' ? h1 : h2) - tall(hs.length)) / 2
    hs.forEach((hang, i) => seats.push({ hang, top: top0 + i * (CARD + STACK_GAP), on: w }))
  }
  const x = (col: number) => col * cw
  const state = (leg: Leg, c: Coupon | null | undefined) => {
    const pick = c ? wireOf(c, games, now).picks.find((p) => p.leg.id === leg.id) : null
    return pick?.state ?? stateOf(leg, now)
  }
  const rows: [CouponSlot | null, number, number][] = [
    [safe, 0, h1],
    [players, h1, h2],
  ]
  return (
    <div className="kw-grid kw-hangs" style={{ '--kw-h1': `${h1}px`, '--kw-h2': `${h2}px` } as CSSProperties}>
      {rows.map(([s], i) => (s ? <WireName key={s.spec.kind} slot={s} row={i + 1} /> : null))}
      <div className="kw-hz" style={{ height: h1 + h2 }}>
        {rows.map(([s, y0, H]) => (s ? <Wire key={s.spec.kind} slot={s} y={y0 + H / 2} games={games} now={now} cw={cw} /> : null))}
        {seats.map(({ hang: h, top, on }) => {
          const mid = x(h.col) + cw / 2
          const dx = on === 'both' ? 0 : on === 'safe' ? -10 : 10
          return (
            <i
              key={`s-${h.leg.id}`}
              className="kw-str"
              data-on={on}
              style={{ left: mid + dx, height: Math.max(0, top) }}
              {...lives(`pick:${h.leg.id}`, ...h.kupons.map((k) => `kupon:${k}`))}
              aria-hidden="true"
            />
          )
        })}
        {seats
          .filter((s) => s.on === 'both')
          .flatMap(({ hang: h, top }) => [
            <i key={`a-${h.leg.id}`} className="kw-hook" data-on="safe" style={{ left: x(h.col) + 18, top: h1 / 2, height: top - h1 / 2 }} aria-hidden="true" />,
            <i key={`b-${h.leg.id}`} className="kw-hook" data-on="players" style={{ left: x(h.col) + cw - 18, top: top + CARD, height: h1 + h2 / 2 - top - CARD }} aria-hidden="true" />,
          ])}
        {seats.map(({ hang: h, top, on }) => {
          const c = h.kupons.includes('safe') ? safe?.coupon : players?.coupon
          return (
            <div key={h.leg.id} className="kw-hang" data-on={on} style={{ left: x(h.col), top, width: cw }}>
              <PickCard pick={{ leg: h.leg, kupons: h.kupons, worth: worthIt(h.leg) }} state={state(h.leg, c)} />
            </div>
          )
        })}
      </div>
      {rows.map(([s], i) =>
        s ? (
          <div key={`t-${s.spec.kind}`} className="kw-tot" style={{ gridRow: i + 1 }} data-row={i + 1} data-is={isOf(s.coupon)}>
            {i === 0 && <span className="kw-t">Total odds</span>}
            <TotalOf slot={s} ring={called === s.spec.kind} />
          </div>
        ) : null,
      )}
    </div>
  )
}

const isOf = (c: Coupon | null | undefined) => (!c ? 'none' : c.result === 'won' ? 'won' : c.result === 'lost' ? 'lost' : 'alive')

function WireName({ slot, row }: { slot: CouponSlot; row: number }) {
  const { spec } = slot
  return (
    <div className="kw-nm kw-rail" style={{ gridRow: row }} data-row={row} data-is={isOf(slot.coupon)} {...lives(`kupon:${spec.kind}`)} data-h={`kupon:${spec.kind}`}>
      <KuponIco k={spec.kind} />
      <div>
        <b>{spec.title}</b>
      </div>
    </div>
  )
}

/** A Kupon's wire across the night, at height y: solid where its picks have landed, hollow ahead of Now, dead
 *  after the pick that lost it. With no Kupon tonight it is a faint dashed line. */
function Wire({ slot, y, games, now, cw }: { slot: CouponSlot; y: number; games: CompareGame[]; now: Date; cw: number }) {
  const c = slot.coupon
  const W = games.length * cw
  const segs = c ? wireOf(c, games, now).segs : [{ from: 0, to: 1, kind: 'none' as const }]
  return (
    <>
      {segs.map((s) => (
        <i
          key={`${s.kind}${s.from}`}
          className="kw-wr"
          data-kind={s.kind}
          data-on={slot.spec.kind}
          style={{ top: y, left: s.from * W, width: (s.to - s.from) * W }}
          {...lives(`kupon:${slot.spec.kind}`)}
          aria-hidden="true"
        />
      ))}
    </>
  )
}

function TotalOf({ slot, ring }: { slot: CouponSlot; ring: boolean }) {
  const c = slot.coupon
  if (!c)
    return (
      <span className="kw-not">
        {slot.why === 'waiting' ? 'Waiting for player bets' : slot.why === 'untrusted' ? 'No fair picks' : 'Not tonight'}
      </span>
    )
  const won = c.result === 'won'
  const odds = <b className="num">{fmtOdds(won ? c.odds : c.listed)}</b>
  return (
    <>
      {ring ? <PenRing seed={3}>{odds}</PenRing> : odds}
      <span className="num">{won ? 'Won' : c.result === 'lost' ? 'Lost' : `${Math.round(c.chance * 100)}% to land`}</span>
    </>
  )
}

/** Surprise goes its own way (Can 2026-11-30): it takes any pick, not the pools', so it is torn off the board,
 *  its own zigzag under its picks and no string to a stub. */
function SurpriseLane({ slot, games, now, cw, called }: { slot: CouponSlot | null; games: CompareGame[]; now: Date; cw: number; called: boolean }) {
  if (!slot) return null
  const c = slot.coupon
  const picks = c ? wireOf(c, games, now).picks : []
  const per = new Map<number, number>()
  const W = games.length * cw
  const teeth = Math.max(2, Math.round(W / 26))
  const zig = Array.from({ length: teeth + 1 }, (_, i) => `${((i / teeth) * 100).toFixed(2)},${i % 2 ? 62 : 38}`).join(' ')
  return (
    <div className="kw-grid kw-wild" data-is={isOf(c)} {...lives('kupon:surprise')}>
      <WireName slot={slot} row={1} />
      <div className="kw-wz">
        <svg className="kw-zz" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polyline points={zig} vectorEffect="non-scaling-stroke" />
        </svg>
        {picks.map((p) => {
          const col = games.findIndex((g) => g.game_id === p.leg.gameId)
          const idx = per.get(col) ?? 0
          per.set(col, idx + 1)
          return (
            <div key={p.leg.id} className="kw-leg" style={{ left: col * cw + idx * 12, top: ROW / 2 - CARD / 2 + idx * 12 }}>
              {p.leg.kind === 'player' ? (
                <PickCard pick={{ leg: p.leg, kupons: [], worth: worthIt(p.leg) }} state={p.state} />
              ) : (
                <BetRow pick={{ leg: p.leg, kupons: [], worth: worthIt(p.leg) }} state={p.state} />
              )}
            </div>
          )
        })}
      </div>
      <div className="kw-tot" data-is={isOf(c)}>
        <TotalOf slot={slot} ring={called} />
      </div>
    </div>
  )
}
