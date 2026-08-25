import { useId } from 'react'
import type { CSSProperties } from 'react'
import type { Leg } from '../lib/coupons'
import { STAT_UNIT } from '../lib/iddaaCompare'
import { answerOf, curve } from '../lib/kuponWhy'
import { useMediaQuery } from '../lib/useMediaQuery'
import type { BetAnswer } from '../lib/kuponWhy'
import './KuponWhy.css'

/** A Kupon bet's Why tab (Back of the Slip, Can 2026-11-28): the answer first. On the left, the ruler:
 *  our number, the rung's gold line, the book's line, the cushion between rung and ours, and the share
 *  of nights like this past the rung (our chance). On the right, his last 10 games against the rung. */
export function WhyAnswer({
  leg,
  ghosts = [],
  beam = null,
  got = null,
  tag = 'Ours',
}: {
  leg: Leg
  ghosts?: number[]
  beam?: [number, number] | null
  got?: number | null
  tag?: string
}) {
  const a = answerOf(leg)
  if (!a) return null
  const unit = STAT_UNIT[leg.stat]
  return (
    <div className="ic-kw-ans">
      <Ruler a={a} unit={unit} ghosts={ghosts} beam={beam} got={got} tag={tag} />
      {a.recent.length > 0 && <LastGames a={a} unit={unit} />}
    </div>
  )
}

const f1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1)
const pct = (v: number) => Math.round(v * 100)
const W = 440
const TOP = 30
const BASE = 104

function Ruler({
  a,
  unit,
  ghosts = [],
  beam = null,
  got = null,
  tag = 'Ours',
}: {
  a: BetAnswer
  unit: string
  ghosts?: number[]
  beam?: [number, number] | null
  got?: number | null
  tag?: string
}) {
  const grad = useId()
  const { x, y, pts, lo, hi } = curve(a, W, TOP + 4, BASE)
  const xr = x(a.rung)
  const xo = x(a.ours)
  const xb = a.book != null && a.book >= lo && a.book <= hi ? x(a.book) : null
  const line = (ps: [number, number][]) =>
    ps.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('')
  const over = pts.filter((p) => p[0] >= xr)
  const under = pts.filter((p) => p[0] <= xr)
  const yr = y(a.rung).toFixed(1)
  const areaHi = `M${xr} ${BASE}L${xr} ${yr}${line(over).replace(/^M/, 'L')}L${W} ${BASE}Z`
  const areaLo = `M0 ${BASE}${line(under).replace(/^M/, 'L')}L${xr} ${yr}L${xr} ${BASE}Z`
  const p = pct(a.chance)
  const pctX = Math.min(W - 36, Math.max(xr + 42, x(a.ours + 0.55 * a.sd)))
  // The big % sits under the curve: its top clears the curve's lowest point over the number's width.
  const atX = (px: number) => y(lo + (Math.min(W, Math.max(0, px)) / W) * (hi - lo))
  const pctY = Math.min(BASE - 8, Math.max(BASE - 36, Math.max(atX(pctX - 32), atX(pctX + 32)) + 30))
  // The flag hangs away from the book's line, so the two labels never meet.
  const flagLeft = xb != null && xb >= xr
  const fw = 36
  const fx = flagLeft ? xr - fw + 1 : xr - 1
  const c0 = Math.min(xr, xo) + 2
  const c1 = Math.max(xr, xo) - 2
  const step = hi - lo > 24 ? 10 : hi - lo > 12 ? 4 : hi - lo > 5 ? 2 : 1
  const ticks: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v)
  const label =
    `Our number ${f1(a.ours)} ${unit}; the rung ${a.rung}+ sits ${f1(Math.abs(a.cushion))} ${a.cushion >= 0 ? 'under' : 'over'} it; ` +
    `${p}% of nights like this reached it` +
    (a.book != null ? `; the book's line is ${f1(a.book)}` : '')
  return (
    <figure className="ic-kw-ruler">
      <svg viewBox={`0 0 ${W} 132`} role="img" aria-label={label}>
        <defs>
          <linearGradient id={grad} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--text)" stopOpacity="0.26" />
            <stop offset="1" stopColor="var(--text)" stopOpacity="0.06" />
          </linearGradient>
        </defs>
        <path className="lo" d={areaLo} />
        <path className="hi" d={areaHi} fill={`url(#${grad})`} />
        <path className="crv" d={line(pts)} pathLength={1} />
        <path className="crv past" d={line(over)} />
        <line className="axis" x1="0" x2={W} y1={BASE} y2={BASE} />
        {ticks.map((v) => (
          <line key={v} className="axis" x1={x(v)} x2={x(v)} y1={BASE} y2={BASE + 4} />
        ))}
        {xb != null && (
          <g className="book">
            <line x1={xb} x2={xb} y1="20" y2={BASE} />
            <path d={`M${xb} ${BASE + 3}l-5 8h10z`} />
            <text x={flagLeft ? xb + 5 : xb - 5} y="15" textAnchor={flagLeft ? 'start' : 'end'}>
              Book <tspan className="n">{f1(a.book!)}</tspan>
            </text>
          </g>
        )}
        <text className="pct" x={pctX} y={pctY} textAnchor="middle">
          {p}
          <tspan>%</tspan>
        </text>
        {c1 - c0 > 14 && (
          <g className="cush">
            <path d={`M${c0} ${BASE - 10}H${c1}M${c0} ${BASE - 14}V${BASE - 6}M${c1} ${BASE - 14}V${BASE - 6}`} />
            <text x={(xr + xo) / 2} y={BASE - 15} textAnchor="middle">
              {f1(Math.abs(a.cushion))}
            </text>
          </g>
        )}
        <line className="rung" x1={xr} x2={xr} y1="2" y2={BASE} />
        <rect className="flag" x={fx} y="0" width={fw} height="22" rx="6" />
        <text className="flag-t" x={fx + fw / 2} y="15.5" textAnchor="middle">
          {a.rung}+
        </text>
        {beam && <line className="beam" x1={x(beam[0])} x2={x(beam[1])} y1={BASE} y2={BASE} />}
        {ghosts.map((v) => (
          <circle key={v} className="ghost" cx={x(v)} cy={BASE} r="4.5" />
        ))}
        <circle className="ours" cx={xo} cy={BASE} r="6.5" />
        {got == null ? (
          <text className="ours-t" x={xo} y={BASE + 24} textAnchor="middle">
            {tag} {f1(a.ours)}
          </text>
        ) : (
          (() => {
            // The result: a coloured tick through the axis. When it lands by our dot, the two labels
            // step apart around the point between them.
            const xg = Math.min(W - 4, Math.max(4, x(got)))
            const near = Math.abs(xg - xo) < 78
            const mid = (xg + xo) / 2
            const right = xg >= xo
            return (
              <>
                <text
                  className="ours-t"
                  x={near ? mid + (right ? -6 : 6) : xo}
                  y={BASE + 24}
                  textAnchor={near ? (right ? 'end' : 'start') : 'middle'}
                >
                  {tag} {f1(a.ours)}
                </text>
                <g className={`got ${got >= a.rung ? 'hit' : 'miss'}`}>
                  <line className="u" x1={xg} x2={xg} y1={BASE - 12} y2={BASE + 12} />
                  <line x1={xg} x2={xg} y1={BASE - 12} y2={BASE + 12} />
                  <text
                    x={near ? mid + (right ? 6 : -6) : xg}
                    y={BASE + 24}
                    textAnchor={near ? (right ? 'start' : 'end') : 'middle'}
                  >
                    Got {Math.round(got)}
                  </text>
                </g>
              </>
            )
          })()
        )}
      </svg>
    </figure>
  )
}

function LastGames({ a, unit }: { a: BetAnswer; unit: string }) {
  // On a phone the chart runs the card's full width: a wider box keeps the bars and their numbers at
  // the desktop size instead of scaling them up.
  const phone = useMediaQuery('(max-width: 640px)')
  const n = a.recent.length
  const BW = phone ? 340 : 232
  // Under each bar, a capsule filled by his minutes out of 48: a low night on few minutes reads as
  // a role, not form, without a word.
  const withMins = a.minutes.some((m) => m != null)
  const H = (phone ? 88 : 96) + (withMins ? 12 : 0)
  const bh = H - 16 - (withMins ? 12 : 0)
  const top = Math.max(...a.recent, a.rung) * 1.12 || 1
  const y = (v: number) => bh - (v / top) * bh
  const slot = BW / 10
  const off = 10 - n // fewer than 10: the empty slots are the oldest, on the left
  const games = a.recent.map((v, i) => (a.minutes[i] != null ? `${v} in ${Math.round(a.minutes[i]!)} min` : `${v}`))
  const label = `Reached ${a.rung} or more in ${a.hits} of his last ${n} games: ${games.reverse().join(', ')} ${unit}, newest first.`
  return (
    <div className="ic-kw-l10">
      <div className="hd">
        <span>Last {n}</span>
        <b className="num">
          {a.hits}
          <small>/{n}</small>
        </b>
      </div>
      <svg viewBox={`0 0 ${BW} ${H}`} role="img" aria-label={label}>
        {Array.from({ length: off }, (_, i) => (
          <rect
            key={`e${i}`}
            className="stub"
            x={i * slot + slot * 0.2}
            y={bh - 3}
            width={slot * 0.6}
            height="3"
            rx="1.5"
          />
        ))}
        {a.recent.map((v, j) => {
          const i = j + off
          const ok = v >= a.rung
          return (
            <g key={j} style={{ '--i': j } as CSSProperties}>
              <rect
                className={ok ? 'bar' : 'bar miss'}
                x={i * slot + slot * 0.2}
                y={y(v)}
                width={slot * 0.6}
                height={Math.max(1, bh - y(v))}
                rx="2"
              />
              {a.minutes[j] != null && (
                <g className="mins">
                  <title>{`${Math.round(a.minutes[j]!)} min`}</title>
                  <rect className="cap" x={i * slot + slot * 0.2} y={bh + 4} width={slot * 0.6} height="6" rx="3" />
                  <rect
                    className="fill"
                    x={i * slot + slot * 0.2}
                    y={bh + 4}
                    width={slot * 0.6 * Math.min(1, Math.max(0, a.minutes[j]! / 48))}
                    height="6"
                    rx="3"
                  />
                </g>
              )}
              <text x={i * slot + slot / 2} y={H - 2} textAnchor="middle">
                {Math.round(v)}
              </text>
            </g>
          )
        })}
        <line className="rung" x1="0" x2={BW} y1={y(a.rung - 0.5)} y2={y(a.rung - 0.5)} />
      </svg>
    </div>
  )
}
