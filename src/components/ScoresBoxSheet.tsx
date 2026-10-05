import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Game, GameLine } from '../api/client'
import { BOX_CATS, floorKnown, sortLines, splitFloor, splitStarters, type BoxSort } from '../lib/boxSort'
import { teamLight } from '../lib/nbaTeams'
import { playerKeys } from '../lib/onCourt'
import { statLine, type StatLine } from '../lib/statLine'
import type { StatColumn } from '../lib/statOrder'
import { initialName } from '../lib/todayMatchup'
import { OnCourtGlyph, OnCourtRing } from './OnCourtRing'
import { PlayerHead } from './PlayerHead'
import { PlayerLink } from './PlayerCard'
import { StarterNote } from './StartersSplit'
import { StatHead, StatRow, StatSheet, StatWho, type SheetSort } from './StatSheet'
import { TeamCrest } from './TeamCrest'
import './ScoresBoxSheet.css'

/* Scores, the box score on the stat sheet (Hard Light): a club's players on the site's ten columns, the five
   on the floor ringed and first, the bench under its cut, the club's totals last. Classes are prefixed bx-;
   the row states keep their sc- names (sc-on, sc-off, sc-dnp, sc-starter). */

/** A fantasy team as the owner column shows it. */
export interface Owner {
  abbrev: string
  name: string
  colour: string
}

type Side = Game['away']

/** The sheet's sort, from the box score's own: a column name for a category key. */
function sheetSort(sort: BoxSort, onSort: (cat: (typeof BOX_CATS)[number]['key']) => void): SheetSort {
  const of = (c: StatColumn) => BOX_CATS.find((b) => b.label === c)
  return {
    column: sort ? (BOX_CATS.find((b) => b.key === sort.cat)?.label ?? null) : null,
    dir: sort?.dir ?? 'desc',
    onSort: (c) => {
      const cat = of(c)
      if (cat) onSort(cat.key)
    },
    title: (c) => `Sort by ${of(c)?.name ?? c}`,
  }
}

/** A club's lines added up: the totals row. */
function totals(lines: GameLine[]): StatLine {
  const sum: StatLine = { min: 0, fgm: 0, fga: 0, ftm: 0, fta: 0, tpm: 0, reb: 0, ast: 0, stl: 0, blk: 0, to: 0, pts: 0 }
  for (const l of lines) {
    const s = statLine(l)
    for (const k of Object.keys(sum) as (keyof StatLine)[]) sum[k] += s[k]
  }
  return sum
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

function Row({
  line: l,
  teamId,
  rivalId,
  owners,
  starter,
  floor,
  lit,
}: {
  line: GameLine
  teamId: number
  rivalId: number | null
  owners: Map<number, Owner>
  /** Marks a starter while a sort has merged the list. */
  starter: boolean
  /** The club's on-court flags are trusted: the five get a ring, the rest step back. */
  floor: boolean
  /** His club, when his face is lit by its colour. */
  lit: string | null
}) {
  const mine = l.owner_team_id === teamId
  const rival = rivalId != null && l.owner_team_id === rivalId
  const owner = l.owner_team_id == null ? null : owners.get(l.owner_team_id)
  const checkedIn = useCheckIn(l.on_court)
  const on = floor && l.on_court === true
  const player = { id: l.player_id, name: l.name }
  const classes = [
    mine && 'bx-you',
    rival && 'bx-rival',
    starter && 'sc-starter',
    on && 'sc-on',
    on && checkedIn && 'sc-on-in',
    floor && !on && 'sc-off',
    floor && !on && l.minutes === 0 && 'sc-dnp',
  ]
  return (
    <StatRow
      className={classes.filter(Boolean).join(' ')}
      who={
        <>
          <PlayerLink player={player} className="bx-pick">
            <StatWho
              face={
                <span className="bx-face">
                  <PlayerHead player={player} size={32} team={lit} />
                  {on && <OnCourtRing id={l.player_id} />}
                </span>
              }
              name={
                <>
                  <span className="bx-name">{initialName(l.name)}</span>
                  {l.position && (
                    <span className="bx-pos" aria-hidden="true">
                      {l.position}
                    </span>
                  )}
                </>
              }
            />
          </PlayerLink>
          {on && <span className="sr-only">, On the court{l.position ? `, ${l.position}` : ''}</span>}
          {starter && <StarterNote />}
        </>
      }
      own={
        owner ? (
          <span className="bx-owner">
            <TeamCrest name={owner.name} colour={owner.colour} size={16} />
            <span>{owner.abbrev}</span>
            {mine && <span className="sr-only"> (you)</span>}
            {rival && <span className="sr-only"> (your opponent)</span>}
          </span>
        ) : (
          <span className="bx-fa">FA</span>
        )
      }
      line={statLine(l)}
      {...(mine || rival ? playerKeys(l.player_id) : {})}
    />
  )
}

/**
 * On a phone the sheet keeps its wide columns and its rows slide sideways under the pinned names. The column
 * names stay pinned to the top of the page, so they can't sit in the sliding box: they follow it instead.
 */
function useSlide() {
  const slide = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = slide.current
    const head = el?.parentElement?.querySelector<HTMLElement>(':scope > .ss-h')
    if (!el || !head) return
    const follow = () => head.style.setProperty('--bx-x', `${-el.scrollLeft}px`)
    el.addEventListener('scroll', follow, { passive: true })
    return () => el.removeEventListener('scroll', follow)
  }, [])
  return slide
}

/** One club's box score. */
export function TeamSheet({
  game,
  side,
  teamId,
  rivalId,
  owners,
  sort,
  onSort,
  fiveFirst,
}: {
  game: Game
  side: Side
  teamId: number
  rivalId: number | null
  owners: Map<number, Owner>
  sort: BoxSort
  onSort: (cat: (typeof BOX_CATS)[number]['key']) => void
  /** List the five on the floor first, as a lineup, when the game says who they are. */
  fiveFirst: boolean
}) {
  const lines = game.lines.filter((l) => l.pro_team_id === side.pro_team_id)
  // Ringed Five (Can, 2026-11-29): while the game is on and ESPN says who is on the floor, they get a pen
  // ring and, by default, lead the list above the Bench cut. Anything less sure shows nothing.
  const known = floorKnown(lines, game.status === 'live')
  const floor = known && fiveFirst ? splitFloor(lines, sort) : null
  // No sort: the starting five, a break, then the bench (Can, 2026-11-06). A sort ranks the whole team.
  const split = floor ? null : splitStarters(lines, sort)
  const merged = !floor && !split
  const row = (l: GameLine) => (
    <Row
      key={l.player_id}
      line={l}
      teamId={teamId}
      rivalId={rivalId}
      owners={owners}
      starter={merged && !!l.starter}
      floor={known}
      // Sorted into one list, only the starters keep their club's light: it is how the five still show.
      lit={merged && !l.starter ? null : side.abbrev}
    />
  )
  const bench = (count: number) => (
    <div className="bx-cut" role="row">
      <span role="rowheader">
        Bench<span className="num">{count}</span>
      </span>
    </div>
  )
  const top = floor?.floor ?? split?.starters
  const rest = floor?.bench ?? split?.bench
  const slide = useSlide()
  return (
    <section className="bx-team" aria-label={side.name} style={{ '--tl': teamLight(side.abbrev) ?? 'var(--muted)' } as CSSProperties}>
      <StatSheet
        own
        label={`${side.name} box score`}
        lit={sheetSort(sort, onSort).column}
        className={`bx-sheet${known ? ' bx-oncourt' : ''}`}
      >
        <StatHead
          lead={
            <span className="bx-club" data-abbr={side.abbrev}>
              <span className="bx-club-name">{side.name}</span>
            </span>
          }
          own={<span title="The fantasy team in this league that owns him">Owner</span>}
          sort={sheetSort(sort, onSort)}
          linked
        />
        <div ref={slide} className="bx-slide" role="presentation">
          {top && rest ? (
            <>
              <div className="sc-starters" role="rowgroup">
                {top.map(row)}
              </div>
              <div className="sc-bench" role="rowgroup">
                {bench(rest.length)}
                {rest.map(row)}
              </div>
            </>
          ) : (
            <div role="rowgroup">{sortLines(lines, sort).map(row)}</div>
          )}
          {lines.length > 0 && <StatRow total who="Team" own={null} line={totals(lines)} />}
        </div>
      </StatSheet>
    </section>
  )
}

/** "On court": the key that lists the five on the floor first. */
export function OnCourtKey({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" className="sc-oc-key bx-key" aria-pressed={on} onClick={() => onChange(!on)}>
      <OnCourtGlyph />
      On court
    </button>
  )
}

/** The score by quarter, for a phone: its lanes are too narrow to print the quarters. */
export function BoxQuarters({ game }: { game: Game }) {
  const q = game.quarters
  if (!q || !q.away.length) return null
  const n = Math.max(q.away.length, q.home.length)
  const name = (i: number) => (i < 4 ? `Q${i + 1}` : n === 5 ? 'OT' : `OT${i - 3}`)
  const cols = { '--bx-q': n } as CSSProperties
  const side = (s: Side, pts: number[]) => (
    <div className="bx-q-row" role="row">
      <span role="rowheader">{s.abbrev}</span>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} role="cell" className="num">
          {pts[i] ?? ''}
        </span>
      ))}
      <b role="cell" className="num">
        {s.score ?? ''}
      </b>
    </div>
  )
  return (
    <div className="bx-q" role="table" aria-label="Score by quarter" style={cols}>
      <div className="bx-q-row bx-q-head" role="row">
        <span role="columnheader">
          <span className="sr-only">Club</span>
        </span>
        {Array.from({ length: n }, (_, i) => (
          <span key={i} role="columnheader">
            {name(i)}
          </span>
        ))}
        <span role="columnheader">T</span>
      </div>
      {side(game.away, q.away)}
      {side(game.home, q.home)}
    </div>
  )
}
