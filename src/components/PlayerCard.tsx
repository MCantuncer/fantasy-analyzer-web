import {
  ArrowUpRight,
  ArrowsClockwise,
  ArrowsLeftRight,
  CaretLeft,
  CaretRight,
  ChatCircleDots,
  CircleDashed,
  Database,
  FirstAidKit,
  Heartbeat,
  Megaphone,
  SealCheck,
  Signature,
  UserMinus,
  Warning,
  XCircle,
} from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Fragment, createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, ReactNode, RefObject } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { fetchPlayerCard, fetchPlayerCardExtras } from '../api/client'
import type { GameStats, LeagueRef, PlayerCard as Card, PlayerCardExtras, PlayerGame, PlayerNews } from '../api/client'
import type { Credentials } from '../lib/credentials'
import { useEscapeLayer } from '../lib/escapeStack'
import { useSwipeToClose } from '../lib/swipeToClose'
import { KIND_LABEL, ago, statusText } from '../lib/news'
import { STAT_COLUMNS, type StatColumn } from '../lib/statOrder'
import {
  CATS,
  average,
  dealGroups,
  decidedWhy,
  finalScore,
  formTiles,
  garbageTally,
  garbageTime,
  gameDate,
  healthStatus,
  minutesText,
  moveOthers,
  moveText,
  opponent,
  ownerText,
  scoreWords,
  setPlayerCardHost,
  setPlayerCardShown,
  shareLabel,
  shortDate,
  spotlight,
  tallyText,
  usePlayerCard,
  withExtras,
} from '../lib/playerCard'
import type { FormTile, GarbageNight, GarbageTally } from '../lib/playerCard'
import { teamColour, teamName } from '../lib/nbaTeams'
import type { CardAt, CardBet, CardPlayer, Deal, PlayerCardApi } from '../lib/playerCard'
import { TAG_WORD, type PtsTag } from '../lib/scoutHand'
import { ScoutHand } from './ScoutHand'
import { teamLogoUrl } from '../lib/league'
import { nextGameAside, viewerZone, weekView, zoneCity } from '../lib/cardWeek'
import { CardWeek } from './CardWeek'
import { openTeamCard, teamQuery, useTeamCardOpen } from '../lib/teamCard'
import { useManagerCardOpen } from '../lib/managerCard'
import { teamByAbbrev } from '../lib/teamSearch'
import { NextGameLine, NextGameLocked } from './NextGameLine'
import { useFeature } from '../lib/pro'
import { PlayerHead, TeamLogo } from './PlayerHead'
import { ShotSplit } from './ShotSplit'
import { WaitingPart } from './Waiting'
import { NbaTeamLink } from './NbaTeamLink'
import { ratioPct } from '../lib/shooting'
import { HotStory } from './HotRun'
import './PlayerCard.css'

interface HostProps {
  /** The open league; without one, names stay plain text. */
  leagueRef: LeagueRef | null
  creds: Credentials | null
  teams: { id: number; name: string }[]
  myTeamId: number | null
}

/**
 * Mounted once by App. While a league is open, every ``PlayerLink`` opens one shared player
 * card: his latest games with the nine categories and minutes, health, news and this
 * league's moves of him. A centered dialog on wide screens, a bottom sheet on phones.
 */
// A card stays fresh for two minutes, so a second look (or a prefetch then a tap) is instant.
const CARD_STALE_MS = 2 * 60_000

function coreQuery(ref: LeagueRef, playerId: number, creds: Credentials | null) {
  return {
    queryKey: ['player-card', ref.leagueId, ref.season, playerId, creds?.swid ?? null],
    queryFn: () => fetchPlayerCard(ref, playerId, creds),
    retry: false,
    staleTime: CARD_STALE_MS,
  }
}

function extrasQuery(ref: LeagueRef, playerId: number, creds: Credentials | null) {
  return {
    queryKey: ['player-card-extras', ref.leagueId, ref.season, playerId, creds?.swid ?? null],
    queryFn: () => fetchPlayerCardExtras(ref, playerId, creds),
    retry: false,
    staleTime: CARD_STALE_MS,
  }
}

export function PlayerCardHost({ leagueRef, creds, teams, myTeamId }: HostProps) {
  const [player, setPlayer] = useState<CardPlayer | null>(null)
  const [bet, setBet] = useState<CardBet | null>(null)
  const [at, setAt] = useState<CardAt>(null)
  const client = useQueryClient()
  // The latest league and cookies for prefetches, without re-registering the host on each change.
  const ctx = useRef({ leagueRef, creds })
  useEffect(() => {
    ctx.current = { leagueRef, creds }
  })
  const opener = useRef<HTMLElement | null>(null)
  const leagueKey = leagueRef ? `${leagueRef.leagueId}:${leagueRef.season}` : null

  useEffect(() => {
    setPlayer(null) // a card from the last league never stays open
    if (leagueKey === null) return
    setPlayerCardHost({
      open: (p: CardPlayer, opts?: { bet?: CardBet; at?: CardAt }) => {
        opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
        setPlayer({ id: p.id, name: p.name })
        setBet(opts?.bet ?? null)
        setAt(opts?.at ?? null)
      },
      prefetch: (p: CardPlayer) => {
        const { leagueRef: ref, creds: c } = ctx.current
        if (!ref || p.id <= 0) return
        void client.prefetchQuery(coreQuery(ref, p.id, c))
        void client.prefetchQuery(extrasQuery(ref, p.id, c))
      },
    })
    return () => setPlayerCardHost(null)
  }, [leagueKey, client])

  const close = useCallback(() => {
    // A team card under this one is inert until it knows the card is gone: tell it first, so focus
    // can land back on its roster row.
    flushSync(() => {
      setPlayer(null)
      setBet(null)
      setPlayerCardShown(false)
    })
    opener.current?.focus()
  }, [])
  const names = useMemo(() => new Map(teams.map((t) => [t.id, t.name])), [teams])
  // A team card open under this one: the card sits on top of it, with a way back to it.
  const onTeam = useTeamCardOpen()
  // A fantasy team's card under this one: the same card on card, without the NBA team's way back.
  const onManager = useManagerCardOpen() !== null
  const shown = !!player && !!leagueRef
  useEffect(() => {
    setPlayerCardShown(shown)
  }, [shown])
  useEffect(() => () => setPlayerCardShown(false), [])

  if (!player || !leagueRef) return null
  return (
    <PlayerSheet
      key={`${leagueKey}:${player.id}:${bet ? 'bet' : ''}:${at ?? ''}`}
      onTeam={onTeam}
      stacked={!!onTeam || onManager}
      player={player}
      bet={bet}
      at={at}
      leagueRef={leagueRef}
      creds={creds}
      teams={names}
      myTeamId={myTeamId}
      onClose={close}
    />
  )
}

/**
 * A player's name (or face) that opens his card. Plain text outside a league. Not for use
 * inside another button (a clickable trade row): put a ``PlayerChips`` row in its details.
 * ``decorative`` is for a headshot next to a name that is already a link: it opens the same
 * card on a tap, but stays out of the tab order and screen readers.
 */
export function PlayerLink({
  player,
  children,
  className,
  decorative = false,
  after,
  at = null,
}: {
  player: CardPlayer
  children?: ReactNode
  className?: string
  decorative?: boolean
  /** Open his card scrolled to this part of it (Next game) instead of its top. */
  at?: CardAt
  /** A mark that belongs to the name (an injury pill): inside the link, so it never wraps away from the name. */
  after?: ReactNode
}) {
  const card = usePlayerCard()
  if (!card || player.id <= 0)
    return (
      <>
        {children ?? player.name}
        {after}
      </>
    )
  const base = decorative ? 'pc-link pc-link-face' : after ? 'pc-link pc-link-split' : 'pc-link'
  return (
    <button
      type="button"
      className={className ? `${base} ${className}` : base}
      aria-haspopup={decorative ? undefined : 'dialog'}
      aria-hidden={decorative || undefined}
      tabIndex={decorative ? -1 : undefined}
      onPointerEnter={(e) => e.pointerType === 'mouse' && card.prefetch(player)}
      onPointerDown={() => card.prefetch(player)}
      onClick={() => (at ? card.open(player, { at }) : card.open(player))}
    >
      {after ? (
        <>
          <span className="pc-link-name">{children ?? player.name}</span>
          {after}
        </>
      ) : (
        (children ?? player.name)
      )}
    </button>
  )
}

/** One head-and-name chip that opens the player's card. */
function PlayerChip({ player, card }: { player: CardPlayer; card: PlayerCardApi }) {
  return (
    <button
      type="button"
      className="pc-chip"
      aria-haspopup="dialog"
      onPointerEnter={(e) => e.pointerType === 'mouse' && card.prefetch(player)}
      onPointerDown={() => card.prefetch(player)}
      onClick={() => card.open(player)}
    >
      <PlayerHead player={player} size={24} />
      <span>{player.name}</span>
    </button>
  )
}

function linkable(players: CardPlayer[]): CardPlayer[] {
  return players.filter((p, i) => p.id > 0 && players.findIndex((q) => q.id === p.id) === i)
}

/** Head-and-name chips that open each player's card, for places where the name itself can't be a button. */
export function PlayerChips({ players, label = 'Players' }: { players: CardPlayer[]; label?: string }) {
  const card = usePlayerCard()
  const unique = linkable(players)
  if (!card || !unique.length) return null
  return (
    <div className="pc-chips">
      <span className="detail-label pc-chips-label">{label}</span>
      <ul className="pc-chip-list">
        {unique.map((p) => (
          <li key={p.id}>
            <PlayerChip player={p} card={card} />
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * A trade's players as chips grouped by role (Give, Get, the drops and adds), shown first in an
 * opened trade so each player can be checked before the pitch.
 */
export function DealChips({ deal, label = 'Players in this deal' }: { deal: Deal; label?: string }) {
  const card = usePlayerCard()
  const groups = dealGroups(deal)
    .map((g) => ({ ...g, players: linkable(g.players) }))
    .filter((g) => g.players.length > 0)
  if (!card || !groups.length) return null
  return (
    <section className="pc-chips pc-deal" aria-label={label}>
      <span className="detail-label pc-chips-label">{label}</span>
      <dl className="pc-deal-groups">
        {groups.map((g) => (
          <div className="pc-deal-group" key={g.label}>
            <dt className="pc-deal-role">{g.label}</dt>
            <dd>
              <ul className="pc-chip-list">
                {g.players.map((p) => (
                  <li key={p.id}>
                    <PlayerChip player={p} card={card} />
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** Opens an NBA team's card from inside this player's card (null outside one). */
const OpenTeam = createContext<((abbrev: string) => void) | null>(null)

interface SheetProps {
  /** The team card this one sits on, if any. */
  onTeam?: string | null
  /** Over another card (an NBA team's or a fantasy team's). */
  stacked?: boolean
  player: CardPlayer
  leagueRef: LeagueRef
  creds: Credentials | null
  teams: Map<number, string>
  myTeamId: number | null
  onClose: () => void
  /** A Kupon bet the card opens on, with its own header and tabs. */
  bet?: CardBet | null
  /** Open scrolled to Next game, once it has loaded. */
  at?: CardAt
}

/** Scrolls the card's body so a section's title sits just under the sticky tabs. */
function scrollToSection(sheet: HTMLElement | null, titleId: string) {
  const title = sheet?.querySelector<HTMLElement>(`#${titleId}`)
  const section = title?.closest<HTMLElement>('.pc-section')
  const scroller = section?.closest<HTMLElement>('.pc-body')
  if (!section || !scroller) return
  const tabs = scroller.querySelector<HTMLElement>('.pc-tabs')
  const top = section.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  scroller.scrollTo?.({ top: Math.max(0, top - (tabs?.offsetHeight ?? 0) - 12), behavior: still ? 'auto' : 'smooth' })
}

function PlayerSheet({
  onTeam,
  stacked = false,
  player,
  leagueRef,
  creds,
  teams,
  myTeamId,
  onClose,
  bet = null,
  at = null,
}: SheetProps) {
  const titleId = useId()
  const dialog = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const backdrop = useRef<HTMLDivElement>(null)
  // The core (header, form, games, moves) shows as soon as it lands; news fills in after.
  const q = useQuery(coreQuery(leagueRef, player.id, creds))
  const extras = useQuery(extrasQuery(leagueRef, player.id, creds))

  useEffect(() => {
    closeBtn.current?.focus()
    const body = document.body.style
    const before = body.overflow
    body.overflow = 'hidden'
    return () => {
      body.overflow = before
    }
  }, [])
  useEscapeLayer(true, onClose)
  useSwipeToClose(dialog, onClose, { backdrop })

  // Keep Tab inside the card while it is open.
  const trap = (e: ReactKeyboardEvent) => {
    if (e.key !== 'Tab' || !dialog.current) return
    const items = dialog.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex="0"]')
    if (!items.length) return
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  const card = useMemo(() => (q.data ? withExtras(q.data, extras.data) : undefined), [q.data, extras.data])
  const [tab, setTab] = useState<CardTab>(bet?.tabs[0]?.id ?? 'log')
  const tag = extras.data?.pts_tag ?? null
  // Next game, under the sticky tabs: from the Steady / Swingy margin on a row, or the word in the header.
  const toNext = useCallback(() => {
    setTab('log')
    requestAnimationFrame(() => scrollToSection(dialog.current, 'pc-next-title'))
  }, [])
  const landedNext = useRef(false)
  useEffect(() => {
    if (at !== 'next' || landedNext.current || !card || !extras.data) return
    landedNext.current = true
    toNext()
  }, [at, card, extras.data, toNext])
  const tabIds = useId()
  const status = card ? healthStatus(card.injury_status) : null
  const abbrev = card?.pro_team ?? ''
  const colour = teamColour(abbrev)
  const heroStyle = colour ? ({ '--pc-team': colour } as CSSProperties) : undefined
  // A team named on this card opens its team card in place of this one; the team card's Back brings
  // this card back. The team card already under this one is reached by closing this one.
  const openTeam = (team: string) => {
    onClose()
    if (onTeam !== team) openTeamCard(team, { from: player })
  }
  return createPortal(
    <OpenTeam.Provider value={openTeam}>
      <div className={stacked ? 'pc-layer pc-stacked' : 'pc-layer'}>
        <div ref={backdrop} className="pc-backdrop" onClick={onClose} aria-hidden="true" />
        <div ref={dialog} className="pc-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={trap}>
          {bet ? (
            <BetHero
              bet={bet}
              player={player}
              team={abbrev}
              name={card?.name || player.name}
              titleId={titleId}
              style={heroStyle}
              closeRef={closeBtn}
              onClose={onClose}
              onName={() => setTab('log')}
            />
          ) : (
            <header className={colour ? 'pc-hero pc-hero-team' : 'pc-hero'} style={heroStyle}>
              <div className="pc-grab" aria-hidden="true" />
              <TeamWatermark abbrev={abbrev} />
              <span className="pc-face">
                <PlayerHead player={player} size={88} team={abbrev} />
              </span>
              <div className="pc-who">
                {card && (
                  <span className="pc-eyebrow">
                    {card.pro_team && (
                      <NbaTeamLink
                        abbrev={card.pro_team}
                        logo={18}
                        className="pc-eyebrow-team"
                        onOpen={openTeam}
                      >
                        {teamName(card.pro_team)}
                      </NbaTeamLink>
                    )}
                    {card.pro_team && card.position && <span aria-hidden="true">&nbsp;·&nbsp;</span>}
                    {card.position}
                  </span>
                )}
                <h2 id={titleId} className="pc-name" data-part-lamp="">
                  {card?.name || player.name}
                </h2>
                {card && status && (
                  <div className="pc-pills">
                    <span className={`pc-pill pc-health pc-${status.tone}`}>
                      <i aria-hidden="true" />
                      {status.label}
                    </span>
                    <span className="pc-pill">{ownerText(card, teams, myTeamId)}</span>
                    <span className="pc-pill tnum">{card.percent_owned}% owned</span>
                    {tag && (
                      <button
                        type="button"
                        className="pc-handbtn"
                        aria-label={`${TAG_WORD[tag]}, see his nights against our line`}
                        onClick={toNext}
                      >
                        <ScoutHand tag={tag} />
                      </button>
                    )}
                  </div>
                )}
              </div>
              <button ref={closeBtn} type="button" className="pc-close" aria-label="Close player card" onClick={onClose}>
                <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                  <path d="M4.5 4.5l9 9M13.5 4.5l-9 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
            </header>
          )}

          <div className="pc-body">
            {bet && (
              <BetTabs
                bet={bet}
                tab={tab}
                onTab={setTab}
                ids={tabIds}
                newsCount={card && extras.data ? card.news.length : null}
              />
            )}
            {bet?.tabs.some((t) => t.id === tab) ? null : (
              <>
                {q.isPending && <Loading />}
                {q.error && (
                  <div className="pc-error">
                    <p>{q.error.message}</p>
                    <button type="button" className="secondary" onClick={() => void q.refetch()}>
                      Try again
                    </button>
                  </div>
                )}
                {card && (
                  <CardBody
                    card={card}
                    season={leagueRef.season}
                    teams={teams}
                    myTeamId={myTeamId}
                    news={extras.isFetching && !extras.data ? 'loading' : extras.isError ? 'failed' : 'ready'}
                    onRetryNews={() => void extras.refetch()}
                    nextGame={extras.data?.next_game ?? null}
                    spread={extras.data?.pts_spread ?? null}
                    tag={tag}
                    tab={tab}
                    onTab={setTab}
                    tabsIds={bet ? tabIds : undefined}
                  />
                )}
              </>
            )}
          </div>
          {onTeam && <BackToTeam abbrev={onTeam} leagueRef={leagueRef} creds={creds} onBack={onClose} />}
        </div>
      </div>
    </OpenTeam.Provider>,
    document.body,
  )
}

/** A Kupon bet's header (Back of the Slip): the leg itself, calm, the club's light only in the corner.
 *  The name takes you to his game log. */
function BetHero({
  bet,
  player,
  team,
  name,
  titleId,
  style,
  closeRef,
  onClose,
  onName,
}: {
  bet: CardBet
  player: CardPlayer
  team: string
  name: string
  titleId: string
  style: CSSProperties | undefined
  closeRef: RefObject<HTMLButtonElement | null>
  onClose: () => void
  onName: () => void
}) {
  return (
    <header className="pc-hero pc-hero-bet" style={style}>
      <div className="pc-grab" aria-hidden="true" />
      <span className="pc-face">
        <PlayerHead player={player} size={56} team={team || undefined} />
      </span>
      <div className="pc-who">
        <span className="pc-bet-meta">{bet.meta}</span>
        <h2 id={titleId} className="pc-name" data-part-lamp="">
          <button type="button" className="pc-bet-name" onClick={onName}>
            {name}
          </button>
        </h2>
        {bet.kupon}
      </div>
      <div className="pc-bet-stub">{bet.stub}</div>
      <button ref={closeRef} type="button" className="pc-close" aria-label="Close player card" onClick={onClose}>
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <path d="M4.5 4.5l9 9M13.5 4.5l-9 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
    </header>
  )
}

/** A bet card's tab list (its own tabs, then Game Log and News) and its own tabs' panels. */
function BetTabs({
  bet,
  tab,
  onTab,
  ids,
  newsCount,
}: {
  bet: CardBet
  tab: CardTab
  onTab: (tab: CardTab) => void
  ids: string
  newsCount: number | null
}) {
  return (
    <>
      <CardTabs tabs={[...bet.tabs, ...CARD_TABS]} tab={tab} onTab={onTab} ids={ids} newsCount={newsCount} label="Bet card" />
      {bet.tabs.map((t) => (
        <div
          key={t.id}
          id={`${ids}-${t.id}`}
          role="tabpanel"
          aria-labelledby={`${ids}-${t.id}-tab`}
          className="pc-panel"
          hidden={tab !== t.id}
        >
          {t.panel}
        </div>
      ))}
    </>
  )
}

/** "‹ Back to Nuggets 7–4" at the foot of a player card opened from a team card, under the thumb. */
function BackToTeam({
  abbrev,
  leagueRef,
  creds,
  onBack,
}: {
  abbrev: string
  leagueRef: LeagueRef
  creds: Credentials | null
  onBack: () => void
}) {
  // Already loaded by the team card under this one: read from the cache, never fetched here.
  const info = useQuery({ ...teamQuery(leagueRef, abbrev, creds), enabled: false }).data
  const name = teamByAbbrev(abbrev)?.nickname ?? abbrev
  return (
    <div className="pc-back-bar">
      <button type="button" className="pc-back" onClick={onBack}>
        <CaretLeft size={16} weight="bold" aria-hidden="true" />
        <TeamLogo abbrev={abbrev} size={20} />
        <span>
          Back to {name}
          {info && (
            <span className="pc-back-rec tnum">
              {' '}
              {info.wins}–{info.losses}
            </span>
          )}
        </span>
      </button>
    </div>
  )
}

function Loading() {
  return (
    <div className="pc-loading" role="status">
      <span className="sr-only">Loading his games and moves…</span>
      <WaitingPart className="pc-wait" />
    </div>
  )
}

interface BodyProps {
  card: Card
  season: number
  teams: Map<number, string>
  myTeamId: number | null
  /** News arrives after the rest of the card. */
  news: 'loading' | 'ready' | 'failed'
  onRetryNews: () => void
  /** His line for his next game, with the news; none while he is out. */
  nextGame: PlayerCardExtras['next_game']
  spread: PlayerCardExtras['pts_spread']
  tag: PtsTag | null
  tab: CardTab
  onTab: (tab: CardTab) => void
  /** A bet card draws the tab list itself (its own tabs first): the panels take its ids. */
  tabsIds?: string
}

/** The card's two tabs, his games (form, minutes, game log, moves) and his news, plus a bet's own. */
type CardTab = string
const CARD_TABS: { id: CardTab; label: string }[] = [
  { id: 'log', label: 'Game Log' },
  { id: 'news', label: 'News' },
]

function Section({
  id,
  title,
  aside,
  children,
}: {
  id: string
  title: string
  aside?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="pc-section" aria-labelledby={id}>
      <div className="pc-section-head">
        <h3 id={id} className="pc-title">
          {title}
        </h3>
        {aside && <span className="pc-aside">{aside}</span>}
      </div>
      {children}
    </section>
  )
}

function CardBody({
  card,
  season,
  teams,
  myTeamId,
  news,
  onRetryNews,
  nextGame,
  spread,
  tag,
  tab,
  onTab,
  tabsIds,
}: BodyProps) {
  const now = new Date()
  const showNext = useFeature('next_game')
  const injury = card.news.find((n) => n.kind === 'injury' || n.kind === 'return')
  const lastSeason = card.games.length > 0 && card.games[0].season < season
  // Form and minutes read the games he played; the log also lists the ones he sat out.
  const played = card.games.filter((g) => g.played !== false)
  // A hot run names its window; Form then reads the same games, so the two never disagree.
  const run = card.hot_run ?? null
  const recent = played.slice(0, run ? Math.min(Math.max(run.games, 3), 10) : 5)
  const last5 = recent.length >= 3 ? average(recent) : null
  const line = card.season_line
  const ownIds = useId()
  const ids = tabsIds ?? ownIds
  const zone = useMemo(viewerZone, [])
  const week = useMemo(
    () => weekView(card.week, card.games, card.injury_status, new Date(), zone, teamName(card.pro_team)),
    [card.week, card.games, card.injury_status, card.pro_team, zone],
  )
  const top = useRef<HTMLDivElement>(null)

  // A tab switch from far down the game log starts the other tab at its top, under the tabs.
  // The sheet keeps its height, so a short tab doesn't make it jump.
  const show = (next: CardTab) => {
    const mark = top.current
    const scroller = mark?.closest<HTMLElement>('.pc-body')
    if (scroller) scroller.style.minHeight = `${scroller.clientHeight}px`
    onTab(next)
    if (!mark || !scroller) return
    const at = mark.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
    if (scroller.scrollTop > at) scroller.scrollTop = at
  }

  return (
    <>
      <div ref={top} className="pc-tabs-mark" aria-hidden="true" />
      {!tabsIds && (
        <CardTabs tabs={CARD_TABS} tab={tab} onTab={show} ids={ids} newsCount={news === 'ready' ? card.news.length : null} />
      )}

      <div
        id={`${ids}-log`}
        role="tabpanel"
        aria-labelledby={`${ids}-log-tab`}
        className="pc-panel"
        hidden={tab !== 'log'}
      >
        {injury && card.injury_status !== 'ACTIVE' && (
          <button type="button" className="pc-injury" onClick={() => show('news')}>
            <span>
              <span className="pc-injury-label">Latest</span> {injury.headline}{' '}
              <span className="muted">· {ago(injury.published_at, now)}</span>
            </span>
            <CaretRight className="pc-injury-go" size={16} weight="bold" aria-hidden="true" />
            <span className="sr-only"> · Open his news</span>
          </button>
        )}

        {week && (
          <Section id="pc-week-title" title="Schedule this week" aside={`${week.range} · ${zoneCity(zone)} time`}>
            <CardWeek view={week} zone={zone} />
          </Section>
        )}

        {showNext
          ? nextGame && (
              <Section id="pc-next-title" title="Next game" aside={nextGameAside(week) ? <NextAside text={nextGameAside(week)} /> : undefined}>
                <NextGameLine line={nextGame} spread={spread} tag={tag} />
              </Section>
            )
          : card.injury_status !== 'OUT' &&
            !lastSeason && (
              <Section id="pc-next-title" title="Next game" aside={nextGameAside(week) ? <NextAside text={nextGameAside(week)} /> : undefined}>
                <NextGameLocked />
              </Section>
            )}

        {!card.games.length && !line ? (
          <p className="pc-empty">No games played yet this season.</p>
        ) : (
          <>
            {run && (
              <Section id="pc-hot-title" title={`Hot run · last ${run.games} games`} aside="against his usual">
                <HotStory run={run} place="card" />
              </Section>
            )}
            {last5 && (
              <Section
                id="pc-form-title"
                title={`Form · last ${recent.length} games`}
              >
                <FormTiles
                  tiles={formTiles(
                    last5,
                    line && !lastSeason ? line.per_game : null,
                    line?.fg_pct ?? null,
                    line?.ft_pct ?? null,
                  )}
                />
              </Section>
            )}
            {played.length > 1 && (
              <Section
                id="pc-minutes-title"
                title="Minutes"
                aside={
                  line ? (
                    <span className="pc-avg-key" title="Season average, minutes a game">
                      <i aria-hidden="true" />
                      <span className="sr-only">Season average: </span>
                      <span className="num">{line.per_game.minutes.toFixed(1)}</span>
                    </span>
                  ) : undefined
                }
              >
                <MinutesChart games={played} average={line?.per_game.minutes ?? null} />
              </Section>
            )}
            <GameLog card={card} played={played} lastSeason={lastSeason} />
          </>
        )}

        <Section id="pc-moves-title" title="Moves in this league">
          {card.moves.length ? (
            <ol className="pc-timeline">
              {card.moves.map((m) => (
                <li key={m.id} className={`pc-step pc-step-${m.kind}`}>
                  <span className="pc-step-text">
                    {moveText(m, teams, myTeamId)}
                    {m.bid ? <span className="pc-bid tnum">${m.bid}</span> : null}
                  </span>
                  <span className="pc-step-meta small muted">
                    <time dateTime={m.at}>{shortDate(m.at)}</time>
                    {moveOthers(m) && ` · ${moveOthers(m)}`}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="pc-quiet">No one in this league has drafted, added, dropped or traded him.</p>
          )}
        </Section>
      </div>

      <div
        id={`${ids}-news`}
        role="tabpanel"
        aria-labelledby={`${ids}-news-tab`}
        className="pc-panel"
        hidden={tab !== 'news'}
      >
        {news === 'loading' ? (
          <div className="pc-news-loading" role="status">
            <span className="sr-only">Loading his news…</span>
            <WaitingPart className="pc-news-wait" />
          </div>
        ) : news === 'failed' ? (
          <div className="pc-news-empty">
            <p>His news didn't load.</p>
            <button type="button" className="secondary" onClick={onRetryNews}>
              Try again
            </button>
          </div>
        ) : card.news.length ? (
          <>
            <ol className="pc-stories">
              {card.news.map((n) => (
                <Story key={n.id} story={n} playerId={card.player_id} now={now} />
              ))}
            </ol>
            <p className="pc-news-note small muted">
              Headlines and summaries are the sources' own words, from the last 7 days.
            </p>
          </>
        ) : (
          <div className="pc-news-empty">
            <p>No news about him in the last 7 days.</p>
          </div>
        )}
      </div>
    </>
  )
}

function CardTabs({
  tabs,
  tab,
  onTab,
  ids,
  newsCount,
  label = 'Player card',
}: {
  tabs: { id: CardTab; label: string }[]
  tab: CardTab
  onTab: (tab: CardTab) => void
  ids: string
  newsCount: number | null
  label?: string
}) {
  // Arrow keys move between the tabs, as in any tab list.
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return
    e.preventDefault()
    const at = Math.max(0, tabs.findIndex((t) => t.id === tab))
    const step = e.key === 'ArrowRight' ? 1 : tabs.length - 1
    const i = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (at + step) % tabs.length
    const to = tabs[i].id
    onTab(to)
    document.getElementById(`${ids}-${to}-tab`)?.focus()
  }
  const style = tabs.length !== 2 ? ({ '--pc-tabs': tabs.length } as CSSProperties) : undefined
  return (
    <div
      className={tabs.length > 3 ? 'pc-tabs many' : 'pc-tabs'}
      role="tablist"
      aria-label={label}
      onKeyDown={onKey}
      style={style}
    >
      {tabs.map((t) => (
        <button
          key={t.id}
          id={`${ids}-${t.id}-tab`}
          type="button"
          role="tab"
          aria-selected={tab === t.id}
          aria-controls={`${ids}-${t.id}`}
          tabIndex={tab === t.id ? 0 : -1}
          className="pc-tab"
          data-part-lamp={t.id === 'news' ? '' : undefined}
          aria-label={
            t.id === 'news' && newsCount ? `News, ${newsCount} ${newsCount === 1 ? 'story' : 'stories'}` : undefined
          }
          onClick={() => onTab(t.id)}
        >
          {t.label}
          {t.id === 'news' && newsCount ? (
            <span className="pc-tab-count tnum" aria-hidden="true">
              {newsCount}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  )
}

const STORY_ICON: Record<PlayerNews['kind'], Icon> = {
  injury: FirstAidKit,
  return: Heartbeat,
  trade: ArrowsLeftRight,
  rumor: ChatCircleDots,
  signing: Signature,
  waive: UserMinus,
  role: ArrowsClockwise,
  other: Megaphone,
}

/** Only health outcomes get colour: red for a long absence, amber for a short one, green for a return. */
function storyTone(n: PlayerNews): 'bad' | 'warn' | 'good' | 'plain' {
  if (n.kind === 'return') return 'good'
  if (n.kind !== 'injury') return 'plain'
  return n.severity >= 2 ? 'bad' : 'warn'
}

/** One story: what kind of news, the source's own headline and summary, and who reported it. */
function Story({ story: n, playerId, now }: { story: PlayerNews; playerId: number; now: Date }) {
  const KindIcon = STORY_ICON[n.kind]
  const sources = n.sources?.length
    ? n.sources
    : [
        {
          source_id: n.source,
          name: n.source,
          kind: 'outlet' as const,
          title: n.headline,
          url: n.url,
          published_at: n.updated_at,
          summary: '',
        },
      ]
  const summary = n.summary && n.summary.trim() !== n.headline.trim() ? n.summary : ''
  const VerifyIcon = n.status === 'confirmed' ? SealCheck : n.status === 'didnt_happen' ? XCircle : CircleDashed
  return (
    <li className={`pc-story pc-story-${storyTone(n)}${n.status === 'didnt_happen' ? ' pc-story-off' : ''}`}>
      <span className="pc-story-icon" aria-hidden="true">
        <KindIcon size={20} weight="bold" />
      </span>
      <div className="pc-story-main">
        <p className="pc-story-top">
          <span className="pc-story-kind">{KIND_LABEL[n.kind]}</span>
          <time className="muted" dateTime={n.published_at}>
            {ago(n.published_at, now)}
          </time>
        </p>
        <h4 className="pc-story-head">{n.headline}</h4>
        {summary && <p className="pc-story-sum">{summary}</p>}
        {n.conflict && (
          <p className="pc-story-conflict" role="note">
            <Warning size={16} weight="bold" aria-hidden="true" /> {n.conflict}
          </p>
        )}
        <div className="pc-story-foot">
          <span className={`pc-verify pc-verify-${n.status}`}>
            <VerifyIcon size={16} weight="bold" aria-hidden="true" />
            {statusText({ status: n.status, sources })}
          </span>
          <ul className="pc-sources" aria-label="Sources">
            {sources.map((src, i) => {
              const url = src.url || (src.kind === 'fact' ? `https://www.espn.com/nba/player/_/id/${playerId}` : '')
              const label = (
                <>
                  {src.kind === 'fact' && <Database size={14} weight="bold" aria-hidden="true" />}
                  {src.kind === 'fact' ? 'ESPN data' : src.name}
                </>
              )
              return (
                <li key={`${src.source_id}-${i}`}>
                  {url ? (
                    <a className="pc-source" href={url} target="_blank" rel="noopener noreferrer" title={src.title}>
                      {label}
                      <ArrowUpRight size={12} weight="bold" aria-hidden="true" />
                      <span className="sr-only"> (opens a new tab)</span>
                    </a>
                  ) : (
                    <span className="pc-source" title={src.title}>
                      {label}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </li>
  )
}

function FormTiles({ tiles }: { tiles: FormTile[] }) {
  return (
    <ul className="pc-tiles">
      {tiles.map((t) => {
        const moved = t.delta != null && Math.abs(t.delta) >= 0.05
        return (
          <li key={t.key} className={moved && t.better ? 'pc-tile pc-tile-up' : 'pc-tile'}>
            <span className="pc-tile-label">{t.label}</span>
            <span className="pc-tile-value tnum">
              {t.value}
              {t.value !== '–' && (t.key === 'fg' || t.key === 'ft') && <small>%</small>}
            </span>
            <span
              className="pc-tile-delta tnum"
              title={
                t.delta == null
                  ? undefined
                  : moved
                    ? `${t.delta > 0 ? 'Up' : 'Down'} ${Math.abs(t.delta).toFixed(1)} vs his season average`
                    : 'Same as his season average'
              }
            >
              {t.delta == null ? (
                (t.note ?? '')
              ) : moved ? (
                <>
                  <span className="pc-tile-arrow" aria-hidden="true">
                    {t.delta > 0 ? '▲' : '▼'}
                  </span>
                  <span className="sr-only">{t.delta > 0 ? 'up' : 'down'}</span> {Math.abs(t.delta).toFixed(1)}
                  <span className="sr-only"> vs his season average</span>
                </>
              ) : (
                <>
                  same<span className="sr-only"> as his season average</span>
                </>
              )}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

// Share of the chart's height a full-length bar may take; the rest holds the number above it.
const BAR_ROOM = 80

/** One bar per game, oldest left, against a dashed line at his season average. */
function MinutesChart({ games, average: avg }: { games: PlayerGame[]; average: number | null }) {
  const shown = [...games].reverse()
  const top = Math.max(36, ...shown.map((g) => g.stats.minutes))
  const label = shown.map((g) => `${gameDate(g.date)} ${opponent(g)} ${Math.round(g.stats.minutes)}`).join(', ')
  return (
    <div className="pc-minutes" role="img" aria-label={`Minutes by game: ${label}`}>
      <div className="pc-bars">
        {avg != null && <span className="pc-avg-line" style={{ bottom: `${(avg / top) * BAR_ROOM}%` }} />}
        {shown.map((g) => (
          <span key={g.game_id} className="pc-bar">
            <span className="pc-bar-value tnum">{Math.round(g.stats.minutes)}</span>
            <span className="pc-bar-fill" style={{ height: `${(g.stats.minutes / top) * BAR_ROOM}%` }} />
          </span>
        ))}
      </div>
      <div className="pc-bar-labels" aria-hidden="true">
        {shown.map((g) => (
          <span key={g.game_id}>
            <Opponent game={g} size={20} />
          </span>
        ))}
      </div>
    </div>
  )
}

/** Where the garbage-time rule is open: the key by the heading, under one game's band, or under the log. */
type Explain = 'key' | 'foot' | number | null

/**
 * The game log section. Games that went to garbage time carry a sunken band under their row; the key
 * by the heading, any band's label and the tally under the log all open the rule in plain words.
 */
function GameLog({ card, played, lastSeason }: { card: Card; played: PlayerGame[]; lastSeason: boolean }) {
  const line = card.season_line
  const [explain, setExplain] = useState<Explain>(null)
  const toggle = (at: Explain) => setExplain((o) => (o === at ? null : at))
  const tally = garbageTally(played)
  const has = tally.games > 0
  return (
    <Section
      id="pc-games-title"
      title={lastSeason ? 'Game log · last season' : 'Game log'}
      aside={
        has || line ? (
          <>
            {has && (
              <button
                type="button"
                className="pc-gt-key"
                aria-expanded={explain === 'key'}
                aria-controls="pc-gt-x-key"
                title="What garbage time means"
                onClick={() => toggle('key')}
              >
                <GarbageStamp />
                <span className="pc-gt-key-word">Garbage time</span>
                <span className="sr-only">: what it means</span>
              </button>
            )}
            {line && <span>season {line.games} G</span>}
          </>
        ) : undefined
      }
    >
      {has && explain === 'key' && <GarbageExplainer id="pc-gt-x-key" tally={tally} />}
      <GameTable card={card} played={played} explain={explain} onExplain={toggle} />
      {has && (
        <div className="pc-gt-foot">
          <button
            type="button"
            className="pc-gt-foot-btn"
            aria-expanded={explain === 'foot'}
            aria-controls="pc-gt-x-foot"
            onClick={() => toggle('foot')}
          >
            <GarbageStamp />
            <span className="pc-gt-foot-text">{tallyText(tally)}.</span>
            <span className="pc-gt-what">What's this?</span>
          </button>
          {explain === 'foot' && <GarbageExplainer id="pc-gt-x-foot" />}
        </div>
      )}
    </Section>
  )
}

function GameTable({
  card,
  played,
  explain,
  onExplain,
}: {
  card: Card
  played: PlayerGame[]
  explain: Explain
  onExplain: (at: Explain) => void
}) {
  const line = card.season_line
  const base = line?.per_game ?? average(played)
  return (
    <div className="pc-table-wrap" tabIndex={0} role="region" aria-label="Game log">
      <table className="pc-table tnum">
        <thead>
          <tr>
            <th scope="col" className="pc-first">
              Game
            </th>
            {STAT_COLUMNS.map((k) => (
              <th key={k} scope="col">
                {k}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {line && (
            <tr className="pc-avg">
              <th scope="row" className="pc-first">
                Season avg
              </th>
              {STAT_COLUMNS.map((k) => {
                const cat = catOf(k)
                return (
                  <td key={k}>
                    {k === 'MIN'
                      ? line.per_game.minutes.toFixed(1)
                      : k === 'FG'
                        ? ratioPct(line.fg_pct)
                        : k === 'FT'
                          ? ratioPct(line.ft_pct)
                          : cat && line.per_game[cat.key].toFixed(1)}
                  </td>
                )
              })}
            </tr>
          )}
          {card.games.map((g) => {
            if (g.played === false) return <MissedRow key={g.game_id} game={g} />
            const gt = garbageTime(g)
            if (!gt) return <GameRow key={g.game_id} game={g} base={base} />
            const open = explain === g.game_id
            return (
              <Fragment key={g.game_id}>
                <GameRow game={g} base={base} decided />
                <GarbageRow game={g} garbage={gt} open={open} onExplain={() => onExplain(g.game_id)} />
                {open && (
                  <tr className="pc-gt-explain-row">
                    <td colSpan={STAT_COLUMNS.length + 1}>
                      <GarbageExplainer id={`pc-gt-x-${g.game_id}`} />
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function GameRow({ game: g, base, decided }: { game: PlayerGame; base: GameStats | null; decided?: boolean }) {
  const s = g.stats
  // With a final score the tinted score says who won; the W/L tile only stands in until it is known.
  const scored = finalScore(g) != null
  return (
    <tr className={decided ? 'pc-decided' : undefined}>
      <th scope="row" className="pc-first">
        <span className={scored ? 'pc-game pc-game-scored' : 'pc-game'}>
          {!scored && <GameResult won={g.won} />}
          {scored && <DateStack iso={g.date} />}
          <span className="pc-game-text">
            <span className="pc-game-top">
              {!scored && <span className="pc-date">{gameDate(g.date)}</span>}
              <Opponent game={g} size={22} link />
            </span>
            <Scoreline game={g} />
          </span>
        </span>
      </th>
      {STAT_COLUMNS.map((k) => {
        if (k === 'MIN') return <td key={k}>{Math.round(s.minutes)}</td>
        if (k === 'FG' || k === 'FT')
          return (
            <td key={k} className="shot-cell">
              <ShotSplit made={k === 'FG' ? s.fgm : s.ftm} attempts={k === 'FG' ? s.fga : s.fta} label={k} />
            </td>
          )
        const cat = catOf(k)
        return cat ? <CatCell key={k} cat={cat} stats={s} base={base} /> : <td key={k} />
      })}
    </tr>
  )
}

/** The date set upright, month over day, so the opponent and score get the width. */
function DateStack({ iso }: { iso: string | null | undefined }) {
  const [month, day] = gameDate(iso).split(' ')
  if (!day) return <span className="pc-date">{month}</span>
  return (
    <span className="pc-cal">
      <span className="pc-cal-m">{month}</span>
      <span className="pc-cal-d">{day}</span>
    </span>
  )
}

/** The final score under the date: his team's score first and brighter, the opponent's quieter. */
function Scoreline({ game: g }: { game: PlayerGame }) {
  const sc = finalScore(g)
  if (!sc) return null
  return (
    <span
      className={`pc-score${g.won == null ? '' : g.won ? ' pc-score-w' : ' pc-score-l'}`}
      title={`Final: ${sc.team}–${sc.opp}`}
    >
      <span aria-hidden="true">
        <span className="pc-score-us">{sc.team}</span>
        <span className="pc-score-dash">–</span>
        <span className="pc-score-them">{sc.opp}</span>
      </span>
      <span className="sr-only">, {scoreWords(g)}</span>
    </span>
  )
}

/**
 * The hourglass stamp: cut from the same tile as the W/L stamp, sand run out to the bottom. It sits in
 * the result column under the W/L tile, so a decided game reads top to bottom: result, then decided.
 */
function GarbageStamp() {
  return (
    <svg className="pc-gt-stamp" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" focusable="false">
      <rect className="pc-gt-stamp-tile" x=".5" y=".5" width="15" height="15" rx="4" />
      <path
        className="pc-gt-stamp-glass"
        d="M5 4.1h6M5 11.9h6M5.9 4.1C5.9 6.6 8 6.9 8 8s-2.1 1.4-2.1 3.9M10.1 4.1C10.1 6.6 8 6.9 8 8s2.1 1.4 2.1 3.9"
      />
      <path className="pc-gt-stamp-sand" d="M8 9.2c-.5.5-1.6 1-1.75 2.1h3.5C9.6 10.2 8.5 9.7 8 9.2z" />
    </svg>
  )
}

/**
 * The lower deck of a game that went to garbage time: a sunken band right under its row, the numbers
 * in the same columns, so "12 over 12" reads as "all of it came after the game was decided". The
 * label opens the rule; its tap area reaches up into the game row.
 */
function GarbageRow({
  game: g,
  garbage: gt,
  open,
  onExplain,
}: {
  game: PlayerGame
  garbage: GarbageNight
  open: boolean
  onExplain: () => void
}) {
  const s = gt.stats
  const why = decidedWhy(g)
  const none = <span className="sr-only">none</span>
  return (
    <tr className="pc-gt">
      <th scope="row" className="pc-first">
        <button
          type="button"
          className="pc-gt-label"
          aria-expanded={open}
          aria-controls={`pc-gt-x-${g.game_id}`}
          onClick={onExplain}
          title={`${why ? `${why} ` : ''}Tap for the rule.`}
        >
          <GarbageStamp />
          <span className="pc-gt-word" aria-hidden="true">
            Garbage time
          </span>
          <span className="pc-gt-share" aria-hidden="true">
            {shareLabel(gt.share)}
          </span>
          <span className="sr-only">
            {`${gameDate(g.date)}, garbage time: ${minutesText(gt.minutes)} of ${minutesText(g.stats.minutes)} minutes`}
          </span>
        </button>
      </th>
      {STAT_COLUMNS.map((k) => {
        if (k === 'MIN') return <td key={k}>{minutesText(gt.minutes)}</td>
        if (k === 'FG' || k === 'FT') {
          const [m, a] = k === 'FG' ? [s.fgm, s.fga] : [s.ftm, s.fta]
          return <td key={k}>{a > 0 ? `${m}/${a}` : none}</td>
        }
        const cat = catOf(k)
        const v = cat ? s[cat.key] : 0
        return <td key={k}>{v > 0 ? v : none}</td>
      })}
    </tr>
  )
}

const GT_STEPS = [
  { lead: '25+', when: '12–9', unit: 'min left', words: 'with 12 to 9 minutes left' },
  { lead: '20+', when: '9–6', unit: 'min left', words: 'with 9 to 6 minutes left' },
  { lead: '10+', when: 'last 6', unit: 'min', words: 'in the last 6 minutes' },
]

/**
 * The rule in plain words. The three leads step down as the clock runs out, set as a small staircase
 * of numbers; then what it means for a fantasy manager, and, from the key, this stretch's tally.
 */
function GarbageExplainer({ id, tally }: { id: string; tally?: GarbageTally }) {
  return (
    <div id={id} className="pc-gt-explain" role="note">
      <p className="pc-gt-explain-lead">Garbage time is the part of a game that was already decided.</p>
      <div className="pc-gt-rule">
        <p>In the 4th quarter, one team leads by</p>
        <ol className="pc-gt-steps">
          {GT_STEPS.map((st) => (
            <li key={st.lead}>
              <span className="pc-gt-step-lead">{st.lead}</span>
              <span className="pc-gt-step-when" aria-hidden="true">
                {st.when} <span className="pc-gt-nw">{st.unit}</span>
              </span>
              <span className="pc-gt-step-bench" aria-hidden="true">
                starters out
              </span>
              <span className="sr-only"> {st.words}, with the starters out</span>
            </li>
          ))}
        </ol>
        <p>
          A lead alone isn't enough: two or fewer starters (both teams together) can be on the floor. Coaches rarely sit
          their starters in a 10-point game, so those stay unmarked until the benches empty.
        </p>
      </div>
      <p className="pc-gt-explain-worth">
        These stats still count in your league. They just say less about his next games: a point, assist or three is
        worth about three quarters of a normal one, a steal next to nothing.
      </p>
      <p className="pc-gt-explain-fine">Nights with under 2 minutes and no stats in garbage time aren't marked.</p>
      {tally && tally.games > 0 && (
        <p className="pc-gt-explain-tally">
          <GarbageStamp />
          <span>
            {tallyText(tally)}, in {tally.games} of them.
          </span>
        </p>
      )}
    </div>
  )
}

/**
 * A game his team played without him: the date and opponent, then one quiet band across the
 * stat columns. ESPN only knows why for the run of games since he last played (his current
 * injury), so older ones just say he didn't play.
 */
function MissedRow({ game: g }: { game: PlayerGame }) {
  const why = g.missed_reason
  return (
    <tr className="pc-missed">
      <th scope="row" className="pc-first">
        <span className="pc-game pc-game-scored">
          <DateStack iso={g.date} />
          <Opponent game={g} size={22} link />
        </span>
      </th>
      <td colSpan={STAT_COLUMNS.length} className="pc-missed-band">
        <span className="pc-missed-note">
          {why ? (
            <>
              <span className="pc-missed-tag">Out</span>
              <span className="pc-missed-why">{why}</span>
            </>
          ) : (
            <span className="pc-missed-why">Did not play</span>
          )}
        </span>
      </td>
    </tr>
  )
}

// A small rounded tile stamped W or L: the same tile for both, so the letter carries the result.
const STAMP = { W: 'M4.7 4.6L6.35 11.4L8 6.6L9.65 11.4L11.3 4.6', L: 'M5.95 4.6V11.4H10.05' }

/**
 * His team's result for one game, read before the date. While a game may still be going the
 * slot stays empty, so the dates keep one column.
 */
function GameResult({ won }: { won?: boolean | null }) {
  if (won == null) return <span className="pc-result" aria-hidden="true" />
  const word = won ? 'Won' : 'Lost'
  return (
    <span className={`pc-result ${won ? 'pc-result-w' : 'pc-result-l'}`} title={word}>
      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <rect className="pc-result-tile" x=".5" y=".5" width="15" height="15" rx="4" />
        <path className="pc-result-ink" d={won ? STAMP.W : STAMP.L} />
      </svg>
      <span className="sr-only">{word}</span>
    </span>
  )
}

// Game log columns follow the site's one stat order (lib/statOrder); counting stats glow per category.
const catOf = (col: StatColumn) => CATS.find((c) => c.label === col)

/** One counting stat in a game row, glowing on a big night and fading on a quiet one. */
function CatCell({ cat, stats: s, base }: { cat: (typeof CATS)[number]; stats: GameStats; base: GameStats | null }) {
  const glow = base ? spotlight(cat.key, s[cat.key], base[cat.key]) : 0
  if (glow > 0) {
    return (
      <td
        className="pc-glow"
        title="A big night for him"
        style={{ '--pc-glow': (0.18 + glow * 0.3).toFixed(2) } as CSSProperties}
      >
        {s[cat.key]}
        <span className="sr-only"> (big night)</span>
      </td>
    )
  }
  return <td className={glow < 0 ? 'pc-quiet-cell' : undefined}>{s[cat.key]}</td>
}

/** The NBA team's logo, big and faded behind the header; nothing when ESPN has no logo for the team. */
function TeamWatermark({ abbrev }: { abbrev: string }) {
  const [failed, setFailed] = useState<string | null>(null)
  if (!abbrev || failed === abbrev) return null
  return (
    <img
      className="pc-watermark"
      src={teamLogoUrl(abbrev)}
      alt=""
      aria-hidden="true"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(abbrev)}
    />
  )
}

/**
 * The opponent as box scores show it, with the team's logo in place of the letters: "@" away, "vs" at home.
 * The letters stay for screen readers, and come back if ESPN has no logo for the team.
 */
function Opponent({
  game: g,
  size,
  link = false,
}: {
  game: Pick<PlayerGame, 'opponent' | 'home'>
  size: number
  /** A link to the opponent's team card (not where it sits inside a picture or another control). */
  link?: boolean
}) {
  const [failed, setFailed] = useState<string | null>(null)
  const openTeam = useContext(OpenTeam)
  if (!g.opponent) return <span className="pc-opp">–</span>
  const where = g.home === false ? 'at' : 'vs'
  const inner =
    failed === g.opponent ? (
      opponent(g)
    ) : (
      <>
        <span className="pc-opp-at" aria-hidden="true">
          {g.home === false ? '@' : 'vs'}
        </span>
        <img
          src={teamLogoUrl(g.opponent)}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(g.opponent)}
        />
        <span className="sr-only">{opponent(g)}</span>
      </>
    )
  const cls = failed === g.opponent ? 'pc-opp' : 'pc-opp pc-opp-logo'
  if (link && openTeam)
    return (
      <NbaTeamLink
        abbrev={g.opponent}
        className={`${cls} pc-opp-link`}
        onOpen={openTeam}
        label={`${where} ${teamName(g.opponent)}, team card`}
      >
        {inner}
      </NbaTeamLink>
    )
  return (
    <span className={cls} title={`${where} ${teamName(g.opponent)}`}>
      {inner}
    </span>
  )
}

/** "Tue vs ATL", the opponent a link to its team card. */
function NextAside({ text }: { text: string | null }) {
  const openTeam = useContext(OpenTeam)
  if (!text) return null
  const opp = text.split(' ').pop() ?? ''
  if (!openTeam || !opp) return <>{text}</>
  return (
    <>
      {text.slice(0, -opp.length)}
      <NbaTeamLink abbrev={opp} onOpen={openTeam} label={`${teamName(opp)}, team card`}>
        {opp}
      </NbaTeamLink>
    </>
  )
}
