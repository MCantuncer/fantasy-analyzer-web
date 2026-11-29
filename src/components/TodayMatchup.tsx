import { useRef, useState, type CSSProperties, type ReactElement, type ReactNode, type RefObject } from 'react'
import type { CategoryScore } from '../api/client'
import { nbaAbbrev } from '../lib/filmRoom'
import { catKey, lives } from '../lib/linked'
import { benchLine, gameWords, isOut, lineupCounts, lineupGroups, wallParts } from '../lib/lineupSheet'
import { buildRows, starterTotals } from '../lib/myPlayers'
import type { PlayerRow, Totals as LineTotals } from '../lib/myPlayers'
import { nightGrade } from '../lib/nightGrade'
import { tipOff } from '../lib/scores'
import { statLine } from '../lib/statLine'
import { STAT_COLUMNS, statCategory } from '../lib/statOrder'
import type { TodayData } from '../lib/todayData'
import { initialName, leftOnBench } from '../lib/todayMatchup'
import type { LeftOnBench } from '../lib/todayMatchup'
import { NowLine } from './NowLine'
import { PenHook } from './Pen'
import { PlayerLink } from './PlayerCard'
import { PlayerHead } from './PlayerHead'
import { StatHead, StatRow, StatSheet, StatWho } from './StatSheet'
import { TeamCrest } from './TeamCrest'
import { WaitingPart } from './Waiting'
import './TodayMatchup.css'

export interface TodaySide {
  id: number
  name: string
  colour: string | undefined
  /** The week's categories so far (the overview's live score, today included). */
  week: CategoryScore[]
}

interface Side extends TodaySide {
  rows: PlayerRow[]
  open: string[]
  totals: LineTotals
  lob: LeftOnBench | null
  mine: boolean
}

const pKey = (r: PlayerRow) => `p:${r.spot.player_id}`
const CAT_KEYS = STAT_COLUMNS.flatMap((c) => statCategory(c) ?? []).map(catKey)
/** A starter's row lives under his own key and under every category: pointing at a category leaves the
 *  players standing and picks its column out of the wall. */
const rowKeys = (r: PlayerRow) => lives(pKey(r), ...CAT_KEYS)

/** The lineup's head: its name, what the day is doing, and whose lineup it is (one team at a time). */
function Head({
  sides,
  view,
  onPick,
  counts,
}: {
  sides: Pick<TodaySide, 'id' | 'name' | 'colour'>[]
  view: number
  /** Left out while the lineups load: the switch stands, and cannot be used yet. */
  onPick?: (i: 0 | 1) => void
  counts?: string
}) {
  return (
    <div className="lu-head">
      <h3 className="lu-title">
        Lineup
        <small className="num">{counts ? `today · ${counts}` : 'today'}</small>
      </h3>
      <div className="segmented lu-seg" role="group" aria-label="Team">
        {sides.map((s, i) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={view === i}
            aria-disabled={onPick ? undefined : true}
            data-part-lamp={view === i ? '' : undefined}
            onClick={onPick && (() => onPick(i as 0 | 1))}
          >
            <TeamCrest name={s.name} colour={s.colour} size={20} />
            <span className="lu-seg-name">{s.name}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

/**
 * A matchup, today: one team's lineup at a time on the stat sheet (yours opens first). The starters'
 * totals stand on a wall cut by who brought each number; light falls from it on whoever has played, and
 * Now is the edge of that light: under it, who is still to come. Then who gives nothing today, and the
 * bench. A bench player who produced while a seat he fits gave nothing is the page's one pen mark.
 */
export function TodayMatchup({
  data,
  me,
  them,
  myId,
}: {
  data: TodayData
  /** The first side: you, in your own matchup. */
  me: TodaySide
  them: TodaySide
  myId: number | null
}) {
  const [view, setView] = useState<0 | 1>(0)
  const { scores } = data
  const sides: [Side, Side] = [me, them].map((t, i) => {
    const l = data.lineups[i]
    const rows = buildRows(l.spots, scores.games)
    return {
      ...t,
      rows,
      open: l.open_slots,
      totals: starterTotals(rows),
      lob: leftOnBench(rows, l.open_slots),
      mine: t.id === myId,
    }
  }) as [Side, Side]
  const shown = sides[view]
  return (
    <div className="lu">
      <Head sides={sides} view={view} onPick={setView} counts={lineupCounts(lineupGroups(shown.rows))} />
      <TeamLineup key={shown.id} side={shown} />
    </div>
  )
}

/** The sub line of a row: what his day is, with OUT before it and a mark while his game is on. */
function Day({ row: r, now, slot = true }: { row: PlayerRow; now: number; slot?: boolean }) {
  const w = gameWords(r, now)
  const sitting = w.live && r.line?.on_court === false
  return (
    <>
      {slot && <span className="lu-slot">{r.spot.slot}</span>}
      {w.out && <span className="lu-out">OUT</span>}
      {w.live ? (
        <span className="lu-live">
          <i className={sitting ? 'sitting' : undefined} aria-hidden="true" />
          <span className="sr-only">{sitting ? 'On the bench now, ' : r.line ? 'On the floor now, ' : ''}</span>
          {w.words}
        </span>
      ) : (
        <span>{w.words}</span>
      )}
    </>
  )
}

function Face({ row: r, size, innerRef }: { row: PlayerRow; size: number; innerRef?: RefObject<HTMLSpanElement | null> }) {
  return (
    <span className="lu-face" ref={innerRef}>
      <PlayerHead player={{ id: r.spot.player_id, name: r.spot.name }} size={size} team={nbaAbbrev(r.spot.pro_team_id)} />
    </span>
  )
}

/** A starter on the sheet: his face, name and day are one button that opens his card. */
function who(r: PlayerRow, now: number): ReactNode {
  const grade = r.state === 'final' ? nightGrade(r.line) : null
  const player = { id: r.spot.player_id, name: r.spot.name }
  return (
    <>
      <PlayerLink player={player} className="lu-pick">
        <StatWho face={<Face row={r} size={30} />} name={initialName(r.spot.name)} sub={<Day row={r} now={now} />} />
      </PlayerLink>
      {grade && (
        <em className="lu-gr num" role="img" aria-label={`grade ${grade.grade}`}>
          {grade.letter}
          {grade.mod}
        </em>
      )}
    </>
  )
}

/** One of the small rows under the sheet: someone who gives nothing today, or sits on the bench. */
function Small({
  row: r,
  now,
  slot,
  seat,
  seatRef,
  ir = false,
}: {
  row: PlayerRow
  now: number
  slot: boolean
  /** The seat the left-out player fits: turned to face the bench, where the pen rings it. */
  seat?: boolean
  seatRef?: RefObject<HTMLSpanElement | null>
  ir?: boolean
}) {
  const player = { id: r.spot.player_id, name: r.spot.name }
  return (
    <li className={`lu-r${seat ? ' lu-seat' : ''}`}>
      <PlayerLink player={player} className="lu-pick">
        <Face row={r} size={26} innerRef={seat ? seatRef : undefined} />
        <span className="lu-nm">
          <b>{initialName(r.spot.name)}</b>
          <small className="num">
            {ir ? (
              <>
                {isOut(r) && <span className="lu-out">OUT</span>}
                <span>IR</span>
              </>
            ) : (
              <Day row={r} now={now} slot={slot} />
            )}
          </small>
        </span>
      </PlayerLink>
    </li>
  )
}

function TeamLineup({ side }: { side: Side }) {
  const now = Date.now()
  const g = lineupGroups(side.rows)
  const graded = g.played.some((r) => r.state === 'final' && nightGrade(r.line))
  const walls = wallParts(g.played)
  const anyLive = g.played.some((r) => r.state === 'live')
  // The pen needs both ends on the page: the bench player who produced, and a seat he fits that gave nothing.
  const lob = side.lob?.hole ? side.lob : null
  const hole = lob?.hole ?? null
  const seatRow = hole && hole.kind !== 'empty' ? g.rest.find((r) => r.spot.name === hole.name) : undefined
  const seatSlot = hole?.kind === 'empty' ? side.open.indexOf(hole.slot) : -1
  const seat = useRef<HTMLSpanElement>(null)
  const face = useRef<HTMLSpanElement>(null)
  const mark = useRef<HTMLElement>(null)
  const restCount = g.rest.length + side.open.length
  const benchCount = g.benchPlayed.length + g.bench.length + g.ir.length
  const who2 = side.mine ? 'Your' : `${side.name}`
  return (
    <section
      className={`lu-team${side.mine ? ' mine' : ' theirs'}`}
      aria-label={side.mine ? 'Your players' : `${side.name} players`}
    >
      {(g.played.length > 0 || g.soon.length > 0) && (
        <StatSheet label={`${who2} starters today`} className="lu-sheet">
          <StatHead linked lead={graded ? <span className="lu-gl">Grade</span> : undefined} />
          {g.played.length > 0 && <StatRow total className="lu-tot" who="Starters so far" line={statLine(side.totals)} />}
          {/* The wall the totals stand on, cut by who brought each number. */}
          <div className="lu-wall" aria-hidden="true">
            <span />
            {STAT_COLUMNS.map((c, j) => {
              const category = statCategory(c)
              return (
                <span key={c} className={`lu-ws${walls[j].length ? '' : ' none'}`}>
                  {walls[j].map((p) => (
                    <i
                      key={p.id}
                      className={p.live ? 'live' : undefined}
                      style={{ flexGrow: p.value } as CSSProperties}
                      {...(category ? lives(`p:${p.id}`, catKey(category)) : lives(`p:${p.id}`))}
                    />
                  ))}
                </span>
              )
            })}
          </div>
          {g.played.length > 0 && (
            <div className="lu-lit" role="rowgroup">
              {g.played.map((r, i) => (
                <StatRow
                  key={r.spot.player_id}
                  who={who(r, now)}
                  line={statLine(r.line!)}
                  className={r.state === 'live' ? 'lu-on' : undefined}
                  style={{ '--i': i } as CSSProperties}
                  {...rowKeys(r)}
                  data-h={pKey(r)}
                />
              ))}
            </div>
          )}
          <div className="lu-now" aria-hidden="true">
            <b className="num">{tipOff(new Date(now).toISOString())}</b>
            <NowLine lying state={anyLive ? 'live' : g.soon.length > 0 ? 'quiet' : 'final'} style={{ '--d': '260ms' } as CSSProperties} />
          </div>
          {g.soon.map((r) => (
            <StatRow key={r.spot.player_id} who={who(r, now)} line={null} className="lu-soon" {...rowKeys(r)} />
          ))}
        </StatSheet>
      )}

      <div className="lu-under">
        {restCount > 0 && (
          <div className="lu-grp">
            <h4 className="lu-cap">
              Not today<span className="num">{restCount}</span>
            </h4>
            <ol className="lu-rest" aria-label="Starters who give nothing today">
              {g.rest.map((r) => (
                <Small key={r.spot.player_id} row={r} now={now} slot seat={r === seatRow} seatRef={seat} />
              ))}
              {side.open.map((slot, i) => (
                <li key={`open-${i}`} className={`lu-r lu-empty${i === seatSlot ? ' lu-seat' : ''}`}>
                  <span className="lu-face" ref={i === seatSlot ? seat : undefined}>
                    <span className="lu-hole" aria-hidden="true" />
                  </span>
                  <span className="lu-nm">
                    <b>Empty slot</b>
                    <small>{slot}</small>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
        {benchCount > 0 && (
          <div className="lu-grp">
            <h4 className="lu-cap">
              Bench<span className="num">{benchCount}</span>
            </h4>
            <ol className="lu-rest" aria-label="Bench">
              {g.benchPlayed.map((r) => {
                const left = lob?.row === r
                const l = r.line!
                const words = benchLine(l)
                return (
                  <li key={r.spot.player_id} className="lu-lob">
                    <div className="lu-r">
                      <PlayerLink player={{ id: r.spot.player_id, name: r.spot.name }} className="lu-pick">
                        <Face row={r} size={26} innerRef={left ? face : undefined} />
                        <span className="lu-nm">
                          <b>{initialName(r.spot.name)}</b>
                          <small className="num">
                            <Day row={r} now={now} slot={false} />
                          </small>
                        </span>
                      </PlayerLink>
                      <b className="lu-pts num" ref={left ? mark : undefined}>
                        {l.pts}
                        <small>pts</small>
                      </b>
                    </div>
                    {words && <p className="lu-line num">{words}</p>}
                    {left && hole && (
                      <span className="sr-only">
                        Left out: {hole.kind === 'empty' ? `${hole.slot} was empty` : `${hole.name} gave nothing at ${hole.slot}`}
                      </span>
                    )}
                  </li>
                )
              })}
              {g.bench.map((r) => (
                <Small key={r.spot.player_id} row={r} now={now} slot={false} />
              ))}
              {g.ir.map((r) => (
                <Small key={r.spot.player_id} row={r} now={now} slot={false} ir />
              ))}
            </ol>
          </div>
        )}
      </div>
      {lob && <PenHook seat={seat} face={face} mark={mark} word="left out" delay={760} />}
    </section>
  )
}

/**
 * The Today view while the day's games and both lineups load: the head stands as it will stand, and the
 * shots go into your side of the switch.
 */
export function TodayLoading({ sides }: { sides: Pick<TodaySide, 'id' | 'name' | 'colour'>[] }): ReactElement {
  return (
    <div className="lu lu-loading" aria-busy="true" aria-label="Loading today's matchup">
      <Head sides={sides} view={0} />
      <WaitingPart className="lu-wait" />
    </div>
  )
}
