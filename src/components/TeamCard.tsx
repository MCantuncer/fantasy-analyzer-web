import { CaretDown, CaretLeft, Plus, User } from '@phosphor-icons/react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, UIEvent } from 'react'
import { createPortal } from 'react-dom'
import { fetchPlayerIndex, type LeagueRef, type NbaTeamInfo, type TeamResult } from '../api/client'
import { viewerZone } from '../lib/cardWeek'
import type { Credentials } from '../lib/credentials'
import { useEscapeLayer } from '../lib/escapeStack'
import { teamColours } from '../lib/league'
import { teamColour } from '../lib/nbaTeams'
import { usePlayerCard, usePlayerCardShown, type CardPlayer } from '../lib/playerCard'
import { useSwipeToClose } from '../lib/swipeToClose'
import {
  backTeamCard,
  closeTeamCard,
  setTeamCardHost,
  teamQuery,
  tonightQuery,
  useTeamStack,
  type TeamEntry,
} from '../lib/teamCard'
import { teamByAbbrev, teamName } from '../lib/teamSearch'
import {
  STAGES,
  STAGE_LAMP,
  byMinutes,
  chanceText,
  doorName,
  doorLight,
  isTonight,
  penMarks,
  tonightGroups,
  untilText,
  tagShort,
  type Own,
  type TonightRow,
} from '../lib/teamTonight'
import { NbaTeamLink } from './NbaTeamLink'
import { PenRing, PenUnderline } from './Pen'
import { PlayerHead, TeamLogo } from './PlayerHead'
import { TeamCrest } from './TeamCrest'
import { WaitingPart } from './Waiting'
import './TeamCard.css'

interface HostProps {
  leagueRef: LeagueRef | null
  creds: Credentials | null
  teams: { id: number; name: string }[]
  myTeamId: number | null
}

/** Cards already seen arriving: popping back to one shows it at rest, not arriving again. */
const arrived = new WeakSet<TeamEntry>()

/** Mounted once by App: the NBA team card ("Floor Light"), opened from search or any team name. */
export function TeamCardHost({ leagueRef, creds, teams, myTeamId }: HostProps) {
  const stack = useTeamStack()
  const client = useQueryClient()
  const leagueKey = leagueRef ? `${leagueRef.leagueId}:${leagueRef.season}` : null
  const last = useRef(leagueKey)
  const ctx = useRef({ leagueRef, creds })
  useEffect(() => {
    ctx.current = { leagueRef, creds }
  })
  useEffect(() => {
    if (last.current !== leagueKey) closeTeamCard() // another league's team card never stays open
    last.current = leagueKey
  }, [leagueKey])
  useEffect(() => {
    if (leagueKey === null) return
    setTeamCardHost({
      prefetch: (abbrev: string) => {
        const { leagueRef: ref, creds: c } = ctx.current
        if (!ref) return
        void client.prefetchQuery(teamQuery(ref, abbrev, c))
        void client.prefetchQuery(tonightQuery(ref, abbrev, c))
      },
    })
    return () => setTeamCardHost(null)
  }, [leagueKey, client])

  const top = stack[stack.length - 1]
  if (!top || !leagueRef || !teamByAbbrev(top.abbrev)) return null
  const below: Below | null =
    stack.length > 1 ? { team: stack[stack.length - 2].abbrev } : top.from ? { player: top.from } : null
  return (
    <TeamSheet
      key={`${leagueKey}:${stack.length}:${top.abbrev}`}
      entry={top}
      below={below}
      leagueRef={leagueRef}
      creds={creds}
      teams={teams}
      myTeamId={myTeamId}
    />
  )
}

/** What Back goes to: the team card below, or the player card this one replaced. */
type Below = { team: string; player?: undefined } | { player: CardPlayer; team?: undefined }

type Filter = 'all' | 'free' | 'yours'

interface Owners {
  myTeamId: number | null
  names: Map<number, string>
  colours: Map<number, string>
}

function TeamSheet({
  entry,
  below,
  leagueRef,
  creds,
  teams,
  myTeamId,
}: Omit<HostProps, 'leagueRef'> & { entry: TeamEntry; below: Below | null; leagueRef: LeagueRef }) {
  const abbrev = entry.abbrev
  const titleId = useId()
  const team = teamByAbbrev(abbrev)!
  const name = teamName(team)
  const dialog = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const tonightRef = useRef<HTMLDivElement>(null)
  const backdrop = useRef<HTMLDivElement>(null)
  const card = usePlayerCard()
  const under = usePlayerCardShown()
  const [pinned, setPinned] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [deep, setDeep] = useState(false)
  const [why, setWhy] = useState<number | null>(null)
  const [arrive] = useState(() => {
    const first = !arrived.has(entry)
    arrived.add(entry)
    return first
  })
  const zone = useMemo(viewerZone, [])

  const info = useQuery(teamQuery(leagueRef, abbrev, creds))
  const tonight = useQuery(tonightQuery(leagueRef, abbrev, creds))
  const index = useQuery({
    queryKey: ['player-index', leagueRef.leagueId, leagueRef.season],
    queryFn: () => fetchPlayerIndex(leagueRef, creds),
    staleTime: 5 * 60_000,
  })
  const game = tonight.data?.game ?? null
  const opp = useQuery({ ...teamQuery(leagueRef, game?.opponent ?? '', creds), enabled: !!game })

  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    const body = document.body.style
    const before = body.overflow
    body.overflow = 'hidden'
    return () => {
      body.overflow = before
    }
  }, [])
  useEscapeLayer(true, backTeamCard)
  // A player card on top takes the swipe; this card waits underneath.
  useSwipeToClose(dialog, backTeamCard, { backdrop, enabled: !under })

  const owners: Owners = useMemo(
    () => ({
      myTeamId,
      names: new Map(teams.map((t) => [t.id, t.name])),
      colours: teamColours(
        teams.map((t) => t.id),
        myTeamId,
      ),
    }),
    [teams, myTeamId],
  )
  const groups = useMemo(
    () => (tonight.data && index.data ? tonightGroups(tonight.data, index.data.players, myTeamId) : null),
    [tonight.data, index.data, myTeamId],
  )
  const [now] = useState(() => Date.now())
  const live = game?.status === 'live'
  const soon = !!game && isTonight(game.start, now)
  const pens = useMemo(
    () => (groups ? penMarks(groups, live, soon) : { underline: null, ring: null }),
    [groups, live, soon],
  )
  const ready = !!groups && !!info.data
  const failed = tonight.isError || index.isError
  const colour = teamColour(abbrev)
  const style = colour ? ({ '--tc-team': colour } as CSSProperties) : undefined

  const onScroll = (e: UIEvent<HTMLDivElement>) => {
    const h = (tonightRef.current?.offsetTop ?? 0) + (tonightRef.current?.offsetHeight ?? 120)
    const next = e.currentTarget.scrollTop > h - 80
    if (next !== pinned) setPinned(next)
  }

  // Keep Tab inside the card while it is open.
  const trap = (e: ReactKeyboardEvent) => {
    if (e.key !== 'Tab' || !dialog.current) return
    const items = [
      ...dialog.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex="0"]'),
    ].filter((el) => el.offsetParent !== null)
    if (!items.length) return
    const first = items[0]
    const lastItem = items[items.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      lastItem.focus()
    } else if (!e.shiftKey && document.activeElement === lastItem) {
      e.preventDefault()
      first.focus()
    }
  }

  const time = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: zone }).format(
      new Date(iso),
    )
  const day = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: zone }).format(
      new Date(iso),
    )

  const record = info.data ? (
    <>
      <b className="tnum">
        {info.data.wins}–{info.data.losses}
      </b>
      {info.data.streak && <> · {streakWords(info.data.streak)}</>}
    </>
  ) : null
  const pinnedLine = game ? (
    <>
      {live ? 'Live' : soon ? 'Tonight' : day(game.start)} <b className="tnum">{time(game.start)}</b>{' '}
      {game.home ? 'vs' : '@'} {game.opponent}
    </>
  ) : (
    record
  )

  const openPlayer = (r: TonightRow) => card?.open({ id: r.id, name: r.name })
  const warmPlayer = (r: TonightRow) => card?.prefetch({ id: r.id, name: r.name })
  const rowProps = { abbrev, owners, pens, why, setWhy, openPlayer, warmPlayer, arrive }

  // Walkout: the bench is everyone outside the five who may play, in minutes order, doubts among them.
  const bench = groups ? [...groups.doubt, ...groups.bench].sort(byMinutes) : []
  const rest = groups ? [...bench, ...groups.out, ...groups.deep] : []
  const counts: Record<Filter, number> = {
    all: rest.length,
    free: rest.filter((r) => r.own === 'free').length,
    yours: rest.filter((r) => r.own === 'yours').length,
  }
  // A segment shows only when it would change what you see.
  const segs = (['free', 'yours'] as const).filter((f) => counts[f] > 0 && counts[f] < counts.all)
  const keep = (r: TonightRow) => filter === 'all' || r.own === filter
  const lit = (rows: TonightRow[]) => rows.filter(keep)

  return createPortal(
    <div className="tc-layer" inert={under}>
      <div ref={backdrop} className="tc-backdrop" onClick={closeTeamCard} aria-hidden="true" />
      <div
        ref={dialog}
        className={['tc-sheet', under && 'tc-under', arrive && 'tc-arr'].filter(Boolean).join(' ')}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={trap}
        style={style}
      >
        <div className="tc-grab" aria-hidden="true" />
        <div className={pinned ? 'tc-bar tc-pinned' : 'tc-bar'}>
          {below && <BackButton below={below} />}
          <span className="tc-disc">
            <TeamLogo abbrev={abbrev} size={below ? 40 : 48} fallback />
          </span>
          <div className="tc-who">
            <h2 id={titleId} ref={heading} className="tc-name" tabIndex={-1} data-part-lamp="">
              {name}
            </h2>
            <div className="tc-form">
              <span className="tc-f1">{record ?? ' '}</span>
              <span className="tc-f2">{pinnedLine}</span>
            </div>
          </div>
          <button type="button" className="tc-close" aria-label="Close team card" onClick={closeTeamCard}>
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path d="M4.5 4.5l9 9M13.5 4.5l-9 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="tc-scroll" onScroll={onScroll}>
          {failed ? (
            <div className="tc-error">
              <p>Couldn&apos;t load who plays.</p>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  void tonight.refetch()
                  void index.refetch()
                }}
              >
                Try again
              </button>
            </div>
          ) : !ready ? (
            <div className="tc-wait">
              <WaitingPart label={`Loading ${name}`} className="tc-wait-scene" />
            </div>
          ) : (
            <div className="tc-inner">
              <Tonight
                ref={tonightRef}
                game={game}
                live={live}
                soon={soon}
                now={now}
                time={time}
                day={day}
                opp={opp.data}
              />

              {tonight.data?.five && groups.five.length > 0 ? (
                <section aria-labelledby={`${titleId}-five`}>
                  <h3 id={`${titleId}-five`} className="sr-only">
                    Starting five
                  </h3>
                  <div className="tc-stagehead tc-ar">
                    <Stages stage={tonight.data.five.stage} />
                    <span className="tc-checked">{checkedText(tonight.data.checked_at, now)}</span>
                  </div>
                  <Tunnel rows={groups.five} stage={tonight.data.five.stage} {...rowProps} />
                  {groups.inactive.length > 0 && (
                    <Group title="Inactive" rows={groups.inactive} start={5} {...rowProps} />
                  )}
                </section>
              ) : (
                <p className="tc-quiet">No starting five yet this season.</p>
              )}

              {rest.length > 0 && (
                <>
                  {segs.length > 0 && (
                    <div className="tc-filter" role="group" aria-label="Who has them">
                      {(['all', ...segs] as Filter[]).map((f) => (
                        <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                          {f === 'all' ? 'All' : f === 'free' ? 'Free Agents' : 'Yours'}
                          <span className="tc-n tnum">{counts[f]}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {lit(bench).length > 0 && <Group title="Bench" rows={lit(bench)} start={6} {...rowProps} />}
                  {lit(groups.deep).length > 0 && (
                    <>
                      <button type="button" className="tc-deep" aria-expanded={deep} onClick={() => setDeep((d) => !d)}>
                        Deep Bench <span className="tc-n tnum">{lit(groups.deep).length}</span>
                        <CaretDown size={16} weight="bold" aria-hidden="true" />
                      </button>
                      {deep && (
                        <ul className="tc-rows tc-deep-rows">
                          {lit(groups.deep).map((r, i) => (
                            <Row key={r.id} r={r} i={i} {...rowProps} arrive={false} />
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                  {lit(groups.out).length > 0 && (
                    <div className="tc-outband">
                      <Group title="Sidelined" rows={lit(groups.out)} start={5} {...rowProps} />
                    </div>
                  )}
                </>
              )}

              {info.data && info.data.latest.length > 0 && <LastFive games={info.data.latest} day={day} />}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

/** "W2" -> "Won 2". */
function streakWords(s: string): string {
  const n = s.slice(1)
  return s.startsWith('W') ? `Won ${n}` : `Lost ${n}`
}

function checkedText(at: string, now: number): string {
  const m = Math.max(0, Math.round((now - Date.parse(at)) / 60000))
  return m < 1 ? 'checked just now' : `checked ${m} min ago`
}

function BackButton({ below }: { below: Below }) {
  const label = below.team ? `Back to ${teamName(teamByAbbrev(below.team)!)}` : `Back to ${below.player!.name}`
  return (
    <button type="button" className="tc-back" aria-label={label} onClick={backTeamCard}>
      <CaretLeft size={18} weight="bold" aria-hidden="true" />
      {below.team ? (
        <TeamLogo abbrev={below.team} size={24} fallback />
      ) : (
        <PlayerHead player={below.player!} size={24} />
      )}
    </button>
  )
}

function Tonight({
  ref,
  game,
  live,
  soon,
  now,
  time,
  day,
  opp,
}: {
  ref: React.Ref<HTMLDivElement>
  game: { start: string; home: boolean; opponent: string; opponent_name: string } | null
  live: boolean
  soon: boolean
  now: number
  time: (iso: string) => string
  day: (iso: string) => string
  opp: NbaTeamInfo | undefined
}) {
  if (!game)
    return (
      <div ref={ref} className="tc-tonight tc-ar">
        <div className="tc-k">
          <span className="tc-dot tc-hollow" aria-hidden="true" />
          <b>No games left</b>
        </div>
      </div>
    )
  const until = untilText(game.start, now)
  return (
    <div ref={ref} className="tc-tonight tc-ar">
      <div className="tc-k">
        <span className={soon || live ? 'tc-dot' : 'tc-dot tc-hollow'} aria-hidden="true" />
        <b>{live ? 'Live' : soon ? 'Tonight' : 'No game today'}</b>
        <span>· {soon || live ? (game.home ? 'Home' : 'Away') : `next ${game.home ? 'home' : 'away'}`}</span>
      </div>
      <div className="tc-opp">
        <div className="tc-opp-1">
          <span className="tc-vs">{game.home ? 'vs' : '@'}</span>
          <NbaTeamLink abbrev={game.opponent} logo={32} className="tc-opp-link" />
        </div>
        {opp && (
          <div className="tc-opp-rec">
            <b className="tnum">
              {opp.wins}–{opp.losses}
            </b>
            {opp.streak && <> · {streakWords(opp.streak)}</>}
          </div>
        )}
      </div>
      <div className="tc-tip">
        <div className="tc-t tnum">{time(game.start)}</div>
        <div className="tc-s">
          {live ? (
            'tipped off'
          ) : soon && until ? (
            <>
              in <b className="tnum">{until}</b>
            </>
          ) : (
            day(game.start)
          )}
        </div>
      </div>
    </div>
  )
}

function Stages({ stage }: { stage: string }) {
  const at = STAGES.findIndex((s) => s.id === stage)
  return (
    <ol className="tc-stages tc-ar" aria-label="Starting five">
      {STAGES.map((s, i) => (
        <li
          key={s.id}
          className={i < at ? 'tc-st tc-done' : i === at ? 'tc-st tc-now' : 'tc-st tc-todo'}
          aria-current={i === at ? 'step' : undefined}
        >
          {s.label}
        </li>
      ))}
    </ol>
  )
}

interface RowCtx {
  abbrev: string
  owners: Owners
  pens: { underline: number | null; ring: number | null }
  why: number | null
  setWhy: (id: number | null) => void
  openPlayer: (r: TonightRow) => void
  warmPlayer: (r: TonightRow) => void
  arrive: boolean
}

function Group({ title, rows, start, ...ctx }: RowCtx & { title: string; rows: TonightRow[]; start: number }) {
  const id = useId()
  return (
    <section className="tc-group" aria-labelledby={id}>
      <div className="tc-bhead">
        <h3 id={id} className="tc-sec">
          {title} <span className="tc-n tnum">{rows.length}</span>
        </h3>
        <span className="tc-ch-h" aria-hidden="true">
          <span>Min</span>
          <span>Rostered</span>
        </span>
      </div>
      <ul className="tc-rows">
        {rows.map((r, i) => (
          <Row key={r.id} r={r} i={start + i} {...ctx} />
        ))}
      </ul>
    </section>
  )
}

function OwnerMark({ own, ownerId, owners }: { own: Own; ownerId: number | null; owners: Owners }) {
  if (own === 'yours')
    return (
      <span className="tc-own tc-own-you">
        <User size={14} weight="bold" aria-hidden="true" />
        Yours
      </span>
    )
  if (own === 'free')
    return (
      <span className="tc-own tc-own-fa">
        <Plus size={13} weight="bold" aria-hidden="true" />
        Free agent
      </span>
    )
  const name = owners.names.get(ownerId!) ?? `Team ${ownerId}`
  return (
    <span className="tc-own">
      <TeamCrest name={name} colour={owners.colours.get(ownerId!)} size={16} />
      {name}
    </span>
  )
}

const pctText = (v: number) =>
  v >= 99.5 && v < 100 ? v.toFixed(1) : v < 10 ? (v < 0.05 ? '0' : v.toFixed(1)) : String(Math.round(v))

function rowWords(r: TonightRow, owners: Owners): string {
  const own =
    r.own === 'yours'
      ? 'yours'
      : r.own === 'free'
        ? 'free agent'
        : `on ${owners.names.get(r.ownerId!) ?? `team ${r.ownerId}`}`
  const state =
    r.kind === 'plays'
      ? 'plays'
      : r.kind === 'sat'
        ? `missed ${r.missed} in a row`
        : r.kind === 'inactive'
          ? 'inactive'
          : `${(r.tag ?? 'out').toLowerCase()}${r.chance != null ? `, ${chanceText(r.chance)} to play` : ''}`
  const mins = r.minutes != null ? `, ${r.minutes} minutes` : ''
  return `${r.name}, ${r.pos}, ${own}, ${state}${mins}, ${pctText(r.rostered)}% rostered`
}

function Row({ r, i, abbrev, owners, why, setWhy, openPlayer, warmPlayer }: RowCtx & { r: TonightRow; i: number }) {
  const basisId = useId()
  const numbered = r.chance != null && (r.kind === 'doubt' || r.kind === 'out')
  const open = why === r.id
  const bits = statusBits(r)
  // A free agent who plays tonight is something to act on: his name reads in full ink.
  const ink = r.own === 'free' && (r.kind === 'plays' || r.kind === 'doubt')
  return (
    <li className={`tc-row tc-${r.kind}${ink ? ' tc-ink' : ''}`} style={{ '--i': i } as CSSProperties}>
      <button
        type="button"
        className="tc-hit tc-ar"
        aria-haspopup="dialog"
        aria-label={rowWords(r, owners)}
        onClick={() => openPlayer(r)}
        onMouseEnter={() => warmPlayer(r)}
        onPointerDown={() => warmPlayer(r)}
      >
        <span className={r.kind === 'out' || r.kind === 'inactive' ? 'tc-face tc-dim' : 'tc-face'}>
          <PlayerHead player={{ id: r.id, name: r.name }} size={44} team={abbrev} />
        </span>
        <span className="tc-txt">
          <span className="tc-nm">{r.name}</span>
          <span className="tc-l2">
            <span className="tc-it">{r.pos}</span>
            {bits.map((b, k) => (
              <span key={k} className="tc-it">
                {b}
              </span>
            ))}
            <span className="tc-it">
              <OwnerMark own={r.own} ownerId={r.ownerId} owners={owners} />
            </span>
          </span>
        </span>
        <span className="tc-nums">
          <span className="tc-mrow">
            <span className="tc-strip" style={{ '--m': Math.min(1, (r.minutes ?? 0) / 40) } as CSSProperties} />
            <span
              className={r.minutes == null ? 'tc-m tnum tc-none' : r.kind === 'sat' ? 'tc-m tnum tc-weak' : 'tc-m tnum'}
            >
              {r.minutes != null ? r.minutes.toFixed(1) : '–'}
            </span>
          </span>
          <span className="tc-r tnum">{pctText(r.rostered)}%</span>
        </span>
      </button>
      {numbered && (
        <button
          type="button"
          className="tc-pin"
          style={{ '--c': r.chance } as CSSProperties}
          aria-expanded={open}
          aria-controls={basisId}
          aria-label={`${r.name}: ${chanceText(r.chance!)} to play, why`}
          onClick={() => setWhy(open ? null : r.id)}
        >
          <span className="tnum">{chanceText(r.chance!)}</span>
        </button>
      )}
      {numbered && open && (
        <p id={basisId} className="tc-basis">
          {r.basis}
          {r.news && <span className="tc-src">ESPN: {r.news}</span>}
        </p>
      )}
    </li>
  )
}

/** Status words for a row: the tag, games missed in a row, or "played 2 of 10" for a healthy
 *  player who keeps sitting. */
function statusBits(r: TonightRow): React.ReactNode[] {
  const bits: React.ReactNode[] = []
  if (r.kind === 'doubt') bits.push(<b key="t">{r.tag}</b>)
  if (r.kind === 'out') bits.push(<b key="t">{r.tag === 'Suspended' ? 'Suspended' : 'Out'}</b>)
  if (r.kind === 'inactive') bits.push(<b key="t">Inactive</b>)
  if (r.kind === 'sat') {
    bits.push(<b key="m">Missed {r.missed}</b>)
    bits.push(
      <span key="p" className="tc-nw">
        played {r.played} of {r.games}
      </span>,
    )
  } else if (r.missed > 0 && r.kind !== 'inactive') bits.push(<span key="m">Missed {r.missed}</span>)
  return bits
}

/** The walkout: tonight's five in five doors under one lamp. The lamp burns as bright as the five is
 *  sure (last game, expected, confirmed); each door's light falls as far as its man is sure to play.
 *  A door is his card; the edge of a light that stops short is a button for why. */
function Tunnel({
  rows,
  stage,
  abbrev,
  owners,
  pens,
  why,
  setWhy,
  openPlayer,
  warmPlayer,
  arrive,
}: RowCtx & { rows: TonightRow[]; stage: string }) {
  const names = rows.map((r) => r.name)
  const opened = rows.find((r) => r.id === why)
  const basisId = useId()
  return (
    <>
      <ol className={`tc-tunnel tc-stage-${stage}`} style={{ '--lamp-on': STAGE_LAMP[stage] ?? 1 } as CSSProperties}>
        {rows.map((r, i) => {
          const c = doorLight(r)
          const numbered = r.chance != null && (r.kind === 'doubt' || r.kind === 'out')
          const label = doorName(r.name, names)
          const edge = numbered ? (
            <>
              <span className="tc-et">{tagShort(r.tag)}</span>
              <span className="tc-etl">{r.tag}</span>
              <span className="tc-ep tnum">{chanceText(r.chance!)}</span>
            </>
          ) : null
          return (
            <li key={r.id} className={`tc-dr tc-${r.kind}`} style={{ '--i': i, '--c': c } as CSSProperties}>
              <button
                type="button"
                className="tc-dhit"
                aria-haspopup="dialog"
                aria-label={rowWords(r, owners)}
                onClick={() => openPlayer(r)}
                onMouseEnter={() => warmPlayer(r)}
                onPointerDown={() => warmPlayer(r)}
              >
                <span className="tc-din" aria-hidden="true">
                  {c > 0 && <span className="tc-shaft" />}
                  {r.kind === 'plays' && <span className="tc-floorlit" />}
                  {c > 0 && c < 1 && <span className="tc-edge" />}
                </span>
                <span className="tc-vname" aria-hidden="true">
                  <span className="tc-vtxt">
                    {pens.underline === r.id ? (
                      <PenUnderline seed={r.id % 97} delay={arrive ? 1200 : 0}>
                        {label}
                      </PenUnderline>
                    ) : (
                      label
                    )}
                  </span>
                </span>
                <span className={r.kind === 'plays' ? 'tc-dface' : 'tc-dface tc-shade'} aria-hidden="true">
                  <PlayerHead player={{ id: r.id, name: r.name }} size={40} team={abbrev} />
                </span>
                <span className="tc-dfoot" aria-hidden="true">
                  <span className="tc-dpos">{r.pos}</span>
                  <DoorOwner own={r.own} ownerId={r.ownerId} owners={owners} />
                </span>
                <span className="tc-dmin tnum" aria-hidden="true">
                  {r.minutes != null ? r.minutes.toFixed(1) : '–'}
                  <small> min</small>
                </span>
              </button>
              {numbered && (
                <button
                  type="button"
                  className={c < 0.26 ? 'tc-dedge tc-below' : 'tc-dedge'}
                  aria-expanded={why === r.id}
                  aria-controls={basisId}
                  aria-label={`${r.name}: ${chanceText(r.chance!)} to play, why`}
                  onClick={() => setWhy(why === r.id ? null : r.id)}
                >
                  {pens.ring === r.id ? (
                    <PenRing seed={r.id % 89} delay={arrive ? 1160 : 0}>
                      {edge}
                    </PenRing>
                  ) : (
                    edge
                  )}
                </button>
              )}
            </li>
          )
        })}
      </ol>
      {opened && opened.basis && (
        <p id={basisId} className="tc-basis tc-dbasis">
          <b>{opened.name}</b> {opened.basis}
          {opened.news && <span className="tc-src">ESPN: {opened.news}</span>}
        </p>
      )}
    </>
  )
}

/** A door's owner, small: your gold person, a manager's crest, or a plus for a free agent. Named
 *  for screen readers in the door's label. */
function DoorOwner({ own, ownerId, owners }: { own: Own; ownerId: number | null; owners: Owners }) {
  if (own === 'yours') return <User className="tc-down tc-own-you" size={16} weight="bold" />
  if (own === 'free') return <Plus className="tc-down" size={16} weight="bold" />
  const name = owners.names.get(ownerId!) ?? `Team ${ownerId}`
  return <TeamCrest name={name} colour={owners.colours.get(ownerId!)} size={18} />
}

function LastFive({ games, day }: { games: TeamResult[]; day: (iso: string) => string }) {
  return (
    <section className="tc-last5" aria-label="Last 5">
      <h3 className="tc-sec">Last 5</h3>
      <ol className="tc-l5">
        {[...games].reverse().map((g) => {
          const by = g.points - g.opponent_points
          return (
            <li
              key={g.game_id}
              className="tc-g"
              aria-label={`${g.won ? 'Won' : 'Lost'} ${g.points}–${g.opponent_points} ${g.home ? 'against' : 'at'} ${g.opponent_name}`}
            >
              <span className="tc-gd">{day(g.start).replace(/^\w+ /, '')}</span>
              <NbaTeamLink abbrev={g.opponent} logo={22} className="tc-gl" label={`${g.opponent_name}, team card`}>
                <span className="tc-at">{g.home ? 'vs' : '@'}</span> {g.opponent}
              </NbaTeamLink>
              <span className="tc-res" aria-hidden="true">
                {g.won ? <i className="tc-wdot" /> : <i className="tc-lx" />}
                <span className="tnum">{by > 0 ? `+${by}` : `−${-by}`}</span>
              </span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
