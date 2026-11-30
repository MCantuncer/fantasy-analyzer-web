import { Fragment, type ReactNode } from 'react'
import { Target } from '@phosphor-icons/react'
import type { CategoryScore } from '../api/client'
import { catKey, linked } from '../lib/linked'
import { todayLine, type Record3 } from '../lib/matchupSheet'
import type { TodayData } from '../lib/todayData'
import type { WeekPlan } from '../lib/weekPlan'
import { MatchupStage } from './MatchupStage'
import { TodayLoading, TodayMatchup } from './TodayMatchup'
import { MaybeHandshake } from './MaybeHandshake'
import './MatchupSheet.css'

/** One team on the sheet: who it is and its week so far (the overview's live score). */
export interface SheetSide {
  id: number
  name: string
  colour: string | undefined
  week: CategoryScore[]
  /** Games left this week, when the overview has it. */
  left?: number | null
  /** Its season so far, under its name: "22–23–0 · 6th". */
  standing?: string
}

const CATS = /(FG%|FT%|3PM|REB|AST|STL|BLK|TO|PTS)/

/** The shipped flip hint with its categories in ink: "Flip **FT%**, **AST** or **STL** to win the week". */
function hintWords(hint: string) {
  return hint.split(CATS).map((part, i) =>
    i % 2 === 1 ? (
      <b key={i} {...linked(catKey(part))}>
        {part}
      </b>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  )
}

/**
 * The Week view's first line: what you can still flip (ink Target, the shipped flipHint) and a soft
 * Check a Trade With Them on the right. Renders nothing when there's neither.
 */
export function FlipLine({ hint, onCheckTrade }: { hint: string | null; onCheckTrade?: () => void }) {
  if (!hint && !onCheckTrade) return null
  return (
    <div className="lms-flip">
      {hint && (
        <p className="lms-hint">
          <Target size={18} aria-hidden="true" />
          <span>{hintWords(hint)}</span>
        </p>
      )}
      {onCheckTrade && (
        <button type="button" className="lms-check" onClick={onCheckTrade}>
          <MaybeHandshake size={20} /> Check a Trade With Them
        </button>
      )}
    </div>
  )
}

/**
 * League → your matchup: the stage (the two teams, the tally and the nine lanes of light, in
 * MatchupStage), then the Today lineup or, in the Week view, what follows the week (``weekExtras``).
 * With ``mine`` false it is someone else's matchup (the follower's Matchup of the week): week only,
 * edges in ink.
 */
export function MatchupSheet({
  title,
  a,
  b,
  mine,
  week,
  view,
  canToday,
  onView,
  today,
  myId,
  weekExtras,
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
  myId: number | null
  weekExtras?: ReactNode
  /** Which week this is, on the line under the title. */
  when?: ReactNode
  /** What sits beside the Today | Week switch (the Film Room). */
  tools?: ReactNode
  /** The week's Game plan (your own matchup only), beside the stage. */
  plan?: WeekPlan | null
  /** The plan is on its way: its place beside the stage is held. */
  planPending?: boolean
  /** The week's last day ("Sun 29"), on the plan. */
  through?: string | null
  /** Opens the plan's pickup in Moves. */
  onSeeMove?: (playerId: number) => void
}) {
  const line = today ? todayLine(today) : null
  const isToday = view === 'today'

  return (
    <section className={`lms-sheet${plan || planPending ? ' planned' : ''}`} aria-labelledby="lms-title">
      <MatchupStage
        title={title}
        a={a}
        b={b}
        mine={mine}
        week={week}
        view={view}
        canToday={canToday}
        onView={onView}
        today={today}
        line={line}
        when={when}
        tools={tools}
        plan={plan}
        planPending={planPending}
        through={through}
        onSeeMove={onSeeMove}
      />

      {isToday ? (
        today ? (
          <TodayMatchup
            data={today}
            me={{ id: a.id, name: a.name, colour: a.colour, week: a.week }}
            them={{ id: b.id, name: b.name, colour: b.colour, week: b.week }}
            myId={myId}
          />
        ) : (
          <TodayLoading sides={[a, b]} />
        )
      ) : (
        weekExtras && <div className="lms-week">{weekExtras}</div>
      )}
    </section>
  )
}
