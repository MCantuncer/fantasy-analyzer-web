import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowDown,
  ArrowsDownUp,
  BookOpenText,
  CaretDown,
  Check,
  Prohibit,
  Pulse,
  Scales,
  Target,
  X,
} from '@phosphor-icons/react'
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { CSSProperties } from 'react'
import { fetchBookCompare, fetchBookRecord, fetchKuponNight, fetchKuponRecord } from '../api/client'
import {
  FULL_AT,
  GAME_STATS,
  PLAYER_STATS,
  STAT_NAME,
  STAT_UNIT,
  clock,
  gameStory,
  linesOf,
  median,
  nightLabel,
  nightTab,
  num,
  odds,
  plain,
  ranked,
  signed,
  sortLines,
  nextSort,
  isGapSort,
  GAP_SORT,
  picksNight,
  sureOf,
  tallyOf,
  lostWhy,
  MIN_ODD,
} from '../lib/iddaaCompare'
import type { BookCompare, CompareGame, Line, ListSort, SortKey, Stat } from '../lib/iddaaCompare'
import { useEscapeLayer } from '../lib/escapeStack'
import { useKuponSlips } from '../lib/useKuponSlips'
import { useMediaQuery } from '../lib/useMediaQuery'
import { useSwipeToClose } from '../lib/swipeToClose'
import { teamLight } from '../lib/nbaTeams'
import { usePlayerCard } from '../lib/playerCard'
import { MatchCard } from './MatchCard'
import { ProInside } from './ProInside'
import { SeedsDoor } from './SeedsDoor'
import { upgradeRequired } from '../lib/plans'
import { useFeature } from '../lib/pro'
import { PlayerHead, TeamLogo } from './PlayerHead'
import { PlayerLink } from './PlayerCard'
import { RungLadder, RungNote } from './RungTrack'
import { KuponSlipsView } from './Kupons'
import { KuponWires } from './KuponWires'
import { OurRecord } from './OurRecord'
import { EstimateTools } from './EstimateTools'
import { HowToRead } from './HowToRead'
import { Chance, KuponTag, useKuponPicks } from './EstimateBits'
import { kuponKey } from '../lib/coupons'
import { unitsSigned } from '../lib/ourRecord'
import { QuarterTrial } from './QuarterTrial'
import { GameSlate } from './GameStage'
import { PICK_KINDS, phaseOf, showGame } from '../lib/gameStage'
import type { Spot } from '../lib/nightFile'
import { NightSearch, type SearchLeague } from './NightFile'
import { SelectMenu } from './SelectMenu'
import { bringKupon } from '../lib/kuponFront'
import { CrazyDoor } from './CrazyDoor'
import { Waiting } from './Waiting'
import './IddaaCompare.css'

// The way in from My leagues lives in its own file; MyLeagues still imports it from here.
export { EstimatesTeaser } from './EstimatesTeaser'

interface Props {
  onBack: () => void
  /** The league player cards open in here: its player index fills search's "Not on tonight". */
  searchLeague?: SearchLeague | null
  /** Admins: a way over to Site health. */
  onHealth?: () => void
  /** The way to Seeds: the engine ideas on trial. */
  onSeeds?: () => void
  /** The door to Crazy 1's World. */
  onCrazy?: () => void
}

/** The disagree list comes 12 rows at a time ("Show 12 more"), 8 on phones. */
const PAGE = 12
const PAGE_PHONE = 8
const PHONE = '(max-width: 719px)'
/** Under this the board stacks each game's stub (KuponWires.css): the slips come first, then the games. */
const NARROW = '(max-width: 1099px)'

/** True at phone widths, following the window as it resizes. */
function usePhone() {
  const ask = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(PHONE).matches
  const [phone, setPhone] = useState(ask)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia(PHONE)
    const on = () => setPhone(mq.matches)
    on()
    mq.addEventListener?.('change', on)
    return () => mq.removeEventListener?.('change', on)
  }, [])
  return phone
}

/** "Seambook": the sportsbook's lines (iddaa, read through nesine) beside ours, night by night, the biggest gaps above the book
 *  first, and once the games are final each side judged against what happened. Comparison only:
 *  the book never feeds our model. */
export function IddaaCompare({ onBack, onHealth, onCrazy, onSeeds, searchLeague = null }: Props) {
  const allowed = useFeature('estimates')
  const qc = useQueryClient()
  const [day, setDay] = useState<number | null>(null)
  const q = useQuery({
    queryKey: ['book-compare', day],
    queryFn: () => fetchBookCompare(day),
    enabled: allowed,
    retry: (n, err) => !upgradeRequired(err) && n < 3,
    refetchInterval: (query) => (isTonight(query.state.data) ? 5 * 60_000 : false),
  })
  // Pro ran out while the page was open: the plan is read again once, and the page locks.
  const ended = !!upgradeRequired(q.error)
  useEffect(() => {
    if (ended) qc.invalidateQueries({ queryKey: ['me'] })
  }, [ended, qc])
  const data = q.data
  const [how, setHow] = useState(false)
  // the page head's spot for search: the night below fills it (it holds the night's lines)
  const [searchSlot, setSearchSlot] = useState<HTMLDivElement | null>(null)
  const [figSlot, setFigSlot] = useState<HTMLDivElement | null>(null)
  if (!allowed || ended) return <ProInside ended={ended} onBack={onBack} />
  const howButton = (where: 'wide' | 'phone') => (
    <button
      type="button"
      className={`ic-how-btn ic-how-${where}`}
      aria-haspopup="dialog"
      aria-expanded={how}
      aria-label={where === 'phone' ? 'How to read' : undefined}
      onClick={() => setHow(true)}
    >
      <BookOpenText size={where === 'phone' ? 20 : 18} aria-hidden="true" />
      {where === 'wide' && 'How to read'}
    </button>
  )
  return (
    <div className="ic stack">
      <div className="ic-head">
        <div className="ic-head-r1">
          <div className="ic-head-t">
            <h1 className="page-title" data-wait-lamp="">
              Our Estimates
            </h1>
            {data && <NightMeta data={data} />}
          </div>
          {/* how the night's Kupons stand: the slips below fill it (they hold the Kupons) */}
          {data && <div className="ic-figs" ref={setFigSlot} />}
          <div className="ic-head-btns">
            {howButton('wide')}
            {onHealth && (
              <button type="button" className="ic-health" aria-label="Site health" onClick={onHealth}>
                <Pulse size={18} aria-hidden="true" />
                Health
              </button>
            )}
            {onSeeds && <SeedsDoor onOpen={onSeeds} />}
            {onCrazy && <CrazyDoor onOpen={onCrazy} />}
          </div>
          {howButton('phone')}
        </div>
        <div className="ic-head-r2">
          {data && <NightTabs data={data} onDay={setDay} />}
          {data && data.games.length > 0 && <div className="ic-sr-slot" ref={setSearchSlot} />}
        </div>
      </div>
      {how && <HowToRead bands={data?.bands ?? null} onClose={() => setHow(false)} />}
      {/* The night arrives under the head, which stood through the wait. */}
      <div className="stack rise">
        {q.isPending && <Waiting label="Loading the night" className="wt-solo" />}
        {q.error && (
          <section className="card error stack" role="alert">
            <p>{q.error instanceof Error ? q.error.message : "Couldn't load the comparison."}</p>
          </section>
        )}
        {data ? (
          <Night
            data={data}
            onDay={setDay}
            key={data.day ?? 0}
            searchSlot={searchSlot}
            figSlot={figSlot}
            searchLeague={searchLeague}
          />
        ) : (
          // Without a night the running record still shows (it reads its own record).
          <OurRecord data={null} />
        )}
        {data && <LookLine data={data} />}
      </div>
    </div>
  )
}

function isTonight(data: BookCompare | undefined): boolean {
  return !!data && data.games.some((g) => g.status !== 'final')
}

function Night({
  data,
  onDay,
  searchSlot,
  figSlot,
  searchLeague,
}: {
  data: BookCompare
  onDay: (d: number) => void
  searchSlot: HTMLElement | null
  figSlot: HTMLElement | null
  searchLeague: SearchLeague | null
}) {
  const [stat, setStat] = useState<Stat | 'ALL'>('ALL')
  const [game, setGame] = useState<number | null>(null)
  const [pages, setPages] = useState(1)
  const [sort, setSort] = useState<ListSort>(GAP_SORT)
  const [fold, setFold] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [flash, setFlash] = useState<string | null>(null)
  // The open match card: Our Estimates from a game's "Player estimates"; Form from a Kupon pick.
  const [card, setCardState] = useState<{ id: number; view: 'form' | 'estimates'; side: 'away' | 'home' } | null>(
    null,
  )
  const setCard = (id: number | null) => setCardState(id == null ? null : { id, view: 'estimates', side: 'away' })
  const openForm = (id: number, side: 'away' | 'home') => setCardState({ id, view: 'form', side })

  // Every Kupon the server built tonight (the slips lead with the saved ones once the cut has passed) and the
  // Kupon record across nights. Neither is there on an older server: the slips are then built here.
  const { data: kuponNight } = useQuery({
    queryKey: ['kupon-night', data.day],
    queryFn: () => fetchKuponNight(data.day as number),
    enabled: data.day != null,
    retry: false,
    staleTime: 60_000,
    refetchInterval: isTonight(data) ? 5 * 60_000 : false,
  })
  const { data: kuponRecord } = useQuery({
    queryKey: ['kupon-record'],
    queryFn: () => fetchKuponRecord(),
    retry: false,
    staleTime: 5 * 60_000,
  })

  const lines = useMemo(() => linesOf(data, new Date()), [data])
  const settled = data.games.length > 0 && data.games.every((g) => g.status === 'final')
  const stage = useMemo(() => stageOf(lines, stat, game), [lines, stat, game])
  const cardGame = card == null ? null : (data.games.find((g) => g.game_id === card.id) ?? null)

  /** "See in game" on a mark card: filter to that game, bring the line forward and ring it. */
  const see = (l: Line) => {
    const pool = lines.filter((x) => x.kind === l.kind && x.game.game_id === l.game.game_id && x.gap != null)
    const at = ranked(pool, true).above.findIndex((x) => x.id === l.id)
    setStat('ALL')
    setSort(GAP_SORT)
    setGame(l.game.game_id)
    setOpen(null)
    if (at < 0) setFold(true)
    else setPages((p) => Math.max(p, Math.ceil((at + 1) / PAGE_PHONE))) // enough pages at either size
    setFlash(l.id)
  }
  /** A spot the Night File points at: bring it into view and ring it. A disagree row is found the way
   *  "See in game" finds it, but with every game and stat shown, so its rank matches the file's. */
  const jump = (s: Spot) => {
    if (s.where === 'disagree') {
      const l = s.line
      const pool = lines.filter((x) => x.kind === 'player' && x.gap != null)
      const at = ranked(pool, true).above.findIndex((x) => x.id === l.id)
      setStat('ALL')
      setSort(GAP_SORT)
      // a team's "Only this game" stays on while you walk its own game's rows
      if (game !== l.game.game_id) setGame(null)
      setOpen(null)
      if (at < 0) setFold(true)
      else setPages((p) => Math.max(p, Math.ceil((at + 1) / PAGE_PHONE)))
      setFlash(l.id)
      return
    }
    if (s.where === 'game') {
      showGame(s.gameId)
      requestAnimationFrame(() => ringSpot(document.querySelector<HTMLElement>('.ic-gs')))
      return
    }
    if (s.where === 'kupon') {
      bringKupon(s.kind)
      ringSpot(document.querySelector<HTMLElement>(`#ic-ku-${s.kind} [data-leg="${CSS.escape(s.lineId)}"]`))
      return
    }
    ringSpot(document.querySelector<HTMLElement>(`.ic-ku-wn [data-leg="${CSS.escape(s.lineId)}"]`))
  }
  useEffect(() => {
    if (!flash) return
    const raf = requestAnimationFrame(() => {
      const el = [...document.querySelectorAll<HTMLElement>('[data-line]')].find((e) => e.dataset.line === flash)
      const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      el?.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' })
    })
    const t = window.setTimeout(() => setFlash(null), 1800)
    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(t)
    }
  }, [flash])

  const slips = useKuponSlips(data, lines, kuponNight ?? null)
  const picked = useMemo(() => pickGames(data, lines), [data, lines])
  const narrow = useMediaQuery(NARROW)
  const kupons = (
    <KuponSlipsView data={data} lines={lines} slips={slips} onMatch={openForm} record={kuponRecord ?? null} figures={figSlot} />
  )
  return (
    <>
      <NightSearch
        data={data}
        lines={lines}
        slot={searchSlot}
        league={searchLeague}
        onJump={jump}
        onlyGame={game}
        onOnlyGame={(g) => {
          setGame(g)
          setPages(1)
          setOpen(null)
        }}
      />
      {/* The page's order (Hard Light): the board, the game on stage, our record, the slips, then where we
          and the book disagree and the tools. With the board stacked the slips come first, then the games. */}
      {narrow && kupons}
      <KuponWires
        games={data.games}
        lines={lines}
        slots={slips.shown}
        picksNote={picked.length > 0 ? <PicksNote games={picked} lines={lines} /> : null}
      />
      {data.games.length === 0 && (
        <div className="ic-sheet">
          <Empty data={data} onDay={onDay} />
        </div>
      )}
      <GamePicks data={data} lines={lines} onCard={setCard} />
      <OurRecord data={data} lines={lines} />
      {!narrow && kupons}
      {data.games.length > 0 && (
        <GapList
          lines={lines}
          games={data.games}
          settled={settled}
          stat={stat}
          game={game}
          pages={pages}
          sort={sort}
          onSort={setSort}
          fold={fold}
          open={open}
          flash={flash}
          onStat={(s) => {
            setStat(s)
            setPages(1)
            setOpen(null)
          }}
          onGame={(g) => {
            setGame(g)
            setPages(1)
            setOpen(null)
          }}
          onMore={() => setPages((p) => p + 1)}
          onFold={() => setFold((f) => !f)}
          onOpen={(id) => setOpen((o) => (o === id ? null : id))}
        />
      )}
      <EstimateTools
        data={data}
        lines={lines}
        settled={settled}
        divided={<HowDivided lines={lines} group="players" game={game} stage={stage} onSee={see} />}
        boxes={<GameBoxes data={data} lines={lines} />}
      />
      {cardGame && card && (
        <MatchCard
          key={`${card.id}-${card.view}-${card.side}`}
          game={cardGame}
          initialView={card.view}
          initialSide={card.side}
          onClose={() => setCard(null)}
        />
      )}
    </>
  )
}

/** Scrolls a spot into view, moves focus to it (its own button when it has one) and rings it with the
 *  page's flash, the ring "See in game" uses. */
function ringSpot(el: HTMLElement | null) {
  if (!el) return
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  // a tall spot (the Game picks stage) shows from its top, under the sticky bar; a row sits in the middle
  const tall = el.getBoundingClientRect().height > window.innerHeight * 0.6
  el.style.scrollMarginTop = tall ? '88px' : ''
  el.scrollIntoView({ block: tall ? 'start' : 'center', behavior: still ? 'auto' : 'smooth' })
  const target = el.matches('button, a') ? el : el.querySelector<HTMLElement>('button, a')
  target?.focus({ preventScroll: true })
  el.classList.remove('ic-flash')
  void el.offsetWidth // restart the ring when it is already on
  el.classList.add('ic-flash')
  window.setTimeout(() => el.classList.remove('ic-flash'), 1900)
}

/** The nights, in the head's second row: the open one carries the lamp's line, on the head's rule. */
function NightTabs({ data, onDay }: { data: BookCompare; onDay: (d: number) => void }) {
  const latest = data.days[data.days.length - 1]
  const settled = data.games.length > 0 && data.games.every((g) => g.status === 'final')
  // Oldest on the left, tonight on the right, like a calendar (Can 2026-11-22: past days read
  // as "after today" when they sat to the right). A long row starts scrolled to the open night.
  const nights = data.nights
  const row = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = row.current
    const on = el?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (el && on) el.scrollLeft = Math.max(0, on.offsetLeft + on.offsetWidth - el.clientWidth + 16)
  }, [data.day])
  return (
    <div className="ic-nights" role="tablist" aria-label="Night" ref={row}>
      {nights.map((n) => {
        const live = n.day === latest && !(n.day === data.day && settled)
        return (
          <button
            key={n.day}
            type="button"
            role="tab"
            className="ic-night"
            aria-selected={n.day === data.day}
            onClick={() => onDay(n.day)}
          >
            <b>
              {live ? 'Tonight' : nightTab(n.date) || `Day ${n.day}`}
              {live && <span className="ic-live" aria-label="reading lines" />}
            </b>
            {live && n.date && <span className="num">{nightLabel(n.date).split(' ').slice(1).join(' ')}</span>}
            {!live && <span className="sr-only">{`, ${n.games} games`}</span>}
          </button>
        )
      })}
    </div>
  )
}

/** The night's state, one line under the page's name: "1 live · 3 up next · Next tip 01:00", in the slate's own words
 *  (Live, Up next) so the two never disagree; "First tip" until any game has tipped. The last look at iddaa is the foot's. */
function NightMeta({ data }: { data: BookCompare }) {
  const n = data.games.length
  if (n === 0) return null
  const live = data.games.filter((g) => phaseOf(g) === 'live').length
  const upNext = data.games.filter((g) => phaseOf(g) === 'next').length
  const next = data.games
    .filter((g) => g.status === 'scheduled')
    .map((g) => g.tip)
    .sort()[0]
  return (
    <p className="ic-meta">
      {live + upNext > 0 ? (
        <>
          {live > 0 && (
            <span>
              <b className="num">{live}</b> live
            </span>
          )}
          {upNext > 0 && (
            <span>
              <b className="num">{upNext}</b> up next
            </span>
          )}
        </>
      ) : (
        <span>
          <b className="num">{n}</b> {n === 1 ? 'game' : 'games'}, all final
        </span>
      )}
      {next && clock(next) && (
        <span>
          {upNext < n ? 'Next' : 'First'} tip <b className="num">{clock(next)}</b>
        </span>
      )}
    </p>
  )
}

/** The foot: one line on the last look at iddaa (the bands moved to How to read). */
function LookLine({ data }: { data: BookCompare }) {
  const { look } = data
  return (
    <p className="ic-foot">
      {look.checked ? (
        <>
          Last look at iddaa <span className="num">{clock(look.checked)}</span>{' '}
          {look.ok === false ? (
            `failed${look.error ? `: ${look.error}` : ''}`
          ) : (
            <>
              worked · <span className="num">{look.matched}</span> of <span className="num">{look.games}</span>{' '}
              {look.games === 1 ? 'game' : 'games'} matched
            </>
          )}
        </>
      ) : (
        'No look at iddaa yet since the server started'
      )}
    </p>
  )
}

const ORDER = { final: 0, live: 1, scheduled: 2 } as const

interface ListProps {
  lines: Line[]
  games: CompareGame[]
  settled: boolean
  stat: Stat | 'ALL'
  game: number | null
  /** The list comes 12 rows at a time (8 on phones); this many pages of it are out. */
  pages: number
  /** The column the list is in order of; the biggest gap first by default. */
  sort: ListSort
  onSort: (s: ListSort) => void
  fold: boolean
  open: string | null
  flash: string | null
  onStat: (s: Stat | 'ALL') => void
  onGame: (g: number | null) => void
  onMore: () => void
  onFold: () => void
  onOpen: (id: string) => void
}

/** A row of the game filter: both logos and the teams. */
function GameOption({ g }: { g: CompareGame }) {
  return (
    <span className="ic-gl-go">
      <TeamLogo abbrev={g.away} size={20} fallback />
      <span>{g.away}</span> <span className="ic-gl-at">@</span> <TeamLogo abbrev={g.home} size={20} fallback />
      <span>{g.home}</span>
    </span>
  )
}

/** The end of a game filter row: the final score, Live, or the tip-off time. */
function GameWhen({ g }: { g: CompareGame }) {
  const phase = phaseOf(g)
  if (phase === 'final')
    return (
      <>
        Final{' '}
        <span className="num">
          {g.away_score}–{g.home_score}
        </span>
      </>
    )
  if (phase === 'live')
    return (
      <span className="ic-gl-lv">
        <span className="ic-live" aria-hidden="true" />
        Live
      </span>
    )
  return <span className="num">{clock(g.tip)}</span>
}

/** Why a player line has no bet: iddaa's lowest priced rung sits above ours, or every rung it prices
 *  is MIN_ODD or less. */
function noBetWhy(l: Line): { short: string; rung: number | null } {
  const low = l.rungs[0]
  return low ? { short: `Lowest rung ${low.n}+`, rung: low.n } : { short: `Odds ${MIN_ODD.toFixed(2)} or less`, rung: null }
}

/** Where we and the book disagree (The Slip Rail, Can 2026-11-23): one ranked list of player lines on
 *  the bare page, the first three set larger. Stat tabs and a game select on top; the lines with no bet
 *  gathered under one line that says why; ours level with or below the book behind a fold. The list
 *  comes 12 rows at a time, 8 on phones. */
function GapList(p: ListProps) {
  const { lines, settled, stat, game } = p
  const kupons = useKuponPicks(lines)
  const phone = usePhone()
  const inGame = (l: Line) => game == null || l.game.game_id === game
  const pool = lines.filter((l) => l.kind === 'player' && inGame(l) && l.gap != null)
  const shown = pool.filter((l) => stat === 'ALL' || l.stat === stat)
  const byBands = stat === 'ALL'
  const { above, rest } = ranked(shown, byBands)
  // a row keeps its gap rank in any order, so the number still matches the field's marks
  const rankOf = new Map(above.map((l, i) => [l.id, i + 1]))
  const byGap = isGapSort(p.sort)
  const order = byGap ? above : sortLines(above, p.sort, byBands)
  const restOrder = byGap ? rest : sortLines(rest, p.sort, byBands)
  const page = phone ? PAGE_PHONE : PAGE
  const limit = p.pages * page
  const rows = order.slice(0, limit)
  const flip = useFlip(p.sort)
  const more = Math.min(page, above.length - rows.length)
  const noBet = above.filter((l) => !l.barem)
  const firstNoBet = rows.find((l) => !l.barem)?.id
  const restBets = rest.filter((l) => l.barem).length
  const most = rest[0]
  const waiting = pool.length === 0 && !settled
  const games = [...p.games].sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.tip.localeCompare(b.tip))
  const allRungs = noBet.every((l) => l.rungs.length > 0)
  const noRungs = noBet.every((l) => l.rungs.length === 0)
  const row = (l: Line, rank: number) => (
    <GapRow
      key={l.id}
      line={l}
      rank={rank}
      top={byGap && rank > 0 && rank <= 3}
      settled={settled}
      open={p.open === l.id}
      flash={p.flash === l.id}
      kupons={l.barem ? (kupons.get(kuponKey(l, l.barem.at + 0.5)) ?? []) : []}
      onOpen={p.onOpen}
    />
  )
  return (
    <section className="ic-gl" aria-labelledby="ic-h-list" ref={flip.ref}>
      <div className="ic-gl-head">
        <h2 id="ic-h-list">
          <Scales size={22} aria-hidden="true" />
          Where we and the book disagree
        </h2>
        {shown.length > 0 && (
          <span className="ic-gl-sm">
            <b className="num">{above.length}</b> of <b className="num">{shown.length}</b> lines ours above
          </span>
        )}
      </div>
      <div className="ic-gl-bar">
        <div className="ic-gl-tabs" role="tablist" aria-label="Stat">
          <button type="button" role="tab" className="ic-gl-tab" aria-selected={stat === 'ALL'} onClick={() => p.onStat('ALL')}>
            All <span className="num">{pool.length}</span>
          </button>
          {PLAYER_STATS.map((s) => {
            const c = pool.filter((l) => l.stat === s).length
            return (
              <button
                key={s}
                type="button"
                role="tab"
                className="ic-gl-tab"
                aria-selected={stat === s}
                disabled={!c}
                onClick={() => p.onStat(s)}
              >
                {STAT_NAME[s]} <span className="num">{c}</span>
              </button>
            )
          })}
        </div>
        <SelectMenu<number | null>
          label="Game"
          className="ic-gl-sel"
          align="end"
          value={game}
          onChange={p.onGame}
          options={[
            { value: null, label: 'All Games', rule: games.length > 0 },
            ...games.map((g) => ({
              value: g.game_id,
              label: `${g.away} @ ${g.home}`,
              row: <GameOption g={g} />,
              meta: <GameWhen g={g} />,
            })),
          ]}
        />
      </div>
      {waiting && (
        <p className="ic-gl-none">
          No player bets from iddaa yet. Once it prices a player, he gets one bet here: the line, its own odds and how
          sure we are.
        </p>
      )}
      {above.length === 0
        ? shown.length > 0 && (
            <p className="ic-gl-none">
              No line had ours above the book{stat === 'ALL' ? '' : ` in ${STAT_NAME[stat]}`}.
              {most && most.book != null && most.ours != null && (
                <>
                  {' '}
                  Biggest the other way:{' '}
                  <b>
                    <PlayerLink player={{ id: most.playerId ?? 0, name: most.name }} /> {STAT_NAME[most.stat]}
                  </b>
                  , Book{' '}
                  <span className="num">{most.book.toFixed(1)}</span> vs Ours{' '}
                  <span className="num">{most.ours.toFixed(1)}</span>.
                </>
              )}
            </p>
          )
        : (
            <>
              <SortBar
                sort={p.sort}
                onSort={(k) => {
                  flip.mark()
                  p.onSort(nextSort(p.sort, k))
                }}
              />
              <ol className="ic-gl-rows">
                {rows.map((l, i) => (
                  <Fragment key={l.id}>
                    {l.id === firstNoBet && (
                      <li className="ic-gl-grp">
                        <Prohibit size={16} aria-hidden="true" />
                        <span>
                          No bet on these <b className="num">{noBet.length}</b>:{' '}
                          {allRungs
                            ? 'iddaa’s lowest rung is above ours.'
                            : noRungs
                              ? `iddaa prices them at ${MIN_ODD.toFixed(2)} or less.`
                              : `iddaa’s lowest rung is above ours, or its odds are ${MIN_ODD.toFixed(2)} or less.`}
                        </span>
                      </li>
                    )}
                    {row(l, rankOf.get(l.id) ?? i + 1)}
                  </Fragment>
                ))}
              </ol>
            </>
          )}
      {more > 0 && (
        <button type="button" className="ic-gl-more" onClick={p.onMore}>
          Show <span className="num">{more}</span> more
          <CaretDown size={16} aria-hidden="true" />
        </button>
      )}
      {rest.length > 0 && (
        <>
          <button type="button" className="ic-gl-fold" aria-expanded={p.fold} aria-controls="ic-gl-rest" onClick={p.onFold}>
            <span className="fl">
              <b>Ours level with or below the book</b> <span className="num">{rest.length}</span>
            </span>
            <span className="fs">
              {restBets === 0 ? (
                'iddaa only prices overs, so none of them carries a bet.'
              ) : (
                <>
                  <span className="num">{restBets}</span> still {restBets === 1 ? 'has' : 'have'} a bet. iddaa only
                  prices overs, so the rest carry none.
                </>
              )}
            </span>
            <CaretDown size={18} aria-hidden="true" />
          </button>
          {p.fold && (
            <ol className="ic-gl-rows" id="ic-gl-rest">
              {restOrder.map((l) => row(l, 0))}
            </ol>
          )}
        </>
      )}
    </section>
  )
}

const SORTS: { key: SortKey; label: string; short?: string; end?: boolean }[] = [
  { key: 'player', label: 'Player' },
  { key: 'gap', label: 'Gap · Book · Ours', short: 'Gap' },
  { key: 'bet', label: 'Bet', end: true },
  { key: 'odds', label: 'Odds', end: true },
  { key: 'chance', label: 'Our chance', end: true },
]

/** The column heads, each one a sort: a second click turns it round. The column in use is in ink with
 *  its arrow; the rest show a faint one on hover. On phones the heads fold into one row of the same
 *  buttons under a sort mark, since the columns themselves stack. */
function SortBar({ sort, onSort }: { sort: ListSort; onSort: (k: SortKey) => void }) {
  return (
    <div className="ic-gl-colh" role="group" aria-label="Sort by">
      <ArrowsDownUp className="ic-gl-sorticon" size={16} aria-hidden="true" />
      {SORTS.map((c) => {
        const on = sort.key === c.key
        const way = c.key === 'player' ? (sort.desc ? 'Z to A' : 'A to Z') : sort.desc ? 'highest first' : 'lowest first'
        return (
          <button
            key={c.key}
            type="button"
            className={`ic-gl-sort${c.end ? ' end' : ''}${on ? ' on' : ''}${on && !sort.desc ? ' up' : ''}`}
            aria-pressed={on}
            onClick={() => onSort(c.key)}
          >
            <ArrowDown className="ar" size={12} weight="bold" aria-hidden="true" />
            <span className={c.short ? 'lg wide' : 'lg'}>{c.label}</span>
            {c.short && (
              <span className="sh" aria-hidden="true">
                {c.short}
              </span>
            )}
            {on && <span className="sr-only">{`, ${way}`}</span>}
          </button>
        )
      })}
    </div>
  )
}

/** Rows glide to their new places when the order changes (FLIP): mark() notes where each row stands,
 *  and once the new order is laid out every row starts from its old spot and slides home. Rows that
 *  were not on the list fade in. Still for anyone who asks for less motion. */
function useFlip(order: ListSort) {
  const ref = useRef<HTMLElement>(null)
  const was = useRef<Map<string, number> | null>(null)
  const rowsOf = () => [...(ref.current?.querySelectorAll<HTMLElement>('.ic-gl-row[data-line]') ?? [])]
  const mark = () => {
    was.current = new Map(rowsOf().map((el) => [el.dataset.line!, el.getBoundingClientRect().top]))
  }
  useLayoutEffect(() => {
    const before = was.current
    was.current = null
    if (!before || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    for (const el of rowsOf()) {
      if (typeof el.animate !== 'function') return
      const from = before.get(el.dataset.line!)
      const dy = from == null ? null : from - el.getBoundingClientRect().top
      if (dy == null) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' })
      else if (Math.abs(dy) > 1)
        el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], {
          duration: 360,
          easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
        })
    }
  }, [order])
  return { ref, mark }
}

/** A gap on a short track: the book's tick at 28%, our dot a band's worth of gap further on (a full band
 *  fills the track), the stretch between them in ink; once the game is final, the result as a third mark.
 *  Decoration only: the numbers beside it say the same. */
function GapTrack({ line: l }: { line: Line }) {
  const at = (bands: number) => Math.max(0, Math.min(1, 0.28 + bands * 0.72))
  const ours = at(l.score)
  const res = l.game.status === 'final' && l.actual != null && l.book != null ? at((l.actual - l.book) / l.band) : null
  const x = (v: number) => ({ '--x': v.toFixed(4) }) as CSSProperties
  return (
    <span className="ic-gl-trk" aria-hidden="true">
      <i className="ln" />
      <i className="sg" style={{ '--a': Math.min(0.28, ours).toFixed(4), '--b': Math.max(0.28, ours).toFixed(4) } as CSSProperties} />
      <i className="tk" style={x(0.28)} />
      {res != null && <i className="rs" style={x(res)} />}
      <i className="dt" style={x(ours)} />
    </span>
  )
}

/** One line of the list. Two targets side by side, never nested: the face and name open the player
 *  card, and the rest of the row (gap, bet, odds, our chance) opens the book's rungs under it. */
function GapRow({
  line: l,
  rank,
  top,
  settled,
  open,
  flash,
  kupons,
  onOpen,
}: {
  line: Line
  rank: number
  top: boolean
  settled: boolean
  open: boolean
  flash: boolean
  kupons: string[]
  onOpen: (id: string) => void
}) {
  const card = usePlayerCard()
  const id = l.playerId ?? 0
  const who = { id, name: l.name }
  const b = l.barem
  const g = l.game
  const final = g.status === 'final'
  const live = !final && (g.status === 'live' || l.tipped)
  const done = final && l.oursHit != null
  const panel = `ic-gl-open-${l.id.replace(/[^\w-]/g, '_')}`
  const why = lostWhy(l)
  const none = b ? null : noBetWhy(l)
  const person = (
    <>
      <span className="ic-gl-face" aria-hidden="true">
        <PlayerHead player={{ id, name: l.name }} team={l.team} size={top ? 48 : 40} />
        {l.team && (
          <span className="ic-gl-disc" style={{ '--tc': teamLight(l.team) ?? 'transparent' } as CSSProperties}>
            <TeamLogo abbrev={l.team} size={16} fallback />
          </span>
        )}
      </span>
      <span className="ic-gl-who">
        <b>{l.name}</b>
        <span>
          {STAT_NAME[l.stat]} · {l.gameLabel}
          <span className="tip">
            {' · '}
            {final ? (
              'Final'
            ) : live ? (
              'Live'
            ) : (
              <span className="num">{clock(g.tip)}</span>
            )}
          </span>
        </span>
      </span>
    </>
  )
  const book = l.book == null ? '–' : l.book.toFixed(1)
  const ours = l.ours == null ? '–' : l.ours.toFixed(1)
  return (
    <li
      className={`ic-gl-row${top ? ' top' : ''}${b ? '' : ' nob'}${open ? ' is-open' : ''}${
        final && l.closer === 'ours' ? ' closer' : ''
      }${flash ? ' ic-flash' : ''}`}
      data-line={l.id}
    >
      <span className="ic-gl-rk num" aria-hidden="true">
        {rank || ''}
      </span>
      {card && id > 0 ? (
        <button
          type="button"
          className="ic-gl-pw"
          aria-haspopup="dialog"
          aria-label={`${l.name}, ${STAT_NAME[l.stat]}${b ? `, ${b.label}` : ''}. Opens the player card`}
          onPointerEnter={(e) => e.pointerType === 'mouse' && card.prefetch(who)}
          onPointerDown={() => card.prefetch(who)}
          onClick={() => card.open(who)}
        >
          {person}
        </button>
      ) : (
        <span className="ic-gl-pw">{person}</span>
      )}
      <button
        type="button"
        className="ic-gl-det"
        aria-expanded={open}
        aria-controls={open ? panel : undefined}
        onClick={() => onOpen(l.id)}
      >
        <span className="sr-only">{`${l.name}, ${STAT_NAME[l.stat]}: `}</span>
        <span className="ic-gl-gp">
          {final && l.actual != null ? (
            <b className="ic-gl-got num">
              {done &&
                (l.oursHit ? (
                  <Check className="ok" size={14} weight="bold" aria-hidden="true" />
                ) : (
                  <X className="no" size={14} weight="bold" aria-hidden="true" />
                ))}
              Got {num(l.actual)}
              {done && <span className="sr-only">{l.oursHit ? ', bet won' : ', bet lost'}</span>}
            </b>
          ) : final && l.played === false ? (
            <b className="ic-gl-got">Didn’t play</b>
          ) : (
            <b className="ic-gl-gap num">
              <span className="sr-only">Gap </span>
              {signed(l.gap ?? 0, l.stat)}
            </b>
          )}
          <GapTrack line={l} />
          <span className="bo">
            Book <b className="num">{book}</b> · Ours <b className="num">{ours}</b>
          </span>
        </span>
        {b ? (
          <>
            <span className="ic-gl-pb">
              <span className="lab">Bet</span>
              <b className="num">{b.label}</b>
              <KuponTag kupons={kupons} named />
            </span>
            <span className="ic-gl-od">
              <b className="num">{b.odd != null ? odds(b.odd) : '–'}</b>
              <span>odds</span>
            </span>
            {done ? (
              <span className={`ic-gl-rs ${l.oursHit ? 'ok' : 'no'}`}>{l.oursHit ? 'Won' : 'Lost'}</span>
            ) : b.sure != null ? (
              <Chance value={b.sure} className="ic-gl-ch" />
            ) : (
              <span className="ic-gl-ch" />
            )}
          </>
        ) : (
          <span className="ic-gl-nb">
            <Prohibit size={16} aria-hidden="true" />
            <span>
              <b>No bet</b>
              <span>
                {none!.rung != null ? (
                  <>
                    Lowest rung <span className="num">{none!.rung}+</span>
                  </>
                ) : (
                  none!.short
                )}
              </span>
            </span>
          </span>
        )}
        <span className="sr-only">{open ? '. Hide the rungs' : '. Show the rungs'}</span>
      </button>
      {why && (
        <p className="ic-gl-why">
          <b>Why</b> {why}
        </p>
      )}
      {open && (
        <div className="ic-gl-open" id={panel}>
          <RowOpen line={l} settled={settled} />
        </div>
      )}
    </li>
  )
}

/** A line's number as the row shows it: "18.5", "PHI 85%", "PHI by 11.5", "MIL 108.5". */
function value(l: Line, which: 'ours' | 'book') {
  const v = l[which]
  if (v == null) return '–'
  switch (l.stat) {
    case 'WIN':
      return (
        <>
          <small>{l.team}</small>
          {Math.round(v * 100)}
          <span className="pct">%</span>
        </>
      )
    case 'MAR':
      return v >= 0 ? (
        <>
          <small>
            {l.team}
            <span className="by"> by</span>
          </small>
          {num(v)}
        </>
      ) : (
        <>
          <small>
            {l.other}
            <span className="by"> by</span>
          </small>
          {num(-v)}
        </>
      )
    case 'TEAM':
      return (
        <>
          <small>{l.team}</small>
          {num(v)}
        </>
      )
    case 'TOT':
      return num(v)
    default:
      return v.toFixed(1)
  }
}

function resultValue(l: Line) {
  if (l.stat === 'WIN') {
    return l.won ? (
      <>
        <small>won</small>
        {l.won}
      </>
    ) : null
  }
  if (l.actual == null) return l.played === false ? <small>DNP</small> : null
  if (l.stat === 'MAR') {
    return l.actual >= 0 ? (
      <>
        <small>{l.team} by</small>
        {num(l.actual)}
      </>
    ) : (
      <>
        <small>{l.other} by</small>
        {num(-l.actual)}
      </>
    )
  }
  return num(l.actual)
}

/** The settled duel in a few words: "11+ won", "Under 11 lost", "Book won"; a winner pick stays right or wrong. */
function callWord(l: Line, side: 'ours' | 'book', ok: boolean): string {
  if (l.stat === 'WIN') return ok ? 'right' : 'wrong'
  if (side === 'book') return ok ? 'Book won' : 'Book lost'
  return `${l.barem?.label ?? 'Ours'} ${ok ? 'won' : 'lost'}`
}

/** Who won the row's duel, in words: green for us, calm for the book; under it the barem it was
 *  settled on and the book's odds there ("on 11+ · 1.85"). */
function Verdict({ line: l }: { line: Line }) {
  if (!l.closer) {
    // a final line with no duel: a player whose rungs under ours are all priced MIN_ODD or less
    if (l.game.status !== 'final' || l.actual == null || l.barem || l.stat === 'WIN') return null
    return (
      <span className="ic-slot-vd none">
        <b>No call</b>
        <span>odds {MIN_ODD.toFixed(2)} or less</span>
      </span>
    )
  }
  const by = l.stat === 'WIN' && l.by != null && l.closer !== 'tie' ? `${Math.round(l.by * 100)}pp` : null
  return (
    <span className={`ic-slot-vd ${l.closer}`}>
      <b>{l.closer === 'ours' ? 'We won' : l.closer === 'book' ? 'Book won' : 'Level with the book'}</b>
      {by && (
        <span>
          by <span className="num">{by}</span>
        </span>
      )}
      {l.barem && (
        <span>
          on <span className="num">{l.barem.label}</span>
          {l.barem.odd != null && (
            <>
              {' · '}
              <span className="num">{odds(l.barem.odd)}</span>
            </>
          )}
          {sureOf(l.barem) && (
            <>
              {' · '}
              <span className="num">{sureOf(l.barem)}</span>
            </>
          )}
        </span>
      )}
    </span>
  )
}

/** ✓ or ✗ beside a number: how a bet on it settled (our call over or under the book's number). */
function Hit({ line: l, side }: { line: Line; side: 'ours' | 'book' }) {
  const ok = side === 'ours' ? l.oursHit : l.bookHit
  if (ok == null || l.game.status !== 'final') return null
  const who = side === 'ours' ? 'Ours' : 'Book'
  const label =
    l.stat === 'WIN'
      ? `${who} ${ok ? 'right' : 'wrong'}`
      : `${callWord(l, side, ok)}${l.actual != null && l.barem ? `, result ${num(l.actual)} on ${l.barem.label}` : ''}`
  return (
    <span className={`ic-hit ${ok ? 'ok' : 'no'}`} role="img" aria-label={label}>
      {ok ? <CheckIcon /> : <XIcon />}
    </span>
  )
}

function Face({ line: l }: { line: Line }) {
  if (l.kind === 'player') {
    return (
      <span className="ic-face head" aria-hidden="true">
        <PlayerHead player={{ id: l.playerId ?? 0, name: l.name }} team={l.team} size={38} />
        <span className="ic-face-team">
          <TeamLogo abbrev={l.team} size={16} />
        </span>
      </span>
    )
  }
  return <Pair away={l.game.away} home={l.game.home} />
}

/** The two teams' logos, away over home, overlapping. */
function Pair({ away, home, size = 24 }: { away: string; home: string; size?: number }) {
  return (
    <span className="ic-face logos" aria-hidden="true" style={{ '--lg': `${size}px` } as CSSProperties}>
      <TeamLogo abbrev={away} size={size} fallback />
      <TeamLogo abbrev={home} size={size} fallback />
    </span>
  )
}

const settledOf = (l: Line) => l.game.status === 'final'
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)

/** The book's odds under its number: "20+ · 1.95", "Over · 1.93", or "Top 8+ · 2.10" when our
 *  number is past the highest rung the book prices. */
function Px({ line: l, long = false }: { line: Line; long?: boolean }) {
  const p = l.price
  if (!p) return null
  const say = `${p.top ? (long ? 'top line ' : 'Top ') : ''}${p.label}`
  return (
    <span
      className={`ic-px${p.top ? ' top' : ''}`}
      title={
        p.top
          ? `The book's highest line is ${p.label} at ${odds(p.odd)}; our number is past it`
          : `The book's odds: ${p.label} at ${odds(p.odd)}`
      }
    >
      {say}
      {long ? ' at ' : ' · '}
      <span className="num">{odds(p.odd)}</span>
    </span>
  )
}

/** A ruler centred on the result with the band shaded: Ours an open ▽ above, the book a solid ▲ below. */
function Ruler({ line: l, big = false }: { line: Line; big?: boolean }) {
  if (l.actual == null || l.ours == null || l.book == null) return null
  const W = big ? 420 : 220
  const H = big ? 46 : 34
  const c = W / 2
  const pad = big ? 14 : 12
  const band = l.band
  const span = band * 2.2
  const s = (c - pad) / span
  const y = big ? 20 : 17
  const at = (v: number) => {
    const d = v - (l.actual ?? 0)
    return { x: c + Math.max(-span, Math.min(span, d)) * s, out: Math.abs(d) > span }
  }
  const o = at(l.ours)
  const b = at(l.book)
  const bw = band * s
  const k = big ? 1 : 1.2
  const edge = (p: { x: number; out: boolean }, top: boolean) =>
    p.out ? (
      <path
        className="r-edge"
        d={`M${p.x + (p.x > c ? 4 : -4)} ${top ? y - 13 : y + 6} l${p.x > c ? 3 : -3} 3.5 l${p.x > c ? -3 : 3} 3.5`}
      />
    ) : null
  const label = `Result ${num(l.actual)}. Band ${num(l.actual - band)} to ${num(l.actual + band)}. Ours ${num(l.ours)}, book ${num(
    l.book,
  )}${l.oursHit == null ? '' : l.oursHit ? ': our call won' : ': the book won'}.`
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <line className="r-axis" x1={pad - 6} y1={y} x2={W - pad + 6} y2={y} />
      <rect className="r-shade" x={c - bw} y={y - 7} width={bw * 2} height={14} rx={4} />
      <line className="r-res" x1={c} y1={y - 9} x2={c} y2={y + 9} />
      <path className="r-iddaa" d={`M${b.x} ${y + 3} l${4.5 * k} ${7.5 * k} h${-9 * k}z`} />
      {edge(b, false)}
      <path className="r-ours" d={`M${o.x - 5 * k} ${y - 3.5 - 8.5 * k} h${10 * k} l${-5 * k} ${8.5 * k}z`} />
      {edge(o, true)}
      {big && (
        <>
          <text className="c" x={c} y={H - 1} textAnchor="middle">
            {num(l.actual)}
          </text>
          <text x={c - bw} y={H - 1} textAnchor="middle">
            {num(l.actual - band)}
          </text>
          <text x={c + bw} y={H - 1} textAnchor="middle">
            {num(l.actual + band)}
          </text>
        </>
      )}
    </svg>
  )
}

function RowOpen({ line: l, settled }: { line: Line; settled: boolean }) {
  const unit = STAT_UNIT[l.stat]
  const big = (v: number | null) =>
    v == null ? '–' : l.stat === 'WIN' ? `${Math.round(v * 100)}%` : l.kind === 'player' ? v.toFixed(1) : num(v)
  const offO = l.actual != null && l.ours != null ? num(Math.abs(l.actual - l.ours)) : null
  const offB = l.actual != null && l.book != null ? num(Math.abs(l.actual - l.book)) : null
  return (
    <div className="ic-row-open">
      <div className="ic-ledger">
        <div className="cell">
          <span className="lab">Book</span>
          <span className="big i">{big(l.book)}</span>
        </div>
        <div className="cell">
          <span className="lab">Ours</span>
          <span className="big o">{big(l.ours)}</span>
        </div>
        <div className="cell">
          <span className="lab">{settled ? 'Result' : 'Gap'}</span>
          <span className="big">
            {settled
              ? l.stat === 'WIN'
                ? l.won || '–'
                : l.actual == null
                  ? l.played === false
                    ? 'DNP'
                    : '–'
                  : num(l.actual)
              : signed(l.gap ?? 0, l.stat)}
          </span>
        </div>
      </div>
      <div className="ic-why">
        {settled && l.stat === 'WIN' && l.won && (
          <p>
            {l.won} won. Ours gave {l.team} <b>{big(l.ours)}</b>, the book gave {l.team} <b>{big(l.book)}</b>.{' '}
            {l.closer === 'tie' ? 'Level.' : l.closer ? <><b>{l.closer === 'ours' ? 'Ours' : 'Book'}</b> was closer.</> : null}
          </p>
        )}
        {settled && l.stat !== 'WIN' && l.actual != null && (
          <>
            <p>
              {l.barem && l.closer ? (
                <>
                  <b>{l.closer === 'ours' ? 'We won' : 'Book won'}</b> on {l.barem.label}
                  {l.barem.odd != null ? ` at ${odds(l.barem.odd)}` : ''}
                  {sureOf(l.barem) ? ` (${sureOf(l.barem)} sure)` : ''}:{' '}
                  {l.kind === 'player'
                    ? `ours ${num(l.ours ?? 0)} backs at least ${l.barem.label.replace('+', '')}, the book's line, and the result was ${num(l.actual)}.`
                    : `ours took the ${l.barem.side} on the book's ${num(l.barem.at)} and the result was ${num(l.actual)}.`}{' '}
                </>
              ) : null}
              Off by {offO} (Ours) and {offB} (Book).
            </p>
            <div className="ic-ruler-big">
              <Ruler line={l} big />
            </div>
          </>
        )}
        {!settled && l.gap != null && (
          <p>
            {l.gap > 0 ? 'Ours is above the book' : l.gap < 0 ? 'Ours is below the book' : 'Level with the book'}
            {l.stat === 'WIN' ? ` on ${l.team}'s chance` : `, by ${num(Math.abs(l.gap))} ${unit}`}. That is{' '}
            <b>{Math.abs(l.score).toFixed(2)}</b> of a band.
          </p>
        )}
        {!settled && l.barem && (
          <p>
            Our bet: <b>{l.barem.label}</b>
            {l.barem.odd != null && (
              <>
                {' '}
                at <b className="num">{odds(l.barem.odd)}</b>, the book's own odds
              </>
            )}
            .
            {sureOf(l.barem) &&
              ` We are ${sureOf(l.barem)} sure he gets ${l.barem.label.replace('+', '')} or more, from how often players with a line like ours did over five seasons.`}
          </p>
        )}
        {l.rungs.length > 0 ? (
          <>
            <div className="ic-ladder-cap">
              The book's rungs at odds over {MIN_ODD.toFixed(2)}, its margin removed. Ours is the open bar, the book the ▲, the notch the
              price (1 ÷ odds); ours past the notch is filled: the value.
            </div>
            <RungLadder line={l} />
            <RungNote line={l} />
          </>
        ) : l.ladder.length > 0 && l.book != null && (
          <>
            <div className="ic-ladder-cap">
              The book's N+ ladder: each rung's chance with its margin removed, then its odds. It crosses 50% at{' '}
              {l.book.toFixed(1)}, its line.
            </div>
            <div className="ic-ladder" aria-label="The book's ladder">
              {l.ladder.map(([n, chance]) => (
                <LadderRow key={n} n={n} chance={chance} odd={l.rungs.find((r) => r.n === n)?.odd} />
              ))}
            </div>
          </>
        )}
        <div className="ic-foot">
          Last look <span className="num">{clock(l.game.checked)}</span> · tip{' '}
          <span className="num">{clock(l.game.tip)}</span>
        </div>
      </div>
    </div>
  )
}

function LadderRow({ n, chance, odd }: { n: number; chance: number; odd?: number }) {
  return (
    <>
      <span className="n">{n}+</span>
      <span className="bar">
        <span style={{ width: `${(chance * 100).toFixed(1)}%` }} />
      </span>
      <span className="p">{Math.round(chance * 100)}%</span>
      <span className="o">{odd ? odds(odd) : '–'}</span>
    </>
  )
}

/** The top three gaps the list shows right now (its larger first rows), as the field's numbered marks. */
function stageOf(lines: Line[], stat: Stat | 'ALL', game: number | null) {
  const shown = lines.filter(
    (l) =>
      l.kind === 'player' &&
      (game == null || l.game.game_id === game) &&
      l.gap != null &&
      (stat === 'ALL' || l.stat === stat),
  )
  return new Map(ranked(shown, stat === 'ALL').above.slice(0, 3).map((l, i) => [l.id, i + 1]))
}

/** Lines that belong together across the strips: the same player, or the same game. */
const kinOf = (l: Line) => (l.kind === 'player' ? `p:${l.playerId || l.name}` : `g:${l.game.game_id}`)

/** The mark in focus across every strip: a hover preview, or pinned by a click, Enter or a tap. */
type Active = { id: string; pin: boolean } | null

function HowDivided({
  lines,
  group,
  game,
  stage,
  onSee,
}: {
  lines: Line[]
  group: 'players' | 'games'
  game: number | null
  stage: Map<string, number>
  onSee: (l: Line) => void
}) {
  const stats = group === 'players' ? PLAYER_STATS : GAME_STATS
  const [act, setAct] = useState<Active>(null)
  const phone = usePhone()
  const mine = lines.filter((l) => stats.includes(l.stat) && l.gap != null && (game == null || l.game.game_id === game))
  const activeLine = act ? mine.find((l) => l.id === act.id) ?? null : null
  const kin = activeLine ? kinOf(activeLine) : null
  useEscapeLayer(act != null, () => setAct(null))
  useEffect(() => {
    if (!act) return
    // a press anywhere but a strip or the card puts the card away
    const away = (e: PointerEvent) => {
      const t = e.target as Element | null
      if (!t?.closest?.('.ic-fld, .ic-mc, .ic-mc-scrim, .pc-layer')) setAct(null)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [act])
  useEffect(() => setAct(null), [group, game])

  const has = (f: (l: Line) => boolean) => mine.some(f)
  const fin = (l: Line) => l.game.status === 'final' && l.closer != null
  return (
    <div className="ic-hd">
      <div className="ic-hd-top">
        <div className="ic-legend">
          {stage.size > 0 && (
            <span>
              <i className="lg n">1</i>
              Top gaps above
            </span>
          )}
          {has((l) => fin(l) && l.closer === 'ours') && (
            <span>
              <i className="lg win" />
              We won
            </span>
          )}
          {has((l) => fin(l) && l.closer === 'book') && (
            <span>
              <i className="lg bk" />
              Book won
            </span>
          )}
          {has((l) => fin(l) && l.closer === 'tie') && (
            <span>
              <i className="lg lv" />
              Level
            </span>
          )}
          {has((l) => !fin(l) && l.tipped) && (
            <span>
              <i className="lg play" />
              Playing
            </span>
          )}
          {has((l) => !fin(l) && !l.tipped) && (
            <span>
              <i className="lg ring" />
              Up next
            </span>
          )}
          <span>
            <span className="med-key" />
            Median
          </span>
        </div>
      </div>
      <div className="ic-field-head">
        <span className="lab-h">Stat</span>
        <div className="ax">
          <span>Book higher</span>
          <span>Seam: the book's line</span>
          <span>Ours higher</span>
        </div>
        <span className="notes-h">Ours above · closer</span>
      </div>
      {stats.map((s) => {
        const ls = mine.filter((l) => l.stat === s)
        if (!ls.length) return null
        const t = tallyOf(ls)
        const med = median(ls.map((l) => l.gap ?? 0))
        const best = [...ls].sort((a, b) => b.score - a.score)[0]
        return (
          <div className="ic-strip" key={s}>
            <div className="lab">
              <b>{STAT_NAME[s]}</b>
              <span>{ls.length} lines</span>
            </div>
            <Field
              lines={ls}
              stat={s}
              act={act}
              kin={kin}
              stage={stage}
              phone={phone}
              onAct={setAct}
              onSee={(l) => {
                setAct(null)
                onSee(l)
              }}
            />
            <div className="notes">
              <b>{t.above}</b> of {t.n} above · median {signed(med, s)}
              <br />
              {t.judged ? (
                <>
                  <i className="lg win" aria-hidden="true" />
                  We won <b className="g">{t.oursCloser}</b> of {t.judged}
                </>
              ) : (
                <>
                  biggest {signed(best.gap ?? 0, s)}{' '}
                  {best.kind === 'player' ? (
                    <span className="ic-hd-who">
                      <PlayerLink player={{ id: best.playerId ?? 0, name: best.name }} decorative>
                        <PlayerHead player={{ id: best.playerId ?? 0, name: best.name }} team={best.team} size={20} />
                      </PlayerLink>
                      <PlayerLink player={{ id: best.playerId ?? 0, name: best.name }}>
                        {best.name.split(' ').slice(-1)[0]}
                      </PlayerLink>
                    </span>
                  ) : (
                    best.gameLabel
                  )}
                </>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** One stat's lines as marks along the seam (a beeswarm). Hover a mark for a preview card, click it
 *  (or press Enter on the strip) to keep the card open, tap on phones; the arrow keys step through
 *  the marks. The same player's (or game's) marks in the other strips light up with it. */
function Field({
  lines,
  stat,
  act,
  kin,
  stage,
  phone,
  onAct,
  onSee,
}: {
  lines: Line[]
  stat: Stat
  act: Active
  kin: string | null
  stage: Map<string, number>
  phone: boolean
  onAct: (a: Active) => void
  onSee: (l: Line) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const pointer = useRef('mouse')
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setWidth(el.clientWidth)
    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [])
  const placed = useMemo(() => swarm(lines, width), [lines, width])
  const on = placed.marks.find((m) => m.line.id === act?.id) ?? null
  const pinned = !!on && !!act?.pin
  /** The card is a portal, but React still bubbles its events through here: answer the strip's own only. */
  const inside = (e: { target: EventTarget }) => !!ref.current?.contains(e.target as Node)

  /** The mark nearest the pointer, if one is within reach. */
  const near = (e: { clientX: number; clientY: number }, reach: number) => {
    const box = ref.current?.getBoundingClientRect()
    if (!box) return null
    const px = e.clientX - box.left
    const py = e.clientY - box.top
    let best: (typeof placed.marks)[number] | null = null
    let d2 = reach * reach
    for (const m of placed.marks) {
      const d = (m.x - px) ** 2 + (m.y - py) ** 2
      if (d < d2) {
        d2 = d
        best = m
      }
    }
    return best
  }
  const step = (by: number) => {
    const ms = placed.marks // already left to right
    if (!ms.length) return
    const i = ms.findIndex((m) => m.line.id === on?.line.id)
    const next = i < 0 ? (by > 0 ? 0 : ms.length - 1) : Math.max(0, Math.min(ms.length - 1, i + by))
    onAct({ id: ms[next].line.id, pin: !!act?.pin })
  }

  return (
    <div
      ref={ref}
      className={`ic-fld${placed.dense ? ' dense' : ''}${act ? ' has-on' : ''}`}
      style={{ height: placed.height }}
      tabIndex={0}
      role="group"
      aria-label={`${STAT_NAME[stat]}: ${lines.length} lines. Use the arrow keys to step through them and Enter to keep a card open.`}
      onPointerDown={(e) => {
        if (inside(e)) pointer.current = e.pointerType
      }}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse' || act?.pin || !inside(e)) return
        const m = near(e, 14)
        if (m) onAct({ id: m.line.id, pin: false })
        else if (on) onAct(null)
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse' && on && !act?.pin) onAct(null)
      }}
      onClick={(e) => {
        if (!inside(e)) return
        const m = near(e, pointer.current === 'mouse' ? 14 : 24) // a finger is wider than a mark
        if (m && !(act?.pin && act.id === m.line.id)) onAct({ id: m.line.id, pin: true })
        else if (on || !m) onAct(null)
      }}
      onFocus={(e) => {
        // a keyboard focus opens the biggest gap's card, so the strip says what it holds at once
        if (!inside(e)) return
        let keyed = false
        try {
          keyed = e.currentTarget.matches(':focus-visible')
        } catch {
          keyed = false
        }
        if (keyed && !on && placed.marks.length) onAct({ id: placed.marks[placed.marks.length - 1].line.id, pin: false })
      }}
      onKeyDown={(e) => {
        if (!inside(e)) return
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') step(1)
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') step(-1)
        else if (e.key === 'Home') onAct({ id: placed.marks[0]?.line.id ?? '', pin: !!act?.pin })
        else if (e.key === 'End') onAct({ id: placed.marks[placed.marks.length - 1]?.line.id ?? '', pin: !!act?.pin })
        else if ((e.key === 'Enter' || e.key === ' ') && on) onAct({ id: on.line.id, pin: !act?.pin })
        else return
        e.preventDefault()
      }}
      onBlur={(e) => {
        if (!inside(e)) return
        const to = e.relatedTarget as Element | null
        if (on && !act?.pin && !to?.closest?.('.ic-mc')) onAct(null)
      }}
    >
      {width > 0 && <span className="med" style={{ left: placed.median }} aria-hidden="true" />}
      {width > 0 &&
        placed.marks.map(({ line, x, y }) => {
          const n = stage.get(line.id)
          const cls = `${line.id === act?.id ? ' on' : ''}${kin && kinOf(line) === kin && line.id !== act?.id ? ' kin' : ''}`
          return (
            <span
              key={line.id}
              className={`m ${n ? 'n' : shapeOf(line)}${cls}`}
              style={{ left: x, top: y, zIndex: n ? 5 - n : undefined }}
              aria-hidden="true"
            >
              {n}
            </span>
          )
        })}
      {on && ref.current && (
        <MarkCard
          line={on.line}
          field={ref.current}
          x={on.x}
          y={on.y}
          pinned={pinned}
          sheet={phone}
          onClose={() => {
            onAct(null)
            ref.current?.focus({ preventScroll: true })
          }}
          onSee={() => onSee(on.line)}
        />
      )}
    </div>
  )
}

/** A mark's shape says where the line stands, never its colour alone: ○ to come, ◉ playing,
 *  ● we won, ◆ the book won, ⊙ level. */
function shapeOf(l: Line): string {
  if (l.game.status === 'final' && l.closer) return l.closer === 'ours' ? 'win' : l.closer === 'book' ? 'bk' : 'lv'
  if (l.game.status === 'final') return 'ring dim'
  return l.tipped ? 'play' : 'ring'
}

/** Where the game stands, for the card's sub line. */
function gameWhen(l: Line) {
  const g = l.game
  if (g.status === 'final')
    return (
      <>
        Final{' '}
        {g.away_score != null && g.home_score != null && <span className="num">{`${g.away_score}–${g.home_score}`}</span>}
      </>
    )
  if (g.status === 'live' || l.tipped)
    return (
      <>
        <span className="ic-live" aria-hidden="true" />
        Live
      </>
    )
  return (
    <>
      Tip <span className="num">{clock(g.tip)}</span>
    </>
  )
}

/** The card over a mark in How divided: Book, Ours, then the result (the gap before the game), the
 *  plain sentence and a footer well with the gap and who was closer. A preview follows the hover; a
 *  pinned card takes the pointer and has Close and See in game. On phones it is a bottom sheet. */
function MarkCard({
  line: l,
  field,
  x,
  y,
  pinned,
  sheet,
  onClose,
  onSee,
}: {
  line: Line
  field: HTMLElement
  x: number
  y: number
  pinned: boolean
  sheet: boolean
  onClose: () => void
  onSee: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const scrim = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number; below: boolean; tip: number } | null>(null)
  useSwipeToClose(ref, onClose, { media: 'all', backdrop: scrim, enabled: sheet })
  useLayoutEffect(() => {
    if (sheet) return
    const place = () => {
      const card = ref.current
      if (!card) return
      const box = field.getBoundingClientRect()
      const ax = box.left + x
      const ay = box.top + y
      const w = card.offsetWidth
      const h = card.offsetHeight
      const vw = document.documentElement.clientWidth
      const left = Math.max(8, Math.min(vw - w - 8, ax - w / 2))
      const below = ay - h - 14 < 72
      const top = below ? ay + 14 : ay - h - 14
      setPos({ left, top, below, tip: Math.max(14, Math.min(w - 14, ax - left)) })
    }
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [field, x, y, l.id, sheet, pinned])
  const final = settledOf(l)
  const say = plain(l, final)
  const what =
    l.stat === 'TEAM' ? `${l.team} points` : l.stat === 'WIN' ? `${STAT_NAME.WIN} · ${l.team}` : STAT_NAME[l.stat]
  const open = pinned || sheet
  const card = (
    <div
      ref={ref}
      className={`ic-mc${sheet ? ' sheet' : pos?.below ? ' below' : ''}${open ? ' pinned' : ''}`}
      role={open ? 'dialog' : 'status'}
      aria-label={open ? `${l.kind === 'player' ? l.name : l.gameLabel}, ${what}` : undefined}
      style={
        sheet
          ? undefined
          : ({
              left: pos?.left ?? -9999,
              top: pos?.top ?? 0,
              visibility: pos ? 'visible' : 'hidden',
              '--tip': `${pos?.tip ?? 0}px`,
            } as CSSProperties)
      }
    >
      {sheet && <span className="ic-mc-grab" aria-hidden="true" />}
      <div className="ic-mc-h">
        {open && l.kind === 'player' ? (
          <PlayerLink player={{ id: l.playerId ?? 0, name: l.name }} decorative>
            <Face line={l} />
          </PlayerLink>
        ) : (
          <Face line={l} />
        )}
        <div className="ic-mc-who">
          <b>
            {l.kind !== 'player' ? (
              l.gameLabel
            ) : open ? (
              <PlayerLink player={{ id: l.playerId ?? 0, name: l.name }} />
            ) : (
              l.name
            )}
          </b>
          <span>
            {what}
            {l.kind === 'player' && <> · {l.gameLabel}</>} · {gameWhen(l)}
          </span>
        </div>
        {open && (
          <button type="button" className="ic-mc-x" aria-label="Close" onClick={onClose}>
            <XIcon />
          </button>
        )}
      </div>
      <div className="ic-mc-nums">
        <div>
          <span className="lab">Book</span>
          <span className="v bk">{value(l, 'book')}</span>
          <McHit line={l} side="book" />
          <Px line={l} />
        </div>
        <div>
          <span className="lab">Ours</span>
          <span className="v ou">{value(l, 'ours')}</span>
          <McHit line={l} side="ours" />
        </div>
        <div>
          <span className="lab">{final ? 'Result' : 'Gap'}</span>
          <span className="v">{final ? (resultValue(l) ?? '–') : signed(l.gap ?? 0, l.stat)}</span>
        </div>
      </div>
      {say && <p className="ic-mc-say">{cap(say)}.</p>}
      <div className={`ic-mc-well${final && l.closer === 'ours' ? ' ours' : ''}`}>
        <span>
          Gap <b className="num">{signed(l.gap ?? 0, l.stat)}</b>
        </span>
        {final ? (
          <Verdict line={l} />
        ) : l.tipped ? (
          <span className="sub">
            <span className="ic-live" aria-hidden="true" />
            Playing now
          </span>
        ) : (
          <span className="sub">Result after the game</span>
        )}
      </div>
      {open && (
        <button type="button" className="secondary ic-mc-see" onClick={onSee}>
          See in game
        </button>
      )}
    </div>
  )
  return createPortal(
    sheet ? (
      <>
        <div ref={scrim} className="ic-mc-scrim" aria-hidden="true" onClick={onClose} />
        {card}
      </>
    ) : (
      card
    ),
    document.body,
  )
}

/** "✓ Over won" or "✗ Book lost" under the card's Book and Ours. */
function McHit({ line: l, side }: { line: Line; side: 'ours' | 'book' }) {
  const hit = side === 'ours' ? l.oursHit : l.bookHit
  if (hit == null || l.game.status !== 'final') return null
  return (
    <span className={`ic-mc-hit ${hit ? 'ok' : 'no'}`}>
      {hit ? <CheckIcon /> : <XIcon />}
      {callWord(l, side, hit)}
    </span>
  )
}

function swarm(lines: Line[], width: number) {
  const pad = 8
  const half = (width - pad * 2) / 2
  const pos = (v: number) => width / 2 + Math.max(-1, Math.min(1, v / FULL_AT)) * half
  const pts = lines.map((line) => ({ line, x: pos(line.score), lv: 0 })).sort((a, b) => a.x - b.x)
  const stack = (d: number) => {
    const done: typeof pts = []
    let max = 0
    for (const p of pts) {
      for (let k = 0; k < 60; k++) {
        const lv = k === 0 ? 0 : k % 2 ? (k + 1) / 2 : -k / 2
        if (!done.some((q) => q.lv === lv && Math.abs(q.x - p.x) < d)) {
          p.lv = lv
          break
        }
      }
      done.push(p)
      max = Math.max(max, Math.abs(p.lv))
    }
    return max
  }
  let dense = false
  let max = stack(12)
  if (max > 3) {
    dense = true // busy nights: smaller marks instead of a tall stack
    max = stack(8.5)
  }
  const step = dense ? 8 : 10.5
  const height = Math.max(30, (max * 2 + 1) * step + 10)
  return {
    dense,
    height,
    median: pos(median(lines.map((l) => l.score))),
    marks: pts.map((p) => ({ line: p.line, x: p.x, y: height / 2 + p.lv * step })),
  }
}

/** Game picks: the night's head and quarter record, then one match at a time (Can 2026-11-24,
 *  "Slate and Stage", GameStage.tsx): a slate of the matches and the chosen one drawn on a stage. */
/** The night over the game picks in one line: the bets, and once any is settled, how many won and the net. */
function PicksNote({ games, lines }: { games: CompareGame[]; lines: Line[] }) {
  const n = picksNight(games, lines)
  return n.settled > 0 ? (
    <>
      Won <b className="num">{n.won}</b> of <b className="num">{n.settled}</b> {n.settled === 1 ? 'bet' : 'bets'} ·{' '}
      <b className="num">{unitsSigned(n.net)}</b> at 1 a bet
    </>
  ) : (
    <>
      <b className="num">{n.bets}</b> {n.bets === 1 ? 'bet' : 'bets'}
      {n.none > 0 && (
        <>
          {' '}
          · <b className="num">{n.none}</b> no bet
        </>
      )}
    </>
  )
}

/** The games with a game pick to show: any of the winner, margin or total lines. */
function pickGames(data: BookCompare, lines: Line[]): CompareGame[] {
  return data.games.filter((g) => PICK_KINDS.some(([s]) => lines.some((l) => l.kind === 'game' && l.game.game_id === g.game_id && l.stat === s)))
}

function GamePicks({ data, lines, onCard }: { data: BookCompare; lines: Line[]; onCard: (game: number) => void }) {
  const kupons = useKuponPicks(lines)
  const of = (g: CompareGame, s: Stat) => lines.find((l) => l.kind === 'game' && l.game.game_id === g.game_id && l.stat === s)
  const shown = pickGames(data, lines)
  // the same query as the running record (one fetch for the page); nothing when the server has none
  const { data: record } = useQuery({
    queryKey: ['book-record'],
    queryFn: () => fetchBookRecord(),
    retry: false,
    staleTime: 5 * 60_000,
  })
  // a seed dropped from trial comes off the page (api app/seeds.py ON_ESTIMATES): quarter bets, game by game
  const quartersOff = record?.seeds_off?.includes('quarter') ?? false
  const games = useMemo(() => (quartersOff ? shown.map((g) => ({ ...g, quarters: [] })) : shown), [shown, quartersOff])
  if (!shown.length) return null
  return (
    <section className="ic-gp" aria-labelledby="ic-h-picks">
      {/* with the wires on screen their foot row carries this head's words (IddaaCompare.css) */}
      <div className="ic-gp-head">
        <h2 id="ic-h-picks">
          <Target size={22} aria-hidden="true" />
          Game picks
        </h2>
        <span className="ic-gp-sm">
          <PicksNote games={shown} lines={lines} />
        </span>
      </div>
      <GameSlate games={games} lines={lines} of={of} kupons={kupons} onCard={onCard} />
      {!quartersOff && <QuarterTrial rec={record?.quarters} />}
    </section>
  )
}

/** Every line, opened from Tools: game by game, the winner, margin, total and both team totals
 *  with the book's number beside ours, then the game's player lines in a count. */
function GameBoxes({ data, lines }: { data: BookCompare; lines: Line[] }) {
  const settled = data.games.length > 0 && data.games.every((g) => g.status === 'final')
  return (
    <div className="ic-every">
      <div className="ic-gboxes">
        {[...data.games]
          .sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.tip.localeCompare(b.tip))
          .map((g) => {
            const ls = lines.filter((l) => l.game.game_id === g.game_id)
            const get = (s: Stat, team?: string) => ls.find((l) => l.stat === s && (!team || l.team === team))
            const rows: [string, Line | undefined][] = [
              ['Winner', get('WIN')],
              ['Margin', get('MAR')],
              ['Total', get('TOT')],
              [`${g.away} pts`, get('TEAM', g.away)],
              [`${g.home} pts`, get('TEAM', g.home)],
            ]
            const final = g.status === 'final'
            const pl = tallyOf(ls.filter((l) => l.kind === 'player'))
            return (
              <div className={`ic-gbox${!settled && g.status !== 'scheduled' ? ' tipped' : ''}`} key={g.game_id}>
                <div className="ic-gb-h">
                  <Pair away={g.away} home={g.home} size={26} />
                  <span className="t">
                    {final ? (
                      <>
                        {g.away} <span className="num">{g.away_score}</span> @ {g.home}{' '}
                        <span className="num">{g.home_score}</span>
                      </>
                    ) : (
                      `${g.away} @ ${g.home}`
                    )}
                  </span>
                  <span className="meta2">
                    {final ? (
                      'Final'
                    ) : (
                      <>
                        Tip <span className="num">{clock(g.tip)}</span>
                        <br />
                        read <span className="num">{clock(g.checked)}</span>
                      </>
                    )}
                  </span>
                </div>
                {gameStory(ls, final) && <p className="ic-gb-say">{gameStory(ls, final)}</p>}
                  <table className="ic-gt">
                    <thead>
                      <tr>
                        <th scope="col">
                          <span className="sr-only">Market</span>
                        </th>
                        <th scope="col">Book</th>
                        <th scope="col">Ours</th>
                        {final ? (
                          <>
                            <th scope="col">Result</th>
                            <th scope="col">Won</th>
                          </>
                        ) : (
                          <th scope="col" className="hide-xs">
                            Gap
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map(([label, l]) => (
                        <tr key={label}>
                          <td>
                            {label.endsWith(' pts') && <TeamLogo abbrev={label.slice(0, -4)} size={16} />} {label}
                          </td>
                          <td>
                            {l && <Hit line={l} side="book" />}
                            <span className="num">{l ? value(l, 'book') : '–'}</span>
                            {l?.price && (
                              <small className="ic-gt-px">
                                {l.price.label === l.team ? 'at' : `${l.price.label} ·`}{' '}
                              <span className="num">{odds(l.price.odd)}</span>
                              </small>
                            )}
                          </td>
                          <td className="o">
                            {l && <Hit line={l} side="ours" />}
                            <span className="num">{l ? value(l, 'ours') : '–'}</span>
                          </td>
                          {final ? (
                            <>
                              <td>
                                <span className="num">{l ? resultValue(l) : ''}</span>
                              </td>
                              <td className="cl">{l && <CloserCell line={l} />}</td>
                            </>
                          ) : (
                            <td className="hide-xs">
                              <span className="num">{l && l.gap != null ? signed(l.gap, l.stat) : ''}</span>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                <div className="ic-gb-f">
                  {final ? (
                    <>
                      <span>
                        We won <b className="g">{pl.oursCloser}</b> of <b>{pl.judged}</b> player lines · Book won{' '}
                        <b>{pl.bookCloser}</b>
                      </span>
                    </>
                  ) : (
                    <span>
                      Player lines <b>{pl.n}</b> · Ours above <b>{pl.above}</b>
                    </span>
                  )}
                </div>
              </div>
            )
          })}
      </div>
    </div>
  )
}

/** Who was nearer in a game table, in words: "Ours · 6pp", "Book · 2" or "Level". */
function CloserCell({ line: l }: { line: Line }) {
  if (!l.closer) return null
  if (l.closer === 'tie') return <span className="ic-cl tie">Level</span>
  const by = l.by == null ? null : l.stat === 'WIN' ? `${Math.round(l.by * 100)}pp` : num(l.by)
  return (
    <span className={`ic-cl ${l.closer}`}>
      {l.closer === 'ours' ? 'Ours' : 'Book'}
      {by && (
        <span className="by">
          {' '}
          · <span className="num">{by}</span>
        </span>
      )}
    </span>
  )
}

function Empty({ data, onDay }: { data: BookCompare; onDay: (d: number) => void }) {
  const nearest = data.days.filter((d) => d !== data.day).slice(-1)[0]
  return (
    <div className="ic-empty">
      <div className="inner">
        <h2>{data.day == null ? 'No sportsbook lines saved yet' : "The sportsbook wasn't saved before this night's games"}</h2>
        {data.look.ok === false && <p>The last read failed: {data.look.error ?? 'no answer'}.</p>}
        {nearest != null && (
          <button type="button" className="secondary" onClick={() => onDay(nearest)}>
            Go to the nearest night with lines
          </button>
        )}
      </div>
    </div>
  )
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.2 8.6 6.4 11.6 12.8 4.6" />
    </svg>
  )
}

function XIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4.2 4.2 11.8 11.8" />
      <path d="M11.8 4.2 4.2 11.8" />
    </svg>
  )
}
