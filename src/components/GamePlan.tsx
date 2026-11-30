import type { CSSProperties } from 'react'
import { ArrowRight } from '@phosphor-icons/react'
import { catKey, lives } from '../lib/linked'
import { lastName } from '../lib/myPlayers'
import { formatStat } from '../lib/league'
import { addsText, signedWhole, type WeekPlan } from '../lib/weekPlan'
import { PlayerLink } from './PlayerCard'
import { PlayerHead } from './PlayerHead'
import { WaitingPart } from './Waiting'
import './GamePlan.css'

/** The key the card lives under, so pointing at its category anywhere keeps the card lit. */
const PLAN = 'plan'
interface Mark {
  key: 'asis' | 'with'
  value: number
  word: string
}

const tone = (v: number) => (Math.round(v) > 0 ? ' help' : Math.round(v) < 0 ? ' hurt' : '')

/**
 * The Game plan beside the stage: the one counting category most in play this week. Where it stands
 * now, where it lands as is and where it lands with the best pickup, as three marks on one line through
 * level (each named under it by its own mark); then who still plays for it, both sides' starts left,
 * and the pickup itself.
 */
export function GamePlan({
  plan,
  through,
  onSeeMove,
}: {
  plan: WeekPlan
  /** The week's last day, "Sun 29". */
  through?: string | null
  /** Opens the pickup where its timing and the way to make it live (Moves). */
  /** Opens Moves on this pickup (the player's id). */
  onSeeMove?: (playerId: number) => void
}) {
  const { stat, now, add } = plan
  const margin = now ? now.mine - now.theirs : null
  // Still to come, so hollow on the line and named under it; now is the solid one, named by the score above.
  const marks: Mark[] = [
    { key: 'asis', value: plan.asIs, word: 'as is' },
    ...(add ? [{ key: 'with' as const, value: add.lands, word: 'pickup' }] : []),
  ]
  const reach = Math.max(1, Math.abs(margin ?? 0), ...marks.map((m) => Math.abs(m.value)))
  const at = (v: number) => `${(50 + (v / reach) * 42).toFixed(1)}%`
  return (
    <aside className="gp" aria-labelledby="gp-title" {...lives(PLAN, catKey(stat))} data-h={catKey(stat)}>
      <header className="gp-head">
        <h3 id="gp-title">Game plan</h3>
        {through && <span className="num">through {through}</span>}
      </header>

      <p className="gp-cat">
        <b>{stat}</b>
        {now && (
          <span className="num">
            {formatStat(stat, now.mine)}–{formatStat(stat, now.theirs)}
          </span>
        )}
        {margin != null && (
          <b className={`gp-now num${tone(margin)}`}>
            <i className={`gp-mark${tone(margin)}`} data-mark="now" aria-hidden="true" />
            {signedWhole(margin)}
          </b>
        )}
      </p>

      <div className="gp-line">
        <span className="gp-axis" aria-hidden="true">
          <i className="gp-zero" />
          {margin != null && (
            <i className={`gp-mark${tone(margin)}`} data-mark="now" style={{ left: at(margin) } as CSSProperties} />
          )}
          {marks.map((m) => (
            <i key={m.key} className={`gp-mark${tone(m.value)}`} data-mark={m.key} style={{ left: at(m.value) } as CSSProperties} />
          ))}
        </span>
        <ul aria-label={`${stat} margin from your side`}>
          {marks.map((m) => (
            <li key={m.key}>
              <b className={`num${tone(m.value)}`}>
                <i className={`gp-mark${tone(m.value)}`} data-mark={m.key} aria-hidden="true" />
                {signedWhole(m.value)}
              </b>
              <span>{m.word}</span>
            </li>
          ))}
        </ul>
      </div>

      <ol className="gp-rows" aria-label={`Who still plays for your ${stat}`}>
        {plan.rows.map((r) => (
          <li key={r.id}>
            <PlayerHead player={r} size={28} />
            <PlayerLink player={r} className="gp-n" />
            {r.starts > 1 && <span className="gp-o num">{r.starts} starts</span>}
            <b className="gp-v num">{addsText(r.adds)}</b>
          </li>
        ))}
      </ol>

      <p className="gp-sum num">
        <span>
          You, {plan.mine.starts} {plan.mine.starts === 1 ? 'start' : 'starts'}
          <b>{addsText(plan.mine.adds)}</b>
        </span>
        <span>
          Them, {plan.theirs.starts} {plan.theirs.starts === 1 ? 'start' : 'starts'}
          <b>{addsText(plan.theirs.adds)}</b>
        </span>
      </p>

      {add && (
        <div className="gp-add">
          <PlayerHead player={add.idea.add} team={add.idea.add.pro_team} size={36} />
          <span className="gp-who">
            <PlayerLink player={add.idea.add} className="gp-n" />
            <span className="gp-o">
              {add.idea.availability === 'WAIVERS' ? 'Waivers' : 'Free agent'} · for {lastName(add.idea.drop.name)}
            </span>
          </span>
          <b className="gp-v num help">{addsText(add.adds)}</b>
          {onSeeMove && (
            <button type="button" className="gp-go" onClick={() => onSeeMove(add.idea.add.id)} aria-label="See the move" title="See the move">
              <ArrowRight size={18} weight="bold" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </aside>
  )
}

/** The card while the week's projection is on its way: it holds its place beside the floor, so the lanes
 *  do not move when it lands, and the shots go into its own name. */
export function GamePlanWaiting() {
  return (
    <aside className="gp" aria-labelledby="gp-title" aria-busy="true">
      <header className="gp-head">
        <h3 id="gp-title" data-part-lamp>
          Game plan
        </h3>
      </header>
      <WaitingPart label="Working out the game plan" className="gp-wait" />
    </aside>
  )
}
