import { ArrowDownLeft, ArrowsLeftRight, ArrowUpRight, User, UserPlus } from '@phosphor-icons/react'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type {
  AnalysisReport,
  FantasyTeamCard,
  LeagueRef,
  ManagerStyleRow,
  OverviewTeam,
  PlayerRef,
  TeamCardPlayer,
  TeamCardWeek,
  TradeIdea,
} from '../api/client'
import type { Credentials } from '../lib/credentials'
import { useEscapeLayer } from '../lib/escapeStack'
import { initials, teamColours } from '../lib/league'
import {
  bestIdea,
  catWeeks,
  closeManagerCard,
  ideaCat,
  lanes as laneRows,
  nextMeeting,
  openManagerCard,
  ordinal,
  railWeeks,
  rankReach,
  rankWeight,
  setManagerCardHosted,
  teamCardQuery,
  totalText,
  useManagerCardOpen,
  useTradeChecker,
  weekOutcome,
  weekTally,
  winShifts,
  type Lane,
} from '../lib/managerCard'
import { ACTIVITY_LABEL, LINEUP_LABEL } from '../lib/managerStyles'
import { DEEP } from '../lib/matchupStage'
import { usePlayerCardShown } from '../lib/playerCard'
import type { StatLine } from '../lib/statLine'
import { useSwipeToClose } from '../lib/swipeToClose'
import { useManagerStyles } from '../lib/useManagerStyles'
import { AcceptChance } from './AcceptChance'
import { PenCorrection, PenPage, PenRing, PenUnderline } from './Pen'
import { PlayerLink } from './PlayerCard'
import { PlayerHead } from './PlayerHead'
import { InjuryTag } from './PlayerSearch'
import { StatHead, StatRow, StatSheet, StatWho } from './StatSheet'
import { TeamCrest } from './TeamCrest'
import './ManagerCard.css'

interface HostProps {
  leagueRef: LeagueRef | null
  creds: Credentials | null
  teams: OverviewTeam[]
  myTeamId: number | null
  /** The analysis on screen, for our trade idea with this team. */
  report: AnalysisReport | null
  /** The analysis is still running: the trade idea says so instead of disappearing. */
  running: boolean
  /** How many teams make the playoffs, for the line on the standings ladder. */
  playoffTeams?: number | null
}

/** Mounted once by App: the team & manager card any fantasy team name opens. */
export function ManagerCardHost(props: HostProps) {
  const { leagueRef, teams } = props
  const teamId = useManagerCardOpen()
  const leagueKey = leagueRef ? `${leagueRef.leagueId}:${leagueRef.season}` : null
  const last = useRef(leagueKey)
  useEffect(() => {
    if (last.current !== leagueKey) closeManagerCard() // another league's card never stays open
    last.current = leagueKey
  }, [leagueKey])
  useEffect(() => {
    setManagerCardHosted(leagueKey !== null)
    return () => setManagerCardHosted(false)
  }, [leagueKey])
  const team = teamId == null ? undefined : teams.find((t) => t.id === teamId)
  if (!leagueRef || !team) return null
  return <ManagerSheet key={`${leagueKey}:${team.id}`} {...props} leagueRef={leagueRef} team={team} />
}

type Tab = 'scout' | 'rotation' | 'office'

const TABS: { id: Tab; label: string }[] = [
  { id: 'scout', label: 'Scouting' },
  { id: 'rotation', label: 'Rotation' },
  { id: 'office', label: 'Front Office' },
]

const ROLE_WORD: Record<TeamCardPlayer['role'], string> = {
  starter: 'starting',
  bench: 'bench',
  ir: 'IR',
}

function ManagerSheet({
  leagueRef,
  creds,
  teams,
  myTeamId,
  report,
  running,
  playoffTeams,
  team,
}: HostProps & { leagueRef: LeagueRef; team: OverviewTeam }) {
  const titleId = useId()
  const tabIds = useId()
  const dialog = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const backdrop = useRef<HTMLDivElement>(null)
  const under = usePlayerCardShown()
  const own = myTeamId === team.id
  const [tab, setTab] = useState<Tab>('scout')

  const q = useQuery(teamCardQuery(leagueRef, team.id, creds))
  const mineQ = useQuery({
    ...teamCardQuery(leagueRef, myTeamId ?? 0, creds),
    enabled: myTeamId != null && !own,
  })
  const styles = useManagerStyles(leagueRef, creds)

  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    const body = document.body.style
    const before = body.overflow
    body.overflow = 'hidden'
    return () => {
      body.overflow = before
    }
  }, [])
  useEscapeLayer(true, closeManagerCard)
  // A player card on top takes the swipe; this one waits underneath.
  useSwipeToClose(dialog, closeManagerCard, { backdrop, enabled: !under })

  const colours = useMemo(
    () =>
      teamColours(
        teams.map((t) => t.id),
        myTeamId,
      ),
    [teams, myTeamId],
  )
  const names = useMemo(() => new Map(teams.map((t) => [t.id, t.name])), [teams])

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
  const onTabKey = (e: ReactKeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    const i = TABS.findIndex((t) => t.id === tab)
    const next = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length]
    setTab(next.id)
    document.getElementById(`${tabIds}-${next.id}`)?.focus()
  }

  const card = q.data
  const idea = own ? null : bestIdea(report, team.id)
  const styleRow = (id: number) => styles.data?.teams.find((t) => t.team_id === id) ?? null

  return createPortal(
    <div className="mg-layer" inert={under}>
      <div ref={backdrop} className="mg-backdrop" onClick={closeManagerCard} aria-hidden="true" />
      <div
        ref={dialog}
        className={under ? 'mg-sheet mg-under' : 'mg-sheet'}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={trap}
      >
        <PenPage>
          <div className="mg-scroll">
            <div className="mg-grab" aria-hidden="true" />
            <header className="mg-bar">
              <span className="mg-crest">
                <TeamCrest name={team.name} colour={colours.get(team.id)} size={44} />
              </span>
              <div className="mg-who">
                {card?.manager && (
                  <span className="mg-mgr">
                    <User size={16} aria-hidden="true" />
                    <span className="sr-only">Manager </span>
                    {card.manager}
                  </span>
                )}
                <h2 id={titleId} ref={heading} className="mg-name" tabIndex={-1}>
                  {team.name}
                </h2>
              </div>
              <button type="button" className="mg-close" aria-label="Close team card" onClick={closeManagerCard}>
                <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                  <path d="M4.5 4.5l9 9M13.5 4.5l-9 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
            </header>

            <Facts
              team={team}
              teams={teams}
              card={card}
              names={names}
              colours={colours}
              myTeamId={myTeamId}
              playoffTeams={playoffTeams ?? null}
            />

            <div className="mg-tabs" role="tablist" aria-label="Team card" onKeyDown={onTabKey}>
              {TABS.map((t) => (
                <button
                  key={t.id}
                  id={`${tabIds}-${t.id}`}
                  type="button"
                  role="tab"
                  className="mg-tab"
                  aria-selected={tab === t.id}
                  aria-controls={`${tabIds}-${t.id}-panel`}
                  tabIndex={tab === t.id ? 0 : -1}
                  onClick={() => setTab(t.id)}
                >
                  {t.label}
                  <i className="mg-lamp" aria-hidden="true" />
                </button>
              ))}
            </div>

            <div
              key={tab}
              className="mg-panel"
              role="tabpanel"
              id={`${tabIds}-${tab}-panel`}
              aria-labelledby={`${tabIds}-${tab}`}
              data-tab={tab}
            >
              {q.isError ? (
                <div className="mg-error">
                  <p>Couldn&apos;t load this team.</p>
                  <button type="button" className="secondary" onClick={() => void q.refetch()}>
                    Try again
                  </button>
                </div>
              ) : tab === 'scout' ? (
                <Scouting
                  team={team}
                  card={card}
                  own={own}
                  myTeamId={myTeamId}
                  colours={colours}
                  names={names}
                  idea={idea}
                  running={running && !idea && !own && myTeamId != null}
                />
              ) : tab === 'rotation' ? (
                <Rotation card={card} />
              ) : (
                <FrontOffice
                  team={team}
                  card={card}
                  mine={own ? null : (mineQ.data ?? null)}
                  myTeamId={myTeamId}
                  colours={colours}
                  names={names}
                  theirStyle={styleRow(team.id)}
                  myStyle={own || myTeamId == null ? null : styleRow(myTeamId)}
                  stylesPending={styles.isPending && styles.fetchStatus !== 'idle'}
                />
              )}
            </div>
          </div>
        </PenPage>
      </div>
    </div>,
    document.body,
  )
}

/** Four plain figures with their unit, then this week's matchup. */
/**
 * Where they stand: one notch per team, first on the left, the playoff line as a gap. Their notch stands
 * tall under its place ("2nd"); a bracket from first place to it carries the games back (for the leader,
 * from it to second: games ahead).
 */
function Ladder({
  seed,
  teams,
  cut,
  gap,
  mine,
}: {
  seed: number
  teams: number
  cut: number | null
  gap: number | null
  mine: boolean
}) {
  const n = Math.max(teams, seed)
  const [num, suf] = ordinal(seed)
  const from = 1
  const to = seed === 1 ? 2 : seed
  const said = `${num}${suf} of ${n}${
    gap ? `, ${fmtBack(gap)} ${seed === 1 ? 'games ahead of second' : 'games back of first'}` : ''
  }${cut ? `, top ${cut} make the playoffs` : ''}`
  return (
    <div className="mg-ladder" role="img" aria-label={said} style={{ '--n': n, '--at': seed } as CSSProperties}>
      <b className="mg-ord num" aria-hidden="true">
        {num}
        <sup>{suf}</sup>
        <span className="mg-of">of {n}</span>
      </b>
      <ol className="mg-seats" aria-hidden="true">
        {Array.from({ length: n }, (_, i) => i + 1).map((k) => (
          <li
            key={k}
            className={[
              'mg-seat',
              k === seed && (mine ? 'mg-seat-me' : 'mg-seat-them'),
              cut != null && k === cut + 1 && 'mg-seat-cut',
              cut != null && k > cut && 'mg-seat-out',
            ]
              .filter(Boolean)
              .join(' ')}
            style={{ '--k': k } as CSSProperties}
          />
        ))}
      </ol>
      {gap != null && gap > 0 && to > from && (
        <span className="mg-gap" aria-hidden="true" style={{ '--from': from, '--to': to } as CSSProperties}>
          <i className="mg-gap-line" />
          <span className="mg-gap-n num">
            {fmtBack(gap)} {seed === 1 ? 'ahead' : 'back'}
          </span>
        </span>
      )}
    </div>
  )
}

function Facts({
  team,
  teams,
  card,
  names,
  colours,
  myTeamId,
  playoffTeams,
}: {
  team: OverviewTeam
  teams: OverviewTeam[]
  card: FantasyTeamCard | undefined
  names: Map<number, string>
  colours: Map<number, string>
  myTeamId: number | null
  playoffTeams: number | null
}) {
  const seed = card?.seed ?? team.seed
  const wins = card?.wins ?? team.wins
  const losses = card?.losses ?? team.losses
  const ties = card?.ties ?? team.ties
  const gb = card ? card.games_back : team.games_back
  // The leader is "ahead" of second place by second place's games back.
  const ahead =
    seed === 1 ? teams.filter((t) => t.id !== team.id).reduce((m, t) => Math.min(m, t.games_back ?? 99), 99) : null
  const run = card?.streak ?? 0
  const live = card?.weeks.find((w) => w.state === 'live') ?? null
  const played = wins + losses + ties
  return (
    <div className="mg-facts">
      {seed != null && (
        <Ladder
          seed={seed}
          teams={teams.length}
          cut={playoffTeams}
          gap={seed === 1 ? (ahead != null && ahead < 99 ? ahead : null) : (gb ?? null)}
          mine={team.id === myTeamId}
        />
      )}
      <div className="mg-rec">
        <b className="num">
          <span className="sr-only">Category record </span>
          {wins}–{losses}–{ties}
        </b>
        {played > 0 && (
          <i className="mg-rec-bar" aria-hidden="true">
            <i className="mg-rec-w" style={{ flexGrow: wins }} />
            {ties > 0 && <i className="mg-rec-t" style={{ flexGrow: ties }} />}
            <i className="mg-rec-l" style={{ flexGrow: losses }} />
          </i>
        )}
        <span aria-hidden="true">cat record</span>
      </div>
      {run !== 0 && (
        <b
          className={`mg-stamp ${run > 0 ? 'mg-stamp-w' : 'mg-stamp-l'}`}
          title={`${run > 0 ? 'Won' : 'Lost'} ${Math.abs(run)} in a row`}
        >
          <span aria-hidden="true">
            {run > 0 ? 'W' : 'L'}
            {Math.abs(run)}
          </span>
          <span className="sr-only">
            {run > 0 ? 'Won' : 'Lost'} {Math.abs(run)} weeks in a row
          </span>
        </b>
      )}
      {live && (
        <p className="mg-now">
          <i className="mg-dot" aria-hidden="true" />
          <span>Week {live.week} vs</span>
          <TeamLinkInline id={live.opponent_id} names={names} colours={colours} myTeamId={myTeamId} />
          <b className="num mg-sc">
            {live.wins}–{live.losses}
            {live.ties > 0 && live.wins + live.losses > 0 ? `–${live.ties}` : ''}
          </b>
        </p>
      )}
    </div>
  )
}

function fmtBack(n: number) {
  return n.toFixed(1).replace(/\.0$/, '')
}

/** Another team named inside the card: its crest and name, opening that team's card in place. */
function TeamLinkInline({
  id,
  names,
  colours,
  myTeamId,
  short = false,
}: {
  id: number
  names: Map<number, string>
  colours: Map<number, string>
  myTeamId: number | null
  short?: boolean
}) {
  const name = names.get(id) ?? `Team ${id}`
  return (
    <button type="button" className="mg-tlink" aria-haspopup="dialog" onClick={() => openManagerCard(id)}>
      <TeamCrest name={name} colour={colours.get(id)} size={20} />
      <span className={short ? 'sr-only' : undefined}>{id === myTeamId ? 'You' : name}</span>
      {short && <span aria-hidden="true">{initials(name)}</span>}
    </button>
  )
}

function Scouting({
  team,
  card,
  own,
  myTeamId,
  colours,
  names,
  idea,
  running,
}: {
  team: OverviewTeam
  card: FantasyTeamCard | undefined
  own: boolean
  myTeamId: number | null
  colours: Map<number, string>
  names: Map<number, string>
  idea: TradeIdea | null
  running: boolean
}) {
  const [hot, setHot] = useState<string | null>(null)
  const [week, setWeek] = useState<number | null>(null)
  const solo = own || myTeamId == null
  const rows = useMemo(() => (card ? laneRows(card, solo ? null : myTeamId) : []), [card, solo, myTeamId])
  const shown = card ? railWeeks(card.weeks) : []
  const picked = week == null ? null : (card?.weeks.find((w) => w.week === week) ?? null)
  const ringCat = ideaCat(idea)
  const side = !!idea || running
  return (
    <div className={side ? 'mg-scout mg-has-side' : 'mg-scout'}>
      <Stage
        team={team}
        rows={rows}
        teams={card?.categories[0]?.teams.length ?? 0}
        solo={solo}
        myTeamId={myTeamId}
        names={names}
        colours={colours}
        loading={!card}
        hot={hot}
        onHot={setHot}
        week={picked}
        ringCat={ringCat}
      />
      {idea ? (
        <TradeIdeaBlock idea={idea} team={team} />
      ) : running ? (
        <section className="mg-trade" aria-label="Trade idea">
          <div className="mg-tr-head">
            <h3>Trade idea</h3>
            <span className="mg-wait">
              <i className="mg-ring" aria-hidden="true" />
              Still running
            </span>
          </div>
          <div className="mg-tr-sides" aria-hidden="true">
            <span className="mg-hollow" />
            <span className="mg-hollow" />
          </div>
        </section>
      ) : null}
      {card && (
        <Weeks
          card={card}
          weeks={shown}
          names={names}
          colours={colours}
          myTeamId={myTeamId}
          hot={hot}
          week={week}
          onWeek={(w) => setWeek((cur) => (cur === w ? null : w))}
        />
      )}
    </div>
  )
}

/** Their wall on the left, yours on the right, nine lanes between: light comes through the better side. */
function Stage({
  team,
  rows,
  teams,
  solo,
  myTeamId,
  names,
  colours,
  loading,
  hot,
  onHot,
  week,
  ringCat,
}: {
  team: OverviewTeam
  rows: Lane[]
  teams: number
  solo: boolean
  myTeamId: number | null
  names: Map<number, string>
  colours: Map<number, string>
  loading: boolean
  hot: string | null
  onHot: (cat: string | null) => void
  week: TeamCardWeek | null
  ringCat: string | null
}) {
  const mineName = myTeamId != null ? (names.get(myTeamId) ?? 'You') : 'You'
  const shownRows: Lane[] = loading
    ? ['FG%', 'FT%', '3PM', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PTS'].map((cat) => ({
        cat,
        lowerBetter: cat === 'TO',
        theirs: null,
        mine: null,
        theirRank: null,
        myRank: null,
        leader: 'none',
        reach: 0,
        margin: '',
        good: null,
      }))
    : rows
  return (
    <section
      className={['mg-stage', solo && 'mg-solo', loading && 'mg-loading'].filter(Boolean).join(' ')}
      aria-label={solo ? 'Season rank in each category' : `Season totals against ${mineName}`}
    >
      <div className="mg-st-head" aria-hidden="true">
        <TeamCrest name={team.name} colour={colours.get(team.id)} size={26} />
        {!solo && myTeamId != null && <TeamCrest name={mineName} colour={colours.get(myTeamId)} size={26} />}
      </div>
      <div
        className={['mg-lanes', hot && 'mg-pointing', week && 'mg-weekview'].filter(Boolean).join(' ')}
        onPointerLeave={(e) => e.pointerType === 'mouse' && onHot(null)}
      >
        {shownRows.map((r, i) => {
          const reach = solo ? rankReach(r.theirRank, teams) : r.reach
          const lead = solo ? 'a' : r.leader === 'a' || r.leader === 'b' ? r.leader : null
          const result = week?.cats?.[r.cat]
          const label = solo
            ? `${r.cat}: ${r.theirRank ? `${ordinal(r.theirRank).join('')} of ${teams}` : 'no total yet'}, ${totalText(r.cat, r.theirs)}`
            : `${r.cat}: ${team.name} ${r.theirRank ? ordinal(r.theirRank).join('') : '–'} (${totalText(r.cat, r.theirs)}), you ${
                r.myRank ? ordinal(r.myRank).join('') : '–'
              } (${totalText(r.cat, r.mine)})${r.margin ? `, ${r.margin} from your seat` : ''}`
          return (
            <button
              key={r.cat}
              type="button"
              className={['mg-lane', hot === r.cat && 'mg-hot', reach >= DEEP && 'mg-deep'].filter(Boolean).join(' ')}
              data-lead={lead ?? undefined}
              data-good={r.good == null ? undefined : r.good ? '1' : '0'}
              style={{ '--s': reach, '--i': i } as CSSProperties}
              aria-pressed={hot === r.cat}
              aria-label={label}
              onPointerEnter={(e) => e.pointerType === 'mouse' && onHot(r.cat)}
              onClick={() => onHot(hot === r.cat ? null : r.cat)}
            >
              <Side rank={r.theirRank} total={totalText(r.cat, r.theirs)} teams={teams} cls="mg-a" />
              <i className="mg-wall mg-wall-a" aria-hidden="true" />
              <span className="mg-fl" aria-hidden="true">
                <span className="mg-half mg-half-a">
                  {lead === 'a' && (
                    <>
                      <i className="mg-shaft" />
                      <i className="mg-edge" />
                      {!solo && <b className="mg-mg num">{r.margin}</b>}
                    </>
                  )}
                  {result && <WeekMark result={result} />}
                </span>
                <span className="mg-code">
                  {ringCat === r.cat && !loading ? (
                    <PenRing seed={7} delay={1160}>
                      {r.cat}
                    </PenRing>
                  ) : (
                    r.cat
                  )}
                </span>
                {!solo && (
                  <span className="mg-half mg-half-b">
                    {lead === 'b' && (
                      <>
                        <i className="mg-shaft" />
                        <i className="mg-edge" />
                        <b className="mg-mg num">{r.margin}</b>
                      </>
                    )}
                  </span>
                )}
              </span>
              {!solo && (
                <>
                  <i className="mg-wall mg-wall-b" aria-hidden="true" />
                  <Side rank={r.myRank} total={totalText(r.cat, r.mine)} teams={teams} cls="mg-b" />
                </>
              )}
            </button>
          )
        })}
      </div>
    </section>
  )
}

function Side({ rank, total, teams, cls }: { rank: number | null; total: string; teams: number; cls: string }) {
  const w = rankWeight(rank, teams)
  return (
    <span className={`mg-side ${cls}`} aria-hidden="true">
      <b className={`mg-rk num${w ? ` mg-${w}` : ''}`}>
        {rank ? (
          <>
            {ordinal(rank)[0]}
            <small>{ordinal(rank)[1]}</small>
          </>
        ) : (
          '–'
        )}
      </b>
      <span className="mg-tot num">{total}</span>
    </span>
  )
}

function WeekMark({ result }: { result: string }) {
  if (result === 'win') return <i className="mg-wk-mark mg-mk-w" aria-hidden="true" />
  if (result === 'tie') return <i className="mg-wk-mark mg-mk-t" aria-hidden="true" />
  return (
    <svg className="mg-wk-mark mg-mk-l" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" />
    </svg>
  )
}

/** An injury word after a name, kept on the name's line; nothing for a healthy player. */
function hurt(status: string) {
  if (HEALTHY.has(status)) return undefined
  return (
    <span className="mg-inj">
      {'\u2060'}
      <InjuryTag status={status} />
    </span>
  )
}

function face(p: PlayerRef) {
  return <PlayerHead player={{ id: p.id, name: p.name }} team={p.pro_team} size={40} />
}

function pct(p: number) {
  return `${Math.round(p * 100)}%`
}

/** Our engine's best idea with this team, laid out like a Moves row: who goes each way and what it does. */
function TradeIdeaBlock({ idea, team }: { idea: TradeIdea; team: OverviewTeam }) {
  const check = useTradeChecker()
  const { gains, costs } = winShifts(idea)
  const mine = Math.round(idea.playoff_pct_after * 100) - Math.round(idea.playoff_pct_before * 100)
  const theirs =
    idea.partner_playoff_pct_before != null && idea.partner_playoff_pct_after != null
      ? Math.round(idea.partner_playoff_pct_after * 100) - Math.round(idea.partner_playoff_pct_before * 100)
      : null
  const side = (players: PlayerRef[], underline: boolean) =>
    players.map((p, i) => (
      <div className="mg-prow" key={p.id}>
        {face(p)}
        <span className="mg-pnm">
          {underline && i === 0 ? (
            <PenUnderline seed={3} delay={1300}>
              <PlayerLink player={{ id: p.id, name: p.name }} after={hurt(p.injury_status)} />
            </PenUnderline>
          ) : (
            <PlayerLink player={{ id: p.id, name: p.name }} after={hurt(p.injury_status)} />
          )}
          <small>
            {p.pro_team || 'FA'} · {p.positions.slice(0, 2).join('/')}
          </small>
        </span>
      </div>
    ))
  return (
    <section className="mg-trade" aria-label={`Trade idea with ${team.name}`}>
      <div className="mg-tr-head">
        <h3>Trade idea</h3>
        <AcceptChance p={idea.acceptance} className="mg-acn" />
      </div>
      <div className="mg-tr-sides">
        <div>
          <span className="mg-tr-k">
            <ArrowUpRight size={14} weight="bold" aria-hidden="true" />
            You give
          </span>
          {side(idea.give, false)}
        </div>
        <div>
          <span className="mg-tr-k">
            <ArrowDownLeft size={14} weight="bold" aria-hidden="true" />
            You get
          </span>
          {side(idea.get, true)}
        </div>
      </div>
      <dl className="mg-tr-facts">
        <div className="mg-tf-row">
          <dt>Playoffs</dt>
          <dd className="num">
            <span className="mg-tf-who">You</span>
            {pct(idea.playoff_pct_before)} → <b>{pct(idea.playoff_pct_after)}</b>
            {mine !== 0 && <Delta n={mine} />}
          </dd>
          {theirs != null && (
            <dd className="num">
              <span className="mg-tf-who">Them</span>
              {pct(idea.partner_playoff_pct_before!)} → <b>{pct(idea.partner_playoff_pct_after!)}</b>
              {theirs !== 0 && <Delta n={theirs} neutral />}
            </dd>
          )}
        </div>
        {gains.length + costs.length > 0 && (
          <div className="mg-tf-row">
            <dt>Weekly win chance</dt>
            {[...gains, ...costs].map((s) => (
              <dd key={s.cat} className="num">
                <span className="mg-tf-cat">{s.cat}</span>
                {pct(s.before)} → <b className={s.after > s.before ? 'mg-up' : 'mg-dn'}>{pct(s.after)}</b>
              </dd>
            ))}
          </div>
        )}
      </dl>
      {check && (
        <button
          type="button"
          className="mg-btn"
          onClick={() => {
            closeManagerCard()
            check({
              partner: idea.partner_team_id,
              give: idea.give.map((p) => p.id),
              get: idea.get.map((p) => p.id),
              mode: 'sending',
              cut: null,
            })
          }}
        >
          Check This Trade
        </button>
      )}
    </section>
  )
}

function Delta({ n, neutral = false }: { n: number; neutral?: boolean }) {
  return (
    <span className={neutral ? 'mg-delta' : n > 0 ? 'mg-delta mg-up' : 'mg-delta mg-dn'}>
      {n > 0 ? '▲' : '▼'}
      {Math.abs(n)}
    </span>
  )
}

/** Each week: who they met, won or lost, and the score; Now in gold, weeks ahead hollow. */
function Weeks({
  card,
  weeks,
  names,
  colours,
  myTeamId,
  hot,
  week,
  onWeek,
}: {
  card: FantasyTeamCard
  weeks: TeamCardWeek[]
  names: Map<number, string>
  colours: Map<number, string>
  myTeamId: number | null
  hot: string | null
  week: number | null
  onWeek: (w: number) => void
}) {
  const tally = weekTally(card.weeks)
  const meet = nextMeeting(card, myTeamId)
  const inRail = meet && weeks.some((w) => w.week === meet.week)
  const cw = hot ? catWeeks(card.weeks, hot) : null
  return (
    <section className="mg-weeks" aria-label="Weeks">
      <div className="mg-wk-head">
        <h3>Weeks</h3>
        <span className="mg-wk-sum">
          {cw && cw.of > 0 ? (
            <>
              {hot} won <b className="num">{fmtHalf(cw.won)}</b> of <b className="num">{cw.of}</b>
            </>
          ) : (
            <>
              Won <b className="num">{tally.won}</b> · lost <b className="num">{tally.lost}</b>
              {tally.tied > 0 && (
                <>
                  {' '}
                  · tied <b className="num">{tally.tied}</b>
                </>
              )}
              {meet && !inRail && meet.state === 'ahead' && <> · you in week {meet.week}</>}
            </>
          )}
        </span>
      </div>
      <ol className={hot ? 'mg-rail mg-catview' : 'mg-rail'}>
        {weeks.map((w) => {
          const o = weekOutcome(w)
          const name = names.get(w.opponent_id) ?? `Team ${w.opponent_id}`
          const catResult = hot ? w.cats?.[hot] : undefined
          const can = o === 'won' || o === 'lost' || o === 'tied'
          const said = `Week ${w.week} against ${w.opponent_id === myTeamId ? 'you' : name}: ${
            o === 'ahead'
              ? 'to come'
              : o === 'live'
                ? `this week, ${w.wins}–${w.losses}`
                : `${o} ${w.wins}–${w.losses}${w.ties ? `–${w.ties}` : ''}`
          }`
          return (
            <li key={w.week} className={`mg-wk mg-wk-${o}`}>
              <button
                type="button"
                className="mg-wk-btn"
                aria-label={said}
                aria-pressed={can ? week === w.week : undefined}
                disabled={!can}
                onClick={() => can && onWeek(w.week)}
              >
                <span className="mg-wk-n num" aria-hidden="true">
                  {w.week}
                </span>
                <span aria-hidden="true">
                  <TeamCrest name={name} colour={colours.get(w.opponent_id)} size={20} />
                </span>
                <span className="mg-node" aria-hidden="true">
                  {hot && catResult ? (
                    <WeekMark result={catResult} />
                  ) : o === 'won' ? (
                    <i className="mg-dot-w" />
                  ) : o === 'lost' ? (
                    <svg className="mg-x" viewBox="0 0 12 12">
                      <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" />
                    </svg>
                  ) : o === 'tied' ? (
                    <i className="mg-dot-t" />
                  ) : o === 'live' ? (
                    <i className="mg-dot-now" />
                  ) : (
                    <i className="mg-dot-ahead" />
                  )}
                </span>
                <span className="mg-wk-sc num" aria-hidden="true">
                  {o === 'ahead' ? '' : `${w.wins}–${w.losses}${w.ties && o !== 'live' ? `–${w.ties}` : ''}`}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function fmtHalf(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
}

function line(p: TeamCardPlayer): StatLine | null {
  const g = p.per_game
  if (!g) return null
  return {
    min: g.minutes,
    fgm: g.fgm,
    fga: g.fga,
    ftm: g.ftm,
    fta: g.fta,
    tpm: g.tpm,
    reb: g.reb,
    ast: g.ast,
    stl: g.stl,
    blk: g.blk,
    to: g.to,
    pts: g.pts,
  }
}

const HEALTHY = new Set(['ACTIVE', 'NORMAL', ''])

const GOT: Record<string, { word: string; Icon: typeof UserPlus }> = {
  ADD: { word: 'Picked up', Icon: UserPlus },
  TRADE: { word: 'Traded for', Icon: ArrowsLeftRight },
}

/** How he joined the team (drafted players get nothing): an icon, its word on hover or tap. */
function HowGot({ acquired }: { acquired: string }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null)
  const hide = () => setTip(null)
  const show = () => {
    const r = ref.current?.getBoundingClientRect()
    if (r) setTip({ x: r.left + r.width / 2, y: r.top })
  }
  useEffect(() => {
    if (!tip) return
    const t = window.setTimeout(hide, 2200)
    window.addEventListener('scroll', hide, true)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('scroll', hide, true)
    }
  }, [tip])
  useEscapeLayer(tip != null, hide)
  const got = GOT[acquired]
  if (!got) return null
  const { word, Icon } = got
  return (
    <>
      <button
        ref={ref}
        type="button"
        className="mg-got"
        aria-label={word}
        onClick={() => (tip ? hide() : show())}
        onPointerEnter={(e) => e.pointerType === 'mouse' && show()}
        onPointerLeave={(e) => e.pointerType === 'mouse' && hide()}
      >
        <Icon size={14} weight="bold" aria-hidden="true" />
      </button>
      {tip &&
        createPortal(
          <span className="mg-tip" role="tooltip" style={{ left: tip.x, top: tip.y }}>
            {word}
          </span>,
          document.body,
        )}
    </>
  )
}

/** The roster on the stat sheet: lineup slot, face, name, club, season per game. */
function Rotation({ card }: { card: FantasyTeamCard | undefined }) {
  if (!card) return <p className="mg-quiet" aria-busy="true" />
  let corrected = false
  return (
    <div className="mg-slide">
      <StatSheet label={`${card.name} roster, season per game`} own className="mg-sheet-stats">
        <StatHead lead={<span className="sr-only">Player</span>} own="Slot" />
        {card.roster.map((p, i) => {
          const out = p.injury_status === 'OUT'
          // An OUT player in a starting slot: the pen strikes the slot and writes what it really is.
          const strike = p.role === 'starter' && out && !corrected
          if (strike) corrected = true
          const prev = card.roster[i - 1]
          return (
            <StatRow
              key={p.player_id}
              className={prev && prev.role !== p.role ? 'mg-grp' : undefined}
              own={
                <span className={`mg-slot mg-slot-${p.role}`}>
                  {strike ? (
                    <PenCorrection word="empty" seed={5} delay={300}>
                      {p.slot}
                    </PenCorrection>
                  ) : (
                    p.slot
                  )}
                  <span className="sr-only"> {ROLE_WORD[p.role]}</span>
                </span>
              }
              who={
                <StatWho
                  face={<PlayerHead player={{ id: p.player_id, name: p.name }} team={p.pro_team} size={32} />}
                  name={<PlayerLink player={{ id: p.player_id, name: p.name }} after={hurt(p.injury_status)} />}
                  sub={
                    <>
                      {p.positions.slice(0, 2).join('/')} · {p.pro_team || 'FA'}
                      <HowGot acquired={p.acquired} />
                    </>
                  }
                />
              }
              line={line(p)}
              note={p.per_game ? undefined : 'No games yet'}
            />
          )
        })}
      </StatSheet>
    </div>
  )
}

/** How they run the team, beside how you do. */
function FrontOffice({
  team,
  card,
  mine,
  myTeamId,
  colours,
  names,
  theirStyle,
  myStyle,
  stylesPending,
}: {
  team: OverviewTeam
  card: FantasyTeamCard | undefined
  mine: FantasyTeamCard | null
  myTeamId: number | null
  colours: Map<number, string>
  names: Map<number, string>
  theirStyle: ManagerStyleRow | null
  myStyle: ManagerStyleRow | null
  stylesPending: boolean
}) {
  if (!card) return <p className="mg-quiet" aria-busy="true" />
  const two = !!mine
  const label = (text: string | null) =>
    text ? (
      <b>{text}</b>
    ) : stylesPending ? (
      <b className="mg-wait">
        <i className="mg-ring" aria-hidden="true" />
        <span className="sr-only">Still reading</span>
      </b>
    ) : null
  const DOOR: Record<ManagerStyleRow['door'], string | null> = {
    open: 'Open',
    closed: 'Closed',
    unknown: null,
  }
  const col = (c: FantasyTeamCard, s: ManagerStyleRow | null) => ({
    activity: (
      <>
        {label(s ? ACTIVITY_LABEL[s.activity] : null)}
        <span className="num">
          {c.adds} adds, {c.drops} drops
        </span>
      </>
    ),
    faab:
      c.faab_budget != null ? (
        <b className="num">
          ${c.faab_spent} <span className="mg-of">of ${c.faab_budget}</span>
        </b>
      ) : null,
    lineup: (
      <>
        {label(s ? LINEUP_LABEL[s.lineup] : null)}
        {s && <span className="num">{s.missed_starts} missed starts</span>}
        <span className="num">
          {c.lineup_moves} lineup moves, {c.ir_moves} IR
        </span>
      </>
    ),
    door: (
      <>
        {s && DOOR[s.door] ? <b>{DOOR[s.door]}</b> : null}
        <span className="num">
          {c.trades} {c.trades === 1 ? 'trade' : 'trades'}
          {s ? `, ${s.declined} declined` : ''}
        </span>
      </>
    ),
    waiver: c.waiver_rank ? (
      <b className="num">
        {ordinal(c.waiver_rank)[0]}
        <small>{ordinal(c.waiver_rank)[1]}</small>
      </b>
    ) : null,
  })
  const a = col(card, theirStyle)
  const b = mine ? col(mine, myStyle) : null
  const rows: { k: string; key: keyof typeof a }[] = [
    { k: 'Activity', key: 'activity' },
    { k: 'FAAB', key: 'faab' },
    { k: 'Lineup', key: 'lineup' },
    { k: 'Trade door', key: 'door' },
    { k: 'Waiver order', key: 'waiver' },
  ]
  const adds = card.last_adds
    .map((id) => card.roster.find((p) => p.player_id === id))
    .filter((p): p is TeamCardPlayer => !!p)
  const cell = (n: ReactNode) => <div className="mg-fo-v">{n ?? <span>–</span>}</div>
  return (
    <div className={two ? 'mg-fo' : 'mg-fo mg-fo-one'}>
      {two && (
        <>
          <div className="mg-fo-k" aria-hidden="true" />
          <div className="mg-fo-h">
            <TeamCrest name={team.name} colour={colours.get(team.id)} size={20} />
            <span>{short(team.name)}</span>
          </div>
          <div className="mg-fo-h">
            <TeamCrest name={names.get(myTeamId!) ?? 'You'} colour={colours.get(myTeamId!)} size={20} />
            <span>You</span>
          </div>
        </>
      )}
      {rows
        .filter((r) => a[r.key] != null || (b && b[r.key] != null))
        .map((r) => (
          <FoRow key={r.key} k={r.k}>
            {cell(a[r.key])}
            {b && cell(b[r.key])}
          </FoRow>
        ))}
      {adds.length > 0 && (
        <>
          <div className="mg-fo-k mg-fo-full-k">Last adds</div>
          <div className="mg-fo-full">
            {adds.map((p) => (
              <div className="mg-prow" key={p.player_id}>
                <PlayerHead player={{ id: p.player_id, name: p.name }} team={p.pro_team} size={36} />
                <span className="mg-pnm">
                  <PlayerLink player={{ id: p.player_id, name: p.name }} />
                  <small>
                    {p.pro_team || 'FA'} · {p.positions.slice(0, 2).join('/')}
                  </small>
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function FoRow({ k, children }: { k: string; children: ReactNode }) {
  return (
    <>
      <div className="mg-fo-k">{k}</div>
      {children}
    </>
  )
}

/** The first word of a team's name, for a narrow column head ("Sariyer"). */
function short(name: string) {
  return name.split(/\s+/)[0] ?? name
}
