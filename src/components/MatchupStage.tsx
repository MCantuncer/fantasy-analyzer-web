import { useRef, type CSSProperties, type ReactNode } from 'react'
import { pairCells, pairFigure, pairLabel, statLabel, type PairCell } from '../lib/catStrip'
import { catKey, linked, lives } from '../lib/linked'
import { recText, shortTeam, type Record3, type TodayLine } from '../lib/matchupSheet'
import { DEEP, landing, lightReach, marginText, type Landing } from '../lib/matchupStage'
import { tipOff } from '../lib/scores'
import type { TodayData } from '../lib/todayData'
import type { WeekPlan } from '../lib/weekPlan'
import { GamePlan, GamePlanWaiting } from './GamePlan'
import type { SheetSide } from './MatchupSheet'
import { PenArc } from './Pen'
import { TeamLink } from './TeamLink'
import { TeamCrest } from './TeamCrest'
import { YouTag } from './YouTag'
import './MatchupStage.css'

/** The key the close categories share: pointing at the count lights their lanes. */
const CLOSE = 'close'

export function TodayWeekSwitch({ view, onPick }: { view: 'today' | 'week'; onPick: (v: 'today' | 'week') => void }) {
  return (
    <div className="segmented lo-view" role="group" aria-label="Today or the whole week">
      {(['today', 'week'] as const).map((v) => (
        <button key={v} type="button" aria-pressed={view === v} onClick={() => onPick(v)}>
          {v === 'today' ? 'Today' : 'Week'}
        </button>
      ))}
    </div>
  )
}

function Seat({ side, mine, theirs = false }: { side: SheetSide; mine: boolean; theirs?: boolean }) {
  return (
    <div className={`stg-id${theirs ? ' theirs' : ''}`}>
      <TeamCrest name={side.name} colour={side.colour} size={38} />
      <span className="stg-who">
        <b className="stg-nm">
          <TeamLink teamId={side.id}>{side.name}</TeamLink>
        </b>
        {(mine || side.standing) && (
          <span className="stg-rc">
            {mine && <YouTag />}
            {side.standing && <span className="num">{side.standing}</span>}
          </span>
        )}
      </span>
    </div>
  )
}

function Lane({
  cell,
  index,
  label,
  mine,
  sub,
  land,
}: {
  cell: PairCell
  index: number
  label: string
  mine: boolean
  sub: boolean
  /** Where this category can still land, when that is on the other side from where it stands. */
  land?: Landing | null
}) {
  const from = useRef<HTMLElement>(null)
  const to = useRef<HTMLElement>(null)
  const reach = lightReach(cell)
  const lead = cell.leader
  // Each wall has its own light, so when a lead changes hands one draws back while the other comes through.
  const style = {
    '--stg-a': lead === 'a' ? reach.toFixed(3) : 0,
    '--stg-b': lead === 'b' ? reach.toFixed(3) : 0,
    '--i': index,
  } as CSSProperties
  const keys = cell.close ? [catKey(cell.stat), CLOSE] : [catKey(cell.stat)]
  const figures = (side: 'a' | 'b', top: number | null, under: number | null) => (
    <span className={`stg-nv${lead === side ? ' lead' : ''}`} aria-hidden="true">
      <b className="num">{pairFigure(cell.stat, top)}</b>
      {sub && <small className="num">{pairFigure(cell.stat, under)}</small>}
    </span>
  )
  return (
    <div
      className={`stg-col${reach > DEEP ? ' deep' : ''}`}
      role="listitem"
      aria-label={label}
      data-lead={lead}
      data-tone={mine ? undefined : 'plain'}
      style={style}
      {...lives(...keys)}
      data-h={catKey(cell.stat)}
    >
      <span className="stg-ch" aria-hidden="true">
        {statLabel(cell.stat)}
      </span>
      {figures('a', cell.a, cell.aSub)}
      <span className="stg-wl a" aria-hidden="true" />
      <span className="stg-fl" aria-hidden="true">
        <i className="stg-shaft a" />
        <i className="stg-shaft b" />
        <i className="stg-edge" />
        <b className="stg-mg num">{marginText(cell)}</b>
        {land && (
          <>
            {/* Where the margin comes to rest, so the pen knows it before the light has arrived. */}
            <i ref={from} className="stg-from" style={{ '--stg-at': reach.toFixed(3) } as CSSProperties} />
            <span className={`stg-land ${land.side}`} style={{ '--stg-to': land.reach.toFixed(3) } as CSSProperties}>
              <i ref={to} />
              <b className="num">{land.text}</b>
            </span>
            <PenArc key={`${lead}${reach.toFixed(3)}${land.side}${land.reach.toFixed(3)}`} from={from} to={to} seed={4} delay={1120} />
          </>
        )}
      </span>
      <span className="stg-wl b" aria-hidden="true" />
      {figures('b', cell.b, cell.bSub)}
    </div>
  )
}

/**
 * League → your matchup as a stage. Your wall is above and theirs below, with nine lanes of floor between
 * them, one per category. Light comes through the wall of whoever leads a category and stops at a hard
 * edge: how far it reaches is the lead (a fifth of the bigger number reaches the far wall), and the signed
 * margin is printed past the edge. Beside the floor, the two teams and the tally of categories won.
 * ``view`` picks which figures drive the light (today's or the week's); the other set sits under them.
 */
export function MatchupStage({
  title,
  a,
  b,
  mine,
  week,
  view,
  canToday,
  onView,
  today,
  line,
  when,
  tools,
  plan,
  planPending = false,
  through,
  onSeeMove,
}: {
  title: string
  /** The first side: you, in your own matchup. */
  a: SheetSide
  b: SheetSide
  mine: boolean
  /** The week's category score, from a's side. */
  week: Record3
  view: 'today' | 'week'
  canToday: boolean
  onView: (v: 'today' | 'week') => void
  today: TodayData | null
  line: TodayLine | null
  /** Which week this is ("Week 6 · Nov 23 – 29"), after the live word. */
  when?: ReactNode
  /** What sits beside the Today | Week switch (the Film Room). */
  tools?: ReactNode
  /** The week's Game plan, beside the floor; its landing is drawn on its lane in the Week view. */
  plan?: WeekPlan | null
  /** The plan is still being worked out: its place is held so the lanes do not move when it lands. */
  planPending?: boolean
  /** The week's last day ("Sun 29"), on the plan. */
  through?: string | null
  onSeeMove?: (playerId: number) => void
}) {
  const isToday = view === 'today'
  const day = line?.rec ?? { wins: 0, losses: 0, ties: 0 }
  const rec = isToday ? day : week
  const names = { a: mine ? 'you' : shortTeam(a.name), b: shortTeam(b.name) }
  const strip = (s: SheetSide, i: 0 | 1) => ({
    id: s.id,
    name: s.name,
    short: i === 0 ? names.a : names.b,
    colour: s.colour,
    week: s.week,
    today: line?.figures[i] ?? null,
  })
  const under = isToday ? 'week' : line?.started ? 'today' : null
  const cells = pairCells(strip(a, 0), strip(b, 1), { top: view, sub: under })
  const close = cells.filter((c) => c.close).length
  const whose = (i: 0 | 1) => (i === 0 ? (mine ? 'your' : `${names.a}'`) : mine ? 'their' : `${names.b}'`)
  const counts = ([a, b] as const).flatMap((s, i) => {
    const n = isToday ? (line?.started ? line.toCome[i] : 0) : (s.left ?? 0)
    if (n <= 0) return []
    const what = isToday ? 'to come today' : n === 1 ? 'game left' : 'games left'
    return [{ key: `left-${i}`, n, what: `${whose(i as 0 | 1)} ${what}` }]
  })
  const said = isToday
    ? `Today ${day.wins} won, ${day.losses} lost, ${day.ties} tied. Week ${recText(week)}.`
    : `This week ${week.wins} won, ${week.losses} lost, ${week.ties} tied${line?.started ? `. Today ${recText(day)}` : ''}.`
  // The pen draws only a landing you can see: on the other side from where the category stands this week.
  const land = plan && plan.flips && !isToday ? landing(plan.lands, plan.scale) : null
  const status = today && line && (isToday || line.live)
  const style = { '--rival': b.colour ?? 'var(--accent)', '--home': a.colour ?? 'var(--accent)' } as CSSProperties

  return (
    <div className={`stg${mine ? ' mine' : ''}`} style={style}>
      <header className="stg-head">
        <div className="stg-ttl">
          <h2 id="lms-title" className="stg-title">
            {title}
          </h2>
          <p className="stg-sub">
            {status &&
              (line.live ? (
                <span className="stg-live">
                  <i aria-hidden="true" />
                  <b>Live</b>
                </span>
              ) : line.allFinal ? (
                <b className="stg-final">Final</b>
              ) : line.firstTip ? (
                <span>First tip {tipOff(line.firstTip)}</span>
              ) : null)}
            {when && <span className="num">{when}</span>}
            {status && (
              <span>
                {today.stale ? 'Updated' : 'updated'} {tipOff(today.scores.updated_at)}
              </span>
            )}
            {status && today.stale && (
              <button type="button" className="stg-retry" onClick={today.refetch}>
                Retry
              </button>
            )}
          </p>
        </div>
        {(counts.length > 0 || close > 0) && (
          <ul className="stg-counts">
            {counts.map((c) => (
              <li key={c.key}>
                <b className="num">{c.n}</b>
                <span>{c.what}</span>
              </li>
            ))}
            {close > 0 && (
              <li {...linked(CLOSE)}>
                <b className="num">{close}</b>
                <span>close</span>
              </li>
            )}
          </ul>
        )}
        {(canToday || tools) && (
          <div className="stg-tools">
            {canToday && <TodayWeekSwitch view={view} onPick={onView} />}
            {tools}
          </div>
        )}
      </header>

      <div className={`stg-body${plan || planPending ? ' planned' : ''}`}>
        <div className="stg-side" role="img" aria-label={`${mine ? 'You' : a.name} against ${b.name}. ${said}`}>
          <Seat side={a} mine={mine} />
          <div className={`stg-tally${cells.every((c) => c.leader === 'none') ? ' quiet' : ''}`}>
            <b className="num">{rec.wins}</b>
            <span className="stg-tie">
              <span className="num">{rec.ties} tied</span>
              {isToday ? (
                <small>
                  week <b className="num">{recText(week)}</b>
                </small>
              ) : line?.started ? (
                <small>
                  today <b className="num">{recText(day)}</b>
                </small>
              ) : null}
            </span>
            <b className="num them">{rec.losses}</b>
          </div>
          <Seat side={b} mine={false} theirs />
        </div>

        <div
          className={`stg-plan${under ? '' : ' one'}`}
          role="list"
          aria-label={isToday ? "Today's categories, with the week so far" : "This week's categories"}
          style={{ '--n': cells.length } as CSSProperties}
        >
          <span className="stg-gut" aria-hidden="true">
            <span>{isToday ? 'Today' : 'Week'}</span>
            {under && <span>{isToday ? 'Week' : 'Today'}</span>}
          </span>
          <span className="stg-cap" aria-hidden="true">
            <TeamCrest name={a.name} colour={a.colour} size={18} />
            <b>{a.name}</b>
            {under && <span>{isToday ? 'today over week' : 'week over today'}</span>}
          </span>
          {cells.map((cell, i) => (
            <Lane
              key={cell.stat}
              cell={cell}
              index={i}
              mine={mine}
              sub={under != null}
              land={land && cell.stat === plan?.stat ? land : null}
              label={
                pairLabel(cell, names, isToday ? 'Week' : 'Today') +
                (land && cell.stat === plan?.stat ? `. On course for ${land.text}` : '')
              }
            />
          ))}
          <span className="stg-cap" aria-hidden="true">
            <TeamCrest name={b.name} colour={b.colour} size={18} />
            <b>{b.name}</b>
          </span>
        </div>

        {plan ? <GamePlan plan={plan} through={through} onSeeMove={onSeeMove} /> : planPending && <GamePlanWaiting />}
      </div>
    </div>
  )
}
