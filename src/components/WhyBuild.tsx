import {
  ArrowsLeftRight,
  Clock,
  Crosshair,
  DotsThree,
  FlagCheckered,
  Scales,
  Sneaker,
  UserMinus,
  UserPlus,
  Pulse,
} from '@phosphor-icons/react'
import { useId } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import type { Leg } from '../lib/coupons'
import { STAT_UNIT } from '../lib/iddaaCompare'
import type { BetWorld } from '../lib/iddaaCompare'
import { answerOf, buildChartOf, rateOf } from '../lib/kuponWhy'
import type { BuildChart, BuildStep } from '../lib/kuponWhy'
import { useMediaQuery } from '../lib/useMediaQuery'
import { PlayerHead, TeamLogo } from './PlayerHead'
import { ChanceFace } from './WorldFace'
import './KuponWhy.css'

const f1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1)
const sgn = (v: number) => {
  const r = Math.round(v * 10) / 10
  return r === 0 ? '0' : `${r > 0 ? '+' : '−'}${Math.abs(r).toFixed(1)}`
}

/** A Kupon bet's build (Back of the Slip, Can 2026-11-28, "feeling of just text" → a waterfall): his
 *  usual night, then each thing about tonight as a block standing where the last one ended (plus is
 *  solid, minus is hatched), to our number. The gold rung crosses all of it. Each block stands on a
 *  picture of what it is. Then three tiles: minutes, the book, the risks. */
export function WhyBuild({ leg, doubt = null }: { leg: Leg; doubt?: BetWorld | null }) {
  const chart = buildChartOf(leg.line.build)
  return (
    <>
      {chart && <Waterfall leg={leg} chart={chart} doubt={doubt} />}
      <Tiles leg={leg} />
    </>
  )
}

function Waterfall({ leg, chart, doubt }: { leg: Leg; chart: BuildChart; doubt: BetWorld | null }) {
  const ids = useId()
  const phone = useMediaQuery('(max-width: 640px)')
  const unit = STAT_UNIT[leg.stat]
  const rung = leg.at
  const { start, end, steps } = chart
  const N = steps.length + 2
  const W = phone ? 340 : 680
  const H = phone ? 150 : 172
  const cw = W / N
  const bw = Math.min(40, cw * 0.56)
  const vals = [start, end, rung, ...steps.map((s) => s.to)]
  // The block of a teammate who may sit holds his chance to sit; all of it is drawn dashed above.
  const maybe = doubt ? (1 - doubt.sits) * (doubt.if_sits - doubt.if_plays) : 0
  for (const s of steps) if (s.kind === 'teammate_doubt' && doubt) vals.push(s.to + maybe)
  const lo = Math.min(...vals) - 0.6
  const hi = Math.max(...vals) + 0.15
  const top = 24
  const floor = H - 2
  const y = (v: number) => top + ((hi - v) / (hi - lo)) * (floor - top)
  const cx = (i: number) => cw * (i + 0.5)
  const yr = y(rung)
  // The rung's flag sits in the block column with the most room under the line, else on the base.
  let flagAt = 0
  let room = -1
  steps.forEach((s, i) => {
    const bottom = Math.min(s.from, s.to)
    if (bottom >= rung && bottom - rung > room) {
      room = bottom - rung
      flagAt = i + 1
    }
  })
  const label = `Our number, piece by piece: his usual night ${f1(start)} ${unit}, ${steps
    .map((s) => `${s.text} ${sgn(s.v)}`)
    .join(', ')}, ours ${f1(end)}; the rung ${rung}+`
  return (
    <figure className="ic-kw-wf" style={{ '--n': N } as CSSProperties}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        <defs>
          <linearGradient id={`${ids}-p`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--text-2)" stopOpacity="0.7" />
            <stop offset="1" stopColor="var(--text-2)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${ids}-o`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--text)" stopOpacity="0.85" />
            <stop offset="1" stopColor="var(--text)" stopOpacity="0" />
          </linearGradient>
          <pattern id={`${ids}-h`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" x2="0" y1="0" y2="5" stroke="var(--text-2)" strokeWidth="1.4" />
          </pattern>
        </defs>
        {steps.map((s, i) => (
          <line
            key={`c${s.key}`}
            className="link"
            x1={cx(i) + bw / 2}
            x2={cx(i + 1) - bw / 2}
            y1={y(s.from)}
            y2={y(s.from)}
          />
        ))}
        <line className="link" x1={cx(N - 2) + bw / 2} x2={cx(N - 1) - bw / 2} y1={y(end)} y2={y(end)} />
        <g className="blk" style={{ '--i': 0 } as CSSProperties}>
          <rect x={cx(0) - bw / 2} y={y(start)} width={bw} height={floor - y(start)} rx="3" fill={`url(#${ids}-p)`} />
          <rect className="cap" x={cx(0) - bw / 2} y={y(start) - 1} width={bw} height="2.5" rx="1" />
          <text className="v" x={cx(0)} y={y(start) - 8} textAnchor="middle">
            {f1(start)}
          </text>
        </g>
        {steps.map((s, i) => {
          const y1 = y(Math.max(s.from, s.to))
          const h = Math.max(y(Math.min(s.from, s.to)) - y1, 1.5)
          const x = cx(i + 1) - bw / 2
          return (
            <g key={s.key} className="blk" style={{ '--i': i + 1 } as CSSProperties}>
              {s.kind === 'teammate_doubt' && doubt && (
                <rect
                  className="maybe"
                  x={x + 0.6}
                  y={y(s.to + maybe)}
                  width={bw - 1.2}
                  height={y(s.from) - y(s.to + maybe)}
                  rx="3"
                />
              )}
              {s.v > 0 ? (
                <rect className="up" x={x} y={y1} width={bw} height={h} rx="3" />
              ) : (
                <rect
                  className="down"
                  x={x + 0.6}
                  y={y1 + 0.6}
                  width={bw - 1.2}
                  height={Math.max(h - 1.2, 1)}
                  rx="3"
                  fill={`url(#${ids}-h)`}
                />
              )}
              <text className="v sm" x={cx(i + 1)} y={y1 - 7} textAnchor="middle">
                {sgn(s.v)}
              </text>
            </g>
          )
        })}
        <g className="blk" style={{ '--i': N - 1 } as CSSProperties}>
          <rect x={cx(N - 1) - bw / 2} y={y(end)} width={bw} height={floor - y(end)} rx="3" fill={`url(#${ids}-o)`} />
          <circle className="dot" cx={cx(N - 1)} cy={y(end)} r="6.5" />
          <text className="v big" x={cx(N - 1)} y={y(end) - 13} textAnchor="middle">
            {f1(end)}
          </text>
        </g>
        <line className="rung" x1="0" x2={W} y1={yr} y2={yr} />
        <rect className="flag" x={cx(flagAt) - 16} y={yr - 10} width="32" height="20" rx="6" />
        <text className="flag-t" x={cx(flagAt)} y={yr + 4.5} textAnchor="middle">
          {rung}+
        </text>
      </svg>
      <ol className="ic-kw-keys" aria-hidden="true">
        <Key pic={<PlayerHead player={{ id: leg.line.playerId ?? 0, name: leg.line.name }} size={26} />}>
          {phone || chart.startMinutes == null ? 'Usual' : `Usual · ${f1(chart.startMinutes)} min`}
        </Key>
        {steps.map((s) => (
          <StepKey key={s.key} step={s} leg={leg} wide={!phone && cw >= 78} doubt={doubt} />
        ))}
        <Key pic={<span className="ours" />}>{chart.endMinutes != null ? `${f1(chart.endMinutes)} min` : 'Ours'}</Key>
      </ol>
    </figure>
  )
}

function Key({ pic, children }: { pic: ReactNode; children: ReactNode }) {
  return (
    <li>
      <span className="pic">{pic}</span>
      <span className="kt">{children}</span>
    </li>
  )
}

/** Minutes a block gives him (or takes), flowing to him: "→ +1.4 min". */
function Flow({ minutes }: { minutes: number }) {
  if (Math.abs(minutes) < 0.5) return null
  return (
    <span className="flow">
      <svg width="14" height="10" viewBox="0 0 14 10" aria-hidden="true">
        <path d="M1 5h11M8.5 1.5L12 5l-3.5 3.5" />
      </svg>
      <b>{sgn(minutes)}</b>
      <small>min</small>
    </span>
  )
}

/** Short words under a block; the API's full words are in the chart's label. */
const SHORT: Record<string, string> = {
  form: 'Form',
  teammates_out: 'Teammates out',
  teammates_back: 'Teammates back',
  back_from_absence: 'Back from out',
  heavy_minutes: 'Big minutes ease',
  recent_minutes: 'Minutes lately',
  starter_switch: 'Starter switch',
  starting_five: 'Starting five',
  coach_decision: 'Coach rest',
  home: 'Home',
  away: 'Road',
  favored: 'Should win',
  underdog: 'Should trail',
  back_to_back: 'Back-to-back',
  new_team: 'New team',
  season_end: 'Season end',
  lopsided_games: 'One-sided games',
  blowout: 'Blowout risk',
  overtime: 'Overtime',
  rotation: 'Rotation',
  more: 'More',
  fit: 'Team fit',
  trees: 'Our misses',
}

function StepKey({
  step: s,
  leg,
  wide,
  doubt = null,
}: {
  step: BuildStep
  leg: Leg
  wide: boolean
  doubt?: BetWorld | null
}) {
  const g = leg.line.game
  const team = leg.line.team
  const opp = team === g.home ? g.away : g.home
  const usual = leg.line.build?.usual ?? 0
  if (s.kind === 'teammate_doubt' && doubt)
    return (
      <Key
        pic={
          <>
            <ChanceFace w={doubt} share={doubt.sits} size={22} half />
            {wide && <Flow minutes={s.minutes} />}
          </>
        }
      >
        {doubt.name.split(' ').slice(-1)[0]} <b className="num">{Math.round(doubt.sits * 100)}%</b> out
      </Key>
    )
  switch (s.kind) {
    case 'opponent': {
      // What he gets against them, as a share of his usual night.
      const pct = usual > 0 ? Math.round((s.v / usual) * 100) : 0
      return (
        <Key
          pic={<TeamLogo abbrev={opp} size={24} fallback />}
        >{`Allows ${pct > 0 ? '+' : pct < 0 ? '−' : ''}${Math.abs(pct)}%`}</Key>
      )
    }
    case 'teammates_out':
    case 'teammates_back': {
      // "Ivey out" when the API names one or two; else the short words.
      const named = /^[^:]{1,16} (out|back)$/.test(s.text) ? s.text : SHORT[s.kind]
      const Icon = s.kind === 'teammates_out' ? UserMinus : UserPlus
      return (
        <Key
          pic={
            <>
              <Icon size={20} />
              {wide && <Flow minutes={s.minutes} />}
            </>
          }
        >
          {named}
        </Key>
      )
    }
    case 'home':
      return (
        <Key
          pic={
            <span className="venue">
              <svg width="34" height="28" viewBox="0 0 34 28" aria-hidden="true">
                <path d="M3 13L17 2.5L31 13V26.5H3Z" />
              </svg>
              <span className="crest">
                <TeamLogo abbrev={team} size={16} />
              </span>
            </span>
          }
        >
          Home
        </Key>
      )
    case 'away':
      return <Key pic={<TeamLogo abbrev={g.home} size={22} fallback />}>Road</Key>
    case 'form':
      return <Key pic={<FormLine leg={leg} />}>{`${STAT_SHORT[leg.stat] ?? 'Stat'} / min`}</Key>
    case 'back_to_back':
      return (
        <Key
          pic={
            <svg className="b2b" width="30" height="20" viewBox="0 0 30 20" aria-hidden="true">
              <rect x="3" y="4" width="10" height="12" rx="2" />
              <rect x="17" y="4" width="10" height="12" rx="2" />
            </svg>
          }
        >
          Back-to-back
        </Key>
      )
    case 'fit':
      return <Key pic={<TeamLogo abbrev={team} size={22} fallback />}>Team fit</Key>
    default: {
      const Icon = ICON[s.kind] ?? Clock
      return (
        <Key
          pic={
            <>
              <Icon size={20} />
              {wide && <Flow minutes={s.minutes} />}
            </>
          }
        >
          {SHORT[s.kind] ?? s.text}
        </Key>
      )
    }
  }
}

const ICON: Record<string, typeof Clock> = {
  starting_five: Sneaker,
  starter_switch: Sneaker,
  favored: Scales,
  underdog: Scales,
  new_team: ArrowsLeftRight,
  season_end: FlagCheckered,
  trees: Crosshair,
  more: DotsThree,
  blowout: Pulse,
  lopsided_games: Pulse,
}

const STAT_SHORT: Record<string, string> = { PTS: 'Pts', REB: 'Reb', AST: 'Ast', '3PM': '3PM', STL: 'Stl', BLK: 'Blk' }

/** His stat a minute over his last games against his usual rate: the form block's picture. */
function FormLine({ leg }: { leg: Leg }) {
  const { rates, usual } = rateOf(leg.line.build)
  if (rates.length < 2 || usual == null) return <Clock size={20} />
  const W = 52
  const H = 24
  const lo = Math.min(...rates, usual) - 0.01
  const hi = Math.max(...rates, usual) + 0.01
  const x = (i: number) => (i / (rates.length - 1)) * (W - 4) + 2
  const y = (v: number) => H - 2 - ((v - lo) / (hi - lo)) * (H - 4)
  return (
    <svg className="form" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <line className="us" x1="0" x2={W} y1={y(usual)} y2={y(usual)} />
      <path d={rates.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')} />
      <circle cx={x(rates.length - 1)} cy={y(rates[rates.length - 1])} r="2.6" />
    </svg>
  )
}

/** Three tiles under the build: his minutes on a 48-minute strip, ours against the book, the risks. */
function Tiles({ leg }: { leg: Leg }) {
  const b = leg.line.build
  const a = answerOf(leg)
  const book = leg.line.rungs.find((r) => r.n === leg.at)?.book ?? null
  const ours = Math.round(leg.chance * 100)
  const bk = book != null ? Math.round(book * 100) : null
  const mins = b?.minutes ?? null
  const usualMins = b?.usual_minutes ?? null
  return (
    <div className="ic-kw-tiles">
      {mins != null && (
        <div className="ic-kw-tile">
          <div className="hd">
            <span>Minutes</span>
            <b className="num">
              {f1(mins)}
              {usualMins != null && <small>{sgn(mins - usualMins)}</small>}
            </b>
          </div>
          <div className="mins" aria-hidden="true">
            {[0, 1, 2, 3].map((q) => (
              <i
                key={q}
                style={{ '--f': `${Math.max(0, Math.min(1, (mins - q * 12) / 12)) * 100}%` } as CSSProperties}
              />
            ))}
            {usualMins != null && (
              <span className="us" style={{ left: `${(usualMins / 48) * 100}%` }}>
                <span>{f1(usualMins)}</span>
              </span>
            )}
          </div>
          <div className="ax" aria-hidden="true">
            <span>0</span>
            <span>12</span>
            <span>24</span>
            <span>36</span>
            <span>48</span>
          </div>
          <span className="sr-only">
            Expected minutes {f1(mins)}
            {usualMins != null ? `, his usual ${f1(usualMins)}` : ''}.
          </span>
        </div>
      )}
      {bk != null && (
        <div className="ic-kw-tile">
          <div className="hd">
            <span>Book</span>
            {leg.line.book != null && (
              <span>
                line <b className="num sm">{f1(leg.line.book)}</b>
              </span>
            )}
          </div>
          <div className="vs" aria-hidden="true">
            <span>Ours</span>
            <i className="o" style={{ '--w': `${ours}%` } as CSSProperties} />
            <b className="num">{ours}%</b>
            <span>Book</span>
            <i style={{ '--w': `${bk}%` } as CSSProperties} />
            <b className="num">{bk}%</b>
          </div>
          <span className="sr-only">
            Our chance {ours}%, the book's {bk}%{leg.line.book != null ? `; the book's line ${f1(leg.line.book)}` : ''}.
          </span>
        </div>
      )}
      {a && (
        <div className="ic-kw-tile">
          <div className="hd">
            <span>Swing</span>
          </div>
          <div className="risks">
            <span className="rk">
              <Pulse size={16} weight="bold" aria-hidden="true" />
              <b className="num">±{f1(a.sd)}</b> a night
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
