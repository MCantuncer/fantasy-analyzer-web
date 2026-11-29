import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bone } from './Skeleton'
import { Waiting } from './Waiting'
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { ArrowDown, ArrowUp, CaretLeft, CaretRight, Television, X } from '@phosphor-icons/react'
import { fetchScoreGames, fetchScores, fetchScoreSits } from '../api/client'
import type { FixtureDay, Game, GameLine, ScoreDay } from '../api/client'
import type { Credentials } from '../lib/credentials'
import type { GameGroup } from '../lib/scores'
import { GROUP_WORD, best, dayLabel, groupGames, leader, longDayLabel, myLines, nickname, nightTotals, statLine, usToday } from '../lib/scores'
import { PlayerHead, TeamLogo } from './PlayerHead'
import { TeamCrest } from './TeamCrest'
import { CatStripPair } from './CatStrip'
import { shortTeam } from '../lib/matchupSheet'
import type { StatValue } from '../lib/catStrip'
import { formatStat } from '../lib/league'
import { teamColours } from '../lib/league'
import { teamLight } from '../lib/nbaTeams'
import { useFitsWidth } from '../lib/useFitsWidth'
import { useFitCount } from '../lib/useFitCount'
import './Scores.css'
import './ScoresBox.css'
import './ScoresRundown.css'
import { BOX_CATS, floorKnown, nextSort, sortLines, splitFloor, splitStarters } from '../lib/boxSort'
import { OnCourtGlyph, OnCourtRing } from './OnCourtRing'
import { BenchBreak, StarterNote } from './StartersSplit'
import type { BoxSort } from '../lib/boxSort'
import { ScoresWeek } from './ScoresWeek'
import { Burn, GameTime, emberAttrs, emberOf, useClockTick } from './GameTime'
import { timeLeftLine } from '../lib/gameClock'
import { PlayerLink } from './PlayerCard'
import { ScoresLens } from './ScoresLens'
import { ShotSplit } from './ShotSplit'
import type { Lens } from './ScoresLens'
import { BoxGhost, BoxSlot, type FrontRowIntent } from './ScoresFrontRow'
import { reducedMotion, rowEndOf, tabOrigin, tabStyle } from '../lib/frontRow'
import { useGridColumns } from '../lib/useGridColumns'
import { useMediaQuery } from '../lib/useMediaQuery'
import { useEscapeLayer } from '../lib/escapeStack'
import { CallBand, CallCell, CallLabel, CallPlate, CallTally, CallSentence, CallTotal, CallVerdict } from './OurCall'
import { shortNick } from '../lib/ourCall'
import { PreGameBox } from './PreGameBox'
import { ScoresHow } from './ScoresHow'
import { LiveLine } from './LiveLine'
import { ProCall } from './Pro'
import { useFeature } from '../lib/pro'
type FixturePlayer = FixtureDay['games'][number]['my_players'][number]

/** The two fantasy teams in your matchup, as their crests: the owner mark on each game card. */
interface Sides {
  you: { name: string; colour: string }
  rival: { name: string; colour: string } | null
}

interface Props {
  leagueId: number
  season: number
  teamId: number
  teams: { id: number; abbrev: string; name: string }[]
  creds: Credentials | null
  /** This week's opponent, to frame tonight. */
  matchup?: TonightMatchup | null
}

export interface TonightMatchup {
  opponentId: number
  opponentName: string
}

/** How often Scores asks again while a game is on; matches the server's LIVE_BOX_TTL. */
const LIVE_REFRESH_MS = 10_000

export function Scores({ leagueId, season, teamId, teams, creds, matchup }: Props) {
  const [day, setDay] = useState<number | null>(null)
  const [root, setRoot] = useState<HTMLDivElement | null>(null)
  const pinned = usePinnedDays(root)
  const [lens, setLens] = useState<Lens>('all')
  // While a game's box score is open the summary line steps aside (Can, 2026-11-22).
  const [boxOpen, setBoxOpen] = useState(false)
  // Our call is Pro: a Free account's games come without it (and an admin's Free preview drops it here).
  const showCalls = useFeature('game_calls')
  const qc = useQueryClient()
  const key = [leagueId, season, day, teamId, creds?.swid ?? null] as const
  // The games come first, straight from the NBA calendar; scores, box scores and who sits fill in after.
  const gamesQ = useQuery({
    queryKey: ['score-games', ...key],
    queryFn: () => fetchScoreGames(leagueId, season, day, teamId, creds),
    retry: false,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  })
  const scores = useQuery({
    queryKey: ['scores', ...key],
    queryFn: () => fetchScores(leagueId, season, day, teamId, creds),
    retry: 1,
    staleTime: 10_000,
    placeholderData: keepPreviousData,
    // While a game is on, follow it: the server reads ESPN's live scoreboard every 10 seconds, so ask as often.
    // Only while the page is in view (a hidden tab stops), and not at all once every game is over.
    refetchInterval: (q) => (q.state.data?.live ? LIVE_REFRESH_MS : false),
  })
  const sits = useQuery({
    queryKey: ['score-sits', leagueId, season, teamId, creds?.swid ?? null],
    queryFn: () => fetchScoreSits(leagueId, season, teamId, creds),
    retry: false,
    staleTime: 10 * 60_000,
    enabled: teamId > 0,
  })

  // The day the page is on: the one asked for, or the default the server picked.
  const shownDay = day ?? scores.data?.day ?? gamesQ.data?.day ?? null
  const full =
    scores.data && (day === null || scores.data.day === day) && !scores.isPlaceholderData ? scores.data : null
  const quick =
    gamesQ.data && (day === null || gamesQ.data.day === day) && !gamesQ.isPlaceholderData ? gamesQ.data : null
  const current = full ?? quick
  // Changing day keeps the last day on screen, dimmed, until the new one is in.
  const fallback = scores.data ?? gamesQ.data

  // The days either side are one tap away: fetch them quietly once this one is in.
  useEffect(() => {
    if (!full) return
    const i = full.days.findIndex((d) => d.day === full.day)
    for (const d of [full.days[i - 1], full.days[i + 1]]) {
      if (!d) continue
      const k = [leagueId, season, d.day, teamId, creds?.swid ?? null] as const
      qc.prefetchQuery({
        queryKey: ['scores', ...k],
        queryFn: () => fetchScores(leagueId, season, d.day, teamId, creds),
        staleTime: 30_000,
      })
    }
  }, [full, qc, leagueId, season, teamId, creds])

  if (!current && !fallback) {
    if (gamesQ.isLoading || scores.isLoading) return <Waiting label="Loading the scoreboard" />
  }
  const base = current ?? fallback
  if (!base) {
    const error = scores.error ?? gamesQ.error
    return (
      <div className="card error stack">
        <h2>Couldn't load the scores</h2>
        <p>{error?.message ?? 'Try again in a minute.'}</p>
        <div className="row">
          <button
            className="secondary"
            onClick={() => {
              gamesQ.refetch()
              scores.refetch()
            }}
          >
            Try again
          </button>
        </div>
      </div>
    )
  }

  const switching = !current
  const pending = !switching && !full && !base.complete
  const failed = pending && scores.isError
  const sitsByDay = new Map((sits.data?.days ?? []).map((d) => [d.day, d.sits]))
  const data: ScoreDay = {
    ...base,
    games: showCalls ? base.games : base.games.map((g) => (g.call ? { ...g, call: null } : g)),
    day: shownDay ?? base.day,
    week: base.week.map((d) => ({ ...d, sits: sitsByDay.get(d.day) ?? d.sits })),
  }
  // A new day starts with nothing open (the board is keyed by day).
  const pickDay = (d: number) => {
    setDay(d)
    // Picked from the pinned strip: the new day starts from its top, not where the last one was read.
    if (pinned && root) {
      const top = root.getBoundingClientRect().top + window.scrollY - topbarHeight() - 16
      window.scrollTo({ top: Math.max(0, top), behavior: reducedMotion() ? 'auto' : 'smooth' })
    }
  }
  const abbrev = new Map(teams.map((t) => [t.id, t.abbrev]))
  const upcoming = new Map((data.week ?? []).flatMap((d) => d.games.map((f) => [f.id, f.my_players] as const)))
  const mineByGame = new Map(data.games.map((g) => [g.id, myPlayersIn(g, teamId, upcoming.get(g.id) ?? [])]))
  const mineGames = data.games.filter((g) => mineByGame.get(g.id)!.length > 0)
  const players = new Set([...mineByGame.values()].flatMap((ps) => ps.map((p) => p.player_id))).size
  // Until the scores are in, who played isn't known: show every game rather than an empty Mine list.
  const shown = lens === 'mine' && !pending ? mineGames : data.games
  // Games outside your matchup (started, none of yours or your rival's) move to the end.
  const rivalId = matchup?.opponentId
  // The rival's crest colour lights the Tonight card's far corner and their face rings.
  const rivalColour =
    rivalId != null
      ? teamColours(
          teams.map((t) => t.id),
          teamId,
        ).get(rivalId)
      : undefined
  const sides: Sides = {
    you: { name: teams.find((t) => t.id === teamId)?.name ?? 'You', colour: 'var(--gold)' },
    rival:
      rivalId != null && matchup
        ? { name: matchup.opponentName, colour: rivalColour ?? 'var(--muted)' }
        : null,
  }
  const cold = (g: Game) =>
    !pending &&
    g.status !== 'scheduled' &&
    mineByGame.get(g.id)!.length === 0 &&
    !g.lines.some((l) => rivalId != null && l.owner_team_id === rivalId)
  const games = [...shown.filter((g) => !cold(g)), ...shown.filter(cold)]
  const callTally = !pending && data.games.some((g) => g.call && g.status === 'final')

  return (
    <div
      ref={setRoot}
      className={`stack scores${switching ? ' scores-switching' : ''}${pinned ? ' sc-pinned' : ''}`}
      aria-busy={switching || pending}
    >
      <div className="row scores-bar">
        <DayStrip data={data} onPick={pickDay} />
        <DayJump data={data} onPick={pickDay} />
        <span className="grow" />
        <div className="sl-row">
          <ScoresLens
            value={lens}
            onChange={setLens}
            all={data.games.length}
            mine={pending ? null : mineGames.length}
          />
          <p className={`sl-summary sl-short${boxOpen ? ' sl-away' : ''}`} aria-hidden={boxOpen || undefined}>
            {pending ? (
              'Counting your players'
            ) : players ? (
              <>
                <b className="num">{players}</b> {players === 1 ? 'player' : 'players'} in action
              </>
            ) : (
              'No players in action'
            )}
          </p>
        </div>
      </div>
      {/* One row under the bar: the day's games and players on the left, our calls' tally on the right
          (on phones the tally is its own line under the lens). */}
      <div
        className={`sl-summary sc-sum${boxOpen ? ' sl-away' : ''}${callTally ? '' : ' sc-sum-bare'}`}
        aria-hidden={boxOpen || undefined}
      >
        <p className="sl-long">
          {pending ? (
            'Counting your players'
          ) : (
            <GamesSummary lens={lens} all={data.games.length} mine={mineGames.length} players={players} />
          )}
        </p>
        {callTally && <CallTally games={data.games} today={data.date === usToday()} />}
      </div>

      {pending ? (
        <ScoresFilling failed={failed} onRetry={() => scores.refetch()} />
      ) : (
        <YourNight games={data.games} teamId={teamId} matchup={matchup ?? null} sides={sides} />
      )}

      {games.length === 0 ? (
        <div className="card sl-empty">
          {data.games.length ? (
            <>
              <h2>None of your players play on {longDayLabel(data.date)}</h2>
              <button type="button" className="ghost" onClick={() => setLens('all')}>
                Show all games
              </button>
            </>
          ) : (
            <h2>No games on {longDayLabel(data.date)}</h2>
          )}
        </div>
      ) : (
        <>
          <GameBoard
            key={data.day}
            leagueId={leagueId}
            season={season}
            creds={creds}
            day={data.day ?? null}
            games={games}
            upcoming={upcoming}
            teamId={teamId}
            rivalId={rivalId ?? null}
            rivalColour={rivalColour}
            sides={sides}
            abbrev={abbrev}
            date={data.date}
            pending={pending}
            failed={failed}
            onRetry={() => scores.refetch()}
            onOpenChange={setBoxOpen}
          />
        </>
      )}

      {/* The rest of the week sits below tonight's games and box score, not between them. */}
      {data.week && data.week.length > 0 && <ScoresWeek week={data.week} onPick={pickDay} />}

      <ScoresHow />
    </div>
  )
}

/** Your players in a game: box score lines once it starts, the week's fixtures before that. */
function myPlayersIn(game: Game, teamId: number, upcoming: FixturePlayer[]): { player_id: number; name: string }[] {
  const lines = game.lines.filter((l) => l.owner_team_id === teamId)
  if (game.status === 'scheduled' && !lines.length) return upcoming
  return lines.map((l) => ({ player_id: l.player_id, name: l.name }))
}

type Upcoming = Map<number, FixturePlayer[]>
/** A started game opens its box score; one that hasn't, its pre-game box once Our call is in. */
const canOpen = (g: Game) => g.status !== 'scheduled' || g.call != null
const cardOf = (id: number) => document.querySelector<HTMLElement>(`.game-grid [data-game='${id}']`)
const topbarHeight = () => document.querySelector<HTMLElement>('.topbar')?.offsetHeight ?? 0

/**
 * The days stay in reach (Can, 2026-11-17): the day picker pins under the site's top bar while you
 * scroll the games and box scores. On wide screens the whole bar pins (one row); on phones only the
 * date strip does. The page gets --sc-bar (top bar height) and --sc-pin (the pinned part's height),
 * so an open box score's title pins just below it. True while it is pinned.
 */
function usePinnedDays(el: HTMLDivElement | null): boolean {
  const [pinned, setPinned] = useState(false)
  useLayoutEffect(() => {
    const bar = document.querySelector<HTMLElement>('.topbar')
    if (!el) return
    const pin = () =>
      [el.querySelector<HTMLElement>('.scores-bar'), el.querySelector<HTMLElement>('.day-strip')].find(
        (x) => x && getComputedStyle(x).position === 'sticky',
      ) ?? null
    const measure = () => {
      const p = pin()
      el.style.setProperty('--sc-bar', `${bar?.offsetHeight ?? 0}px`)
      el.style.setProperty('--sc-pin', `${p?.offsetHeight ?? 0}px`)
      check()
    }
    const check = () => {
      const p = pin()
      const top = bar?.offsetHeight ?? 0
      // Pinned once the page has scrolled it up to the top bar (a pixel of slack for rounding).
      setPinned(!!p && window.scrollY > 0 && p.getBoundingClientRect().top <= top + 1)
    }
    measure()
    window.addEventListener('scroll', check, { passive: true })
    window.addEventListener('resize', measure)
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    if (ro) for (const x of [bar, el.querySelector('.scores-bar'), el.querySelector('.day-strip')]) if (x) ro.observe(x)
    return () => {
      window.removeEventListener('scroll', check)
      window.removeEventListener('resize', measure)
      ro?.disconnect()
    }
  }, [el])
  return pinned
}

/**
 * Tonight's games and, once you pick one, its box score in place (Front Row, Can 2026-11-15/16).
 * Nothing is open at first. The game you tap comes forward (bigger, the rest blur) and becomes the tab
 * of its box score, which opens right after the game's row and pushes the rows below down; the page
 * holds the card still, so you are never moved. Another game in the same row slides the tab along;
 * one in another row folds the old box as the new one opens. Close, Esc or the card itself closes it.
 * Phones keep the swipe strip as the row of games, with the box under it.
 */
function GameBoard({
  leagueId,
  season,
  creds,
  day,
  games,
  upcoming,
  teamId,
  rivalId,
  rivalColour,
  sides,
  abbrev,
  date,
  pending,
  failed,
  onRetry,
  onOpenChange,
}: {
  leagueId: number
  season: number
  creds: Credentials | null
  day: number | null
  games: Game[]
  upcoming: Upcoming
  teamId: number
  rivalId: number | null
  rivalColour?: string
  sides: Sides
  abbrev: Map<number, string>
  date: string | null | undefined
  pending: boolean
  failed: boolean
  onRetry: () => void
  /** True while a box is open; false as soon as it starts to close, so the summary fades back in step. */
  onOpenChange?: (open: boolean) => void
}) {
  // Rundown (Can, 2026-11-29): Live, Up next and Final each get their own grid, so a box opens after
  // the clicked card's row within its group. Only the Live grid is a swipe strip on phones.
  const liveGrid = useRef<HTMLDivElement>(null)
  const nextGrid = useRef<HTMLDivElement>(null)
  const finalGrid = useRef<HTMLDivElement>(null)
  const grids: Record<GameGroup, RefObject<HTMLDivElement | null>> = { live: liveGrid, next: nextGrid, final: finalGrid }
  const colsOf: Record<GameGroup, number> = {
    live: useGridColumns(liveGrid),
    next: useGridColumns(nextGrid),
    final: useGridColumns(finalGrid),
  }
  const groups = groupGames(games)
  const groupOf = new Map(groups.flatMap((x) => x.games.map((g) => [g.id, x.group] as const)))
  const idsOf = Object.fromEntries(groups.map((x) => [x.group, x.games.map((g) => g.id)])) as Partial<
    Record<GameGroup, number[]>
  >
  /** Where a game's box goes: after the last card of its row in its group, or under the strip. */
  const rowKey = (id: number): string | null => {
    const k = groupOf.get(id)
    if (!k) return null
    if (colsOf[k] === 0) return `${k}:strip`
    const end = rowEndOf(idsOf[k] ?? [], id, colsOf[k])
    return end == null ? null : `${k}:${end}`
  }
  const inStrip = (id: number) => {
    const k = groupOf.get(id)
    return k != null && colsOf[k] === 0
  }
  const [picked, setPicked] = useState<number | null>(null)
  const [closing, setClosing] = useState(false)
  const [ghost, setGhost] = useState<{ after: string; height: number; n: number } | null>(null)
  const intent = useRef<FrontRowIntent | null>(null)
  const clearGhost = useCallback(() => setGhost(null), [])

  // In display order (Live, Up next, Final), so the box's arrows walk the board as you read it.
  const shown = groups.flatMap((x) => x.games)
  // The Mine lens can hide the open game: then it is simply closed.
  const open = picked != null ? games.find((g) => g.id === picked && canOpen(g)) : undefined
  useEffect(() => {
    if (picked != null && !open) {
      setPicked(null)
      setClosing(false)
    }
  }, [picked, open])
  const showing = open != null && !closing
  useEffect(() => onOpenChange?.(showing), [showing, onOpenChange])
  // A new day (or an empty Mine list) drops the board: nothing is open any more.
  useEffect(() => () => onOpenChange?.(false), [onOpenChange])

  const openKey = open ? rowKey(open.id) : null
  const strip = open != null && inStrip(open.id)
  const openable = shown.filter(canOpen).map((g) => g.id)
  const at = open ? openable.indexOf(open.id) : -1
  const prev = at > 0 ? games.find((g) => g.id === openable[at - 1]) : undefined
  const next = at >= 0 && at < openable.length - 1 ? games.find((g) => g.id === openable[at + 1]) : undefined

  const close = useCallback(
    (focusCard = true) => {
      if (picked == null || closing) return
      const card = cardOf(picked)
      if (!card) {
        setPicked(null)
        return
      }
      const r = card.getBoundingClientRect()
      const top = topbarHeight()
      // Closed from the pinned bar with the card scrolled away: bring the card back just under the top bar.
      intent.current = {
        kind: 'close',
        anchor: () => cardOf(picked),
        y0: r.top,
        y1: r.bottom < top + 24 ? top + 16 : undefined,
      }
      setClosing(true)
      if (focusCard) card.focus({ preventScroll: true })
    },
    [picked, closing],
  )
  const onClosed = useCallback(() => {
    setPicked(null)
    setClosing(false)
  }, [])

  // Esc closes from anywhere on the page, once whatever opened on top of it (a player card) is closed.
  useEscapeLayer(picked != null, () => close(true))

  /** Opens a game, or moves the box to it. `via` an arrow keeps the box's header still instead of the card. */
  const go = (id: number, opts: { keyboard?: boolean; arrow?: 'prev' | 'next' } = {}) => {
    if (closing) return
    if (picked === id && !opts.arrow) return close(true)
    const card = cardOf(id)
    if (!card) return
    const slot = document.getElementById('box')
    const arrow = opts.arrow && slot ? slot : null
    const anchor = arrow ? () => document.getElementById('box') : () => cardOf(id)
    const y0 = (arrow ?? card).getBoundingClientRect().top
    const focus = opts.arrow ?? (opts.keyboard ? 'title' : null)
    const lane = liveGrid.current
    if (groupOf.get(id) === 'live' && inStrip(id) && opts.arrow && lane) {
      const pad = parseFloat(getComputedStyle(lane).paddingLeft) || 0
      lane.scrollTo?.({ left: card.offsetLeft - pad, behavior: reducedMotion() ? 'auto' : 'smooth' })
    }
    if (picked == null || !open) {
      intent.current = { kind: 'open', anchor, y0, focus }
      setPicked(id)
      return
    }
    const h0 = slot?.querySelector<HTMLElement>('.sc-panel')?.offsetHeight ?? 0
    // Same row (or both in the live strip): the box stays and swaps. Another row or group: it folds there and opens here.
    const after = rowKey(open.id)
    if (after != null && rowKey(id) === after) {
      intent.current = { kind: 'hop', anchor, y0, h0, focus }
    } else {
      intent.current = { kind: 'open', anchor, y0, focus }
      if (!reducedMotion() && after != null) setGhost({ after, height: h0, n: Date.now() })
    }
    setPicked(id)
  }

  const hop = (d: 'prev' | 'next') => {
    const t = d === 'prev' ? prev : next
    if (t) go(t.id, { arrow: d })
  }
  const box =
    open &&
    (open.status === 'scheduled' ? (
      <PreGameBox
        key={open.id}
        game={open}
        day={day}
        leagueId={leagueId}
        season={season}
        creds={creds}
        teamId={teamId}
        rivalId={rivalId}
        rivalColour={rivalColour}
        abbrev={abbrev}
        head={(teamSwitch, line) => (
          <BoxTitle
            game={open}
            date={date}
            teamSwitch={teamSwitch}
            pregame={line}
            onClose={() => close(true)}
            onHop={hop}
            hops={[prev, next]}
          />
        )}
      />
    ) : pending ? (
      <BoxScoreFetching
        game={open}
        date={date}
        failed={failed}
        onRetry={onRetry}
        onClose={() => close(true)}
        onHop={(d) => {
          const t = d === 'prev' ? prev : next
          if (t) go(t.id, { arrow: d })
        }}
        hops={[prev, next]}
      />
    ) : (
      <BoxScore
        game={open}
        date={date}
        teamId={teamId}
        rivalId={rivalId}
        rivalColour={rivalColour}
        abbrev={abbrev}
        after={
          open.status === 'live'
            ? (side) => (
                <LiveLine game={open} team={side} day={day} leagueId={leagueId} season={season} creds={creds} />
              )
            : undefined
        }
        onClose={() => close(true)}
        onHop={(d) => {
          const t = d === 'prev' ? prev : next
          if (t) go(t.id, { arrow: d })
        }}
        hops={[prev, next]}
      />
    ))
  const slot = (key: string) =>
    open && (
      <BoxSlot
        key={key}
        gameId={open.id}
        card={() => cardOf(open.id)}
        colours={[
          teamLight(open.away.abbrev) ?? 'var(--accent)',
          teamLight(open.home.abbrev) ?? 'var(--accent)',
        ]}
        strip={strip ? liveGrid : null}
        closing={closing}
        onClosed={onClosed}
        intent={intent}
      >
        {box}
      </BoxSlot>
    )

  const ghostAt = (key: string | null) =>
    ghost && key === ghost.after && <BoxGhost key={`ghost-${ghost.n}`} height={ghost.height} onDone={clearGhost} />
  // A head names each group, only when the night has more than one state (a lone "Final 9" repeats every card).
  const heads = groups.length > 1
  const style = rivalColour ? ({ '--rival': rivalColour } as CSSProperties) : undefined

  return (
    <>
      {groups.map(({ group, games: list }) => {
        const ids = list.map((g) => g.id)
        const cols = colsOf[group]
        const lane = group === 'live'
        return (
          <Fragment key={group}>
            {heads && (
              <h3
                id={`sc-g-${group}`}
                className={`sc-group-head${showing ? ' is-away' : ''}`}
                data-group={group}
              >
                <span className="sc-group-word">{GROUP_WORD[group]}</span>
                <span className="sc-group-n num" aria-hidden="true">
                  {list.length}
                </span>
                <span className="sr-only">
                  , {list.length} {list.length === 1 ? 'game' : 'games'}
                </span>
              </h3>
            )}
            <div
              ref={grids[group]}
              role="group"
              aria-labelledby={heads ? `sc-g-${group}` : undefined}
              aria-label={heads ? undefined : `${GROUP_WORD[group]} games`}
              className={`game-grid${lane ? '' : ' game-list'}${showing ? ' has-open' : ''}`}
              data-group={group}
              data-one={lane && list.length === 1 ? '' : undefined}
              style={style}
            >
              {list.map((g) => {
                const key = cols === 0 ? null : `${group}:${g.id}`
                return [
                  <GameCard
                    key={g.id}
                    game={g}
                    teamId={teamId}
                    rivalId={rivalId}
                    sides={sides}
                    upcoming={upcoming.get(g.id) ?? []}
                    open={g.id === open?.id && !closing}
                    origin={tabOrigin(ids, g.id, cols)}
                    date={date}
                    pending={pending}
                    onPick={(e) => go(g.id, { keyboard: e.detail === 0 })}
                  />,
                  key != null && key === openKey && slot(`slot-${g.id}`),
                  ghostAt(key),
                ]
              })}
            </div>
            {cols === 0 && openKey === `${group}:strip` && slot('slot-strip')}
            {cols === 0 && ghostAt(`${group}:strip`)}
          </Fragment>
        )
      })}
    </>
  )
}

/** "6 of 15 games · 9 of your players in action" under the bar. */
function GamesSummary({ lens, all, mine, players }: { lens: Lens; all: number; mine: number; players: number }) {
  const games = (n: number) => `${n} ${n === 1 ? 'game' : 'games'}`
  const who = players ? `${players} of your players in action` : 'none of your players in action'
  if (mine === all && all > 0) return <>All games include your players · {who}</>
  if (lens === 'mine')
    return (
      <>
        <b className="num">{mine}</b> of {games(all)} · {who}
      </>
    )
  return (
    <>
      All {games(all)} · {who}
    </>
  )
}

/** Any day of the season, for going further back than the strip shows. */
function DayJump({ data, onPick }: { data: ScoreDay; onPick: (day: number) => void }) {
  return (
    <label className="row day-jump">
      <span className="sr-only">Jump to a day</span>
      <select value={data.day} onChange={(e) => onPick(Number(e.target.value))}>
        {data.days.map((d) => (
          <option key={d.day} value={d.day}>
            {longDayLabel(d.date)} · {d.games} {d.games === 1 ? 'game' : 'games'}
          </option>
        ))}
      </select>
      <svg className="day-jump-chevron" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
        <path d="M3.5 5.5 7 9l3.5-3.5" stroke="currentColor" strokeWidth="1.6" fill="none" />
      </svg>
    </label>
  )
}

function DayStrip({ data, onPick }: { data: ScoreDay; onPick: (day: number) => void }) {
  const i = data.days.findIndex((d) => d.day === data.day)
  const around = data.days.slice(Math.max(0, i - 2), i + 3)
  const prev = data.days[i - 1]
  const next = data.days[i + 1]
  const today = usToday()
  return (
    <nav className="row day-strip" aria-label="Game days">
      <button
        className="secondary icon-btn"
        disabled={!prev}
        onClick={() => prev && onPick(prev.day)}
        aria-label="Earlier day"
      >
        ‹
      </button>
      {around.map((d) => (
        <button
          key={d.day}
          className="secondary day-chip"
          aria-pressed={d.day === data.day}
          aria-label={`${dayLabel(d.date)}${d.date === today ? ', tonight' : ''}, ${d.games} games`}
          onClick={() => onPick(d.day)}
        >
          {d.date === today && <span className="day-tonight" aria-hidden="true" />}
          <span>{dayLabel(d.date)}</span>
          <span className="muted small tnum">{d.games}</span>
        </button>
      ))}
      <button
        className="secondary icon-btn"
        disabled={!next}
        onClick={() => next && onPick(next.day)}
        aria-label="Later day"
      >
        ›
      </button>
    </nav>
  )
}

/** Tonight's nine category figures for one fantasy team, from its players' box score lines. */
function nightFigures(t: ReturnType<typeof nightTotals>): StatValue[] {
  const pct = (m: number, a: number) => (a ? m / a : 0)
  return [
    { stat: 'FG%', value: pct(t.fgm, t.fga) },
    { stat: 'FT%', value: pct(t.ftm, t.fta) },
    { stat: '3PM', value: t.tpm },
    { stat: 'REB', value: t.reb },
    { stat: 'AST', value: t.ast },
    { stat: 'STL', value: t.stl },
    { stat: 'BLK', value: t.blk },
    { stat: 'TO', value: t.to },
    { stat: 'PTS', value: t.pts },
  ]
}

/**
 * Tonight in your matchup, as League's line score sheet: your house light in the near corner and
 * your rival's crest light in the far one. The night's category count leads ("2–5–2 Behind so
 * far"), then CatStrip pair with tonight's figures (your row on top, the bar toward whoever leads)
 * and the night's top performer. Before your rival has played, the strip is your row alone.
 */
function YourNight({
  games,
  teamId,
  matchup,
  sides,
}: {
  games: Game[]
  teamId: number
  matchup: TonightMatchup | null
  sides: Sides
}) {
  const t = nightTotals(games, teamId)
  if (t.played === 0) return null
  const o = matchup ? nightTotals(games, matchup.opponentId) : null
  const top = best(myLines(games, teamId))
  const mineFig = nightFigures(t)
  // Only compare once they have played tonight; an empty side isn't a contest.
  const versus = matchup != null && o != null && o.played > 0
  const theirFig = versus ? nightFigures(o) : null
  const lead = (stat: string, a: number, b: number) => (stat === 'TO' ? a < b : a > b)
  let [w, l, tie] = [0, 0, 0]
  if (theirFig)
    mineFig.forEach((m, i) => {
      const th = theirFig[i].value
      if (m.value === th) tie++
      else if (lead(m.stat, m.value, th)) w++
      else l++
    })
  const live = games.some((g) => g.status === 'live')
  const verdict = w > l ? 'W' : w < l ? 'L' : 'T'
  const verdictText = live
    ? { W: 'Ahead so far', L: 'Behind so far', T: 'Level so far' }[verdict]
    : { W: 'Won the night', L: 'Lost the night', T: 'Split the night' }[verdict]
  const record = tie ? [w, l, tie] : [w, l]
  return (
    <section
      className={`sc-tonight${matchup ? ' versus' : ''}`}
      aria-labelledby="sc-tn-title"
      style={matchup && sides.rival ? ({ '--rival': sides.rival.colour } as CSSProperties) : undefined}
    >
      <h2 className="sc-tn-title" id="sc-tn-title">
        <Television aria-hidden="true" />
        <span>
          {matchup ? 'Tonight in your matchup' : `Your ${live ? 'night so far' : 'night'}`}
          {matchup && <span className="sc-tn-vs"> · vs {matchup.opponentName}</span>}
        </span>
      </h2>
      {versus ? (
        <p className="sc-tn-score">
          <span className="num sc-tn-big" aria-label={`${w} won, ${l} lost${tie ? `, ${tie} tied` : ''}`}>
            {record.map((n, i) => (
              <Fragment key={i}>
                {i > 0 && <i aria-hidden="true">–</i>}
                {n}
              </Fragment>
            ))}
          </span>
          <span className={`sc-tn-verdict ${verdict}`}>{verdictText}</span>
        </p>
      ) : (
        matchup && <p className="sc-tn-wait">They haven't played tonight</p>
      )}
      <div className="sc-tn-strip">
        {versus && sides.rival ? (
          <CatStripPair
            a={{ id: teamId, name: sides.you.name, short: 'You', colour: sides.you.colour, week: mineFig, today: mineFig }}
            b={{
              id: matchup.opponentId,
              name: sides.rival.name,
              short: shortTeam(sides.rival.name),
              colour: sides.rival.colour,
              week: theirFig!,
              today: theirFig,
            }}
            top="today"
            mine="a"
            close={false}
            label="Tonight's categories"
          />
        ) : (
          <ul className="sc-tn-solo" aria-label="Your categories tonight">
            {mineFig.map((f) => (
              <li key={f.stat} aria-label={`${f.stat} ${formatStat(f.stat, f.value)}`}>
                <span className="sc-tn-cat" aria-hidden="true">
                  {f.stat === 'TO' ? 'TO↓' : f.stat}
                </span>
                <b className="num" aria-hidden="true">
                  {formatStat(f.stat, f.value)}
                </b>
              </li>
            ))}
          </ul>
        )}
      </div>
      {top && (
        <p className="sc-tn-lead">
          <PlayerLink player={{ id: top.player_id, name: top.name }} decorative>
            <PlayerHead player={{ id: top.player_id, name: top.name }} size={28} />
          </PlayerLink>
          <span>
            <PlayerLink player={{ id: top.player_id, name: top.name }} /> led with {statLine(top)}
          </span>
        </p>
      )}
    </section>
  )
}

/**
 * One game. Game Night: a game with your players or your rival's lifts off the page and carries the
 * owner mark (your crest and theirs, each with its count). A finished or live game with neither sits
 * back, flat with grey logos and "Not in your matchup". The winning score gets a small caret.
 */
function GameCard({
  game,
  teamId,
  rivalId = null,
  sides,
  upcoming,
  open,
  origin,
  date,
  pending = false,
  onPick,
}: {
  game: Game
  teamId: number
  /** This week's opponent, whose players in the game count as a stake too. */
  rivalId?: number | null
  sides: Sides
  /** Your players in this game from the week's fixtures, for games that haven't started. */
  upcoming: FixturePlayer[]
  /** Its box score is open: the card comes forward and is the box's tab. */
  open: boolean
  /** Where the card grows from when it comes forward (edge cards grow inward). */
  origin: string
  date: string | null | undefined
  /** The scores are still on their way: started games show a soft pulse where the numbers go. */
  pending?: boolean
  onPick: (e: MouseEvent<HTMLButtonElement>) => void
}) {
  const scheduled = game.status === 'scheduled'
  // A game with nothing to open is a plain card, so its names can open the player card themselves.
  const plain = scheduled && !(game.call ?? null)
  const mine = myPlayersIn(game, teamId, upcoming)
  const lead = leader(game)
  const top = best(game.lines)
  const rostered = game.lines.filter((l) => l.owner_team_id != null).length
  const rivals =
    rivalId == null
      ? []
      : game.lines.filter((l) => l.owner_team_id === rivalId).map((l) => ({ player_id: l.player_id, name: l.name }))
  const known = !scheduled && !pending
  const stake = mine.length > 0 || rivals.length > 0
  const cold = known && !stake
  const final = game.status === 'final'
  const call = game.call ?? null
  const showCalls = useFeature('game_calls')
  // The open game's edge runs from the away club's light to the home club's.
  const edge = {
    ...tabStyle(origin),
    '--ta': teamLight(game.away.abbrev) ?? 'var(--accent)',
    '--tb': teamLight(game.home.abbrev) ?? 'var(--accent)',
  } as CSSProperties
  const ember = emberOf(game)
  const tick = useClockTick(game.clock)
  const left = game.status === 'live' ? timeLeftLine(ember.clock) : game.status === 'final' ? 'Final' : ''
  const className = [
    'game-card',
    'sc-ember',
    mine.length ? 'has-mine' : '',
    stake ? 'stake' : '',
    cold ? 'cold' : '',
    open ? 'is-tab' : '',
    call ? 'has-call' : '',
    // Room for "Our call · 84%" in the foot: a long top performer keeps one stat.
    call && top && shortName(top.name).length > 10 ? 'one' : '',
    // The "Not in your matchup" note: on a narrow card "off by N" drops.
    cold && rivalId != null ? 'crowd' : '',
  ]
    .filter(Boolean)
    .join(' ')
  const body = (
    <>
      <Burn />
      {call && <CallPlate />}
      <span className="game-status">
        {final && call ? (
          <span className="gt-called">
            <GameTime game={game} ember={ember} />
            <CallVerdict game={game} />
          </span>
        ) : (
          <GameTime game={game} ember={ember} />
        )}
        {stake ? (
          <OwnerMark mine={mine} rivals={rivals} sides={sides} />
        ) : (
          cold && rivalId != null && <span className="game-cold muted">Not in your matchup</span>
        )}
      </span>
      <TeamRow
        side={game.away}
        state={scheduled ? 'pre' : lead === 'away' ? 'lead' : lead === 'home' ? 'trail' : 'level'}
        filling={pending && !scheduled}
        won={final && lead === 'away'}
        call={call}
      />
      <TeamRow
        side={game.home}
        state={scheduled ? 'pre' : lead === 'home' ? 'lead' : lead === 'away' ? 'trail' : 'level'}
        filling={pending && !scheduled}
        won={final && lead === 'home'}
        call={call}
        home
      />
      {call && <CallTotal game={game} />}
      <span className="game-foot small">
        <span className="sc-foot-a">
        {pending && !scheduled ? (
          <span className="muted game-foot-text">Fetching the box score</span>
        ) : top && !scheduled ? (
          <>
            <PlayerHead player={{ id: top.player_id, name: top.name }} size={20} />
            <span className="game-foot-text">
              <b>{shortName(top.name)}</b> <TopStats line={statLine(top)} />
            </span>
            {top.owner_team_id === teamId && <span className="badge badge-you">You</span>}
          </>
        ) : mine.length > 0 ? (
          // The owner mark up top already counts them, so the foot is just the names (Can, 2026-11-27).
          <FootNames players={mine} links={plain} />
        ) : rostered > 0 ? (
          <span className="muted">{rostered} rostered in your league</span>
        ) : (
          <span className="muted">None of your players</span>
        )}
        {call && <CallLabel call={call} />}
        {scheduled && !call && !showCalls && <ProCall />}
        </span>
        {/* As the open box's tab, the foot reads like the box head: time left and the day. */}
        <span className="sc-foot-b" aria-hidden="true">
          {left && (
            <>
              {left}
              <i />
            </>
          )}
          {dayLabel(date)}
        </span>
      </span>
      <CallSentence game={game} />
    </>
  )
  // A game that hasn't started opens its pre-game box once Our call is in; before that there's nothing to open.
  if (scheduled && !call)
    return (
      <div className={className} data-game={game.id} {...emberAttrs(ember, tabStyle(origin))}>
        {body}
      </div>
    )
  return (
    <button
      className={className}
      data-game={game.id}
      aria-expanded={open}
      aria-controls={open ? 'box' : undefined}
      onClick={onPick}
      {...emberAttrs(ember, edge, tick)}
    >
      {body}
    </button>
  )
}

/**
 * Whose players are in a game: your crest with your count, your rival's crest with theirs. The names
 * are in the title and in screen-reader text; the card's one face is its top performer's.
 */
/**
 * Your players in a game with no box score yet, face and name. Names that don't fit drop off whole,
 * last first, and a "+N" stands in for them; the owner mark's label reads them all.
 */
function FootNames({ players, links }: { players: { player_id: number; name: string }[]; links: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  const fit = useFitCount(ref, players.length)
  const cut = fit < players.length
  return (
    <span ref={ref} className="game-foot-text sc-names" title={cut ? players.map((p) => p.name).join(', ') : undefined}>
      {players.map((p, i) => (
        <Fragment key={p.player_id}>
          {/* A real space for copy and screen readers; the flex gap does the spacing on screen. */}
          {i > 0 && ' '}
          <span className="sc-name" data-fit="" hidden={i >= fit}>
            {/* Every player row has a face (Can, 2026-11-29: "Player photo is also needed, not just name"). */}
            <PlayerHead player={{ id: p.player_id, name: p.name }} size={20} />
            <span className="sc-name-text">
              {links ? (
                <PlayerLink player={{ id: p.player_id, name: p.name }}>{shortName(p.name)}</PlayerLink>
              ) : (
                shortName(p.name)
              )}
            </span>
          </span>
        </Fragment>
      ))}
      <span
        className="sc-more num"
        data-fit-more=""
        data-more={Math.max(1, players.length - fit)}
        hidden={!cut}
        aria-hidden="true"
      />
    </span>
  )
}

function OwnerMark({
  mine,
  rivals,
  sides,
}: {
  mine: { name: string }[]
  rivals: { name: string }[]
  sides: Sides
}) {
  const names = (ps: { name: string }[]) => ps.map((p) => p.name).join(', ')
  const label = [
    mine.length > 0 && `${mine.length} of your players: ${names(mine)}`,
    rivals.length > 0 && `${rivals.length} of your opponent's: ${names(rivals)}`,
  ]
    .filter(Boolean)
    .join('. ')
  const side = (team: { name: string; colour: string }, n: number, who: string) => (
    <span className={`sc-own-side ${who}`}>
      <TeamCrest name={team.name} colour={team.colour} size={18} />
      <b className="num">{n}</b>
    </span>
  )
  return (
    <span className="sc-own" title={label}>
      <span className="sc-own-marks" aria-hidden="true">
        {mine.length > 0 && side(sides.you, mine.length, 'you')}
        {rivals.length > 0 && sides.rival && side(sides.rival, rivals.length, 'rival')}
      </span>
      <span className="sr-only">{label}</span>
    </span>
  )
}

function TeamRow({
  side,
  state,
  home = false,
  filling = false,
  won = false,
  call = null,
}: {
  side: Game['home']
  state: 'lead' | 'trail' | 'level' | 'pre'
  home?: boolean
  /** The score is on its way. */
  filling?: boolean
  /** The final winner: a small caret after the score. */
  won?: boolean
  /** Our call for the game: this side's figure in a fourth column. */
  call?: Game['call']
}) {
  return (
    <span className={`team-row ${state}`}>
      <span className="team-logo-slot">
        <TeamLogo abbrev={side.abbrev} size={28} />
      </span>
      <span className="team-name" title={home ? `${side.name} (home)` : side.name}>
        <b>{side.abbrev}</b>
        <span className="team-nick muted">{shortNick(nickname(side.name))}</span>
        {home && <span className="sr-only"> (home)</span>}
      </span>
      <span className="num score">
        {filling ? <Bone w={26} h={16} className="sc-score-bone" /> : state === 'pre' ? '' : (side.score ?? '')}
        {won && (
          <svg className="win-caret" viewBox="0 0 6 8" width="6" height="8" aria-label=", won">
            <path d="M6 0v8L0 4z" />
          </svg>
        )}
      </span>
      {call && <CallCell call={call} side={home ? 'home' : 'away'} />}
    </span>
  )
}

/** "34 pts, 9 ast": the stats after the first can drop on a narrow card with our call in the foot. */
function TopStats({ line }: { line: string }) {
  const at = line.indexOf(', ')
  if (at < 0) return <>{line}</>
  return (
    <>
      {line.slice(0, at)}
      <span className="s2">{line.slice(at)}</span>
    </>
  )
}

/** Scores are on their way: a quiet line where "Your night" will be. */
function ScoresFilling({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  return (
    <p className="sc-filling small muted" role="status">
      {failed ? (
        <>
          Couldn't fetch the scores.{' '}
          <button type="button" className="ghost sc-retry" onClick={onRetry}>
            Try again
          </button>
        </>
      ) : (
        <>
          <Spinner />
          Fetching the scores
        </>
      )}
    </p>
  )
}

type Hop = 'prev' | 'next'
interface BoxNav {
  onClose: () => void
  onHop: (dir: Hop) => void
  /** The games either side of this one (games that open, in the grid's order). */
  hops: [Game | undefined, Game | undefined]
}

/**
 * The open box's title line: "Box score · Lakers at Suns", the team switch, the arrows to the games
 * either side, and Close (Esc). It pins under the top bar while you read; once the tab (which carries
 * the score) has scrolled away, it shows the score and clock in its place. On phones it always shows
 * the score, with the clock line under it, and the team switch drops to its own row.
 */
function BoxTitle({
  game,
  date,
  teamSwitch,
  onClose,
  onHop,
  hops,
  pregame,
}: BoxNav & {
  game: Game
  date: string | null | undefined
  teamSwitch?: (short: boolean) => ReactNode
  /** Before tip-off: the countdown and lineup-news line, and the title reads "Pre-game box". */
  pregame?: ReactNode
}) {
  const ember = emberOf(game)
  const phone = useMediaQuery('(max-width: 640px)')
  const narrow = useMediaQuery('(max-width: 1060px)')
  const ref = useRef<HTMLDivElement>(null)
  const [stuck, setStuck] = useState(false)
  const [gone, setGone] = useState(false)
  useEffect(() => {
    let raf = 0
    const check = () => {
      raf = 0
      const el = ref.current
      if (!el) return
      const top = topbarHeight()
      setStuck(el.getBoundingClientRect().top <= top + 0.5 && (el.parentElement?.getBoundingClientRect().top ?? 0) < top - 1)
      const card = cardOf(game.id)
      setGone(!!card && card.getBoundingClientRect().bottom < top + 24)
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(check)
    }
    check()
    addEventListener('scroll', onScroll, { passive: true })
    return () => {
      removeEventListener('scroll', onScroll)
      cancelAnimationFrame(raf)
    }
  }, [game.id])
  const a = game.away.score ?? 0
  const h = game.home.score ?? 0
  const started = game.status !== 'scheduled'
  const left = game.status === 'live' ? timeLeftLine(ember.clock) : ''
  const name = (g: Game | undefined) => (g ? `${g.away.abbrev} at ${g.home.abbrev}` : '')
  return (
    <>
      <div
        ref={ref}
        className={`sc-bp-title${stuck ? ' stuck' : ''}${gone ? ' show-score' : ''}${pregame ? ' sc-bp-pre' : ''}`}
      >
        <h2 id="box-title" tabIndex={-1}>
          <span className="sc-bt-label" aria-hidden="true">
            {pregame ? 'Pre-game box' : 'Box score'}
            <span className="sc-bt-dot">·</span>
            <span className="sc-bt-sub">
              {nickname(game.away.name)} at {nickname(game.home.name)}
            </span>
          </span>
          <span className="sc-bt-score" aria-hidden="true">
            <span className={`sc-bt-side${started && a < h ? ' trail' : ''}`}>
              <span className="sc-bt-abbr">{game.away.abbrev}</span>
              <span className="num sc-bt-pts">{game.away.score ?? ''}</span>
            </span>
            <span className={`sc-bt-side${started && h < a ? ' trail' : ''}`}>
              <span className="sc-bt-abbr">{game.home.abbrev}</span>
              <span className="num sc-bt-pts">{game.home.score ?? ''}</span>
            </span>
            <span className="sc-bt-time">
              <GameTime game={game} ember={ember} />
            </span>
          </span>
          <span className="sr-only">
            {pregame ? (
              <>
                Pre-game box: {game.away.name} at {game.home.name}
              </>
            ) : (
              <>
                Box score: {game.away.name} {game.away.score ?? ''}, {game.home.name} {game.home.score ?? ''}
                {left ? `, ${left}` : ''}
              </>
            )}
          </span>
        </h2>
        {pregame ? (
          // Before tip-off: the tip time (on wide screens), the countdown and the lineup-news window.
          <span className="sc-bt-line">
            {!phone && (
              <>
                <GameTime game={game} ember={ember} />
                <i />
              </>
            )}
            {pregame}
          </span>
        ) : (
          <span className="sc-bt-line" aria-hidden="true">
            <GameTime game={game} ember={ember} />
            {left && (
              <>
                <i />
                {left}
              </>
            )}
            <i />
            {dayLabel(date)}
          </span>
        )}
        {!phone && teamSwitch?.(narrow)}
        <div className="sc-tools">
          {(['prev', 'next'] as const).map((d, i) => (
            <button
              key={d}
              type="button"
              className="sc-hop"
              data-hop={d}
              disabled={!hops[i]}
              aria-label={`${d === 'prev' ? 'Previous' : 'Next'} game${hops[i] ? `: ${name(hops[i])}` : ''}`}
              title={name(hops[i])}
              onClick={() => onHop(d)}
            >
              {d === 'prev' ? <CaretLeft size={16} weight="bold" /> : <CaretRight size={16} weight="bold" />}
            </button>
          ))}
          <button
            type="button"
            className="sc-close"
            aria-label={pregame ? 'Close pre-game box' : 'Close box score'}
            aria-keyshortcuts="Escape"
            onClick={onClose}
          >
            <X size={16} weight="bold" aria-hidden="true" />
            <span className="sc-close-label">Close</span>
            <kbd>Esc</kbd>
          </button>
        </div>
      </div>
      {phone && teamSwitch && <div className="sc-switch-row">{teamSwitch(true)}</div>}
    </>
  )
}

/** A box score opened before its numbers are in: the game's header and a spinner, swapped for the table when ready. */
function BoxScoreFetching({
  game,
  date,
  failed,
  onRetry,
  ...nav
}: BoxNav & {
  game: Game
  date: string | null | undefined
  failed: boolean
  onRetry: () => void
}) {
  return (
    <div className="sc-box sc-box-fetching" aria-busy={!failed}>
      <BoxTitle game={game} date={date} {...nav} />
      <div className="sc-box-wait" role="status">
        {failed ? (
          <>
            <span>Couldn't fetch the box score.</span>
            <button type="button" className="secondary" onClick={onRetry}>
              Try again
            </button>
          </>
        ) : (
          <>
            <Spinner size={22} />
            <span>Fetching box score</span>
          </>
        )}
      </div>
    </div>
  )
}

function Spinner({ size = 14 }: { size?: number }) {
  return (
    <svg className="spinner" width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="2.5" fill="none" strokeDasharray="30 20" />
    </svg>
  )
}

function BoxScore({
  game,
  date,
  teamId,
  rivalId = null,
  rivalColour,
  abbrev,
  after,
  ...nav
}: BoxNav & {
  game: Game
  date: string | null | undefined
  teamId: number
  /** This week's opponent: their players' rows get an edge in the rival's crest colour. */
  rivalId?: number | null
  rivalColour?: string
  abbrev: Map<number, string>
  /** Under the table, for the team shown: the live line while the game is on. */
  after?: (side: Game['away']) => ReactNode
}) {
  // It opens in place under its game, so it never scrolls the page (Front Row).
  // The header row stays in view while you scroll down the players. A table that fits sticks
  // under the top bar; one too wide for the card scrolls in a window-tall box of its own.
  const wrap = useRef<HTMLDivElement>(null)
  const fits = useFitsWidth(wrap)

  // Tapping a category sorts the team's players by it and lights that column. Columns 1-3 are Player, Owner and Min; the categories follow.
  const [sort, setSort] = useState<BoxSort>(null)
  const col = sort ? BOX_CATS.findIndex((c) => c.key === sort.cat) + 4 : undefined

  // One team at a time keeps the box score short (Can, 2026-11-06). It opens on the team with more
  // of your players (the away team on a tie) and keeps your pick until another game is opened.
  const sides = [game.away, game.home]
  const mineOn = (side: Game['away']) =>
    game.lines.filter((l) => l.pro_team_id === side.pro_team_id && l.owner_team_id === teamId).length
  const opening = mineOn(game.home) > mineOn(game.away) ? game.home : game.away
  const [picked, setPicked] = useState<{ game: number; team: number } | null>(null)
  const side = sides.find((s) => picked?.game === game.id && s.pro_team_id === picked.team) ?? opening
  const fa = best(game.lines.filter((l) => l.owner_team_id == null))
  // No sort: the starting five, a break, then the bench (Can, 2026-11-06). A sort ranks the whole team.
  const teamLines = game.lines.filter((l) => l.pro_team_id === side.pro_team_id)
  // Ringed Five (Can, 2026-11-29): while the game is on and ESPN says who is on the floor (floorKnown), they
  // get a pen ring and, by default, lead the list above the Bench cut. Anything less sure shows nothing.
  const known = floorKnown(teamLines, game.status === 'live')
  const [fiveFirst, setFiveFirst] = useState(readFiveFirst)
  const floor = known && fiveFirst ? splitFloor(teamLines, sort) : null
  const split = floor ? null : splitStarters(teamLines, sort)
  // Sorted, the five lose their block, so each keeps his face lit by the team's colour.
  // Your and your rival's abbreviations size the dot box, so both dots line up hugging the wider name.
  const marked = [teamId, rivalId].flatMap((id) => (id != null && abbrev.has(id) ? [abbrev.get(id)!] : []))
  // Desktop: in the title line. Phones: its own row. Narrow screens use the clubs' nicknames.
  const teamSwitch = (short: boolean) => (
    <div className="segmented sc-team-switch" role="group" aria-label="Team">
      {sides.map((s) => (
        <button
          key={s.pro_team_id}
          type="button"
          aria-pressed={s.pro_team_id === side.pro_team_id}
          onClick={() => setPicked({ game: game.id, team: s.pro_team_id })}
          style={{ '--tl': teamLight(s.abbrev) ?? 'var(--accent)' } as CSSProperties}
        >
          <TeamLogo abbrev={s.abbrev} size={20} />
          <span className="sc-team-label">{short ? nickname(s.name) : s.name}</span>
        </button>
      ))}
    </div>
  )
  const row = (l: GameLine) => (
    <BoxRow
      key={l.player_id}
      line={l}
      mine={l.owner_team_id === teamId}
      rival={rivalId != null && l.owner_team_id === rivalId}
      abbrev={abbrev}
      marked={marked}
      starter={!split && !floor && l.starter}
      floor={known}
      team={side.abbrev}
    />
  )
  return (
    <div className="sc-box box-card" style={rivalColour ? ({ '--rival': rivalColour } as CSSProperties) : undefined}>
      <BoxTitle game={game} date={date} teamSwitch={teamSwitch} {...nav} />
      <CallBand game={game} />
      <div
        ref={wrap}
        className={`table-wrap box-scroll${fits ? ' fits' : ''}`}
        {...(fits ? {} : { tabIndex: 0, role: 'region', 'aria-label': 'Box score' })}
      >
        <table
          className="box"
          data-col={col}
          data-oncourt={known ? '' : undefined}
          data-floor={floor ? '' : undefined}
        >
          <thead>
            <tr>
              <th scope="col" className="left">
                PLAYER
                {known && (
                  <button
                    type="button"
                    className="sc-oc-key"
                    aria-pressed={fiveFirst}
                    onClick={() => {
                      setFiveFirst(!fiveFirst)
                      saveFiveFirst(!fiveFirst)
                    }}
                  >
                    <OnCourtGlyph />
                    On court
                    {fiveFirst && <ArrowDown className="sc-dir" size={10} weight="bold" aria-hidden />}
                  </button>
                )}
              </th>
              <th scope="col" className="left" title="The fantasy team in this league that owns him">
                OWNER
              </th>
              <th scope="col">MIN</th>
              {BOX_CATS.map((c) => {
                const on = sort?.cat === c.key ? sort : null
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={on ? (on.dir === 'desc' ? 'descending' : 'ascending') : undefined}
                  >
                    <button
                      type="button"
                      className="sc-key"
                      title={`Sort by ${c.name}`}
                      onClick={() => setSort((s) => nextSort(s, c.key))}
                    >
                      {c.label}
                      {on &&
                        (on.dir === 'desc' ? (
                          <ArrowDown className="sc-dir" size={10} weight="bold" aria-hidden />
                        ) : (
                          <ArrowUp className="sc-dir" size={10} weight="bold" aria-hidden />
                        ))}
                      <span className="sc-caret" aria-hidden="true" />
                    </button>
                  </th>
                )
              })}
            </tr>
          </thead>
          {floor ? (
            <>
              <tbody key={`${side.pro_team_id}-floor`} className="sc-starters">
                {floor.floor.map(row)}
              </tbody>
              <tbody key={`${side.pro_team_id}-off`} className="sc-bench">
                <BenchBreak count={floor.bench.length} abbrev={side.abbrev} />
                {floor.bench.map(row)}
              </tbody>
            </>
          ) : split ? (
            <>
              <tbody key={`${side.pro_team_id}-starters`} className="sc-starters">
                {split.starters.map(row)}
              </tbody>
              <tbody key={`${side.pro_team_id}-bench`} className="sc-bench">
                <BenchBreak count={split.bench.length} abbrev={side.abbrev} />
                {split.bench.map(row)}
              </tbody>
            </>
          ) : (
            <tbody key={side.pro_team_id}>{sortLines(teamLines, sort).map(row)}</tbody>
          )}
        </table>
      </div>
      {after?.(side)}
      {fa && (
        <p className="small muted box-foot">
          Best free agent in this game:{' '}
          <strong>
            <PlayerLink player={{ id: fa.player_id, name: fa.name }} />
          </strong>
          , {statLine(fa)} ({fa.fgm}/{fa.fga} FG).
        </p>
      )}
    </div>
  )
}

function BoxRow({
  line: l,
  mine,
  rival = false,
  abbrev,
  marked,
  starter = false,
  floor = false,
  team,
}: {
  line: GameLine
  mine: boolean
  /** One of this week's opponent's players. */
  rival?: boolean
  abbrev: Map<number, string>
  /** Your and your rival's abbreviations: they size the dot box so the dots line up. */
  marked: string[]
  /** Marks a starter while a sort has merged the list. */
  starter?: boolean
  /** The team's on-court flags are trusted: the five get a ring and a position tag, the rest step back. */
  floor?: boolean
  team: string
}) {
  const owner = l.owner_team_id == null ? 'FA' : (abbrev.get(l.owner_team_id) ?? '')
  const checkedIn = useCheckIn(l.on_court)
  const on = floor && l.on_court === true
  const classes = [
    mine && 'mine',
    rival && 'rival',
    starter && 'sc-starter',
    on && 'sc-on',
    on && checkedIn && 'sc-on-in',
    floor && !on && 'sc-off',
    floor && !on && l.minutes === 0 && 'sc-dnp',
  ]
  return (
    <tr className={classes.filter(Boolean).join(' ') || undefined}>
      <th scope="row">
        <span className="box-player">
          <PlayerLink player={{ id: l.player_id, name: l.name }} decorative>
            <PlayerHead player={{ id: l.player_id, name: l.name }} size={24} team={starter ? team : undefined} />
            {on && <OnCourtRing id={l.player_id} />}
            {on && l.position && (
              <span className="sc-pos" aria-hidden="true">
                {l.position}
              </span>
            )}
          </PlayerLink>
          <PlayerLink player={{ id: l.player_id, name: l.name }} />
          {on && <span className="sr-only">, On the court{l.position ? `, ${l.position}` : ''}</span>}
          {starter && <StarterNote />}
        </span>
      </th>
      <td className="left sc-owner">
        {mine || rival ? (
          // Your and your rival's abbreviations are stacked invisibly under the name, so the box is as wide as
          // the wider of the two and the dot at its top right lands in the same spot on every marked row.
          <span className="sc-owner-name">
            <span className="sc-owner-text">{owner}</span>
            {[...new Set(marked)].map((a) => (
              <span key={a} className="sc-owner-sizer" aria-hidden="true">
                {a}
              </span>
            ))}
            <span className={`sc-owner-dot ${mine ? 'you' : 'rival'}`} aria-hidden="true" />
          </span>
        ) : (
          owner
        )}
        {mine && <span className="sr-only"> (you)</span>}
        {rival && <span className="sr-only"> (your opponent)</span>}
      </td>
      <td className="muted">{l.minutes}</td>
      {BOX_CATS.map(({ key }) =>
        key === 'fg' || key === 'ft' ? (
          <td key={key} className="shot-cell">
            <ShotSplit
              made={key === 'fg' ? l.fgm : l.ftm}
              attempts={key === 'fg' ? l.fga : l.fta}
              label={key === 'fg' ? 'FG' : 'FT'}
            />
          </td>
        ) : (
          <td key={key}>{key === 'pts' ? <strong>{l.pts}</strong> : l[key]}</td>
        ),
      )}
    </tr>
  )
}

/** Five first is on unless this viewer turned it off (only "off" is stored). */
function readFiveFirst(): boolean {
  try {
    return localStorage.getItem('sc-floor') !== 'off'
  } catch {
    return true
  }
}

function saveFiveFirst(on: boolean) {
  try {
    if (on) localStorage.removeItem('sc-floor')
    else localStorage.setItem('sc-floor', 'off')
  } catch {
    // Private mode or blocked storage: the choice lasts until the box closes.
  }
}

/**
 * Whether a player on the floor got there by checking in while we watched (bench, then on the court), so his
 * mark draws in once. A player already on the floor when the box score opens just has it.
 */
function useCheckIn(onCourt: boolean | null | undefined): boolean {
  const [seen, setSeen] = useState(onCourt)
  const [checkedIn, setCheckedIn] = useState(false)
  if (seen !== onCourt) {
    setSeen(onCourt)
    setCheckedIn(seen === false && onCourt === true)
  }
  return checkedIn
}

function shortName(name: string): string {
  const parts = name.split(' ')
  return parts.length > 1 ? `${parts[0][0]}. ${parts.slice(1).join(' ')}` : name
}
