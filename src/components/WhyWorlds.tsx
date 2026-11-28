import { useState } from 'react'
import type { CSSProperties } from 'react'
import type { Leg } from '../lib/coupons'
import { STAT_UNIT } from '../lib/iddaaCompare'
import { happenedOf, lastName, legIn, worldOf } from '../lib/kuponWorlds'
import type { World } from '../lib/kuponWorlds'
import { WhyAnswer } from './KuponWhy'
import { WhyBuild } from './WhyBuild'
import { ChanceFace } from './WorldFace'
import './KuponWhy.css'

// Two worlds of a bet (Can 2026-11-28): a teammate may sit, and our number holds both of his worlds.
// Both are ours, so they are drawn as the two parts of one bar, never as a third number beside ours.

const f1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1)
const pct = (v: number) => Math.round(v * 100)

/** The Why tab of a player bet. With a teammate who may sit, his two worlds sit over the answer as
 *  the two parts of one bar, each as wide as its chance: "Stewart plays 56%" and "Stewart sits 44%",
 *  each with our number and our chance there. Pressing a part turns the answer and the build into that
 *  world; pressing it again brings our call back. Once the game is over the world that happened is the
 *  one shown, the other steps back with its number struck. */
export function WhyPanel({ leg }: { leg: Leg }) {
  const w = worldOf(leg)
  const happened = happenedOf(w)
  const [picked, setPicked] = useState<World | null>(null)
  if (!w) {
    return (
      <>
        <WhyAnswer leg={leg} />
        <WhyBuild leg={leg} />
      </>
    )
  }
  const world: World = picked ?? happened ?? 'ours'
  const shown = legIn(leg, world)
  const unit = STAT_UNIT[leg.stat]
  const who = lastName(w.name)
  const parts: { id: 'plays' | 'sits'; share: number }[] = [
    { id: 'plays', share: 1 - w.sits },
    { id: 'sits', share: w.sits },
  ]
  return (
    <>
      <div
        className={happened ? 'ic-kw-worlds is-settled' : 'ic-kw-worlds'}
        role="group"
        aria-label={`Our number if ${w.name} plays, and if he sits`}
        style={
          {
            '--a': `${pct(1 - w.sits)}fr`,
            '--b': `${pct(w.sits)}fr`,
          } as CSSProperties
        }
      >
        {parts.map((t) => {
          const l = legIn(leg, t.id)
          const on = world === t.id
          const cls = ['ic-kw-world', on && 'is-on', happened && happened !== t.id && 'is-dead']
            .filter(Boolean)
            .join(' ')
          const verb = t.id === 'plays' ? (happened ? 'played' : 'plays') : happened ? 'sat' : 'sits'
          return (
            <button
              key={t.id}
              type="button"
              className={cls}
              aria-pressed={on}
              aria-label={
                (happened ? `${w.name} ${verb}` : `If ${w.name} ${verb}, ${pct(t.share)}% likely`) +
                `: our number ${f1(l.line.ours ?? 0)} ${unit}, ${pct(l.chance)}% for ${leg.bet}`
              }
              onClick={() => setPicked(on ? 'ours' : t.id)}
            >
              <span className="who">
                <ChanceFace
                  w={w}
                  share={t.share}
                  struck={t.id === 'sits'}
                  bare={happened != null}
                  ringed={happened === 'plays' && t.id === 'plays'}
                />
                <span className="lbl">
                  {who} {verb}
                </span>
                {!happened && <b className="pc num">{pct(t.share)}%</b>}
              </span>
              <b className="n num">{f1(l.line.ours ?? 0)}</b>
              <span className="ch">
                <i aria-hidden="true">
                  <i style={{ '--w': `${pct(l.chance)}%` } as CSSProperties} />
                </i>
                <b className="num">{pct(l.chance)}%</b>
              </span>
            </button>
          )
        })}
      </div>
      <WhyAnswer
        leg={shown}
        ghosts={world === 'ours' ? [w.if_plays, w.if_sits] : [leg.line.ours ?? 0]}
        beam={[w.if_plays, w.if_sits]}
        got={happened ? leg.line.actual : null}
        tag={world === 'ours' ? 'Ours' : world === 'plays' ? 'Plays' : 'Sits'}
      />
      <WhyBuild leg={shown} doubt={world === 'ours' ? w : null} />
    </>
  )
}

/** On a settled Kupon row: which of his two worlds happened, with his face (struck when he sat). */
export function WorldLine({ leg }: { leg: Leg }) {
  const w = worldOf(leg)
  const happened = happenedOf(w)
  if (!w || !happened) return null
  return (
    <span className="ic-kw-cue">
      <ChanceFace w={w} share={0} size={16} bare struck={happened === 'sits'} />
      {lastName(w.name)} {happened === 'sits' ? 'sat' : 'played'}
    </span>
  )
}
