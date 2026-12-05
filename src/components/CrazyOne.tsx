import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Anchor,
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowUUpLeft,
  Binoculars,
  CaretDown,
  CaretLeft,
  CaretRight,
  Check,
  Clock,
  Fire,
  Info,
  Person,
  Prohibit,
  Repeat,
  Sword,
  TrendUp,
  Waveform,
  X,
} from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Dispatch, MouseEvent as ReactMouseEvent, ReactNode, RefObject, SetStateAction } from 'react'
import { fetchCrazyMoonshots, fetchCrazyOne } from '../api/client'
import { useMoonLook } from '../lib/useMoonLook'
import type {
  CrazyGame,
  CrazyMoonshot,
  CrazyMoonshots,
  CrazyWatch,
  CrazyWatchTally,
  CrazyOne as CrazyData,
  CrazyRecord,
  CrazySession,
} from '../api/client'
import { SESSION_ABOUT, SESSION_LABEL, calledBy, sessionShown, sessionView } from '../lib/crazySessions'
import type { SessionName } from '../lib/crazySessions'
import { ENDING_WORD, ending, nightBars, recordBars } from '../lib/crazyBars'
import type { Call, CallRecord, MoonBar } from '../lib/crazyBars'
import {
  BOOM_BELIEFS,
  BOOM_WORDS,
  SEASONS,
  STAT_WORD,
  boomBeliefOf,
  boomState,
  boomVoice,
  calm,
  callId,
  gapOf,
  horizon,
  lift,
  mainStat,
  marks,
  shortName,
  shown,
  skyFloor,
  skyTop,
  stars,
  statLong,
  surpriseTag,
  surprises,
  touches,
  watchNight,
  whyWords,
  WATCH,
} from '../lib/crazyBooms'
import type { BoomBelief, BoomStat, Filter, Star } from '../lib/crazyBooms'
import type { Myth, MythKind } from '../lib/crazyOne'
import {
  BELIEFS,
  GAME_MYTHS,
  PLAYER_MYTHS,
  RECORD_WORDS,
  beliefOf,
  edge100,
  flips,
  leanOf,
  movesWinner,
  dateWords,
  nightOf,
  onTotal,
  pct,
  rangeMarks,
  recordState,
  signed,
  swingOf,
  totals,
  trackAt,
} from '../lib/crazyOne'
import {
  HIS_STATS,
  MOON_LABEL,
  MOON_STATS,
  alsoOf,
  chanceText,
  gridLayout,
  minutesRate,
  moonKey,
  moonWindow,
  nearestDot,
  popPlace,
  rangeText,
  shortDate,
  signedInt,
  tallies,
  topMoons,
  topWatch,
  landedIn,
  triedIn,
  watchRecord,
  watchRings,
  watchScale,
} from '../lib/crazyMoonshots'
import type { MoonStat } from '../lib/crazyMoonshots'
import { useEscapeLayer } from '../lib/escapeStack'
import { CRAZY_LOADING_LEAVE_MS, useLinger } from '../lib/useLinger'
import { clock } from '../lib/iddaaCompare'
import { useSwipeToClose } from '../lib/swipeToClose'
import { upgradeRequired } from '../lib/plans'
import { useFeature } from '../lib/pro'
import { PlayerLink } from './PlayerCard'
import { PlayerHead, TeamLogo } from './PlayerHead'
import { ProInside } from './ProInside'
import { CrazyLoading } from './CrazyLoading'
import './CrazyDoor.css'
import './CrazyOne.css'

/** Crazy 1's World (?view=crazy): a persona that hunts booms, the nights far beyond what we expected,
 *  on beliefs that paid on average but not every season. Its own room, its own ink, always "Crazy 1's
 *  call", never Our call. Every part of it can be touched: the sky, the calls, the beliefs, the record. */
export function CrazyOne({ onBack }: { onBack: () => void }) {
  const allowed = useFeature('estimates')
  const qc = useQueryClient()
  const [day, setDay] = useState<number | null>(null)
  const q = useQuery({
    queryKey: ['crazy-one', day],
    queryFn: () => fetchCrazyOne(day),
    enabled: allowed,
    placeholderData: keepPreviousData,
    retry: (n, err) => !upgradeRequired(err) && n < 3,
    refetchInterval: (query) => (query.state.data?.games.some((g) => !g.final) ? 5 * 60_000 : false),
  })
  const ended = !!upgradeRequired(q.error)
  useEffect(() => {
    if (ended) qc.invalidateQueries({ queryKey: ['me'] })
  }, [ended, qc])
  // his hero and court stay a moment after the calls land, giving way to the World as it comes up under them
  const waiting = useLinger(q.isPending, CRAZY_LOADING_LEAVE_MS)
  const [landed] = useState(() => q.isPending)
  if (!allowed || ended) return <ProInside ended={ended} onBack={onBack} />
  const data = q.data
  return (
    <div className="cz">
      <div className={`cz-room${landed ? ' is-landed' : ''}`}>
        <div className="cz-top">
          {/* a proofreader's correction in his ink: the house's "Our" struck out, his "My" written above it */}
          <p className="cz-proof">
            <span className="sr-only">Crazy 1’s call, not Our call</span>
            <span className="cz-proof-w" aria-hidden="true">
              <ins>My</ins>
              <del>
                Our
                <svg viewBox="0 0 40 12" preserveAspectRatio="none">
                  <path d="M1 8.2C9 6.4 17 7.6 25 5.6S35 4.2 39 3.4" pathLength="1" />
                </svg>
              </del>
            </span>
            <span aria-hidden="true"> call</span>
          </p>
        </div>

        {q.error && !ended && (
          <section className="cz-card cz-error" role="alert">
            <p>{q.error instanceof Error ? q.error.message : 'Couldn’t reach Crazy 1’s World.'}</p>
          </section>
        )}
        {data && <World data={data} onDay={setDay} />}
        {/* after the World in the flow: while leaving it is lifted out and lies over the World's top */}
        {waiting && <CrazyLoading leaving={!q.isPending} />}

        <footer className="cz-foot">
          <span>
            His beliefs come from a blind replay of five seasons (2021-22 to 2025-26) and this one so far. They catch a
            little more than expected on average, not every season. One good night is not a lead. None of his numbers go
            into Our call, Our Estimates or the Kupons.
          </span>
        </footer>
      </div>
    </div>
  )
}

/** What lights up: a belief (hovered, or pinned by a tap), a call or a game under the pointer. */
interface Light {
  belief: string | null
  pinned: boolean
  call: string | null
  game: number | null
}

const DARK: Light = { belief: null, pinned: false, call: null, game: null }

function World({ data: night, onDay }: { data: CrazyData; onDay: (d: number) => void }) {
  // his two looks a night (First Hunch, Last Word): the whole World below reads the one picked
  const [sessionPick, setSessionPick] = useState<SessionName | null>(null)
  const session = sessionShown(night, sessionPick)
  const sessions = night.sessions ?? []
  // every call and record reads near bar first; its moon bar rides along (lib/crazyBars)
  const data = useMemo(() => nightBars(sessionView(night, session)), [night, session])
  const booms = data.booms
  const [filter, setFilter] = useState<Filter>('all')
  const [picked, setPicked] = useState<string | null>(null)
  const [light, setLight] = useState<Light>(DARK)
  const calls = shown(booms, filter)
  const current = booms.find((b) => callId(b) === picked) ?? calls[0] ?? null
  const lit = light.belief ? touches(light.belief, booms, data.games) : null
  const breaks = surprises(data.games)
  // tonight before his first call (or a night without games): he says nothing, and shows it
  const silent = !booms.length && (data.calls_from != null || (data.slate != null && !data.slate.length))
  // the two silences look different: NOT YET is a moonrise over tonight's tips, NOT TODAY a dark moon
  const notToday = silent && data.calls_from == null

  const hoverBelief = (key: string | null) => setLight((l) => (l.pinned ? l : { ...l, belief: key }))
  const pinBelief = (key: string) =>
    setLight((l) =>
      l.pinned && l.belief === key ? { ...l, belief: null, pinned: false } : { ...l, belief: key, pinned: true },
    )
  const showBelief = (key: string) => {
    setLight((l) => ({ ...l, belief: key, pinned: true }))
    document.getElementById('cz-sky')?.scrollIntoView?.({ behavior: smooth(), block: 'center' })
  }
  const pick = (id: string, reveal = false) => {
    setPicked(id)
    setLight((l) => ({ ...l, call: null }))
    if (reveal) document.getElementById('cz-card')?.scrollIntoView?.({ behavior: smooth(), block: 'nearest' })
  }
  const ctx: Ctx = {
    light,
    lit,
    setLight,
    hoverBelief,
    pinBelief,
    showBelief,
    pick,
    current,
  }

  return (
    <>
      <section className="cz-hero" aria-labelledby="cz-name">
        <div className="cz-who cz-rise">
          <Face asleep={silent} dark={notToday} />
          <div className="cz-who-t">
            <p className="cz-role">Heat Check</p>
            <h1 className="cz-name" id="cz-name">
              Crazy <em>1</em>
            </h1>
            <p className="cz-voice">{boomVoice(booms, data)}</p>
          </div>
        </div>
        <div className="cz-hero-row">
          {data.days.length > 1 ? <Nights data={data} onDay={onDay} /> : <span />}
          {!silent && (
            <dl className="cz-counts">
              <div>
                <dt>games</dt>
                <dd className="num">{Math.max(data.games.length, data.slate?.length ?? 0)}</dd>
              </div>
              <div className="is-cz">
                <dt>moonshots</dt>
                <dd className="num">{booms.length}</dd>
              </div>
              <div>
                <dt>games that could break</dt>
                <dd className="num">{breaks.length}</dd>
              </div>
            </dl>
          )}
        </div>
        {sessions.length > 1 && session && (
          <SessionSwitch sessions={sessions} shown={session.name} onPick={setSessionPick} />
        )}
      </section>

      {silent ? (
        <div className="cz-stage is-silent">
          {notToday ? <NewMoon data={data} onDay={onDay} /> : <Hush data={data} />}
        </div>
      ) : (
        booms.length > 0 && (
          <div className="cz-stage">
            <Sky data={data} booms={booms} filter={filter} onFilter={setFilter} ctx={ctx} />
            {current ? (
              <BoomCard call={current} booms={booms} onPick={(id) => pick(id)} />
            ) : (
              <aside className="cz-card cz-boom-card cz-empty" id="cz-card">
                <p>No moonshots this night. Pick another night, or read what I believe below.</p>
              </aside>
            )}
          </div>
        )
      )}

      {calls.length > 0 && <Moonshots calls={calls} ctx={ctx} />}

      <Breaks games={data.games} ctx={ctx} />

      <section className="cz-sec" aria-labelledby="cz-bel">
        <div className="cz-sec-h">
          <h2 id="cz-bel">What I believe</h2>
        </div>
        <Beliefs booms={booms} games={data.games} ctx={ctx} />
      </section>

      <section className="cz-sec" aria-labelledby="cz-rec">
        <div className="cz-sec-h">
          <h2 id="cz-rec">My record: moonshots</h2>
          <p>Every call I made, misses included, against what Our chance expected of the same calls.</p>
        </div>
        {sessions.length > 1 && session && (
          <SessionDuel sessions={sessions} shown={session.name} onPick={setSessionPick} />
        )}
        <div className="cz-rec">
          <BoomTally r={data.boom_record} />
          <LuckOrLead r={data.boom_record} />
        </div>
        <GameRecord r={data.record} />
      </section>

      <MissedMoonshots record={data.boom_record} session={session?.name ?? 'actual'} />
    </>
  )
}

/** His two looks a night, as two moons: the evening's crescent (First Hunch) and the full moon of his Last
 *  Word before tip-off. The one shown wears his pen's underline; one still to come is only an outline, with
 *  the minute it lands. */
function SessionSwitch({
  sessions,
  shown,
  onPick,
}: {
  sessions: CrazySession[]
  shown: SessionName
  onPick: (s: SessionName) => void
}) {
  return (
    <div className="cz-ses" role="group" aria-label="Which of my picks">
      {sessions.map((s, i) => {
        const on = s.name === shown
        const soon = !s.taken && s.calls_from != null
        const at = s.taken ?? s.opens
        return (
          <Fragment key={s.name}>
            {i > 0 && <span className="cz-ses-way" aria-hidden="true" />}
            <button
              type="button"
              className={`cz-ses-b is-${s.name}${on ? ' is-on' : ''}${soon ? ' is-soon' : ''}`}
              aria-pressed={on}
              aria-label={`${SESSION_LABEL[s.name]}: ${SESSION_ABOUT[s.name]}${
                at ? `, ${soon ? 'lands' : 'taken'} at ${clock(at)}` : ''
              }`}
              onClick={() => onPick(s.name)}
            >
              <svg className="cz-ses-moon" viewBox="0 0 24 24" aria-hidden="true">
                <circle className="rim" cx="12" cy="12" r="9" />
                {s.name === 'early' ? (
                  <path className="lit" d="M12 3a9 9 0 0 1 0 18a6.2 9 0 0 0 0-18Z" />
                ) : (
                  <circle className="lit" cx="12" cy="12" r="9" />
                )}
              </svg>
              <span className="cz-ses-w">
                <span className="cz-ses-l">{SESSION_LABEL[s.name]}</span>
                {at && <span className="cz-ses-t num">{clock(at)}</span>}
              </span>
              {on && (
                <svg className="cz-ses-pen" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M2 5.4C22 3.6 46 4.8 66 3.4S90 2.6 98 2.2" pathLength="1" />
                </svg>
              )}
            </button>
          </Fragment>
        )
      })}
    </div>
  )
}

/** Hunch against last word on the record: what each set of picks caught over what Our chance expected of
 *  the same picks. A side opens that look. */
function SessionDuel({
  sessions,
  shown,
  onPick,
}: {
  sessions: CrazySession[]
  shown: SessionName
  onPick: (s: SessionName) => void
}) {
  return (
    <div className="cz-duel" role="group" aria-label="My record by look">
      {sessions.map((s) => {
        const r = recordBars(s.boom_record)
        const on = s.name === shown
        return (
          <button
            key={s.name}
            type="button"
            className={`cz-duel-r${on ? ' is-on' : ''}`}
            aria-pressed={on}
            aria-label={`${SESSION_LABEL[s.name]}: ${r.caught} of ${r.picks} went off${r.moon ? `, ${r.moon.caught} to the moon` : ''}, Our chance expected ${r.expected.toFixed(1)}`}
            onClick={() => onPick(s.name)}
          >
            <span className="cz-duel-n">{SESSION_LABEL[s.name]}</span>
            <span className="cz-duel-v num" aria-hidden="true">
              <b>{r.caught}</b>
              <span className="of">/{r.picks}</span>
            </span>
            <span className="cz-duel-x num" aria-hidden="true">
              {r.expected.toFixed(1)}
              <small>expected</small>
            </span>
            {r.moon && (
              <span className="cz-duel-m" aria-hidden="true">
                <ArcMark w={18} />
                <b className="num">{r.moon.caught}</b> to the moon
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

const smooth = (): ScrollBehavior =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 'auto'
    : 'smooth'

interface Ctx {
  light: Light
  lit: { calls: string[]; games: number[] } | null
  setLight: Dispatch<SetStateAction<Light>>
  hoverBelief: (key: string | null) => void
  pinBelief: (key: string) => void
  showBelief: (key: string) => void
  pick: (id: string, reveal?: boolean) => void
  current: Call | null
}

/** Is this call lit, dimmed or plain right now? */
function callLook(id: string, gid: number, ctx: Ctx): string {
  const { light, lit } = ctx
  if (light.call === id || (light.game != null && light.game === gid)) return ' is-lit'
  if (lit) return lit.calls.includes(id) ? ' is-lit' : ' is-dim'
  if (light.call || light.game != null) return ' is-dim'
  return ''
}

const BELIEF_ICON: Record<string, Icon> = {
  watch: Binoculars,
  hot: Fire,
  swings: Waveform,
  minutes: Clock,
  done_it: Repeat,
  rivalry: Sword,
  bounce: ArrowUUpLeft,
  slump: TrendUp,
  tank: Anchor,
  one_man: Person,
}

function nameOf(key: string): string {
  return boomBeliefOf(key)?.name ?? beliefOf(key)?.name ?? key
}

/** Its portrait: a disc with an off-centre moon and a slow dotted orbit. */
function Face({ asleep = false, dark = false }: { asleep?: boolean; dark?: boolean }) {
  // the same moon as the door, bigger: it orbits inside the disc and turns to look at a hovering pointer.
  // No games: the moon has set to the bottom of the disc, dark side out, and nothing stirs it.
  const { moon, onPointerEnter, start } = useMoonLook(66)
  return (
    <svg
      className={`cz-face${asleep ? ' is-asleep' : ''}${dark ? ' is-new' : ''}`}
      viewBox="0 0 132 132"
      aria-hidden="true"
      onPointerEnter={dark ? undefined : onPointerEnter}
    >
      <circle className="o1" cx="66" cy="66" r="62" />
      <circle className="o2" cx="66" cy="66" r="54" />
      <circle className="disc" cx="66" cy="66" r="42" />
      {dark ? (
        <g transform="rotate(90 66 66)">
          <circle className="moon" cx="87" cy="66" r="16" />
          <circle className="shade" cx="83" cy="66" r="15.5" />
        </g>
      ) : (
        <g ref={moon} transform={start}>
          <circle className="moon" cx="87" cy="66" r="16" />
          {asleep ? (
            <path className="lid" d="M90.5 65.5q4.5 4 9 0" />
          ) : (
            <circle className="eye" cx="95" cy="66" r="4" />
          )}
        </g>
      )}
    </svg>
  )
}

/** "OKC by 5.6" */
function leanWords(c: CrazyGame['ours'], g: CrazyGame) {
  const l = leanOf(c, g)
  return l.by < 0.05 ? 'Even' : `${l.team} by ${l.by.toFixed(1)}`
}

function Nights({ data, onDay }: { data: CrazyData; onDay: (d: number) => void }) {
  const i = data.day == null ? -1 : data.days.indexOf(data.day)
  const prev = i > 0 ? data.days[i - 1] : null
  const next = i >= 0 && i < data.days.length - 1 ? data.days[i + 1] : null
  return (
    <nav className="cz-nights" aria-label="Nights">
      <button
        type="button"
        className="cz-ib"
        aria-label="Night before"
        disabled={prev == null}
        onClick={() => prev != null && onDay(prev)}
      >
        <CaretLeft size={20} aria-hidden="true" />
      </button>
      <span className="cz-night">
        {nightOf([...data.games, ...(data.slate ?? [])]) || dateWords(data.date) || `Night ${data.day ?? ''}`}
      </span>
      <button
        type="button"
        className="cz-ib"
        aria-label="Night after"
        disabled={next == null}
        onClick={() => next != null && onDay(next)}
      >
        <CaretRight size={20} aria-hidden="true" />
      </button>
    </nav>
  )
}

function Game({ g, rank, tag, look = '' }: { g: CrazyGame; rank?: number; tag?: string; look?: string }) {
  const quiet = rank == null
  const swing = swingOf(g)
  const total = totals(g)
  const ours = trackAt(g.ours.home_chance)
  const cz = trackAt(g.crazy.home_chance)
  const label =
    `${g.away} at ${g.home}. Our call ${g.home} ${pct(g.ours.home_chance)}, ` +
    `Crazy 1’s call ${g.home} ${pct(g.crazy.home_chance)}` +
    (g.book_home_chance != null ? `, the book ${g.home} ${pct(g.book_home_chance)}` : '')
  return (
    <li className={`cz-game${quiet ? ' is-quiet' : ''}${look}`}>
      <span className="cz-rank num" aria-hidden="true">
        {quiet ? '' : rank}
      </span>
      <div className="cz-match">
        <span className="cz-teams">
          <TeamLogo abbrev={g.away} size={28} />
          {g.away}
          <span className="cz-at">@</span>
          <TeamLogo abbrev={g.home} size={28} />
          {g.home}
        </span>
        <small>
          {g.final ? (
            <>
              Final{' '}
              <span className="num">
                {g.final[0]}–{g.final[1]}
              </span>
            </>
          ) : (
            <>
              Tip <span className="num">{clock(g.tip)}</span>
            </>
          )}
        </small>
      </div>
      <div className="cz-line">
        <div className="cz-track" role="img" aria-label={label}>
          <span className="cz-track-ends" aria-hidden="true">
            <span>{g.away}</span>
            <span>{g.home}</span>
          </span>
          <span className="cz-track-rail" aria-hidden="true">
            <span className="cz-track-mid" />
            <span
              className="cz-track-gap"
              style={{
                left: `${Math.min(ours, cz)}%`,
                width: `${Math.abs(cz - ours)}%`,
              }}
            />
            {g.book_home_chance != null && (
              <i className="cz-mk cz-mk-book" style={{ left: `${trackAt(g.book_home_chance)}%` }} />
            )}
            <i className="cz-mk cz-mk-ours" style={{ left: `${ours}%` }} />
            <i className="cz-mk cz-mk-cz" style={{ left: `${cz}%` }} />
          </span>
        </div>
        <div className="cz-calls">
          <span>
            <span className="lab">Our call</span>
            <b>{leanWords(g.ours, g)}</b>
          </span>
          <span className="is-cz">
            <span className="lab">Crazy 1’s call</span>
            <b>{leanWords(g.crazy, g)}</b>
          </span>
        </div>
      </div>
      <div className="cz-why">
        {tag && <span className="cz-tag">{tag}</span>}
        {quiet || !movesWinner(g) ? (
          <p className="cz-agree">{total ? 'I agree on the winner.' : 'I agree with you.'}</p>
        ) : (
          <>
            <p className="cz-swing">
              <span className="num">{signed(swing.per100)}</span> wins per 100 toward {swing.team}
              {flips(g) && <span className="cz-flip">Other winner</span>}
            </p>
          </>
        )}
        {total && (
          <p className="cz-total">
            Total <span className="num">{total.ours.toFixed(1)}</span> → <b className="num">{total.crazy.toFixed(1)}</b>
          </p>
        )}
        {g.beliefs.length > 0 && (
          <ul className="cz-chips">
            {g.beliefs.map((b, i) => {
              const Mark = BELIEF_ICON[b.belief] as Icon | undefined
              return (
                <li key={i} className="cz-chip">
                  {Mark && <Mark size={14} aria-hidden="true" />}
                  {beliefOf(b.belief)?.name ?? b.belief} {onTotal(b) ? 'total' : b.team}{' '}
                  <span className="num">{signed(b.points)}</span>
                </li>
              )
            })}
          </ul>
        )}
        {g.final && <Settled g={g} />}
      </div>
    </li>
  )
}

/** Hit or missed, for both calls, in words and a mark (never colour alone). */
function Settled({ g }: { g: CrazyGame }) {
  const one = (who: string, hit: boolean | null | undefined) =>
    hit == null ? null : (
      <span className={`cz-res ${hit ? 'hit' : 'miss'}`}>
        {hit ? <Check size={14} aria-hidden="true" /> : <X size={14} aria-hidden="true" />}
        {who} {hit ? 'hit' : 'missed'}
      </span>
    )
  return (
    <p className="cz-settled">
      {one('Crazy 1', g.crazy_hit)}
      {one('Our call', g.ours_hit)}
    </p>
  )
}


/** No calls on the sky, so no sky. Not yet: his moon rising toward the minute the first call lands, with
 *  tonight's games waiting under the horizon, one unlit star each. Not today: a new moon set under a
 *  night he has ruled off twice in ink, the way a ledger is closed. */
/** NOT TODAY: no games, so no sky to wait for. One moon turned to its dark side, and the way back to the
    last night he called. */
function NewMoon({ data, onDay }: { data: CrazyData; onDay: (d: number) => void }) {
  const i = data.day == null ? -1 : data.days.indexOf(data.day)
  const prev = i > 0 ? data.days[i - 1] : null
  return (
    <section className="cz-new-stage" aria-label="No games tonight">
      <svg className="cz-new-moon" viewBox="0 0 200 200" aria-hidden="true">
        <circle className="rim" cx="100" cy="100" r="78" />
        <circle className="shade" cx="88" cy="100" r="77" />
      </svg>
      {prev != null && (
        <button type="button" className="cz-new-back" onClick={() => onDay(prev)}>
          <ArrowLeft size={18} aria-hidden="true" />
          My last night
        </button>
      )}
    </section>
  )
}

/** NOT YET: no empty sky. His moon rises on a dotted path toward the minute his first call lands, and tonight's
    games wait under the horizon by tip. */
function Hush({ data }: { data: CrazyData }) {
  const slate = [...(data.slate ?? [])].sort((a, b) => a.tip.localeCompare(b.tip))
  const from = data.calls_from
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!from) return
    const t = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(t)
  }, [from])
  if (!from) return null
  // the moon climbs over the six hours before his first call; at the minute it lands he is up
  const left = new Date(from).getTime() - now
  const rise = Math.min(1, Math.max(0.08, 1 - left / (6 * 3600e3)))
  const groups: { tip: string; games: typeof slate }[] = []
  for (const g of slate) {
    const t = clock(g.tip)
    const last = groups[groups.length - 1]
    if (last && last.tip === t) last.games.push(g)
    else groups.push({ tip: t, games: [g] })
  }
  return (
    <section
      className="cz-hush is-soon"
      aria-label={`My calls land at ${clock(from)}`}
      style={{ ['--rise' as string]: rise }}
    >
      <div className="cz-hush-sky">
        <svg className="cz-hush-path" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M20 100C26 58 52 30 80 26" />
        </svg>
        <span className="cz-hush-at">
          <i aria-hidden="true" />
          <span className="num">{clock(from)}</span>
        </span>
        <svg className="cz-hush-moon" viewBox="0 0 120 120" aria-hidden="true">
          <circle className="full" cx="60" cy="60" r="52" />
          <path className="lid" d="M73 58q8 7 16 0" />
        </svg>
      </div>
      <ol className="cz-hush-slate" aria-label="Tonight’s games by tip">
        {groups.map((gr) => (
          <li key={gr.tip} aria-label={`${gr.tip}: ${gr.games.map((g) => `${g.away} at ${g.home}`).join(', ')}`}>
            <span className="gs" aria-hidden="true">
              {gr.games.map((g) => (
                <i key={g.game_id} title={`${g.away} @ ${g.home}`} />
              ))}
            </span>
            <span className="t num" aria-hidden="true">
              {gr.tip}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** Tonight as a sky: games on the horizon in tip order, each boom call a star above its game, as high as
 *  Crazy 1's chance; the hollow dot under it is Our chance, the stem the gap. Beliefs draw their
 *  constellation through the calls they pushed. */
function Sky({
  data,
  booms,
  filter,
  onFilter,
  ctx,
}: {
  data: CrazyData
  booms: Call[]
  filter: Filter
  onFilter: (f: Filter) => void
  ctx: Ctx
}) {
  const kept = shown(booms, filter)
  const all = stars(kept, data.games)
  const slate = data.slate ?? []
  const { order, at } = horizon([...data.games, ...slate], kept)
  const top = skyTop(kept)
  const floor = skyFloor(kept)
  const breaking = new Set(surprises(data.games).map((g) => g.game_id))
  const byId = new Map<number, Pick<CrazyGame, 'away' | 'home' | 'tip'>>(
    [...slate, ...data.games].map((g) => [g.game_id, g]),
  )
  const tips = new Map(kept.map((b) => [b.game_id, b]))
  const lined = ctx.lit ? all.filter((s) => ctx.lit!.calls.includes(s.id)).sort((a, b) => a.x - b.x) : []
  const chips = [...BOOM_BELIEFS.map((b) => b.key), ...BELIEFS.map((b) => b.key)]
    .map((key) => ({ key, n: touchCount(key, kept, data.games) }))
    .filter((c) => c.n > 0)
  const ticks = Array.from({ length: Math.round((top - floor) * 20) + 1 }, (_, i) =>
    Math.round((floor + i * 0.05) * 100),
  )
  const field = useRef<HTMLDivElement>(null)
  const tall = useHeight(field)
  // where his full card isn't beside the sky, a tapped star opens its card at the star; nothing below moves
  const [pop, setPop] = useState<string | null>(null)
  const popped = kept.find((b) => callId(b) === pop) ?? null
  useLayoutEffect(() => {
    if (field.current) unclash(field.current)
  })
  return (
    <section className="cz-sky-wrap" id="cz-sky" aria-label="Tonight’s sky of moonshots">
      <div className="cz-sky-head">
        <p className="cz-key" aria-hidden="true">
          <span>
            <i className="cz-mk cz-mk-star" /> My chance he goes off
          </span>
          <span>
            <i className="cz-mk cz-mk-ours" /> Our chance
          </span>
        </p>
        <div className="cz-seg" role="group" aria-label="Show">
          {(['all', 'pts', 'reb'] as Filter[]).map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => onFilter(f)}>
              {f === 'all' ? 'All' : f === 'pts' ? 'Points' : 'Rebounds'}
            </button>
          ))}
        </div>
      </div>
      <div className={`cz-sky${ctx.lit ? ' is-drawing' : ''}`}>
        <div className="cz-sky-axis" aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} style={{ bottom: `${((t / 100 - floor) / (top - floor)) * 100}%` }}>
              <span className="num">{t}%</span>
            </span>
          ))}
        </div>
        <div className="cz-field" ref={field}>
          {lined.length > 1 && (
            <svg className="cz-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <polyline
                key={ctx.light.belief ?? ''}
                pathLength={1}
                points={lined.map((s) => `${s.x * 100},${100 - s.y * 100}`).join(' ')}
              />
            </svg>
          )}
          {all.map((s) => {
            const b = s.call
            const look = callLook(s.id, b.game_id, ctx)
            const isPicked = ctx.current != null && callId(ctx.current) === s.id
            const size = 10 + Math.min(14, Math.max(0, gapOf(b)) * 3)
            const tie = tether(s, tall, b.boom != null ? MARK_REACH : size / 2 + 4)
            return (
              <div key={s.id} className={`cz-star-col${look}`} style={{ left: `${s.x * 100}%` }} data-call={s.id}>
                {tie && (
                  <span
                    className={`cz-tail${tie.up ? ' is-up' : ''}`}
                    style={{
                      bottom: tie.up ? `calc(${s.y * 100}% + ${tie.start}px)` : `${s.ours * 100}%`,
                      height: `${tie.length}px`,
                    }}
                    aria-hidden="true"
                  />
                )}
                <button
                  type="button"
                  className={`cz-star${s.first ? ' is-first' : ''}${isPicked ? ' is-picked' : ''}${b.boom === true ? ' is-boom' : ''}${b.boom === false ? ' is-dud' : ''}`}
                  style={{
                    bottom: `${s.y * 100}%`,
                    ['--r' as string]: `${size}px`,
                    ['--lift' as string]: `${tie?.lift ?? 0}px`,
                  }}
                  aria-label={`${b.name}, ${STAT_WORD[b.stat]} ${b.bar}+: my chance ${pct(b.crazy)}, Our chance ${pct(b.ours)}${b.moon ? `, moon ${b.moon.bar}+` : ''}${said(b)}`}
                  aria-pressed={isPicked}
                  onClick={() => {
                    if (!window.matchMedia?.(STACKED).matches) return ctx.pick(s.id, true)
                    ctx.pick(s.id)
                    setPop((p) => (p === s.id ? null : s.id))
                  }}
                  onPointerEnter={() => ctx.setLight((l) => ({ ...l, call: s.id }))}
                  onPointerLeave={() => ctx.setLight((l) => ({ ...l, call: null }))}
                  onFocus={() => ctx.setLight((l) => ({ ...l, call: s.id }))}
                  onBlur={() => ctx.setLight((l) => ({ ...l, call: null }))}
                >
                  <span className="cz-star-dot">
                    {b.boom != null && <Verdict hit={b.boom} size={22} seed={callId(b)} />}
                  </span>
                  <span className="cz-star-lb" data-chance={b.crazy} aria-hidden="true">
                    {shortName(b.name)}
                    <span className="num">
                      {pct(b.crazy)} {STAT_WORD[b.stat]}
                    </span>
                  </span>
                </button>
              </div>
            )
          })}
        </div>
        {popped && field.current && (
          <StarPop key={pop} call={popped} field={field.current} onClose={() => setPop(null)} />
        )}
        <ol className="cz-horizon" aria-label="Tonight’s games in tip order">
          {order.map((gid) => {
            const g = byId.get(gid)
            const b = tips.get(gid)
            const away = g?.away ?? (b ? (b.home ? b.opponent : b.team) : '')
            const home = g?.home ?? (b ? (b.home ? b.team : b.opponent) : '')
            const tip = g?.tip ?? b?.tip ?? ''
            const look = ctx.lit?.games.includes(gid) ? ' is-lit' : ''
            return (
              <li
                key={gid}
                className={`cz-hz${breaking.has(gid) ? ' is-break' : ''}${look}`}
                style={{ left: `${(at.get(gid) ?? 0.5) * 100}%` }}
                onPointerEnter={() => ctx.setLight((l) => ({ ...l, game: gid }))}
                onPointerLeave={() => ctx.setLight((l) => ({ ...l, game: null }))}
              >
                <span className="cz-hz-dot" aria-hidden="true" />
                <span className="cz-hz-t">
                  <span>{away}</span>
                  <span className="cz-hz-at"> @ </span>
                  <span>{home}</span>
                </span>
                <span className="cz-hz-tip num">{tip ? clock(tip) : ''}</span>
              </li>
            )
          })}
        </ol>
      </div>
      {chips.length > 0 && (
        <div className="cz-constellations">
          <span className="cz-con-h">Draw a belief</span>
          {chips.map(({ key, n }) => {
            const Mark = BELIEF_ICON[key]
            const on = ctx.light.belief === key
            return (
              <button
                key={key}
                type="button"
                className={`cz-chip cz-con${on ? ' is-on' : ''}`}
                aria-pressed={on && ctx.light.pinned}
                onPointerEnter={() => ctx.hoverBelief(key)}
                onPointerLeave={() => ctx.hoverBelief(null)}
                onFocus={() => ctx.hoverBelief(key)}
                onBlur={() => ctx.hoverBelief(null)}
                onClick={() => ctx.pinBelief(key)}
              >
                {Mark && <Mark size={14} aria-hidden="true" />}
                {nameOf(key)} <span className="num">{n}</span>
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}

function touchCount(key: string, booms: Call[], games: CrazyGame[]): number {
  const t = touches(key, booms, games)
  return t.calls.length + t.games.length
}

/** Where Crazy 1 only echoes Our call: one bar, one number, both names on it. */
function Echo({ ours, crazy }: { ours: number; crazy: number }) {
  const scale = Math.max(0.3, Math.ceil(Math.max(ours, crazy) * 10) / 10)
  return (
    <div className="cz-echo">
      <span className="lab">
        Our call <i aria-hidden="true">=</i> <span className="is-cz">Crazy 1</span>
      </span>
      <span className="bar" aria-hidden="true">
        <span className="fill" style={{ width: `${(crazy / scale) * 100}%` }} />
      </span>
      <span className="v num">{pct(Math.max(ours, crazy))}</span>
    </div>
  )
}

/** Two fills on one bar: Our chance and Crazy 1's, out of the same ceiling. */
function Fills({ ours, crazy, grow = false }: { ours: number; crazy: number; grow?: boolean }) {
  const scale = Math.max(0.3, Math.ceil(Math.max(ours, crazy) * 10) / 10)
  return (
    <div className={`cz-fills${grow ? ' is-grow' : ''}`}>
      <span className="lab">Our call</span>
      <span className="bar" aria-hidden="true">
        <span className="fill ours" style={{ width: `${(ours / scale) * 100}%` }} />
      </span>
      <span className="v num">{pct(ours)}</span>
      <span className="lab is-cz">Crazy 1</span>
      <span className="bar" aria-hidden="true">
        <span className="fill cz" style={{ width: `${(crazy / scale) * 100}%` }} />
      </span>
      <span className="v num is-cz">{pct(crazy)}</span>
    </div>
  )
}

/** How far a settled mark's ink reaches from its centre in the sky (the 22px verdict: ring, halo top, x foot). */
const MARK_REACH = 9
/** The clear space between his mark's ink and its tail, and the shortest tail drawn: longer than its foot, so a short
    tail never reads as a letter (a "T") instead of a line; closer than that, the two chances count as the same. */
const CLEAR = 3
const TAIL_MIN = 12

/** His mark's tail: the same pen drops (or rises) from the mark to Our chance's height and ends in a small foot, so
    one mark carries both chances. The tail starts CLEAR px off the mark's ink, so the two never touch. When the two
    chances sit closer than a short tail (about a point), there is no tail: no tail means Our chance said the same.
    `lift` raises the name over a tail that rises above the mark. */
function tether(s: Pick<Star, 'y' | 'ours'>, tall: number, reach: number) {
  const apart = (s.ours - s.y) * tall
  const length = Math.abs(apart) - reach - CLEAR
  if (!tall || length < TAIL_MIN) return null
  const up = apart > 0
  return { up, length, start: reach + CLEAR, lift: up ? Math.max(0, apart + CLEAR - 16) : 0 }
}

/** Keeps the shown names in the sky from overlapping. Names go in order of weight (the picked call, then the one
    pointed at, then the likelier chance) and each later name that hits an earlier one first slides sideways, but
    only so far that it still sits over its own mark. If that isn't enough it steps up over the other name. */
function unclash(field: HTMLElement) {
  const PAD = 4
  const names = [...field.querySelectorAll<HTMLElement>('.cz-star-lb')]
  names.forEach((n) => {
    n.style.removeProperty('--nx')
    n.style.removeProperty('--stack')
  })
  const shown = names
    .filter((n) => n.getClientRects().length > 0)
    .map((n) => ({
      n,
      r: n.getBoundingClientRect(),
      weight: n.closest('.cz-star.is-picked') ? 2 : n.closest('.cz-star-col.is-lit') ? 1 : 0,
      chance: Number(n.dataset.chance ?? 0),
    }))
    .sort((a, b) => b.weight - a.weight || b.chance - a.chance)
  const placed: DOMRect[] = []
  for (const it of shown) {
    const { r } = it
    let dx = 0
    let dy = 0
    const reach = r.width / 2 - 8
    for (let tries = 0; tries < 6; tries++) {
      const hit = placed.find(
        (p) =>
          r.left + dx < p.right + PAD && r.right + dx > p.left - PAD && r.top + dy < p.bottom && r.bottom + dy > p.top,
      )
      if (!hit) break
      const right = r.left + r.width / 2 >= hit.left + hit.width / 2
      const slide = right ? hit.right + PAD - (r.left + dx) : -(r.right + dx - (hit.left - PAD))
      if (Math.abs(dx + slide) <= reach) dx += slide
      else {
        dx = 0
        dy = hit.top - 2 - r.bottom
      }
    }
    if (dx) it.n.style.setProperty('--nx', `${dx}px`)
    if (dy) it.n.style.setProperty('--stack', `${-dy}px`)
    placed.push(new DOMRect(r.left + dx, r.top + dy, r.width, r.height))
  }
}

function useHeight(ref: RefObject<HTMLElement | null>): number {
  const [h, setH] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setH(el.clientHeight)
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setH(el.clientHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return h
}

/** His verdict, drawn in one hand. Told you: he rings the ball, like a ticket that came in. He behaved: a soft red
    x with his halo floating over it, the player who did nothing crazy. One encloses, one hovers. The two are
    drawn to the same footprint and ink, so neither looks bigger: open strokes read lighter than a filled ball,
    so the halo and x are larger and a touch heavier than the ring to match it. A clear gap keeps the halo off the
    x at every size, so the two never read as one crossed shape. */
/** His pen never draws the same ring twice: a few loop shapes, each turned its own way, picked from the call so a
    call keeps its ring. */
const RINGS = [
  'M14.6 3.9C11.7 2.4 5.6 3 3.7 7.6 2 11.9 5.1 16.4 10.2 16.4 15 16.4 17.6 12.7 16.6 8.7 16.1 6.6 14.3 5 12 4.5',
  'M5.2 4.6C8.6 2.6 14.9 3.1 16.6 7.4 18.3 11.8 15.2 16.6 10 16.5 5.1 16.4 2.6 12.6 3.5 8.6 4 6.6 5.9 5.1 8.3 4.7',
  'M15.8 5.6C13.3 2.9 6.7 2.9 4.2 6.8 2.1 10.4 4.3 16 10.1 16.2 15.4 16.4 17.9 12.9 17.2 9 16.8 7.2 15.6 5.8 13.6 5',
  'M13.8 3.6C10.4 2.2 4.7 3.6 3.6 8.2 2.6 12.6 6.1 16.7 10.8 16.3 15.5 15.9 17.6 11.8 16.4 7.6 15.6 5.1 12.4 3.9 9.4 4.4',
]

function ringOf(seed: string): { d: string; turn: number } {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  h >>>= 0
  return { d: RINGS[h % RINGS.length], turn: (h >>> 8) % 360 }
}

function Verdict({ hit, size = 16, seed = '' }: { hit: boolean; size?: number; seed?: string }) {
  const ring = ringOf(seed)
  return (
    <svg
      className={`cz-vd ${hit ? 'is-told' : 'is-angel'}`}
      viewBox="0 0 20 20"
      width={size}
      height={size}
      aria-hidden="true"
    >
      {hit ? (
        <>
          <circle className="a" cx="10" cy="10.4" r="3.1" />
          <path className="r" d={ring.d} transform={`rotate(${ring.turn} 10 10.2)`} pathLength={1} />
        </>
      ) : (
        <>
          <ellipse className="h" cx="10" cy="5.1" rx="6.4" ry="2" transform="rotate(-7 10 5.1)" pathLength={1} />
          <path className="x" d="M7.6 11.6 12.4 16.4M12.4 11.6 7.6 16.4" />
        </>
      )}
    </svg>
  )
}

/** ", told you" for a label read aloud: how a settled call ended, nothing while it is open. */
function said(b: Pick<Call, 'boom' | 'moon'>): string {
  const end = ending(b)
  return end ? `, ${ENDING_WORD[end].toLowerCase()}` : ''
}

/** The far bar of a two-bar call: his arc onto the moon, the number, and both chances of it. */
function MoonLine({ moon }: { moon: MoonBar }) {
  return (
    <p className="cz-moonline">
      <span className="cz-moonline-at">
        <ArcMark w={24} />
        Moon <b className="num">{moon.bar}+</b>
      </span>
      <span className="cz-moonline-ch">
        Our call <b className="num">{pct(moon.ours)}</b>
        <span className="is-cz">
          Crazy 1 <b className="num">{pct(moon.crazy)}</b>
        </span>
      </span>
    </p>
  )
}

/** Small (rows): the verdict and what he got. Big (the card): the word, the number, and the night drawn
    as a run from zero to what the player got, past his bar or short of it, with the moon bar further out. */
function Result({ b, big }: { b: Call; big?: boolean }) {
  const end = ending(b)
  if (end == null) return null
  const hit = end !== 'miss'
  const got = b.got ?? 0
  const far = b.moon?.bar ?? b.bar
  const top = Math.max(far, got) * 1.1 || 1
  return (
    <span className={`cz-res ${hit ? 'hit' : 'miss'}${end === 'moon' ? ' moon' : ''}${big ? ' is-big' : ''}`}>
      <Verdict hit={hit} size={big ? 20 : 14} seed={callId(b)} />
      <span className="cz-res-w">{ENDING_WORD[end]}</span>
      <span className="cz-res-dot"> · </span>
      <span className="cz-res-n">
        <span className="num">{b.got}</span> {STAT_WORD[b.stat]}
      </span>
      {big && (
        <span
          className="cz-res-run"
          aria-hidden="true"
          style={{
            ['--got' as string]: got / top,
            ['--bar' as string]: b.bar / top,
            ['--moon' as string]: far / top,
          }}
        >
          <i className="run" />
          <i className="bar">
            <b className="num">{b.bar}+</b>
          </i>
          {b.moon && (
            <i className="bar is-moon">
              <b className="num">{b.moon.bar}+</b>
              <ArcMark w={16} />
            </i>
          )}
          <i className="end">
            <Verdict hit={hit} size={16} seed={callId(b)} />
          </i>
        </span>
      )}
    </span>
  )
}

/** The picked call, opened: his ceiling with both chances, and why Crazy 1 believes it. */
function BoomCard({ call, booms, onPick }: { call: Call; booms: Call[]; onPick: (id: string) => void }) {
  const mine = booms.filter((b) => b.player === call.player && b.game_id === call.game_id)
  const gap = gapOf(call)
  const who = { id: call.player, name: call.name }
  return (
    <aside className="cz-card cz-boom-card" id="cz-card" aria-label={`Moonshot: ${call.name}`} aria-live="polite">
      <span className="cz-eyebrow cz-moonshot">
        Moonshot
        <svg className="cz-arc" width="30" height="16" viewBox="0 0 30 16" aria-hidden="true">
          <path d="M2 14.5C7 3.5 17 0.5 24.5 6.2" pathLength={1} />
          <circle cx="26" cy="7.6" r="3" />
        </svg>
      </span>
      <div className="cz-bc-who">
        {/* His name opens his card (underlines on hover); the face beside it opens it too. */}
        <PlayerLink player={who} decorative>
          <PlayerHead player={who} size={48} team={call.team} />
        </PlayerLink>
        <div>
          <h3>
            <PlayerLink player={who} />
          </h3>
          <p>
            {call.team} {call.home ? 'vs' : '@'} {call.opponent} · Tip <span className="num">{clock(call.tip)}</span>
          </p>
        </div>
      </div>
      {mine.length > 1 && (
        <div className="cz-seg" role="group" aria-label="Stat">
          {mine.map((b) => (
            <button key={b.stat} type="button" aria-pressed={b.stat === call.stat} onClick={() => onPick(callId(b))}>
              {STAT_WORD[b.stat]}
            </button>
          ))}
        </div>
      )}
      <p className="cz-bc-line">
        <span>
          {STAT_WORD[call.stat]} line <b className="num">{call.line.toFixed(1)}</b>
        </span>
        <span>
          Goes off <b className="num">{call.bar}+</b>
        </span>
      </p>
      <Fills key={callId(call)} ours={call.ours} crazy={call.crazy} grow />
      <p className="cz-bc-gap">
        I see <b className="num">{signed(gap)}</b> points of chance more than Our call.
      </p>
      {call.moon && <MoonLine moon={call.moon} />}
      <div className="cz-bc-why">
        <span className="cz-eyebrow">Why I think so</span>
        {call.beliefs.length === 0 ? (
          <p>Nothing extra: he’s here because Our chance already likes him, and I add nothing to it.</p>
        ) : (
          <ul>
            {call.beliefs.map((x) => {
              const Mark = BELIEF_ICON[x.belief]
              return (
                <li key={x.belief}>
                  {Mark && <Mark size={16} aria-hidden="true" />}
                  <span>
                    <b>{nameOf(x.belief)}.</b> {whyWords(x, call)}
                  </span>
                  <span className="num cz-push">{signed(x.push * 100)}</span>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      <p className="cz-bc-after">
        {call.boom == null ? (
          <>
            After the final:{' '}
            <span className="cz-res hit">
              <Verdict hit />
              Told you
            </span>{' '}
            or{' '}
            <span className="cz-res miss">
              <Verdict hit={false} />
              He behaved
            </span>
          </>
        ) : (
          <Result key={callId(call)} b={call} big />
        )}
      </p>
    </aside>
  )
}

/** How far Crazy 1 leans past Our call, in the whole points the row shows (13% over 10% is +3). At 0 his number
    reads the same as ours: the call stays, but it speaks quietly. */
const pastOurs = (b: Pick<Call, 'ours' | 'crazy'>): number => Math.round(b.crazy * 100) - Math.round(b.ours * 100)

const stillMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The Moonshot mark: his pen arc landing on a small moon. */
function ArcMark({ w = 30 }: { w?: number }) {
  return (
    <svg className="cz-arc" width={w} height={(w * 16) / 30} viewBox="0 0 30 16" aria-hidden="true">
      <path d="M2 14.5C7 3.5 17 0.5 24.5 6.2" pathLength={1} />
      <circle cx="26" cy="7.6" r="3" />
    </svg>
  )
}

interface Flight {
  rects: Map<string, DOMRect>
  ghosts: Map<string, { node: HTMLElement; op: number; font: number }>
  ride: { rect: DOMRect; node: HTMLElement } | null
  h: number
}

/** A clone flies on document.body, outside the rules that size and colour it in place: carry its type along. */
const TYPE = ['fontFamily', 'fontSize', 'fontWeight', 'fontVariationSettings', 'fontVariantNumeric', 'letterSpacing', 'lineHeight', 'color'] as const
const withType = (node: HTMLElement, from: HTMLElement): HTMLElement => {
  const cs = getComputedStyle(from)
  TYPE.forEach((k) => {
    node.style[k] = cs[k]
  })
  node.style.whiteSpace = 'nowrap'
  return node
}
const fontOf = (n: HTMLElement): number => parseFloat(getComputedStyle(n).fontSize) || 0
/** The mark's pen is thinner on the big strip than in the pill: the clone keeps the line it was drawn with. */
const penOf = (n: Element): string => {
  const p = n.querySelector('path')
  return p ? getComputedStyle(p).strokeWidth : ''
}
const inkOf = (node: HTMLElement, from: HTMLElement) => {
  const p = node.querySelector<SVGPathElement>('path')
  if (p) p.style.strokeWidth = penOf(from)
}

/** Pin a ghost where its box is, above the page, so it can fly with transforms alone. */
const pin = (node: HTMLElement, r: DOMRect) => {
  Object.assign(node.style, {
    position: 'fixed',
    left: `${r.left}px`,
    top: `${r.top}px`,
    width: `${r.width}px`,
    height: `${r.height}px`,
    margin: '0',
    zIndex: '60',
    pointerEvents: 'none',
    transformOrigin: '0 0',
    visibility: 'visible',
  })
  node.classList.add('cz-ghost')
  document.body.appendChild(node)
}

const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'
const SHUT = 'inset(0 calc(100% - 72px) 0 0 round 18px)'
const WHOLE = 'inset(0 0 0 0 round 18px)'

/** Night strip: shut, the section is a tally (the mark, the count, and the faces: the ones he leans on hardest
    first, the echoes of Our call faded). Opened, each face flies to its row; the header folds them back in. */
function Moonshots({ calls, ctx }: { calls: Call[]; ctx: Ctx }) {
  const [open, setOpen] = useState(false)
  const [folding, setFolding] = useState(false)
  const sec = useRef<HTMLElement>(null)
  const flight = useRef<Flight | null>(null)
  const order = [...calls].sort((a, b) => gapOf(b) - gapOf(a) || b.crazy - a.crazy)
  const leans = order.filter((b) => pastOurs(b) > 0)
  const echoes = order.filter((b) => pastOurs(b) <= 0)

  const toggle = (next: boolean) => {
    const el = sec.current
    if (next === open || !el) return
    const rects = new Map<string, DOMRect>()
    const ghosts = new Map<string, { node: HTMLElement; op: number; font: number }>()
    el.querySelectorAll<HTMLElement>('[data-fly]').forEach((n) => {
      const k = n.dataset.fly!
      rects.set(k, n.getBoundingClientRect())
      const node = n.cloneNode(true) as HTMLElement
      if (k === 'mark') inkOf(node, n)
      ghosts.set(k, { node: k === 'count' ? withType(node, n) : node, op: +getComputedStyle(n).opacity, font: fontOf(n) })
    })
    // the word under the count has no seat in the header pill: it rides on the count and fades into it
    const w = el.querySelector<HTMLElement>('[data-ride]')
    const ride = w ? { rect: w.getBoundingClientRect(), node: withType(w.cloneNode(true) as HTMLElement, w) } : null
    flight.current = { rects, ghosts, ride, h: el.getBoundingClientRect().height }
    if (!next) setFolding(true)
    setOpen(next)
  }

  useLayoutEffect(() => {
    const f = flight.current
    const el = sec.current
    flight.current = null
    if (!f || !el) return
    // the strip that was pressed is gone: keep focus on the header that folds it back
    if (open) el.querySelector<HTMLElement>('.cz-ms-h')?.focus({ preventScroll: true })
    const done = () => setFolding(false)
    const to = el.querySelector<HTMLElement>(open ? '.cz-ms-open' : '.cz-strip')
    if (stillMotion() || typeof el.animate !== 'function') {
      to?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 160 })
      done()
      return
    }
    const h = el.getBoundingClientRect().height
    el.style.overflow = 'clip'
    el.animate([{ height: `${f.h}px` }, { height: `${h}px` }], { duration: open ? 600 : 520, easing: EASE }).onfinish =
      () => {
        el.style.overflow = ''
        done()
      }
    if (open) {
      // each row unrolls out of its face, top first
      const rows = [...el.querySelectorAll<HTMLElement>('.cz-ms-open .cz-row')]
      rows.forEach((r, i) =>
        r.animate([{ clipPath: SHUT, opacity: 0.3 }, { clipPath: WHOLE, opacity: 1 }], {
          duration: 480,
          delay: 160 + i * 34,
          easing: EASE,
          fill: 'backwards',
        }),
      )
    } else {
      // the old list rolls back into its faces while the strip unrolls under it
      const rows = [...el.querySelectorAll<HTMLElement>('.cz-ms-old .cz-row')]
      rows.forEach((r, i) =>
        r.animate([{ clipPath: WHOLE, opacity: 1 }, { clipPath: SHUT, opacity: 0 }], {
          duration: 300,
          delay: (rows.length - i) * 12,
          easing: EASE,
          fill: 'forwards',
        }),
      )
      to?.animate([{ clipPath: 'inset(0 100% 0 0 round 18px)' }, { clipPath: WHOLE }], {
        duration: 480,
        delay: 60,
        easing: EASE,
        fill: 'backwards',
      })
    }
    const targets = [...(el.querySelectorAll<HTMLElement>(open ? '.cz-ms-h [data-fly], .cz-ms-open [data-fly]' : '.cz-strip [data-fly]'))]
    targets.forEach((t, i) => {
      const k = t.dataset.fly!
      const from = f.rects.get(k)
      const g = f.ghosts.get(k)
      if (!from || !g || from.width === 0) return
      const end = t.getBoundingClientRect()
      const op = +getComputedStyle(t).opacity
      const node = g.node
      pin(node, from)
      t.style.visibility = 'hidden'
      // faces and the mark scale by their box; the count scales by its type, so 10 grows as one number and
      // lands on the same middle line it leaves from
      const text = k === 'count' && g.font > 0
      const s = text ? fontOf(t) / g.font : end.height / from.height
      const dx = end.left - from.left
      const dy = text ? end.top + end.height / 2 - (from.top + (from.height * s) / 2) : end.top - from.top
      // a small hop mid-flight: the faces jump to their rows, they don't slide
      const hop = Math.min(26, Math.abs(dy) * 0.1 + 6) * (open ? -1 : 1)
      const path = [
        { x: 0, y: 0, s: 1 },
        { x: dx * 0.5, y: dy * 0.5 + hop, s: 1 + (s - 1) * 0.5 },
        { x: dx, y: dy, s },
      ]
      const timing = {
        duration: 540 + Math.min(240, Math.abs(dy) * 0.12),
        delay: i * 26,
        easing: EASE,
        fill: 'both' as const,
      }
      const a = node.animate(
        [
          { transform: 'translate(0, 0) scale(1)', opacity: g.op },
          {
            transform: `translate(${path[1].x}px, ${path[1].y}px) scale(${path[1].s})`,
            opacity: Math.max(g.op, op),
            offset: 0.5,
          },
          { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: op },
        ],
        timing,
      )
      a.onfinish = () => {
        t.style.visibility = ''
        node.remove()
      }
      // the pen line eases to the width it is drawn with where it lands, so nothing thickens after the landing
      const pen = k === 'mark' ? node.querySelector<SVGPathElement>('path') : null
      if (pen) pen.animate([{ strokeWidth: pen.style.strokeWidth }, { strokeWidth: penOf(t) }], timing)
      if (k === 'count') ride(from, path, timing)
    })

    /** The word stays fixed to the count as it flies, scaled with it: shrinking into the pill it fades out,
        coming back out of the pill it fades in, and it never sits still while the number moves. */
    function ride(from: DOMRect, path: { x: number; y: number; s: number }[], timing: KeyframeAnimationOptions) {
      const word = open ? null : el!.querySelector<HTMLElement>('.cz-strip [data-ride]')
      const r = open ? f!.ride?.rect : word?.getBoundingClientRect()
      const node = open ? f!.ride?.node : word && withType(word.cloneNode(true) as HTMLElement, word)
      if (!r || !node || r.width === 0) return
      // the frame the word's box belongs to: where it leaves from when opening, where it lands when folding
      const ref = path[open ? 0 : path.length - 1]
      const cx = from.left + ref.x
      const cy = from.top + ref.y
      pin(node, r)
      if (word) word.style.visibility = 'hidden'
      const at = (p: { x: number; y: number; s: number }) => {
        const k = p.s / ref.s
        const x = from.left + p.x + (r.left - cx) * k - r.left
        const y = from.top + p.y + (r.top - cy) * k - r.top
        return `translate(${x}px, ${y}px) scale(${k})`
      }
      const fade = open ? [1, 0.25, 0] : [0, 0.25, 1]
      node.animate(
        path.map((p, j) => ({ transform: at(p), opacity: fade[j], offset: j / (path.length - 1) })),
        timing,
      ).onfinish = () => {
        if (word) word.style.visibility = ''
        node.remove()
      }
    }
  }, [open])

  const face = (b: Call) => (
    <span key={callId(b)} className="cz-fly" data-fly={callId(b)}>
      <PlayerHead player={{ id: b.player, name: b.name }} size={40} team={b.team} />
    </span>
  )

  return (
    <section ref={sec} className={`cz-sec cz-ms${open ? ' is-open' : ''}`} aria-labelledby="cz-calls">
      <div className="cz-sec-h">
        <h2 id="cz-calls">
          <button
            type="button"
            className="cz-ms-h"
            aria-expanded={open}
            aria-controls="cz-ms-body"
            onClick={() => toggle(!open)}
          >
            <span>Moonshots I’m taking</span>
            {open && (
              <span className="cz-ms-pill" aria-label={`${calls.length} moonshots`}>
                <span data-fly="mark" className="cz-fly-mark">
                  <ArcMark />
                </span>
                <b className="num" data-fly="count">
                  {calls.length}
                </b>
              </span>
            )}
          </button>
        </h2>
      </div>
      <div className="cz-ms-body" id="cz-ms-body">
        {!open && (
          <button
            type="button"
            className="cz-strip"
            aria-expanded={false}
            aria-controls="cz-ms-body"
            aria-label={`${calls.length} moonshots; on ${leans.length} I lean past Our call`}
            onClick={() => toggle(true)}
          >
            <span className="cz-strip-mark">
              <span data-fly="mark" className="cz-fly-mark">
                <ArcMark w={54} />
              </span>
              <b className="num" data-fly="count">
                {calls.length}
              </b>
              <span className="cz-strip-w" data-ride="count">
                Moonshots
              </span>
            </span>
            <span className="cz-strip-faces" aria-hidden="true">
              {leans.length > 0 && <span className="cz-strip-lean">{leans.map(face)}</span>}
              {echoes.length > 0 && <span className="cz-strip-echo">{echoes.map(face)}</span>}
            </span>
          </button>
        )}
        {(open || folding) && (
          <div className={open ? 'cz-ms-open' : 'cz-ms-old'} aria-hidden={!open || undefined}>
            {leans.length > 0 && (
              <ol className="cz-rows">
                {leans.map((b) => (
                  <BoomRow key={callId(b)} b={b} ctx={ctx} />
                ))}
              </ol>
            )}
            {echoes.length > 0 && (
              <ol className="cz-rows is-echo">
                {echoes.map((b) => (
                  <BoomRow key={callId(b)} b={b} ctx={ctx} quiet />
                ))}
              </ol>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

/** One call as a plain row that pulls open to its reasons; it lights its star while pointed at. */
function BoomRow({ b, ctx, quiet = false }: { b: Call; ctx: Ctx; quiet?: boolean }) {
  const [open, setOpen] = useState(false)
  const id = callId(b)
  const look = callLook(id, b.game_id, ctx)
  const who = { id: b.player, name: b.name }
  return (
    <li
      className={`cz-row${open ? ' is-open' : ''}${quiet ? ' is-quiet' : ''}${look}`}
      onPointerEnter={() => ctx.setLight((l) => ({ ...l, call: id }))}
      onPointerLeave={() => ctx.setLight((l) => ({ ...l, call: null }))}
    >
      {/* The toggle's hit area stretches over the whole row; his face and name sit above it and open his card. */}
      <div className="cz-row-main">
        <PlayerLink player={who} decorative>
          <span className="cz-fly" data-fly={id}>
            <PlayerHead player={who} size={quiet ? 32 : 40} team={b.team} />
          </span>
        </PlayerLink>
        <span className="cz-row-who">
          <b>
            <PlayerLink player={who} />
          </b>
          <small>
            {b.team} {b.home ? 'vs' : '@'} {b.opponent} · <span className="num">{clock(b.tip)}</span>
          </small>
        </span>
        <span className="cz-row-line">
          <small>
            {STAT_WORD[b.stat]} line <span className="num">{b.line.toFixed(1)}</span>
          </small>
          <b className="num">Goes off {b.bar}+</b>
          {b.moon && (
            <small className="cz-row-moon">
              <ArcMark w={16} />
              Moon <span className="num">{b.moon.bar}+</span>
            </small>
          )}
        </span>
        {quiet ? <Echo crazy={b.crazy} ours={b.ours} /> : <Fills ours={b.ours} crazy={b.crazy} />}
        <span className="cz-gap num">
          {!quiet && (
            <>
              +{pastOurs(b)}
              <ArcMark w={18} />
              <span className="sr-only"> points over Our call</span>
            </>
          )}
        </span>
        <span className="cz-row-chips">
          {b.beliefs.map((x) => (
            <span key={x.belief} className="cz-chip">
              {nameOf(x.belief)}
            </span>
          ))}
          <Result b={b} />
        </span>
        <button
          type="button"
          className="cz-row-tog"
          aria-expanded={open}
          aria-label={`${b.name} · ${STAT_WORD[b.stat]} line ${b.line.toFixed(1)}, goes off ${b.bar}+${b.moon ? `, moon ${b.moon.bar}+` : ''}`}
          onClick={() => {
            setOpen(!open)
            ctx.pick(id)
          }}
        >
          <CaretDown className="cz-caret" size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="cz-drawer">
        <div>
          {b.beliefs.length === 0 ? (
            <p>Our chance already likes him; none of my beliefs adds to it.</p>
          ) : (
            <ul>
              {b.beliefs.map((x) => (
                <li key={x.belief}>
                  <b>{nameOf(x.belief)}:</b> {whyWords(x, b)} <span className="num">{signed(x.push * 100)}</span> pts of
                  chance
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </li>
  )
}

/** Games a belief moved: an upset, a lean or a low total, with Our call and Crazy 1's on one line. */
function Breaks({ games, ctx }: { games: CrazyGame[]; ctx: Ctx }) {
  const moved = [...surprises(games)].sort((a, b) => Math.abs(b.swing) - Math.abs(a.swing))
  const quiet = calm(games)
  if (!games.length) return null
  return (
    <section className="cz-sec" aria-labelledby="cz-breaks">
      <div className="cz-sec-h">
        <h2 id="cz-breaks">Games that could break</h2>
        <p>Where a belief moves the winner or the total. Each line runs from the away team’s win to the home team’s.</p>
      </div>
      {moved.length === 0 ? (
        <div className="cz-card cz-empty">
          <p>No game breaks from Our call this night. My beliefs only move a game when their story fits.</p>
        </div>
      ) : (
        <ol className="cz-games">
          {moved.map((g, i) => (
            <Game
              g={g}
              rank={i + 1}
              key={g.game_id}
              tag={surpriseTag(g)}
              look={ctx.lit ? (ctx.lit.games.includes(g.game_id) ? ' is-lit' : ' is-dim') : ''}
            />
          ))}
        </ol>
      )}
      {quiet.length > 0 && (
        <p className="cz-calm">
          <span>Same as Our call:</span>
          {quiet.map((g) => (
            <span key={g.game_id} className="cz-chip">
              {g.away} @ {g.home}
              {g.final && <Settled g={g} />}
            </span>
          ))}
        </p>
      )}
    </section>
  )
}

/** Each belief as a card with two sides: the creed and who it touches tonight, and its seasons. */
function Beliefs({ booms, games, ctx }: { booms: Call[]; games: CrazyGame[]; ctx: Ctx }) {
  const [myths, setMyths] = useState<MythKind | null>(null)
  const watching = watchNight(booms)
  return (
    <>
      <div className="cz-bel-row">
        <h3 className="cz-bel-group">For players: who goes way over</h3>
        <MythButton kind="player" onOpen={setMyths} />
      </div>
      <ul className="cz-beliefs is-players">
        {BOOM_BELIEFS.map((b) => (
          <BeliefCard
            key={b.key}
            k={b.key}
            name={b.name}
            creed={b.creed}
            held={b.held}
            n={touchCount(b.key, booms, games)}
            unit="call"
            idle={watching && b.key !== WATCH ? 'The watch calls now' : undefined}
            ctx={ctx}
            front={<SeasonBars b={b} stat={mainStat(b)} />}
            back={
              <div className="cz-back-seasons">
                <p className="cz-back-h">{b.measure ?? 'Go-off nights over expected, among its top fifth'}</p>
                <SeasonTable b={b} />
              </div>
            }
          />
        ))}
      </ul>
      <div className="cz-bel-row">
        <h3 className="cz-bel-group">For games: who wins, and by how much</h3>
        <MythButton kind="game" onOpen={setMyths} />
      </div>
      <ul className="cz-beliefs">
        {BELIEFS.map((b) => (
          <BeliefCard
            key={b.key}
            k={b.key}
            name={b.name}
            creed={b.creed}
            held={b.held}
            n={touchCount(b.key, booms, games)}
            unit="game"
            ctx={ctx}
            front={
              b.pips ? (
                <span className="cz-pips" aria-hidden="true">
                  {Array.from({ length: b.pips[1] }, (_, i) => (
                    <i key={i} className={i < b.pips![0] ? '' : 'x'} />
                  ))}
                </span>
              ) : null
            }
            back={
              <div className="cz-back-seasons">
                <p className="cz-back-h">Its weight</p>
                <p>{b.weight}</p>
                <p className="cz-back-h">How it held</p>
                <p>{b.held}</p>
              </div>
            }
          />
        ))}
      </ul>
      {myths && <MythSheet kind={myths} onClose={() => setMyths(null)} />}
    </>
  )
}

const MYTHS_OF: Record<MythKind, { title: string; list: Myth[] }> = {
  player: { title: 'Player myths I refuse', list: PLAYER_MYTHS },
  game: { title: 'Game myths I refuse', list: GAME_MYTHS },
}

/** The way into a set of refused myths: a small button by its beliefs. */
function MythButton({ kind, onOpen }: { kind: MythKind; onOpen: (k: MythKind) => void }) {
  const { title, list } = MYTHS_OF[kind]
  return (
    <button type="button" className="cz-myth-btn" aria-haspopup="dialog" onClick={() => onOpen(kind)}>
      <Prohibit size={16} aria-hidden="true" />
      {title}
      <span className="num">{list.length}</span>
    </button>
  )
}

/** The refused myths in a pop-up: centred on desktop, a bottom sheet you can swipe away on phones. */
function MythSheet({ kind, onClose }: { kind: MythKind; onClose: () => void }) {
  const { title, list } = MYTHS_OF[kind]
  const sheet = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    sheet.current?.querySelector<HTMLElement>('.cz-sheet-x')?.focus()
    document.body.classList.add('cz-sheet-open')
    return () => {
      document.body.classList.remove('cz-sheet-open')
      opener?.focus?.()
    }
  }, [])
  useEscapeLayer(true, onClose)
  useSwipeToClose(sheet, onClose, { media: '(max-width: 719px)' })
  return createPortal(
    <div className="cz-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cz-sheet" role="dialog" aria-modal="true" aria-labelledby="cz-sheet-t" ref={sheet}>
        <div className="cz-sheet-handle" aria-hidden="true" />
        <div className="cz-sheet-head">
          <span className="ci">
            <Prohibit size={20} aria-hidden="true" />
          </span>
          <div>
            <h2 id="cz-sheet-t">{title}</h2>
            <p>Fan favourites I tested on past seasons and threw out.</p>
          </div>
          <button type="button" className="cz-sheet-x" aria-label="Close" onClick={onClose}>
            <X size={18} weight="bold" aria-hidden="true" />
          </button>
        </div>
        <ul className="cz-myth-list">
          {list.map((m) => (
            <li key={m.name}>
              <s>{m.name}</s>
              <p className="says">“{m.says}”</p>
              <p className="data">{m.data}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  )
}

function BeliefCard({
  k,
  name,
  creed,
  held,
  n,
  unit,
  idle,
  ctx,
  front,
  back,
}: {
  k: string
  name: string
  creed: string
  held: string
  n: number
  unit: 'call' | 'game'
  /** Its foot when it touches nothing tonight, if not "Not in play tonight". */
  idle?: string
  ctx: Ctx
  front: ReactNode
  back: ReactNode
}) {
  const [turned, setTurned] = useState(false)
  const Mark = BELIEF_ICON[k]
  const on = ctx.light.belief === k
  return (
    <li
      className={`cz-belief${n > 0 ? ' is-live' : ''}${on ? ' is-on' : ''}${turned ? ' is-turned' : ''}`}
      onPointerEnter={() => n > 0 && ctx.hoverBelief(k)}
      onPointerLeave={() => n > 0 && ctx.hoverBelief(null)}
    >
      <div className="cz-face-side" key={turned ? 'back' : 'front'}>
        <h4>
          <span className="ci">{Mark && <Mark size={18} aria-hidden="true" />}</span>
          {name}
        </h4>
        {turned ? (
          back
        ) : (
          <>
            <p className="say">{creed}</p>
            {front}
            <p className="held">{held}</p>
          </>
        )}
      </div>
      <div className="cz-belief-foot">
        {n > 0 ? (
          <button type="button" className="cz-chip cz-touch" onClick={() => ctx.showBelief(k)}>
            <span className="num">{n}</span>{' '}
            {unit === 'call' ? (n === 1 ? 'call' : 'calls') : n === 1 ? 'game' : 'games'} tonight
          </button>
        ) : (
          <span className="cz-muted">{idle ?? 'Not in play tonight'}</span>
        )}
        <button type="button" className="cz-turn" aria-pressed={turned} onClick={() => setTurned(!turned)}>
          <ArrowCounterClockwise size={14} aria-hidden="true" />
          {turned ? 'Turn back' : 'Turn over'}
        </button>
      </div>
    </li>
  )
}

/** A belief's replay, season by season: booms seen over booms expected among its top fifth. */
function SeasonBars({ b, stat }: { b: BoomBelief; stat: BoomStat }) {
  const vals = b.seasons[stat] ?? []
  const reach = Math.max(0.2, ...vals.map((v) => Math.abs(v - 1)))
  return (
    <div
      className="cz-bars"
      role="img"
      aria-label={`${b.name}, ${statLong(stat)}: ${vals.map((v, i) => `${SEASONS[i]} ${lift(v)}`).join(', ')}`}
    >
      {vals.map((v, i) => (
        <span key={i} className={`cz-bar-col${i === vals.length - 1 ? ' is-now' : ''}`}>
          <span
            className={`cz-bar ${v >= 1 ? 'up' : 'down'}`}
            style={{ height: `${(Math.abs(v - 1) / reach) * 50}%` }}
          />
        </span>
      ))}
    </div>
  )
}

/** The same replay as a table, season by season, a column per stat it believes for. */
function SeasonTable({ b }: { b: BoomBelief }) {
  const stats = (['pts', 'reb'] as BoomStat[]).filter((s) => b.seasons[s])
  return (
    <table className="cz-season-table">
      <thead>
        <tr>
          <th scope="col">Season</th>
          {stats.map((s) => (
            <th key={s} scope="col">
              {STAT_WORD[s]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {SEASONS.map((season, i) => (
          <tr key={season} className={i === SEASONS.length - 1 ? 'is-now' : ''}>
            <th scope="row">{i === SEASONS.length - 1 ? `${season} so far` : season}</th>
            {stats.map((s) => {
              const v = b.seasons[s]![i]
              return (
                <td key={s} className={`num ${v >= 1 ? 'up' : 'down'}`}>
                  {lift(v)}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** One mark per settled call, lit when it boomed; tap one to read it. One is always open, and the detail
    points up at it. */
function BoomTally({ r }: { r: CallRecord | null | undefined }) {
  const [only, setOnly] = useState<'all' | 'boom' | 'miss'>('all')
  const [read, setRead] = useState<string | null>(null)
  const all = marks(r)
  const kept = all.filter((m) => only === 'all' || (only === 'boom') === m.boom)
  // a tapped mark opens its card at the mark (web #584's dot card); nothing lower on the page moves
  const open = kept.find((m) => m.key === read) ?? null
  const row = useRef<HTMLUListElement>(null)
  return (
    <div className="cz-card cz-tally-card">
      <div className="cz-tally-head">
        <div className="cz-tally">
          <div>
            <span className="num is-cz">{r?.caught ?? 0}</span>went off
          </div>
          <div>
            <span className="num">{r?.picks ?? 0}</span>shots
          </div>
          {r?.moon && (
            <div className="is-moon">
              <span className="num">
                {r.moon.caught}
                <ArcMark w={26} />
              </span>
              to the moon
            </div>
          )}
        </div>
        {all.length > 0 && (
          <div className="cz-seg" role="group" aria-label="Show calls">
            {(['all', 'boom', 'miss'] as const).map((o) => (
              <button key={o} type="button" aria-pressed={only === o} onClick={() => setOnly(o)}>
                {o === 'all' ? 'All' : o === 'boom' ? 'Went Off' : 'Behaved'}
              </button>
            ))}
          </div>
        )}
      </div>
      {all.length === 0 ? (
        <p className="cz-muted">{BOOM_WORDS.empty}</p>
      ) : (
        <>
          <ul className="cz-marks" ref={row}>
            {kept.map((m) => (
              <li key={m.key}>
                <button
                  type="button"
                  className={`cz-mark ${m.boom ? 'boom' : 'miss'}${m.moon?.hit ? ' is-moon' : ''}`}
                  aria-label={`${m.name} ${STAT_WORD[m.stat]}${said(m).replace(',', ':')}`}
                  aria-pressed={open?.key === m.key}
                  aria-haspopup="dialog"
                  data-mark={m.key}
                  onClick={() => setRead((k) => (k === m.key ? null : m.key))}
                >
                  <Verdict hit={m.boom} size={24} seed={m.key} />
                </button>
              </li>
            ))}
          </ul>
          {open && row.current && (
            <DotPop
              key={open.key}
              field={row.current}
              {...dotIn(row.current.querySelector(`[data-mark="${open.key}"]`), row.current)}
              label={`${open.name}, ${STAT_WORD[open.stat]}${said(open).replace(',', ':')}`}
              className={` cz-mp-md${open.boom ? ' is-cz' : ''}`}
              onClose={() => setRead(null)}
            >
              <PopClose onClose={() => setRead(null)} />
              <MarkDetail m={open} />
            </DotPop>
          )}
        </>
      )}
    </div>
  )
}

type Mark = ReturnType<typeof marks>[number]

/** The picked call as one picture. One ruler from zero: Our line is a notch, his boom bar opens a
    territory to the right, and what the player got rides the ruler as a big number, landing inside the
    territory or short of it, and the point he reached carries his verdict mark: the ringed ball or the halo and x. Under it, both chances as the boom card draws them. */
function MarkDetail({ m }: { m: Mark }) {
  const got = m.got ?? 0
  const moon = m.moon
  const top = Math.max(m.bar * 1.4, (moon?.bar ?? 0) * 1.3, got * 1.18, 1)
  const at = (v: number) => `${Math.min(100, (v / top) * 100)}%`
  // the number stays on its side of the boom bar's edge: inside his ground on a boom, short of it when he behaved
  // (past the moon's edge when he went all the way)
  const gotAt = m.boom
    ? `clamp(calc(${at(moon?.hit ? moon.bar : m.bar)} + 32px), ${at(got)}, calc(100% - 30px))`
    : `clamp(30px, ${at(got)}, calc(${at(m.bar)} - 32px))`
  const who = { id: m.player, name: m.name }
  const stat = STAT_WORD[m.stat]
  return (
    <section
      className={`cz-md ${m.boom ? 'is-boom' : 'is-miss'}`}
      aria-label={`${m.name}, ${stat}`}
    >
      <header className="cz-md-who">
        <PlayerLink player={who} decorative>
          <PlayerHead player={who} size={48} team={m.team} />
        </PlayerLink>
        <div className="cz-md-id">
          <span className="cz-md-name">
            <PlayerLink player={who} />
          </span>
          <small>
            {m.team} {m.home ? 'vs' : '@'} {m.opponent} · Night <span className="num">{m.day}</span>
          </small>
        </div>
        <span key={m.key} className="cz-md-say">
          {ENDING_WORD[ending(m) ?? 'miss']}
        </span>
      </header>

      <div
        className="cz-md-ruler"
        role="img"
        aria-label={`${stat}: Our line ${m.line.toFixed(1)}, goes off ${m.bar}+${moon ? `, moon ${moon.bar}+` : ''}, he got ${got}`}
      >
        <span className="cz-md-land" style={{ left: at(m.bar) }}>
          <b className="num">{m.bar}+</b>
        </span>
        {moon && (
          <span className={`cz-md-moon${moon.hit ? ' is-hit' : ''}`} style={{ left: at(moon.bar) }}>
            <ArcMark w={18} />
            <b className="num">{moon.bar}+</b>
          </span>
        )}
        <span className="cz-md-got" style={{ left: gotAt }}>
          <b className="num">{got}</b>
        </span>
        <span className="cz-md-track">
          <i className="past" style={{ width: at(Math.min(m.line, got)) }} />
          <i className="run" style={{ left: at(Math.min(m.line, got)), width: at(Math.max(0, got - m.line)) }} />
          <i className="dot" style={{ left: at(got) }}>
            <Verdict key={m.key} hit={m.boom} size={44} seed={m.key} />
          </i>
        </span>
        <span className="cz-md-notch" style={{ left: at(m.line) }}>
          <b className="num">{m.line.toFixed(1)}</b>
          <small>Our line</small>
        </span>
        <span className="cz-md-stat">{stat}</span>
      </div>

      <Fills key={m.key} ours={m.ours} crazy={m.crazy} grow />
      {moon && <MoonLine moon={moon} />}
    </section>
  )
}

/** Booms caught against what Our chance expected, and whether the gap is more than luck. */
function LuckOrLead({ r }: { r: CallRecord | null | undefined }) {
  const state = boomState(r)
  const range = r ? rangeMarks(r) : null
  const reach = r ? Math.max(r.caught, r.expected, 1) * 1.15 : 1
  return (
    <div className="cz-card">
      <h3>Luck or lead?</h3>
      {r && r.nights > 0 && (
        <>
          <p className="cz-muted">
            Over <span className="num">{r.nights}</span> {r.nights === 1 ? 'night' : 'nights'}, what Our chance expected
            from my calls and what they did.
          </p>
          <div
            className="cz-vs"
            role="img"
            aria-label={`Our chance expected ${r.expected.toFixed(1)} to go off, ${r.caught} went off`}
          >
            <span className="rail" />
            <span className="pt ours" style={{ left: `${(r.expected / reach) * 100}%` }}>
              <span className="lb">
                Our chance said <b className="num">{r.expected.toFixed(1)}</b>
              </span>
            </span>
            <span className="pt cz" style={{ left: `${(r.caught / reach) * 100}%` }}>
              <span className="lb">
                Went off <b className="num">{r.caught}</b>
              </span>
            </span>
          </div>
        </>
      )}
      {range && r && (
        <div
          className="cz-range"
          role="img"
          aria-label={`Moonshots that went off over Our chance a night ${signed(r.edge ?? 0, 2)}, range ${signed(r.edge_low ?? 0, 2)} to ${signed(r.edge_high ?? 0, 2)}`}
        >
          <span
            className="bar"
            style={{
              left: `${range.low}%`,
              width: `${range.high - range.low}%`,
            }}
          />
          <span className="z" style={{ left: `${range.zero}%` }} />
          <span className="pt" style={{ left: `${range.edge}%` }} />
          <span className="lb" style={{ left: `${range.low}%` }}>
            <span className="num">{signed(r.edge_low ?? 0, 2)}</span>
          </span>
          <span className="lb" style={{ left: `${range.high}%` }}>
            <span className="num">{signed(r.edge_high ?? 0, 2)}</span>
          </span>
          <span className="lb lb-z" style={{ left: `${range.zero}%` }}>
            <span className="num">0</span>
          </span>
        </div>
      )}
      <p className={`cz-verdict is-${state}`}>
        <Info size={16} aria-hidden="true" />
        {state === 'empty'
          ? 'Once my moonshots settle, this weighs what went off against what Our chance expected.'
          : BOOM_WORDS[state]}
      </p>
      {r?.moon && (
        <p className="cz-moonline is-rec">
          <span className="cz-moonline-at">
            <ArcMark w={24} />
            To the moon <b className="num">{r.moon.caught}</b>
          </span>
          <span className="cz-moonline-ch">
            Our chance said <b className="num">{r.moon.expected.toFixed(1)}</b>
          </span>
        </p>
      )}
    </div>
  )
}

/** His game calls against Our call: winners right and the bold ones, kept small under the booms. */
function GameRecord({ r }: { r: CrazyRecord }) {
  const state = recordState(r)
  return (
    <details className="cz-card cz-game-rec">
      <summary>
        <span>My game calls</span>
        <span className="cz-muted">
          {state === 'empty'
            ? 'none final yet'
            : `${r.crazy_hits} of ${r.games} winners right · Our call ${r.ours_hits}`}
        </span>
        <CaretDown className="cz-caret" size={18} aria-hidden="true" />
      </summary>
      <p className={`cz-verdict is-${state}`}>
        <Info size={16} aria-hidden="true" />
        {RECORD_WORDS[state]} {state !== 'empty' && r.edge != null && <>Edge {edge100(r.edge)} per 100 games.</>}
      </p>
      {r.bold.length > 0 && (
        <ul className="cz-bold">
          {r.bold.map((b) => {
            const toward = b.swing >= 0 ? b.home : b.away
            return (
              <li key={b.game_id}>
                <span className={`cz-res ${b.hit ? 'hit' : 'miss'}`}>
                  {b.hit ? <Check size={14} aria-hidden="true" /> : <X size={14} aria-hidden="true" />}
                  {b.hit ? 'Hit' : 'Missed'}
                </span>
                <span>
                  {b.away} @ {b.home} · leaned <b>{toward}</b>
                </span>
                <span className="num">{signed(Math.abs(b.swing) * 100)}</span>
              </li>
            )
          })}
        </ul>
      )}
    </details>
  )
}

/** His pen's ring (ringOf) drawn round a point: turned its own way, then stretched to rx × ry. */
function ringAt(seed: string, cx: number, cy: number, rx: number, ry: number): string {
  const ring = ringOf(seed)
  const a = (ring.turn * Math.PI) / 180
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  let k = 0
  let px = 0
  return ring.d.replace(/-?\d+(?:\.\d+)?/g, (v) => {
    const n = parseFloat(v)
    if (k++ % 2 === 0) {
      px = n
      return ''
    }
    const dx = px - 10
    const dy = n - 10.2
    const x = cx + ((dx * cos - dy * sin) * rx) / 7
    const y = cy + ((dx * sin + dy * cos) * ry) / 7
    return `${x.toFixed(1)} ${y.toFixed(1)}`
  })
}

/** His ring round a number: the pen's loop stretched over the number's box. */
function NumberRing({ seed }: { seed: string }) {
  return (
    <svg viewBox="0 0 20 20" preserveAspectRatio="none" aria-hidden="true">
      <path className="cz-pen" d={ringAt(seed, 10, 10.2, 8.4, 8)} pathLength={1} />
    </svg>
  )
}

/** Moonshots I missed: every number Our chance gave 3% or less, by stat and night. His two stats sit lit in his
 *  ink, the four he never calls on one dark slab, and the few he called carry his pen's ring. Under it, the
 *  least likely of them, each split into the minutes he got and what he did with them. */
function MissedMoonshots({ record, session }: { record?: CallRecord | null; session: SessionName }) {
  const q = useQuery({
    queryKey: ['crazy-one-moonshots'],
    queryFn: fetchCrazyMoonshots,
    staleTime: 10 * 60_000,
    retry: (n, err) => !upgradeRequired(err) && n < 3,
  })
  // "I called it" follows the look shown above: the First Hunch's picks or the Last Word's
  const data = useMemo(
    () => q.data && { ...q.data, moonshots: q.data.moonshots.map((m) => ({ ...m, called: calledBy(m, session) })) },
    [q.data, session],
  )
  if (data && !data.days.length) return null
  if (data) return <MoonLedger data={data} record={record} />
  return (
    <section className="cz-sec cz-bs" aria-labelledby="cz-moon" aria-busy={q.isPending}>
      <header className="cz-sec-h">
        <h2 id="cz-moon">Moonshots I missed</h2>
      </header>
      {q.isPending ? (
        <div className="cz-bs-sk cz-sk" />
      ) : (
        <p className="cz-muted">Couldn’t load my missed moonshots.</p>
      )}
    </section>
  )
}

function MoonLedger({ data, record }: { data: CrazyMoonshots; record?: CallRecord | null }) {
  const win = useMemo(() => moonWindow(data), [data])
  const tally = useMemo(() => tallies(win.rows), [win])
  const tried = useMemo(() => triedIn(record, win.days), [record, win])
  // landed counts the nights "I called" counts
  const landed = useMemo(() => landedIn(win.rows, tried.from), [win, tried])
  const dateOf = useMemo(() => new Map(win.days.map((d, i) => [d, win.dates[i] ?? ''])), [win])
  const [stat, setStat] = useState<MoonStat | null>(null)
  const [sel, setSel] = useState<string | null>(null)
  // a dot tapped in the grid opens its card at the dot; nothing lower on the page moves
  const [pop, setPop] = useState<string | null>(null)
  const [hov, setHov] = useState<string | null>(null)
  const [size, setSize] = useState({ width: 0, rowH: 48 })
  const [seen, setSeen] = useState(false)
  const ledger = useRef<HTMLDivElement>(null)
  const map = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const el = map.current
    const box = ledger.current
    if (!el || !box) return
    const measure = () => {
      const rowH = parseFloat(getComputedStyle(box).getPropertyValue('--row')) || 48
      const width = el.clientWidth
      setSize((s) => (Math.abs(s.width - width) > 1 || s.rowH !== rowH ? { width, rowH } : s))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // the grid fills in once it's on screen
  useEffect(() => {
    const el = ledger.current
    if (!el || typeof IntersectionObserver === 'undefined') return setSeen(true)
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          setSeen(true)
          io.disconnect()
        }
      },
      { threshold: 0.25 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])
  const watch = useMemo(() => data.watch ?? [], [data])
  const tonight = data.watch_day != null && watch.length > 0
  const grid = useMemo(
    () => (size.width > 0 ? gridLayout(win.rows, win.days, win.dates, size, tonight) : null),
    [win, size, tonight],
  )
  const rings = grid ? watchRings(watch, grid, size.rowH) : []
  const shown = topMoons(win.rows, stat)
  const dotOf = (key: string | null) => (key && grid ? (grid.dots.find((d) => d.key === key) ?? null) : null)
  const popped = dotOf(pop)
  const picked = popped ?? dotOf(sel)
  const hovered = hov !== picked?.key ? dotOf(hov) : null
  const range = rangeText(win.dates)

  const pickStat = (s: MoonStat) => {
    setStat(stat === s ? null : s)
    setSel(null)
    setPop(null)
  }
  const tapGrid = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (!grid || !map.current) return
    const b = map.current.getBoundingClientRect()
    const d = nearestDot(grid, e.clientX - b.left, e.clientY - b.top, size.rowH)
    setPop((p) => (d && d.key !== p ? d.key : null))
    setHov(null)
  }
  const cls = (s: MoonStat, i: number) =>
    HIS_STATS.has(s)
      ? `is-lit${i === 0 ? ' is-top' : ''}${i === 1 ? ' is-end' : ''}`
      : `is-blind${i === 2 ? ' is-top' : ''}${i === MOON_STATS.length - 1 ? ' is-end' : ''}`
  const blind = (row: number) => !HIS_STATS.has(MOON_STATS[row])
  const axH = 26

  return (
    <section
      className={`cz-sec cz-bs${seen ? ' is-in' : ' is-wait'}${stat ? ' has-stat' : ''}`}
      aria-labelledby="cz-moon"
    >
      <header className="cz-sec-h">
        <h2 id="cz-moon">Moonshots I missed</h2>
        {range && (
          <p>
            <span className="num">{range}</span>
          </p>
        )}
      </header>
      <div className="cz-bs-top">
        <div className="cz-bs-tally">
          <div className="is-try">
            <b className="num">{tried.count}</b>
            <span>
              I called
              {tried.from != null && tried.from > win.days[0] && (
                <span className="cz-bs-since">
                  since <span className="num">{shortDate(dateOf.get(tried.from))}</span>
                </span>
              )}
            </span>
          </div>
          <div className="is-cz">
            <b className="num">
              {landed}
              <NumberRing seed="moonshots-called" />
            </b>
            <span>landed</span>
          </div>
          <div className="is-all">
            <b className="num">{tally.all.count}</b>
            <span>went to the moon</span>
          </div>
        </div>
        <div className="cz-bs-key" aria-hidden="true">
          <b>Our chance</b>
          {[
            [5, '3%'],
            [9, '1%'],
            [15, '<0.1%'],
          ].map(([px, t]) => (
            <span key={t}>
              <i style={{ width: px, height: px }} />
              <span className="num">{t}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="cz-bs-ledger" ref={ledger}>
        <div className="cz-bs-labels">
          {MOON_STATS.map((s, i) => (
            <Fragment key={s}>
              {i === 2 && <div />}
              <button
                type="button"
                className={`cz-bs-lab ${cls(s, i)}`}
                aria-pressed={stat === s}
                onClick={() => pickStat(s)}
              >
                <span>{MOON_LABEL[s]}</span>
              </button>
            </Fragment>
          ))}
        </div>
        <div className="cz-bs-map" ref={map} onClick={tapGrid}>
          {grid && (
            <svg
              viewBox={`0 0 ${size.width} ${grid.height + axH}`}
              height={grid.height + axH}
              role="img"
              aria-label={`${tally.all.count} moonshots by stat and night${range ? `, ${range}` : ''}; I called ${tried.count}, ${landed} landed`}
            >
              <rect className="cz-bs-band-lit" x="0" y="0" width={size.width} height={2 * size.rowH} />
              <rect
                className="cz-bs-band-blind"
                x="0"
                y={grid.rowY(2)}
                width={size.width}
                height={grid.height - grid.rowY(2)}
              />
              {grid.weeks.map((x) => (
                <Fragment key={x}>
                  <line className="cz-bs-wk" x1={x} x2={x} y1={0} y2={2 * size.rowH} />
                  <line className="cz-bs-wk in-b" x1={x} x2={x} y1={grid.rowY(2)} y2={grid.height} />
                </Fragment>
              ))}
              <rect
                className={`cz-bs-col${picked ? ' is-on' : ''}`}
                x={picked ? picked.col * grid.cw : 0}
                y={-4}
                width={grid.cw}
                height={grid.height + 8}
                rx={Math.min(6, grid.cw / 2)}
              />
              {MOON_STATS.map((s, row) => (
                <g key={s} className={`cz-bs-row${blind(row) ? ' in-blind' : ''}${stat === s ? ' is-on' : ''}`}>
                  {grid.dots
                    .filter((d) => d.row === row)
                    .map((d) => (
                      <circle
                        key={d.key}
                        className={`cz-bs-dot${d.key === picked?.key ? ' is-sel' : ''}`}
                        cx={d.x.toFixed(1)}
                        cy={d.y.toFixed(1)}
                        r={d.r.toFixed(2)}
                        style={{
                          ['--d' as string]: `${Math.round((d.col / Math.max(1, win.days.length)) * 380 + row * 22)}ms`,
                        }}
                      />
                    ))}
                </g>
              ))}
              {grid.dots
                .filter((d) => d.m.called)
                .map((d) => (
                  <g key={d.key} className={`cz-bs-rg${stat && stat !== d.m.stat ? ' is-dim' : ''}`}>
                    <path
                      className="cz-pen cz-bs-ring"
                      pathLength={1}
                      style={{
                        ['--pd' as string]: `${Math.round(560 + (d.col / Math.max(1, win.days.length)) * 380)}ms`,
                      }}
                      d={ringAt(d.key, d.x, d.y, d.r + 5, d.r + 4.5)}
                    />
                  </g>
                ))}
              {grid.dots
                .filter((d) => d.m.watched)
                .map((d) => (
                  <circle
                    key={`w${d.key}`}
                    className={`cz-bs-wd${stat && stat !== d.m.stat ? ' is-dim' : ''}`}
                    cx={d.x.toFixed(1)}
                    cy={d.y.toFixed(1)}
                    r={(d.r + 2.5).toFixed(2)}
                  />
                ))}
              {grid.tonightX != null && (
                <g className="cz-bs-tn">
                  <line
                    className="cz-bs-tn-edge"
                    x1={win.days.length * grid.cw}
                    x2={win.days.length * grid.cw}
                    y1={0}
                    y2={2 * size.rowH}
                  />
                  {rings.map(({ w, x, y, r }, i) => (
                    <circle
                      key={`${w.player}:${w.stat}`}
                      className={`cz-bs-watch${stat && stat !== w.stat ? ' is-dim' : ''}`}
                      cx={x.toFixed(1)}
                      cy={y.toFixed(1)}
                      r={r.toFixed(2)}
                      style={{ ['--d' as string]: `${700 + i * 40}ms` }}
                    />
                  ))}
                  <text className="cz-bs-ax is-tn" x={size.width} y={grid.height + 18} textAnchor="end">
                    Tonight
                  </text>
                </g>
              )}
              {picked && (
                <circle
                  key={`g${picked.key}`}
                  className={`cz-bs-glow${blind(picked.row) ? ' in-blind' : ''}`}
                  cx={picked.x}
                  cy={picked.y}
                  r={(picked.r * 1.3 + 7).toFixed(1)}
                />
              )}
              {hovered && (
                <g key={`h${hovered.key}`} className={`cz-bs-halo${blind(hovered.row) ? ' in-blind' : ''}`}>
                  <circle cx={hovered.x} cy={hovered.y} r={(hovered.r + 9).toFixed(1)} />
                </g>
              )}
              {grid.ticks.map((t) => (
                <text key={t.x} className="cz-bs-ax" x={t.x} y={grid.height + 18} textAnchor="middle">
                  {t.text}
                </text>
              ))}
            </svg>
          )}
        </div>
        <div className="cz-bs-tals">
          {MOON_STATS.map((s, i) => (
            <Fragment key={s}>
              {i === 2 && <div />}
              <div className={`cz-bs-tal ${cls(s, i)}`}>
                <span className="sr-only">
                  {MOON_LABEL[s]}: I called {tally.by[s].called} of {tally.by[s].count}
                </span>
                <b className="num" aria-hidden="true">
                  {tally.by[s].called}
                </b>
                <span className="num" aria-hidden="true">
                  /{tally.by[s].count}
                </span>
              </div>
            </Fragment>
          ))}
        </div>
      </div>

      {popped && map.current && (
        <MoonPop
          key={popped.key}
          m={popped.m}
          also={alsoOf(popped.m, win.rows)}
          date={shortDate(dateOf.get(popped.m.day))}
          field={map.current}
          x={popped.x}
          y={popped.y}
          r={popped.r}
          onClose={() => setPop(null)}
        />
      )}

      {(tonight || (data.watch_record?.length ?? 0) > 0) && (
        <WatchTonight watch={tonight ? watch : []} record={data.watch_record ?? []} date={shortDate(data.watch_date)} />
      )}

      {shown.length > 0 && (
        <>
          <div className="cz-gw-cols" aria-hidden="true">
            <span />
            <span />
            <span>Our line → got</span>
            <span>Minutes × rate per minute</span>
            <span>Our chance</span>
            <span />
          </div>
          <ol className="cz-gw-list">
            {shown.map((m, k) => {
              const key = moonKey(m)
              return (
                <MoonRow
                  key={key}
                  m={m}
                  also={alsoOf(m, win.rows)}
                  date={shortDate(dateOf.get(m.day))}
                  order={k}
                  current={sel === key}
                  hovered={hov === key}
                  onPick={() => {
                    setSel(sel === key ? null : key)
                    setPop(null)
                  }}
                  onHover={(on) => setHov((h) => (on ? key : h === key ? null : h))}
                />
              )
            })}
          </ol>
        </>
      )}
    </section>
  )
}

/** The moonshot watch: tonight's lines with more room in the far tail than Our chance gives them, each with the
 *  number and both chances on one scale, and how its settled picks went (said against happened). */
function WatchTonight({ watch, record, date }: { watch: CrazyWatch[]; record: CrazyWatchTally[]; date: string }) {
  const rows = topWatch(watch)
  const max = watchScale(rows)
  const at = (p: number) => `${Math.min(100, (p / max) * 100).toFixed(1)}%`
  return (
    <div className="cz-mw" role="group" aria-labelledby="cz-mw-h">
      <div className="cz-mw-head">
        <h3 id="cz-mw-h">
          {rows.length > 0 ? 'Tonight' : 'Moonshot watch'}
          {rows.length > 0 && date && <span className="num">{date}</span>}
        </h3>
        {record.length > 0 && (
          <dl className="cz-mw-rec">
            {record.map((t) => {
              const r = watchRecord(t)
              return (
                <div key={t.stat}>
                  <dt>{MOON_LABEL[t.stat]}</dt>
                  <dd>
                    <span>said</span> <b className="num">{chanceText(r.said)}</b>
                  </dd>
                  <dd>
                    <span>happened</span> <b className="num">{chanceText(r.happened)}</b>
                  </dd>
                  <dd className="num cz-mw-n">{r.text}</dd>
                </div>
              )
            })}
          </dl>
        )}
      </div>
      {rows.length > 0 && (
        <>
          <div className="cz-mw-cols" aria-hidden="true">
            <span />
            <span />
            <span />
            <span className="cz-mw-k">
              <i className="cz-mw-ours" />
              Our chance
              <i className="cz-mw-dot" />
              Watch
            </span>
          </div>
          <ol className="cz-mw-list">
            {rows.map((w, k) => {
              const who = { id: w.player, name: w.name }
              return (
                <li key={`${w.player}:${w.stat}`} className="cz-mw-row" style={{ animationDelay: `${k * 30}ms` }}>
                  <span className="cz-gw-face">
                    <PlayerLink player={who} decorative>
                      <PlayerHead player={who} size={28} team={w.team} />
                    </PlayerLink>
                  </span>
                  <div className="cz-gw-who">
                    <PlayerLink player={who} />
                    <p>
                      {w.team} {w.home ? 'v' : '@'} {w.opponent}
                    </p>
                  </div>
                  <div className="cz-mw-bar">
                    <span className="cz-gw-st">{MOON_LABEL[w.stat]}</span>
                    <b className="num">{w.bar}+</b>
                    <span className="sr-only">, our line {w.line.toFixed(1)}</span>
                  </div>
                  <div className="cz-mw-scale">
                    <div className="cz-mw-track" aria-hidden="true">
                      {w.ours != null && (
                        <>
                          <i
                            className="cz-mw-gap"
                            style={{ left: at(w.ours), width: `calc(${at(w.chance)} - ${at(w.ours)})` }}
                          />
                          <i className="cz-mw-ours" style={{ left: at(w.ours) }} />
                        </>
                      )}
                      <i className="cz-mw-dot" style={{ left: at(w.chance) }} />
                    </div>
                    <div className="cz-mw-nums">
                      {w.ours != null && (
                        <span className="num cz-mw-o" style={{ left: at(w.ours) }}>
                          <span className="sr-only">Our chance </span>
                          {chanceText(w.ours)}
                        </span>
                      )}
                      <span
                        className={`num cz-mw-w${w.chance / max > 0.86 ? ' is-end' : ''}`}
                        style={{ left: at(w.chance) }}
                      >
                        <span className="sr-only">, watch </span>
                        {chanceText(w.chance)}
                      </span>
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>
        </>
      )}
    </div>
  )
}

/** One moonshot: who, Our line and what he got, the jump split into minutes and rate, and Our chance of it. */
function MoonRow({
  m,
  also,
  date,
  order,
  current,
  hovered,
  onPick,
  onHover,
}: {
  m: CrazyMoonshot
  also: CrazyMoonshot | null
  date: string
  order: number
  current: boolean
  hovered: boolean
  onPick: () => void
  onHover: (on: boolean) => void
}) {
  const who = { id: m.player, name: m.name }
  const st = MOON_LABEL[m.stat]
  const delay = order * 30
  return (
    <li
      className={`cz-gw-row${m.called ? ' is-cz' : ''}${hovered ? ' is-hov' : ''}`}
      aria-current={current || undefined}
      style={{ animationDelay: `${delay}ms`, ['--bd' as string]: `${delay}ms` }}
      onPointerEnter={() => onHover(true)}
      onPointerLeave={() => onHover(false)}
    >
      <button
        type="button"
        className="cz-gw-pick"
        aria-pressed={current}
        aria-label={`${m.name}, ${st} ${Math.round(m.got)}: show in the grid`}
        onClick={onPick}
        onFocus={() => onHover(true)}
        onBlur={() => onHover(false)}
      />
      <span className="cz-gw-face">
        <PlayerLink player={who} decorative>
          <PlayerHead player={who} size={32} team={m.team} />
        </PlayerLink>
      </span>
      <div className="cz-gw-who">
        <PlayerLink player={who} />
        <MoonWhere m={m} date={date} />
      </div>
      <MoonNums m={m} also={also} />
      <MoonWhy m={m} />
      <div className="cz-gw-chance num">
        <span className="sr-only">Our chance </span>
        {chanceText(m.chance)}
      </div>
      <div className="cz-gw-call">{m.called ? 'I called it' : <span className="sr-only">Not called</span>}</div>
    </li>
  )
}

function MoonWhere({ m, date }: { m: CrazyMoonshot; date: string }) {
  return (
    <p>
      {m.team} v {m.opponent}
      {date && (
        <>
          {' · '}
          <span className="num">{date}</span>
        </>
      )}
    </p>
  )
}

/** Our line → what he got (ringed when I called it), and his other big stat that night under it. */
function MoonNums({ m, also }: { m: CrazyMoonshot; also: CrazyMoonshot | null }) {
  return (
    <div className="cz-gw-num">
      <div className="cz-gw-line">
        <span className="cz-gw-st">{MOON_LABEL[m.stat]}</span>
        <span className="num cz-gw-ol">{m.line.toFixed(1)}</span>
        <span aria-hidden="true">→</span>
        <span className="sr-only">, got</span>
        <span className="num cz-gw-got">
          {Math.round(m.got)}
          {m.called && <NumberRing seed={moonKey(m)} />}
        </span>
      </div>
      {also && (
        <span className="cz-gw-also">
          {MOON_LABEL[also.stat]} <span className="num">{also.line.toFixed(1)}</span>
          <span aria-hidden="true"> → </span>
          <span className="sr-only">, got </span>
          <span className="num">{Math.round(also.got)}</span>
        </span>
      )}
    </div>
  )
}

/** Minutes × rate per minute: the hollow part is the extra minutes, the solid part the rate. */
function MoonWhy({ m }: { m: CrazyMoonshot }) {
  const split = minutesRate(m)
  return (
    <div className="cz-gw-why">
      <div
        className="cz-gw-bar"
        style={{
          ['--mn' as string]: `${(split.mn * 100).toFixed(1)}%`,
          ['--rt' as string]: `${(split.rt * 100).toFixed(1)}%`,
        }}
        aria-hidden="true"
      >
        <i className="cz-gw-mn" />
        <i className="cz-gw-rt" />
      </div>
      <div className="cz-gw-key">
        <span>
          <i className="cz-gw-k cz-gw-mn" aria-hidden="true" />
          <span className="num">
            {split.from} → {split.to}
          </span>{' '}
          min <b className="num">{signedInt(split.delta)}</b>
        </span>
        <span>
          <i className="cz-gw-k cz-gw-rt" aria-hidden="true" />
          per min <b className="num">×{split.rateFactor.toFixed(1)}</b>
        </span>
      </div>
    </div>
  )
}

/** A small card opened at a dot, star or mark (web #584): beside it on wide screens, above or below it on
 *  phones, its tip pointing at it, kept on screen. Closes on Esc, a tap elsewhere or its ×; a tap inside
 *  ``field`` picks another dot there. ``x``, ``y``: the dot's centre inside ``field``, ``r`` its radius. */
function DotPop({
  field,
  x,
  y,
  r,
  label,
  className = '',
  onClose,
  children,
}: {
  field: HTMLElement
  x: number
  y: number
  r: number
  label: string
  className?: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<ReturnType<typeof popPlace> | null>(null)
  useEscapeLayer(true, onClose)
  useLayoutEffect(() => {
    const place = () => {
      const card = ref.current
      if (!card) return
      const box = field.getBoundingClientRect()
      const next = popPlace(
        { x: box.left + x, y: box.top + y, r },
        { w: card.offsetWidth, h: card.offsetHeight },
        { w: document.documentElement.clientWidth, h: window.innerHeight },
      )
      setPos((p) =>
        p && p.side === next.side && Math.abs(p.left - next.left) < 0.5 && Math.abs(p.top - next.top) < 0.5 ? p : next,
      )
    }
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [field, x, y, r])
  // a tap anywhere else closes it (a tap in the field picks another dot there; a card opened from it stays)
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = e.target as Element | null
      if (!t || ref.current?.contains(t) || field.contains(t)) return
      if (t.closest?.('[role="dialog"]')) return
      onClose()
    }
    document.addEventListener('pointerdown', down, true)
    return () => document.removeEventListener('pointerdown', down, true)
  }, [field, onClose])
  return createPortal(
    <div
      ref={ref}
      className={`cz-mp${className}${pos ? ` is-${pos.side}` : ''}`}
      role="dialog"
      aria-label={label}
      style={{
        left: pos?.left ?? -9999,
        top: pos?.top ?? 0,
        visibility: pos ? 'visible' : 'hidden',
        ['--tip' as string]: `${pos?.tip ?? 0}px`,
      }}
    >
      <span className="cz-mp-tip" aria-hidden="true" />
      {children}
    </div>,
    document.body,
  )
}

function PopClose({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" className="cz-mp-x" aria-label="Close" onClick={onClose}>
      <X size={16} weight="bold" aria-hidden="true" />
    </button>
  )
}

/** A moonshot's card, opened at its dot in the grid: who, the line he blew past, and why (minutes × rate). */
function MoonPop({
  m,
  also,
  date,
  field,
  x,
  y,
  r,
  onClose,
}: {
  m: CrazyMoonshot
  also: CrazyMoonshot | null
  date: string
  field: HTMLElement
  x: number
  y: number
  r: number
  onClose: () => void
}) {
  const who = { id: m.player, name: m.name }
  return (
    <DotPop
      field={field}
      x={x}
      y={y}
      r={r}
      label={`${m.name}, ${MOON_LABEL[m.stat]} ${Math.round(m.got)}`}
      className={m.called ? ' is-cz' : ''}
      onClose={onClose}
    >
      <header className="cz-mp-h">
        <PlayerLink player={who} decorative>
          <PlayerHead player={who} size={36} team={m.team} />
        </PlayerLink>
        <div className="cz-mp-who">
          <PlayerLink player={who} />
          <MoonWhere m={m} date={date} />
        </div>
        <PopClose onClose={onClose} />
      </header>
      <div className="cz-mp-mid">
        <MoonNums m={m} also={also} />
        <div className="cz-mp-chance">
          <b className="num">{chanceText(m.chance)}</b>
          <span>Our chance</span>
        </div>
      </div>
      <MoonWhy m={m} />
      {m.called && <p className="cz-mp-call">I called it</p>}
    </DotPop>
  )
}

/** A star's card, opened at the star where his full card isn't beside the sky (phones and tablets): who,
 *  his line and the number that counts as going off, both chances, and after the final how it went. */
function StarPop({ call, field, onClose }: { call: Call; field: HTMLElement; onClose: () => void }) {
  const star = field.querySelector<HTMLElement>(`[data-call="${callId(call)}"] .cz-star-dot`)
  const at = dotIn(star, field)
  const who = { id: call.player, name: call.name }
  return (
    <DotPop
      field={field}
      {...at}
      label={`Moonshot: ${call.name}, ${STAT_WORD[call.stat]} ${call.bar}+${call.moon ? `, moon ${call.moon.bar}+` : ''}`}
      className=" cz-sp is-cz"
      onClose={onClose}
    >
      <header className="cz-mp-h">
        <PlayerLink player={who} decorative>
          <PlayerHead player={who} size={36} team={call.team} />
        </PlayerLink>
        <div className="cz-mp-who">
          <PlayerLink player={who} />
          <p>
            {call.team} {call.home ? 'vs' : '@'} {call.opponent} · Tip <span className="num">{clock(call.tip)}</span>
          </p>
        </div>
        <PopClose onClose={onClose} />
      </header>
      <p className="cz-bc-line">
        <span>
          {STAT_WORD[call.stat]} line <b className="num">{call.line.toFixed(1)}</b>
        </span>
        <span>
          Goes off <b className="num">{call.bar}+</b>
        </span>
      </p>
      <Fills key={callId(call)} ours={call.ours} crazy={call.crazy} grow />
      {call.moon && <MoonLine moon={call.moon} />}
      {call.boom != null && (
        <p className="cz-sp-say">
          <Verdict hit={call.boom} size={20} seed={callId(call)} />
          {ENDING_WORD[ending(call) ?? 'miss']}
          {call.got != null && (
            <>
              {' '}
              · got <b className="num">{call.got}</b>
            </>
          )}
        </p>
      )}
    </DotPop>
  )
}

/** Where the stage stacks (CrazyOne.css): his full card sits under the sky, out of view of a tapped star. */
const STACKED = '(max-width: 1023px)'

/** Where a dot sits inside its field, for DotPop: its centre and radius, from its box. */
function dotIn(dot: Element | null, field: HTMLElement): { x: number; y: number; r: number } {
  if (!dot) return { x: field.clientWidth / 2, y: 0, r: 0 }
  const a = dot.getBoundingClientRect()
  const b = field.getBoundingClientRect()
  return { x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2, r: Math.max(a.width, a.height) / 2 }
}
