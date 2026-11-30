import type { ReactNode } from 'react'
import type { Game } from '../api/client'
import { nbaAbbrev } from '../lib/filmRoom'
import { isIR } from '../lib/myPlayers'
import type { PlayerRow, Totals as LineupTotals } from '../lib/myPlayers'
import { minutesDelta, nightGrade } from '../lib/nightGrade'
import type { NightGrade } from '../lib/nightGrade'
import { tipOff } from '../lib/scores'
import { statLine } from '../lib/statLine'
import { initialName } from '../lib/todayMatchup'
import { PlayerLink } from './PlayerCard'
import { PlayerHead } from './PlayerHead'
import { StatHead, StatRow, StatSheet } from './StatSheet'
import type { StatDrive } from './StatSheet'
import './QuietField.css'

/*
 * My Players' lineup rows, on the stat sheet (Hard Light): the site's one ten-column grid, minutes as a
 * strip of light, and on a phone the ten figures under the name with nothing to swipe. This file adds what
 * a lineup you manage needs on top of the sheet: the slot, the night's grade, the injury tag, the game's
 * state, the words of a row with no figures, and the why behind a play chance. tm- prefix, QuietField.css.
 */

const MINUTE = 60_000

/** A group of lineup rows on the sheet: the starters with their total, the bench, the IR. */
export function Field({
  label,
  head = false,
  graded = false,
  children,
}: {
  label: string
  /** The column names: once someone has figures. */
  head?: boolean
  /** A finished night is graded: the letters' column is named. */
  graded?: boolean
  children: ReactNode
}) {
  return (
    <StatSheet label={label} className="tm-sheet">
      {head && <StatHead lead={graded ? <span className="tm-gl">Grade</span> : undefined} />}
      {children}
    </StatSheet>
  )
}

/** The rows of one group, named for screen readers ("Starters", "Bench"). */
export function Rows({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="tm-list" role="rowgroup" aria-label={label}>
      {children}
    </div>
  )
}

/** The lineup with a line above it (My Players' status line). */
export function Slide({ head, children }: { head?: ReactNode; children: ReactNode }) {
  return (
    <div className="tm-slidebox">
      {head && (
        <div className="tm-slide-head">
          <span className="tm-slide-counts">{head}</span>
        </div>
      )}
      {children}
    </div>
  )
}

const OUT = new Set(['OUT', 'INJURY_RESERVE', 'SUSPENSION'])

/** "Q4 3:41", "FINAL", "12:00 AM", "Tips in 15 min", "No game", "OUT": what his game is doing. */
function stateOf(r: PlayerRow, now: number, tagged = false): { node: ReactNode; words: string } {
  const g = r.game
  if (!g) return { node: 'No game', words: 'no game today' }
  if (r.state === 'later' || (r.state === 'live' && !r.line)) {
    // The OUT tag already sits after his name: line 2 says his team plays without him.
    if (OUT.has(r.spot.injury_status) && tagged)
      return {
        node: (
          <>
            Not playing
            <span className="tm-wmid">
              {' '}
              · {r.state === 'live' ? gameScore(r, g) : `${myAbbrev(r, g)} ${tipOff(g.start)}`}
            </span>
          </>
        ),
        words: 'not playing',
      }
    if (OUT.has(r.spot.injury_status))
      return {
        node: (
          <>
            <span className="tm-tag tm-out">OUT</span>
            <span> · {myAbbrev(r, g)} playing</span>
          </>
        ),
        words: 'out',
      }
  }
  if (r.state === 'later') {
    const mins = Math.ceil((new Date(g.start).getTime() - now) / MINUTE)
    const when = mins > 0 && mins <= 60 ? `Tips in ${mins} min` : tipOff(g.start)
    return {
      node: (
        <>
          {when}
          <span> {vs(r, g)}</span>
        </>
      ),
      words: `tips ${when}`,
    }
  }
  if (r.state === 'live')
    return {
      node: (
        <>
          <span className="tm-clk">{g.clock ?? 'Live'}</span>
          <span className="tm-wmid"> · {gameScore(r, g)}</span>
        </>
      ),
      words: `live, ${g.clock ?? ''}`,
    }
  return {
    node: (
      <>
        {/* Plain words, no chip. Phones keep the score (W/L says it's over); "Final" joins it from 760. */}
        {r.state === 'dnp' ? (
          <>
            <span className="tm-wmid">Did not play · {result(r, g)}</span>
            <span className="tm-nmid">DNP</span>
          </>
        ) : (
          <>
            <span className="tm-wmid">Final ·</span>
            <span>{result(r, g)}</span>
          </>
        )}
      </>
    ),
    words: r.state === 'dnp' ? 'did not play' : 'final',
  }
}

function mySideOf(r: PlayerRow, g: Game) {
  return g.home.pro_team_id === r.spot.pro_team_id ? [g.home, g.away] : [g.away, g.home]
}
function myAbbrev(r: PlayerRow, g: Game) {
  return mySideOf(r, g)[0].abbrev
}
function vs(r: PlayerRow, g: Game) {
  const [, opp] = mySideOf(r, g)
  return `${g.home.pro_team_id === r.spot.pro_team_id ? 'vs' : '@'} ${opp.abbrev}`
}
/** "MIA 104–111", his side first. The club joins from 1200: at 760–1199 the clock and score fill the line. */
function gameScore(r: PlayerRow, g: Game) {
  const [a, b] = mySideOf(r, g)
  return (
    <>
      <span className="tm-wide">{a.abbrev} </span>
      {a.score ?? 0}–{b.score ?? 0}
    </>
  )
}
function result(r: PlayerRow, g: Game) {
  const [a, b] = mySideOf(r, g)
  if (a.score == null || b.score == null) return ''
  return `${a.score > b.score ? 'W' : 'L'} ${a.score}–${b.score}`
}

/** A rated row's why: a tap anywhere off the face and name opens it under the row. */
export interface RowWhy {
  id: string
  open: boolean
  toggle: () => void
  /** The tap's spoken name ("What 55% means for Tatum"). */
  label: string
  body: ReactNode
}

/** What My Players adds to a row; Today passes none of it. */
export interface RowExtras {
  /** After the name on line 1: the injury-report tag (Q, D, DTD, OUT). */
  tag?: ReactNode
  /** Line 2 in place of the game's state ("Swap now · ruled out tonight", "Missed 11 · 10% next game"). */
  status?: ReactNode
  /** After the game's state on line 2 ("covers Tatum"). */
  also?: ReactNode
  /** A row without figures: its words, across the stat columns (under the name on phones). Replaces "usually …". */
  note?: ReactNode
  /** The note only where the sheet is wide (phones say it on line 2). */
  noteWide?: boolean
  /** "usually 8 PTS · 3 REB · 2 AST" before tip-off (on by default). */
  usual?: boolean
  /** Final rows: a caret on the stats that moved the grade, and minutes against his average under MIN. */
  detail?: boolean
  /** Ruled out tonight: his face at half. */
  dim?: boolean
  why?: RowWhy
}

export function Row({
  row: r,
  bench = false,
  left = false,
  quiet = false,
  tag,
  status,
  also,
  note,
  noteWide = false,
  usual: showUsual = true,
  detail = false,
  dim = false,
  why,
}: {
  row: PlayerRow
  bench?: boolean
  left?: boolean
  quiet?: boolean
} & RowExtras) {
  const now = Date.now()
  const l = r.line
  const grade = r.state === 'final' ? nightGrade(l) : null
  const st = stateOf(r, now, !!tag)
  // Out with his team playing: the game is on, but he isn't.
  const out = !l && OUT.has(r.spot.injury_status)
  const live = r.state === 'live' && !out
  // Live: filled gold while he's on the floor, hollow while he sits. No line yet: he hasn't checked in.
  const mark: Mark | null = live ? (!l || l.on_court === false ? 'sitting' : 'oncourt') : null
  const avg = r.spot.season_avg
  // His game is on: he has a line like everyone else in it, zeros until he gets on the board.
  const card = live || (!!l && l.minutes > 0)
  const usual = !card && showUsual && r.state === 'later' && !!avg && !quiet
  const noteNode = card
    ? null
    : (note ??
      (usual ? (
        <>
          usually {Math.round(avg!.pts)} PTS · {Math.round(avg!.reb)} REB · {Math.round(avg!.ast)} AST
        </>
      ) : null))
  const drives =
    detail && grade ? new Map<string, StatDrive>(grade.drivers.map((d) => [d.cat, d.z > 0 ? 'up' : 'down'])) : undefined
  const minD = detail && r.state === 'final' && l ? minutesDelta(l.minutes, r.spot.season_avg?.min) : null
  const cls = [
    'tm-row',
    card ? 'tm-card' : 'tm-q',
    live ? 'tm-livex' : '',
    !r.game ? 'tm-nogame' : '',
    r.state === 'final' || r.state === 'dnp' ? 'tm-final' : '',
    grade ? `tm-g-${grade.tier}` : '',
    bench ? 'tm-benchrow' : '',
    bench && !quiet && r.state === 'later' ? 'tm-plays' : '',
    left ? 'tm-left' : '',
    quiet ? 'tm-quietrow' : '',
    dim ? 'tm-dim' : '',
    why ? 'tm-whyable' : '',
  ]
    .filter(Boolean)
    .join(' ')
  const player = { id: r.spot.player_id, name: r.spot.name }
  const line2 =
    status ??
    (quiet ? null : left ? (
      <span className="tm-tag tm-bench-tag">Left on bench</span>
    ) : (
      <>
        {mark && (
          <span className={`tm-mk ${mark}`} title={MARK_WORD[mark]}>
            <span className="sr-only">{MARK_WORD[mark]}</span>
          </span>
        )}
        {st.node}
        {also}
      </>
    ))
  const who = (
    <>
      {why && (
        <button type="button" className="tm-why-hit" aria-expanded={why.open} aria-controls={why.id} onClick={why.toggle}>
          <span className="sr-only">{why.label}</span>
        </button>
      )}
      <span className="tm-spine" aria-hidden="true">
        {!quiet && !bench && <span className="tm-slot">{r.spot.slot}</span>}
      </span>
      <span className="tm-who">
        {/* Face, name and game line are one button (44px+) that opens the player card. */}
        <PlayerLink player={player} className="tm-pick">
          <PlayerHead player={player} size={30} team={nbaAbbrev(r.spot.pro_team_id)} />
          <span className="tm-txt">
            <span className="tm-l1">
              <span className="tm-nm">{initialName(r.spot.name)}</span>
              {tag}
            </span>
            {line2 ? (
              <span className="tm-l2">
                <span className="tm-st">{line2}</span>
              </span>
            ) : !tag && isIR(r.spot) && OUT.has(r.spot.injury_status) ? (
              <span className="tm-l2">
                <span className="tm-tag tm-out">OUT</span>
              </span>
            ) : null}
          </span>
        </PlayerLink>
        {/* The night's grade: a plain letter at the end of the name column, in its tier's ink. */}
        {grade && <Grade g={grade} />}
      </span>
    </>
  )
  return (
    <>
      <StatRow
        className={cls}
        who={who}
        line={card ? statLine(l ?? NOTHING_YET) : null}
        note={card ? undefined : <span className={`tm-note${noteWide ? ' tm-note-wide' : ''}`}>{noteNode}</span>}
        drives={drives}
        minDelta={minD}
        data-tm-p={left ? r.spot.player_id : undefined}
        tabIndex={left ? -1 : undefined}
      />
      {why && (
        <div id={why.id} className="tm-why" role="row" hidden={!why.open}>
          <div role="cell">{why.body}</div>
        </div>
      )}
    </>
  )
}

/** A live game's line for someone who hasn't checked in yet. */
const NOTHING_YET: LineupTotals = {
  played: 0,
  on: 0,
  min: 0,
  fgm: 0,
  fga: 0,
  ftm: 0,
  fta: 0,
  tpm: 0,
  reb: 0,
  ast: 0,
  stl: 0,
  blk: 0,
  to: 0,
  pts: 0,
}

type Mark = 'oncourt' | 'sitting'
const MARK_WORD: Record<Mark, string> = {
  oncourt: 'On the floor now',
  sitting: 'On the bench now',
}

export function Grade({ g }: { g: NightGrade }) {
  return (
    <em className={`tm-grade num ${g.tier}`} role="img" aria-label={`grade ${g.grade}`}>
      {g.letter}
      {g.mod}
    </em>
  )
}

export function Totals({ totals, label = 'Starters so far' }: { totals: LineupTotals; label?: string }) {
  return <StatRow total className="tm-tot" who={<span className="tm-tot-lab">{label}</span>} line={statLine(totals)} />
}

/** The sheet's foot before anyone has played: words, not a row of zeros. */
export function TotalsBeforeTip({ firstTip, label = 'Starters so far' }: { firstTip: string | null; label?: string }) {
  return (
    <StatRow
      total
      className="tm-tot tm-tot-empty"
      who={<span className="tm-tot-lab">{label}</span>}
      line={null}
      note={
        <span className="tm-tot-note">
          {firstTip ? `Nothing yet · first tip ${tipOff(firstTip)}` : 'No starters play today'}
        </span>
      }
    />
  )
}

export function EmptyRow({ slot }: { slot: string }) {
  return (
    <StatRow
      className="tm-row tm-q tm-empty"
      who={
        <>
          <span className="tm-spine" aria-hidden="true">
            <span className="tm-slot">{slot}</span>
          </span>
          <span className="tm-who">
            <span className="tm-head-hole" aria-hidden="true" />
            <span className="tm-txt">
              <span className="tm-l1">
                <span className="tm-nm tm-empty-name">Empty slot</span>
              </span>
            </span>
          </span>
        </>
      }
      line={null}
      note={<span className="tm-note" />}
    />
  )
}
