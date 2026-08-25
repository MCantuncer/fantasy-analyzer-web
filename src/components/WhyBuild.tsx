import {
  ArrowsLeftRight,
  CaretDown,
  CaretUp,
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
import { useId, useState } from 'react'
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
  const [active, setActive] = useState<number | null>(null)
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
  const wide = !phone && cw >= 78
  const keys: {
    key: string
    pic: ReactNode
    label: ReactNode
    push: string
    dir: 1 | -1 | 0
    tip: string
  }[] = [
    {
      key: 'usual',
      pic: <PlayerHead player={{ id: leg.line.playerId ?? 0, name: leg.line.name }} size={26} />,
      label: phone || chart.startMinutes == null ? 'Usual' : `Usual · ${f1(chart.startMinutes)} min`,
      push: '',
      dir: 0,
      tip:
        `His usual night: ${f1(start)} ${unit}` +
        (chart.startMinutes != null ? ` in ${f1(chart.startMinutes)} minutes` : '') +
        ', before anything about tonight. Each block after it moves our number up or down from here.',
    },
    ...steps.map((s) => ({
      key: s.key,
      ...keyOf(s, leg, wide, doubt),
      push: sgn(s.v),
      dir: (s.v > 0.04 ? 1 : s.v < -0.04 ? -1 : 0) as 1 | -1 | 0,
      tip: tipOf(s, leg, doubt),
    })),
    {
      key: 'ours',
      pic: <span className="ours" />,
      label: chart.endMinutes != null ? `${f1(chart.endMinutes)} min` : 'Ours',
      push: '',
      dir: 0,
      tip:
        `Our number for tonight: ${f1(end)} ${unit}` +
        (chart.endMinutes != null ? ` in ${f1(chart.endMinutes)} minutes` : '') +
        `. The gold line is your bet, ${rung}+: ${end >= rung ? `${f1(end - rung)} over it` : `${f1(rung - end)} short of it`}.`,
    },
  ]
  const label = `Our number, piece by piece: his usual night ${f1(start)} ${unit}, ${steps
    .map((s) => `${s.text} ${sgn(s.v)}`)
    .join(', ')}, ours ${f1(end)}; the rung ${rung}+`
  return (
    <figure className={active != null ? 'ic-kw-wf lit' : 'ic-kw-wf'} style={{ '--n': N } as CSSProperties}>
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
        <g className={active === 0 ? 'blk on' : 'blk'} style={{ '--i': 0 } as CSSProperties}>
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
            <g key={s.key} className={active === i + 1 ? 'blk on' : 'blk'} style={{ '--i': i + 1 } as CSSProperties}>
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
            </g>
          )
        })}
        <g className={active === N - 1 ? 'blk on' : 'blk'} style={{ '--i': N - 1 } as CSSProperties}>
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
      <ol className="ic-kw-keys" aria-label="What each piece is">
        {keys.map(({ key, ...k }, i) => (
          <Key
            key={key}
            i={i}
            {...k}
            edge={edgeOf(i, keys.length)}
            active={active === i}
            onActive={setActive}
            tipId={`${ids}-k${i}`}
          />
        ))}
      </ol>
    </figure>
  )
}

/** Where a key's tip hangs from: the outer thirds open inward, so a tip never runs off a phone's edge. */
const edgeOf = (i: number, n: number): 'start' | 'mid' | 'end' =>
  i < (n - 1) / 3 ? 'start' : i > ((n - 1) * 2) / 3 ? 'end' : 'mid'

/** One key under the waterfall: the picture, a few words, and how it moves our number (▲ up, ▼ down).
 *  Hover, focus or tap lights its block and says what it means. */
function Key({
  i,
  pic,
  label,
  push,
  dir,
  tip,
  edge,
  active,
  onActive,
  tipId,
}: {
  i: number
  pic: ReactNode
  label: ReactNode
  push: string
  dir: 1 | -1 | 0
  tip: string
  edge: 'start' | 'mid' | 'end'
  active: boolean
  onActive: (i: number | null) => void
  tipId: string
}) {
  const Arrow = dir > 0 ? CaretUp : dir < 0 ? CaretDown : null
  return (
    <li className={active ? 'on' : undefined}>
      <button
        type="button"
        className="kb"
        aria-describedby={tipId}
        aria-expanded={active}
        onMouseEnter={() => onActive(i)}
        onMouseLeave={() => onActive(null)}
        onFocus={() => onActive(i)}
        onBlur={() => onActive(null)}
        onClick={() => onActive(active ? null : i)}
      >
        <span className="pic">{pic}</span>
        <span className="kt">{label}</span>
        {push && (
          <span className={dir > 0 ? 'push up' : dir < 0 ? 'push down' : 'push'}>
            {Arrow && <Arrow size={12} weight="fill" aria-hidden="true" />}
            {push}
          </span>
        )}
      </button>
      <span id={tipId} role="tooltip" className={`tip ${edge}`}>
        {tip}
      </span>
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

/** A block's picture and short words. A teammate who may sit shows his face with his chance to. */
function keyOf(s: BuildStep, leg: Leg, wide: boolean, doubt: BetWorld | null): { pic: ReactNode; label: ReactNode } {
  const g = leg.line.game
  const team = leg.line.team
  const opp = team === g.home ? g.away : g.home
  if (s.kind === 'teammate_doubt' && doubt)
    return {
      pic: (
        <>
          <ChanceFace w={doubt} share={doubt.sits} size={22} half />
          {wide && <Flow minutes={s.minutes} />}
        </>
      ),
      label: (
        <>
          {doubt.name.split(' ').slice(-1)[0]} <b className="num">{Math.round(doubt.sits * 100)}%</b> out
        </>
      ),
    }
  switch (s.kind) {
    case 'opponent': {
      const pct = allowPct(s, leg)
      return {
        pic: <TeamLogo abbrev={opp} size={24} fallback />,
        label: `Allows ${pct > 0 ? '+' : pct < 0 ? '−' : ''}${Math.abs(pct)}%`,
      }
    }
    case 'teammates_out':
    case 'teammates_back': {
      // "Ivey out" when the API names one or two; else the short words.
      const named = /^[^:]{1,16} (out|back)$/.test(s.text) ? s.text : SHORT[s.kind]
      const Icon = s.kind === 'teammates_out' ? UserMinus : UserPlus
      return {
        pic: (
          <>
            <Icon size={20} />
            {wide && <Flow minutes={s.minutes} />}
          </>
        ),
        label: named,
      }
    }
    case 'home':
      return {
        pic: (
          <span className="venue">
            <svg width="34" height="28" viewBox="0 0 34 28" aria-hidden="true">
              <path d="M3 13L17 2.5L31 13V26.5H3Z" />
            </svg>
            <span className="kw-crest">
              <TeamLogo abbrev={team} size={14} />
            </span>
          </span>
        ),
        label: 'Home',
      }
    case 'away':
      return { pic: <TeamLogo abbrev={g.home} size={22} fallback />, label: 'Road' }
    case 'form':
      return { pic: <FormLine leg={leg} />, label: `${STAT_SHORT[leg.stat] ?? 'Stat'} / min` }
    case 'back_to_back':
      return {
        pic: (
          <svg className="b2b" width="30" height="20" viewBox="0 0 30 20" aria-hidden="true">
            <rect x="3" y="4" width="10" height="12" rx="2" />
            <rect x="17" y="4" width="10" height="12" rx="2" />
          </svg>
        ),
        label: 'Back-to-back',
      }
    case 'fit':
      return { pic: <TeamLogo abbrev={team} size={22} fallback />, label: 'Team fit' }
    default: {
      const Icon = ICON[s.kind] ?? Clock
      return {
        pic: (
          <>
            <Icon size={20} />
            {wide && <Flow minutes={s.minutes} />}
          </>
        ),
        label: SHORT[s.kind] ?? s.text,
      }
    }
  }
}

/** The opponent's block as a share of his usual night: what they allow him, against an average team. */
const allowPct = (s: BuildStep, leg: Leg) => {
  const usual = leg.line.build?.usual ?? 0
  return usual > 0 ? Math.round((s.v / usual) * 100) : 0
}

/** What a block means, in a sentence that ends on how it moves our number. */
function tipOf(s: BuildStep, leg: Leg, doubt: BetWorld | null = null): string {
  const unit = STAT_UNIT[leg.stat]
  const g = leg.line.game
  const team = leg.line.team
  const opp = team === g.home ? g.away : g.home
  const moves = `${s.v >= 0 ? 'Raises' : 'Lowers'} our number by ${f1(Math.abs(s.v))} ${unit}.`
  const mins =
    Math.abs(s.minutes) >= 0.5 ? ` About ${f1(Math.abs(s.minutes))} ${s.minutes > 0 ? 'more' : 'fewer'} minutes.` : ''
  if (s.kind === 'teammate_doubt' && doubt)
    return (
      `${doubt.name} sits ${Math.round(doubt.sits * 100)}% of the time on a night like this. ` +
      `If he sits our number is ${f1(doubt.if_sits)}, if he plays ${f1(doubt.if_plays)}: ` +
      `the solid block is his chance counted in, the dashed part is the rest if he does sit. ${moves}`
    )
  switch (s.kind) {
    case 'opponent': {
      const pct = allowPct(s, leg)
      return `${opp} give up ${Math.abs(pct)}% ${pct >= 0 ? 'more' : 'fewer'} ${unit} to players like him than an average team. ${moves}`
    }
    case 'teammates_out':
      return `${s.text}: their minutes and shots are shared out, and some go to him.${mins} ${moves}`
    case 'teammates_back':
      return `${s.text}: they take back minutes and shots.${mins} ${moves}`
    case 'form':
      return `His ${unit} a minute over his last games (the line) against his usual rate (the flat line). ${moves}`
    case 'home':
      return `Players get a little more at home. ${moves}`
    case 'away':
      return `Players get a little less on the road. ${moves}`
    case 'back_to_back':
      return `The second night of a back-to-back: tired legs, often fewer minutes.${mins} ${moves}`
    case 'fit':
      return `Every ${team} line we make has to add up to the score we expect for ${team}; this is his share of that fit. ${moves}`
    case 'trees':
      return `Where we have missed on lines like this before, too high or too low, the model corrects. ${moves}`
    case 'more':
      return `Smaller things together: ${s.text}. ${moves}`
    default:
      return `${s.text}.${mins} ${moves}`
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
