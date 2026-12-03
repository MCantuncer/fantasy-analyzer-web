import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode, RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import { ApiError, fetchEstimatesPregame, fetchLostLog } from '../api/client'
import type { PregameBox } from '../api/client'
import {
  SINKS,
  bandFor,
  bandsOf,
  holdDays,
  hundredOf,
  marginPieces,
  totalPieces,
  type Band,
  type BetView,
  type Piece,
} from '../lib/betDetails'
import type { CompareGame } from '../lib/iddaaCompare'
import { odds } from '../lib/iddaaCompare'
import { teamLight } from '../lib/nbaTeams'
import { useEscapeLayer } from '../lib/escapeStack'
import { useSwipeToClose } from '../lib/swipeToClose'
import { PlayerLink } from './PlayerCard'
import { PlayerHead } from './PlayerHead'
import './BetDetails.css'

// A game bet's details, "A Hundred Like This" (Can 2026-12-03, picked from the design team's round in
// /mnt/project-files/bet-details/final/): the price from our chance and the odds, who is out, our call
// piece by piece pulling to our number, then 100 games like this one split by the book's line (the
// count is the ring), what swings and what sinks such bets, and how our game bets did lately.
// Explained by drawing; the words are names and numbers.

const SPACE = 340 // the width drawn before a box is measured (tests, the first frame)

/** The box's width, kept as it resizes. */
function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const set = () => setW(Math.floor(el.clientWidth))
    set()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w || SPACE]
}

let ruler: CanvasRenderingContext2D | null | undefined
/** A label's drawn width, for placing it beside a mark (an estimate where there is no canvas). */
function textWidth(text: string, size = 12, weight = 400, num = false): number {
  if (ruler === undefined) {
    try {
      ruler = document.createElement('canvas').getContext('2d')
    } catch {
      ruler = null
    }
  }
  if (!ruler) return text.length * size * 0.56
  const root = getComputedStyle(document.documentElement)
  const font = (num ? root.getPropertyValue('--font-num') : root.getPropertyValue('--font-ui')) || 'system-ui'
  ruler.font = `${weight} ${size}px ${font}`
  return ruler.measureText(text).width
}

/** The club's colour for drawing (dots, arrows); plain ink for no club. */
const ink = (team: string | null) => (team ? (teamLight(team) ?? 'var(--text)') : 'var(--text)')

// ---- hand-drawn marks (the house pen: small accents only) ----

function seeded(seed: number) {
  let s = seed * 9301 + 49297
  return () => {
    s = (s * 9301 + 49297) % 233280
    return s / 233280 - 0.5
  }
}

/** A pen bracket under a span, pointing down at its middle. */
function penBracket(x1: number, x2: number, y: number, seed: number): string {
  if (x2 < x1) [x1, x2] = [x2, x1]
  const j = seeded(seed)
  const m = (x1 + x2) / 2
  return `M${x1} ${y - 5}C${x1 + 0.5} ${y + 1} ${x1 + 2} ${y + 1 + j()} ${Math.min(m - 3, x1 + 5)} ${y + 1}L${m - 2.5} ${
    y + 1 + j() * 0.5
  }C${m - 1} ${y + 1} ${m - 0.5} ${y + 3} ${m} ${y + 5}C${m + 0.5} ${y + 3} ${m + 1} ${y + 1} ${m + 2.5} ${y + 1}L${Math.max(
    m + 3,
    x2 - 5,
  )} ${y + 1 + j()}C${x2 - 2} ${y + 1} ${x2 - 0.5} ${y + 1} ${x2} ${y - 5}`
}

/** A pen ring around a point. */
function penRing(cx: number, cy: number, rx: number, ry: number, seed: number): string {
  const j = seeded(seed)
  const k = () => j() * 1.4
  return `M${cx + rx * 0.55} ${cy - ry * 0.95 + k()}C${cx - rx * 0.4} ${cy - ry * 1.15} ${cx - rx * 1.1 + k()} ${cy - ry * 0.4} ${
    cx - rx * 1.02
  } ${cy + ry * 0.15}C${cx - rx * 0.9} ${cy + ry * 1.05} ${cx + rx * 0.3} ${cy + ry * 1.12 + k()} ${cx + rx * 0.95} ${cy + ry * 0.35}C${
    cx + rx * 1.18
  } ${cy - ry * 0.3} ${cx + rx * 0.8} ${cy - ry * 0.85} ${cx + rx * 0.2 + k()} ${cy - ry * 1.02}`
}

// ---- icons, one per reason ----

const ICONS: Record<string, ReactNode> = {
  matchup: <path d="M4 7h13M13 3.5 17 7l-4 3.5M16 13H3M7 9.5 3 13l4 3.5" />,
  home_court: (
    <>
      <path d="M3.5 9 10 3.5 16.5 9v7.5h-13z" />
      <path d="M8 16.5v-4.5h4v4.5" />
    </>
  ),
  three: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M8 6.8h3.6l-2 2.6c1.6 0 2.6.8 2.6 2 0 1.3-1.1 2-2.4 2-.8 0-1.5-.3-1.9-.8" />
    </>
  ),
  back_to_back: (
    <>
      <rect x="3.5" y="4.5" width="13" height="12" rx="2" />
      <path d="M3.5 8.5h13M7 2.8v3.2M13 2.8v3.2" />
      <path d="M8.6 11.2c.4-.6 1-.9 1.6-.9.9 0 1.5.6 1.5 1.3 0 1.2-2.9 2.1-3.2 3h3.4" />
    </>
  ),
  pace: (
    <>
      <circle cx="10" cy="11" r="6" />
      <path d="M10 11V8M8 2.8h4M15 5.5l1.2-1.2" />
    </>
  ),
  ft: (
    <>
      <circle cx="10" cy="10" r="6.5" />
      <circle cx="10" cy="10" r="2.6" />
      <path d="M10 1.8v3M10 15.2v3M1.8 10h3M15.2 10h3" />
    </>
  ),
  else: (
    <>
      <circle cx="4.5" cy="10" r="1.2" fill="currentColor" />
      <circle cx="10" cy="10" r="1.2" fill="currentColor" />
      <circle cx="15.5" cy="10" r="1.2" fill="currentColor" />
    </>
  ),
  gap: <path d="M4 4v12M16 4v12M4 10h12" />,
  league: <path d="M4 16V9M10 16V4M16 16v-5" />,
  since: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 6v4l2.6 1.6" />
    </>
  ),
  bell: (
    <>
      <path d="M2.5 16c3 0 4-10.5 7.5-10.5S14.5 16 17.5 16" />
      <path d="M2.5 16h15" />
    </>
  ),
  clock: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 6v4l2.6 1.6" />
    </>
  ),
  x: <path d="M5 5l10 10M15 5 5 15" />,
}
ICONS.three_point_luck = ICONS.three

export function BdIcon({ kind, size = 18 }: { kind: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[kind]}
    </svg>
  )
}

// ---- the ring (the card's own, struck when held) ----

function Ring({ value, held }: { value: number; held: boolean }) {
  const R = 22
  const C = 2 * Math.PI * R
  return (
    <span className={`bd-ring${held ? ' struck' : ''}`}>
      <svg viewBox="0 0 52 52" aria-hidden="true">
        <circle className="t" cx="26" cy="26" r={R} fill="none" strokeWidth="4" />
        <circle
          className="a"
          cx="26"
          cy="26"
          r={R}
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${(value * C).toFixed(1)} ${C.toFixed(1)}`}
          transform="rotate(-90 26 26)"
        />
        {held && <path className="bd-pen" d="M9 41C19 32 30 22 44 10" />}
      </svg>
      <b className="num">
        {Math.round(value * 100)}
        <small>%</small>
      </b>
    </span>
  )
}

// ---- the price: Ours against Needs on one strip, and how our calls at this level did lately ----

function PriceStrip({ v, band }: { v: BetView; band: Band | null }) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const chance = Math.round(v.chance * 100)
  const pad = 7
  const x = (p: number) => pad + (p / 100) * (W - 2 * pad)
  const xo = x(chance)
  const xn = x(v.need)
  const short = chance < v.need
  const ty = 30
  const lately = band && band.bets >= 10 ? band : null
  const H = lately ? 74 : 50
  const oursW = textWidth(`Ours ${chance}%`, 12, 600) + 4
  const needW = textWidth(`Needs ${v.need}%`, 12, 600) + 4
  // Ours ends at its dot and Needs starts at its tick, or the other way round when ours clears it;
  // kept inside the strip
  let oursX = short ? Math.max(oursW, xo + 3) : Math.min(W - oursW, xo - 3)
  let needX = short ? Math.min(W - needW, xn - 2) : Math.max(needW, xn + 2)
  // two labels a point or two apart would run into each other: part them around their middle
  const gapMin = 10
  if (Math.abs(needX - oursX) < gapMin) {
    const mid = Math.min(W - (short ? needW : oursW) - gapMin / 2, Math.max((short ? oursW : needW) + gapMin / 2, (oursX + needX) / 2))
    oursX = short ? mid - gapMin / 2 : mid + gapMin / 2
    needX = short ? mid + gapMin / 2 : mid - gapMin / 2
  }
  const label = `Ours ${chance}%, the price needs ${v.need}%.${
    lately ? ` Our ${lately.label} game bets lately: said ${lately.said}, happened ${lately.happened}, ${lately.bets} bets.` : ''
  }`
  return (
    <div ref={ref} className="bd-chart" data-e2e-ok="overlap">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        <rect x={pad} y={ty - 2} width={W - 2 * pad} height={4} rx={2} fill="var(--track)" />
        <line x1={x(50)} x2={x(50)} y1={ty - 5} y2={ty + 5} stroke="var(--gs-track)" strokeWidth={1} />
        <rect
          className="mv-a"
          x={pad}
          y={ty - 2}
          width={Math.max(0, xo - pad)}
          height={4}
          rx={2}
          fill={v.held ? 'var(--ghost)' : 'var(--text)'}
        />
        <line x1={xn} x2={xn} y1={ty - 11} y2={ty + 11} stroke="var(--text-2)" strokeWidth={2.5} strokeLinecap="round" />
        <circle cx={xo} cy={ty} r={7} fill={v.held ? 'var(--ghost)' : 'var(--text)'} stroke="var(--bd-bg)" strokeWidth={3} />
        <text x={oursX} y={12} textAnchor={short ? 'end' : 'start'}>
          <tspan>Ours </tspan>
          <tspan className="num v">{chance}%</tspan>
        </text>
        <text x={needX} y={12} textAnchor={short ? 'start' : 'end'}>
          <tspan>Needs </tspan>
          <tspan className="num v2">{v.need}%</tspan>
        </text>
        {short && Math.abs(xn - xo) > 12 && <path className="bd-pen" d={penBracket(xo + 2, xn - 2, ty + 15, 5)} />}
        {lately && <Lately x={x} y={62} W={W} band={lately} />}
      </svg>
    </div>
  )
}

function Lately({ x, y, W, band }: { x: (p: number) => number; y: number; W: number; band: Band }) {
  const xs = x(band.said)
  const xh = x(band.happened)
  const lw = textWidth(`Lately ${band.said} → ${band.happened}`, 12) + 6
  const right = Math.max(xs, xh) + 10
  const left = Math.min(xs, xh) - 10
  const fits = right + lw < W
  return (
    <>
      <line x1={xs} x2={xh} y1={y} y2={y} stroke="var(--ghost)" strokeWidth={3} strokeLinecap="round" />
      <circle cx={xs} cy={y} r={4.5} fill="var(--bd-bg)" stroke="var(--ghost)" strokeWidth={2} />
      <circle cx={xh} cy={y} r={4.5} fill="var(--ghost)" />
      <text x={fits ? right : Math.max(lw, left)} y={y + 4} textAnchor={fits ? 'start' : 'end'}>
        <tspan>Lately </tspan>
        <tspan className="num v2">{band.said}</tspan>
        <tspan> → </tspan>
        <tspan className="num v">{band.happened}</tspan>
      </text>
    </>
  )
}

// ---- the tug: our call piece by piece, the book's post, then 100 games like this ----

interface TugProps {
  v: BetView
  pieces: Piece[] | null
  trips: number | null
}

function Tug({ v, pieces, trips }: TugProps) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const total = v.stat === 'TOT'
  const L = W < 360 ? 108 : 132 // the names' column
  const x0 = pieces ? L + 6 : 8
  const x1 = W - 6
  // the close-up: every piece, the post and ours, with room around them
  const points = [v.post, v.ours, ...(pieces ?? []).flatMap((p) => [p.from, p.to])]
  const lo = Math.min(...points)
  const hi = Math.max(...points)
  const pad = Math.max(1.5, (hi - lo) * 0.18)
  const z0 = lo - pad
  const z1 = hi + pad
  const zx = (p: number) => x0 + ((p - z0) / (z1 - z0)) * (x1 - x0)
  // the whole range of finishes
  const bin = total ? 3 : 2
  const hundred = hundredOf(v.post, v.sd, v.chance, v.right, bin)
  const b0 = hundred.from
  const b1 = hundred.from + hundred.cols * bin
  const bx = (p: number) => 2 + ((Math.max(b0, Math.min(b1, p)) - b0) / (b1 - b0)) * (W - 4)
  const RH = 28
  const axY = 22
  const r0 = 30
  const rows = pieces ?? []
  const rowsEnd = r0 + rows.length * RH
  const ky = rowsEnd + 18
  const xo = zx(v.ours)
  const xp = zx(v.post)
  const ft = ky + 38
  const fb = ft + 34
  const p = (W - 4) / hundred.cols
  const rr = Math.min(4.6, p * 0.4)
  const top = fb + 12
  const base = top + hundred.tallest * p + 2
  const H = Math.ceil(base + 24)
  const sideTeam = (right: boolean) => v.sides[right ? 1 : 0]
  const wins = hundred.wins
  const label = `Our call ${v.oursLabel[1]}${
    rows.length ? `: ${rows.map((r) => `${r.name} ${r.push}`).join(', ')}` : ''
  }. Book ${v.postLabel[1]}, ${fmt(v.gap)} away. Of 100 games like this, ${wins} win this bet.`

  const postLab = `${v.postLabel[0]}${v.postLabel[1]}`
  const pw = textWidth(postLab, 12, 600) / 2
  const px = Math.max(x0 + pw, Math.min(x1 - pw, xp))
  const oursLab = `${v.oursLabel[0]}${v.oursLabel[1]}`
  const ow = textWidth(oursLab, 12, 600) + 4
  const left = v.post < v.ours // the post is left of the knot
  const oursAt =
    left
      ? xo + 14 + ow <= W
        ? { x: xo + 14, a: 'start' as const }
        : { x: xp - 10, a: 'end' as const }
      : xo - 14 - ow >= 2
        ? { x: xo - 14, a: 'end' as const }
        : { x: xp + 10, a: 'start' as const }
  const evenShown = !total && v.post !== 0 && 0 > z0 && 0 < z1 && Math.abs(zx(0) - px) > pw + textWidth('even', 12) / 2 + 8

  return (
    <div ref={ref} className="bd-chart bd-tug">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {/* the close-up axis, the book's line over it */}
        <line x1={x0} x2={x1} y1={axY} y2={axY} stroke="var(--gs-track)" strokeWidth={1.5} />
        <text x={px} y={12} textAnchor="middle">
          {v.postLabel[0] && <tspan>{v.postLabel[0]}</tspan>}
          <tspan className="num v">{v.postLabel[1]}</tspan>
        </text>
        {evenShown && (
          <text x={zx(0)} y={12} textAnchor="middle">
            even
          </text>
        )}
        {total && trips != null && pieces && (
          <>
            <g transform="translate(0 2)" className="bd-ic">
              <BdIcon kind="pace" size={17} />
            </g>
            <text x={24} y={15} className="rl">
              <tspan className="num v">{trips}</tspan>
              <tspan> trips</tspan>
            </text>
          </>
        )}
        {/* the book's post, under the rows so a push label is never struck through */}
        <line x1={xp} x2={xp} y1={axY + 4} y2={ky + 22} stroke="var(--text-2)" strokeWidth={2} />
        {rows.map((row, i) => (
          <TugRow key={row.kind + i} row={row} i={i} y={r0 + i * RH + RH / 2} RH={RH} zx={zx} x0={x0} W={W} xp={xp} />
        ))}
        {/* the knot: ours, the gap to the post bracketed in pen */}
        {rows.length > 0 && (
          <line x1={xo} x2={xo} y1={rowsEnd - 8} y2={ky - 9} stroke="var(--ghost)" strokeWidth={1.2} strokeDasharray="1.5 3" />
        )}
        <line x1={xp} x2={xo} y1={ky} y2={ky} stroke="var(--text)" strokeOpacity={0.45} strokeWidth={5} strokeLinecap="round" />
        <circle className="mv-k" cx={xo} cy={ky} r={8} fill="var(--text)" stroke="var(--bd-bg)" strokeWidth={3} />
        <text x={oursAt.x} y={ky + 4.5} textAnchor={oursAt.a}>
          <tspan>{v.oursLabel[0]}</tspan>
          <tspan className="num v">{v.oursLabel[1]}</tspan>
        </text>
        {/* the funnel: the close-up shrinks into the whole range of finishes */}
        <path
          d={`M${x0} ${ft}L${x1} ${ft}L${bx(z1)} ${fb}L${bx(z0)} ${fb}z`}
          fill="var(--text)"
          fillOpacity={0.05}
          stroke="var(--gs-track)"
          strokeWidth={1}
        />
        <line x1={xp} x2={xp} y1={ky + 22} y2={ft} stroke="var(--text-2)" strokeWidth={2} />
        <line x1={xp} x2={bx(v.post)} y1={ft} y2={fb} stroke="var(--text-2)" strokeWidth={2} />
        <line x1={xo} x2={bx(v.ours)} y1={ky + 9} y2={fb} stroke="var(--ghost)" strokeWidth={1.2} strokeDasharray="1.5 3" />
        {/* 100 games like this: filled where the bet wins, hollow where it loses, each in the colour of
            the club that side backs (Can 2026-12-03: "winning team colour on dots") */}
        <g className="bd-dots">
          {hundred.dots.map((d, i) => {
            const cx = 2 + (d.col + 0.5) * p
            const cy = base - (d.row + 0.5) * p
            const c = ink(sideTeam(d.right))
            return d.wins ? (
              <circle key={i} className="mv-d" style={{ '--c': d.col } as CSSProperties} cx={cx} cy={cy} r={rr} fill={c} />
            ) : (
              <circle
                key={i}
                className="mv-d hollow"
                style={{ '--c': d.col, '--dc': c } as CSSProperties}
                cx={cx}
                cy={cy}
                r={Math.max(1, rr - 0.7)}
                fill="none"
                strokeWidth={1.3}
              />
            )
          })}
        </g>
        <line x1={bx(v.post)} x2={bx(v.post)} y1={fb} y2={base + 5} stroke="var(--text-2)" strokeWidth={2} />
        <line x1={2} x2={W - 2} y1={base + 2} y2={base + 2} stroke="var(--gs-track)" strokeWidth={1.5} />
        <Ticks v={v} bx={bx} b0={b0} b1={b1} y={base} W={W} />
        <Counts v={v} wins={wins} y={fb - 4} W={W} sideTeam={sideTeam} />
        {/* the gap to the book, over the funnel so its post never runs through the number */}
        {Math.abs(xo - xp) > 20 && (
          <>
            <path className="bd-pen" d={penBracket(xp + (left ? 1 : -1), xo + (left ? -9 : 9), ky + 14, 3)} />
            <text x={(xp + xo) / 2 + (left ? -4 : 4)} y={ky + 32} textAnchor="middle" className="num v halo">
              {fmt(v.gap)}
            </text>
          </>
        )}
      </svg>
    </div>
  )
}

function TugRow({
  row,
  i,
  y,
  RH,
  zx,
  x0,
  W,
  xp,
}: {
  row: Piece
  i: number
  y: number
  RH: number
  zx: (p: number) => number
  x0: number
  W: number
  xp: number
}) {
  const a = zx(row.from)
  const c = zx(row.to)
  const dir = Math.sign(c - a)
  const still = row.kind === 'league' || Math.abs(c - a) < 2
  const colour = ink(row.team)
  const w = textWidth(row.push, 12, 600, true) + 2
  const crosses = (l: number, r: number) => xp > l - 3 && xp < r + 3
  let lx: number
  let an: 'start' | 'end'
  if (still) {
    lx = c + 9
    an = 'start'
    if (lx + w > W) {
      lx = c - 9
      an = 'end'
    }
  } else {
    const ahead = dir < 0 ? c - 7 - w >= x0 - 2 && !crosses(c - 7 - w, c - 7) : c + 7 + w <= W && !crosses(c + 7, c + 7 + w)
    if (ahead) {
      lx = dir < 0 ? c - 7 : c + 7
      an = dir < 0 ? 'end' : 'start'
    } else if (dir < 0 ? a + 7 + w <= W : a - 7 - w >= x0 - 2) {
      lx = dir < 0 ? a + 7 : a - 7
      an = dir < 0 ? 'start' : 'end'
    } else {
      lx = dir < 0 ? c - 7 : c + 7
      an = dir < 0 ? 'end' : 'start'
    }
  }
  const head = Math.min(8, Math.abs(c - a))
  const bodyEnd = c - dir * head
  return (
    <g>
      <g transform={`translate(0 ${y - 8.5})`} className="bd-ic">
        {row.kind === 'team' ? (
          <rect x={5} y={4.5} width={8} height={8} rx={2} fill={colour} />
        ) : (
          <BdIcon kind={row.kind} size={17} />
        )}
      </g>
      <text x={24} y={y + 4.5} className="rl">
        {row.name}
      </text>
      {i > 0 && <line x1={a} x2={a} y1={y - RH + 5} y2={y - 5} stroke="var(--ghost)" strokeWidth={1.2} strokeDasharray="1.5 3" />}
      {still ? (
        row.kind === 'league' ? (
          <circle cx={c} cy={y} r={5} fill="var(--text)" />
        ) : (
          <circle cx={c} cy={y} r={4.5} fill="none" stroke="var(--text-2)" strokeWidth={1.6} />
        )
      ) : (
        <g
          className="mv-a"
          style={{ '--i': i, transformOrigin: `${dir > 0 ? a : a}px ${y}px` } as CSSProperties}
          fill={colour}
          stroke="none"
        >
          <rect x={Math.min(a, bodyEnd)} y={y - 3} width={Math.abs(bodyEnd - a)} height={6} />
          <path d={`M${bodyEnd} ${y - 6.5}L${c} ${y}L${bodyEnd} ${y + 6.5}z`} />
        </g>
      )}
      <text x={lx} y={y + 4.5} textAnchor={an} className="num v halo">
        {row.push}
      </text>
    </g>
  )
}

function Ticks({
  v,
  bx,
  b0,
  b1,
  y,
  W,
}: {
  v: BetView
  bx: (p: number) => number
  b0: number
  b1: number
  y: number
  W: number
}) {
  // three marks: the margin's "X by 30 / even / Y by 30", or a total's round numbers
  let ticks: [number, string][]
  if (v.stat === 'TOT') {
    const step = 40
    const first = Math.ceil((b0 + 6) / step) * step
    ticks = []
    for (let t = first; t <= b1 - 6; t += step) ticks.push([t, String(t)])
  } else {
    const reach = Math.floor(Math.min(-b0, b1) / 10) * 10
    const [away, home] = v.sides
    ticks = reach >= 10 ? [[-reach, `${away} by ${reach}`], [0, 'even'], [reach, `${home} by ${reach}`]] : [[0, 'even']]
  }
  return (
    <>
      {ticks.map(([t, s]) => {
        const x = bx(t)
        const w = textWidth(s, 12) / 2
        const at = Math.max(w + 1, Math.min(W - w - 1, x))
        return (
          <g key={t}>
            <line x1={x} x2={x} y1={y + 2} y2={y + 6} stroke="var(--gs-track)" strokeWidth={1.2} />
            <text x={at} y={y + 19} textAnchor="middle" className={v.stat === 'TOT' ? 'num' : undefined}>
              {s}
            </text>
          </g>
        )
      })}
    </>
  )
}

function Counts({
  v,
  wins,
  y,
  W,
  sideTeam,
}: {
  v: BetView
  wins: number
  y: number
  W: number
  sideTeam: (right: boolean) => string | null
}) {
  const left = v.right ? 100 - wins : wins
  const right = 100 - left
  const one = (n: number, solid: boolean, label: string, onLeft: boolean, team: string | null) => {
    const nw = textWidth(String(n), 24, 640, true)
    const lw = textWidth(label, 12)
    const tot = 10 + nw + 4 + lw
    const c = ink(team)
    const x = onLeft ? 6 : W - 4 - tot
    return (
      <g transform={`translate(${x} ${y})`}>
        {solid ? (
          <circle cx={0} cy={-7} r={4.6} fill={c} />
        ) : (
          <circle cx={0} cy={-7} r={3.9} fill="none" stroke={c} strokeWidth={1.3} />
        )}
        <text x={10} y={0} className={`big num${solid ? '' : ' h'}`}>
          {n}
        </text>
        <text x={14 + nw} y={0}>
          {label}
        </text>
      </g>
    )
  }
  return (
    <>
      {one(left, !v.right, v.sideNames[0], true, sideTeam(false))}
      {one(right, v.right, v.sideNames[1], false, sideTeam(true))}
    </>
  )
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

// ---- who's out ----

function OutRow({ pg, g }: { pg: PregameBox; g: CompareGame }) {
  const sides = [
    { team: g.away, out: pg.away.out },
    { team: g.home, out: pg.home.out },
  ].filter((s) => s.out.length > 0)
  if (!sides.length) return null
  return (
    <section className="bd-sec bd-out" aria-label="Ruled out">
      {sides.map((s) => (
        <div key={s.team} className="bd-orow">
          <span className="bd-team" style={{ '--tc': ink(s.team) } as CSSProperties}>
            <i aria-hidden="true" />
            {s.team}
          </span>
          {s.out.map((o) => (
            <span key={o.player_id} className="bd-pl">
              <span className="bd-face">
                <PlayerLink player={{ id: o.player_id, name: o.name }} decorative>
                  <PlayerHead player={{ id: o.player_id, name: o.name }} size={26} team={s.team} />
                </PlayerLink>
                <svg className="bd-strike" viewBox="0 0 34 34" aria-hidden="true">
                  <path className="bd-pen" d="M4 27C11 21 17 16 23 11S29 6 31 5" />
                </svg>
              </span>
              <PlayerLink player={{ id: o.player_id, name: o.name }} />
            </span>
          ))}
        </div>
      ))}
    </section>
  )
}

// ---- what swings it, what sinks it ----

function Swings({ v }: { v: BetView }) {
  const rows: [string, string, number][] = [
    ['gap', v.stat === 'WIN' ? 'Ours to even' : 'Ours to line', v.gap],
    ['three', 'One three', 3],
    ['bell', 'Usual miss', v.sd],
  ]
  const max = Math.max(...rows.map((r) => r[2]))
  return (
    <section className="bd-sec">
      <h3 className="bd-h">
        What swings it<small>points</small>
      </h3>
      <ul className="bd-rows">
        {rows.map(([kind, name, value], i) => (
          <li key={kind} className="bd-row">
            <span className="bd-ico">
              <BdIcon kind={kind} />
            </span>
            <span className="nm">{name}</span>
            <span className={`bd-bar${i === 2 ? ' g' : i === 1 ? ' f' : ''}`} aria-hidden="true">
              <i style={{ width: `${((value / max) * 100).toFixed(1)}%` }} />
            </span>
            <span className="v">{fmt(Math.round(value * 10) / 10)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Sinks({ v }: { v: BetView }) {
  return (
    <section className="bd-sec">
      <h3 className="bd-h">
        What sinks it<small>{v.sinks === 'total' ? 'share of a lost total' : 'share of a lost margin bet'}</small>
      </h3>
      <ul className="bd-rows">
        {SINKS[v.sinks].map((s) => (
          <li key={s.kind} className="bd-row">
            <span className="bd-ico">
              <BdIcon kind={s.kind} />
            </span>
            <span className="nm">{s.name}</span>
            <span className="bd-bar" aria-hidden="true">
              <i className="hi" style={{ width: `${s.hi}%` }} />
              <i className="lo" style={{ width: `${s.lo}%` }} />
            </span>
            <span className="v">
              {s.lo}–{s.hi}%
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

// ---- how our game bets did lately ----

function Record({ bands, on, from, to }: { bands: Band[]; on: Band | null; from: string | null; to: string | null }) {
  const total = bands.reduce((a, b) => a + b.bets, 0)
  return (
    <section className="bd-sec">
      <h3 className="bd-h">
        Our game bets
        <small>
          {from && to ? `${from} – ${to} · ` : ''}
          <span className="num">{total}</span> settled
        </small>
      </h3>
      <div className="bd-rec">
        <span className="hd">
          <span className="sr-only">Our chance</span>
        </span>
        <span className="hd r wide">Said → happened</span>
        <span className="hd r">Bets</span>
        {bands.map((b, i) => {
          const lit = b === on ? ' on' : ''
          const lo = Math.min(b.said, b.happened)
          const hi = Math.max(b.said, b.happened)
          return (
            <div key={b.label} className="bd-rrow">
              <span className={`b${lit}`}>
                {b.label}
              </span>
              <span className={`db${lit}`} aria-hidden="true">
                <i className="ax" />
                <i className="ln" style={{ left: `${lo}%`, width: `${hi - lo}%` }} />
                <i className="bd-sdot" style={{ left: `${b.said}%` }} />
                <i className="hp" style={{ left: `${b.happened}%` }} />
                {lit && (
                  <svg className="pr" style={{ left: `${b.happened}%` }} viewBox="0 0 34 34">
                    <path className="bd-pen" d={penRing(17, 17, 13.5, 10.5, 11 + i)} />
                  </svg>
                )}
              </span>
              <span className={`bd-said${lit}`}>
                <span className="num">{b.said}</span> → <b className="num">{b.happened}</b>
              </span>
              <span className={`c${lit}`}>
                <span className="sr-only">, bets </span>
                {b.bets}
              </span>
            </div>
          )
        })}
      </div>
    </section>
  )
}

// ---- the overs hold ----

function Hold({ now }: { now: Date }) {
  const days = holdDays(now)
  return (
    <div className="bd-hold">
      <span className="w">
        <BdIcon kind="clock" size={15} />
        Overs on hold
      </span>
      <div className="bd-cal" style={{ '--n': days.length } as CSSProperties}>
        {days.map((d, i) => (
          <span key={i} className={d.today ? 'today' : d.past ? 'past' : ''}>
            {d.month && <small>{d.month}</small>}
            {d.today && (
              <svg viewBox="0 0 40 38" aria-hidden="true">
                <path className="bd-pen" d={penRing(20, 19, 13, 12, 7)} />
              </svg>
            )}
            <b className="num">{d.day}</b>
          </span>
        ))}
      </div>
    </div>
  )
}

// ---- the details ----

const shortDate = (iso: string | null | undefined) =>
  iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : null

/** First open per session plays the drawing in (≤ 600ms); later opens and reduced motion show the end. */
function usePlay(key: string): boolean {
  const [play] = useState(() => {
    if (typeof window === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false
    try {
      const seen = sessionStorage.getItem(`bd-seen-${key}`) === '1'
      sessionStorage.setItem(`bd-seen-${key}`, '1')
      return !seen
    } catch {
      return false
    }
  })
  return play
}

/** The pieces and the record a bet's details read; both may still be on their way (or missing): the
 *  details draw what they have. */
function useWhy(g: CompareGame) {
  const pregame = useQuery({
    queryKey: ['estimates-pregame', g.game_id],
    queryFn: () => fetchEstimatesPregame(g.game_id, null),
    // 409: the night's box is still being built on the server
    retry: (n, e) => (e instanceof ApiError && e.status === 409 ? n < 6 : n < 1),
    retryDelay: 4_000,
    staleTime: 5 * 60_000,
  })
  const lost = useQuery({
    queryKey: ['lost-log', 30],
    queryFn: () => fetchLostLog(30),
    retry: 1,
    staleTime: 10 * 60_000,
  })
  // read only what has the shape the drawing needs; anything else draws the parts that need no box
  const pg = pregame.data
  const lg = lost.data
  return {
    pregame: pg && Array.isArray(pg.terms) && pg.away?.parts && pg.home?.parts ? pg : null,
    lost: lg && Array.isArray(lg.nights) ? lg : null,
  }
}

export interface BetDetailsProps {
  v: BetView
  g: CompareGame
  /** Phones: the sheet's title line with its close button. In place (desktop) the lane is the title. */
  onClose?: () => void
  titleId?: string
  now?: Date
}

export function BetDetails({ v, g, onClose, titleId, now = new Date() }: BetDetailsProps) {
  const { pregame, lost } = useWhy(g)
  const play = usePlay(`${g.game_id}-${v.stat}`)
  const bets = (lost?.nights ?? []).flatMap((n) => n.game_bets ?? [])
  const bands = bandsOf(bets)
  const band = bandFor(bands, v.chance)
  const nights = lost?.nights ?? []
  const from = shortDate(nights.at(-1)?.date)
  const to = shortDate(nights[0]?.date)
  const why = pregame
    ? v.stat === 'TOT'
      ? totalPieces(pregame, v.ours)
      : { pieces: marginPieces(pregame, v.ours, g.away, g.home), trips: null }
    : null
  const chance = Math.round(v.chance * 100)
  const summary = v.held
    ? `${v.bet} at ${odds(v.odd)}: no bet, overs are on hold. Our chance would be ${chance}%, the price needs ${v.need}%.`
    : `${v.bet} at ${odds(v.odd)}: our chance ${chance}%, the price needs ${v.need}%. 100 bets like this bring back ${v.back}.`
  const title = (
    <div className="bd-title">
      <span>
        <span className="ml">{`${v.market} · ${g.away} @ ${g.home}`}</span>
        <span className="bt num" id={titleId}>
          {v.bet}
        </span>
      </span>
      <span className="bd-od">
        <b className="num">{odds(v.odd)}</b>
        <span>odds</span>
      </span>
      <Ring value={v.chance} held={v.held} />
      {onClose ? (
        <button type="button" className="bd-x" aria-label="Close" onClick={onClose}>
          <BdIcon kind="x" size={18} />
        </button>
      ) : (
        <span />
      )}
    </div>
  )
  const price = (
    <section className="bd-sec bd-price" aria-label="Price">
      <PriceStrip v={v} band={band} />
      <p className="bd-fact">
        <span className="num">100</span> like this at <b className="num">{odds(v.odd)}</b>
        <span className="ar" aria-hidden="true">
          →
        </span>
        <b className="num">{v.back}</b> back
      </p>
    </section>
  )
  const tug = (
    <section className="bd-sec" aria-label="Our call piece by piece, and 100 games like this">
      <Tug v={v} pieces={why?.pieces ?? null} trips={why?.trips ?? null} />
    </section>
  )
  const left = (
    <>
      {price}
      {pregame && <OutRow pg={pregame} g={g} />}
      {tug}
    </>
  )
  const right = (
    <>
      <Swings v={v} />
      <Sinks v={v} />
      {bands.length > 0 && <Record bands={bands} on={band} from={from} to={to} />}
    </>
  )
  return (
    <div className={`bd${v.held ? ' held' : ''}${play ? ' play' : ''}${onClose ? ' sheet' : ' place'}`}>
      <p className="sr-only">{summary}</p>
      {onClose && title}
      {v.held && <Hold now={now} />}
      {onClose ? (
        <div className="bd-body">
          {left}
          {right}
        </div>
      ) : (
        <div className="bd-cols">
          <div className="bd-col">{left}</div>
          <div className="bd-col">{right}</div>
        </div>
      )}
    </div>
  )
}

/** Phones: the details as a bottom sheet over the card. Esc, the scrim, ✕ or a swipe down closes it and
 *  hands focus back to the lane; widening the window to the in-place layout closes it too. */
export function BetSheet({ v, g, onClose }: { v: BetView; g: CompareGame; onClose: () => void }) {
  const sheet = useRef<HTMLDivElement>(null)
  const scrim = useRef<HTMLDivElement>(null)
  useEscapeLayer(true, onClose)
  useSwipeToClose(sheet, onClose, { media: '(max-width: 719px)', backdrop: scrim })
  useEffect(() => {
    sheet.current?.focus({ preventScroll: true })
    const body = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = body
    }
  }, [])
  const shut = useRef(onClose)
  useEffect(() => {
    shut.current = onClose
  })
  useEffect(() => {
    const mq = window.matchMedia?.('(min-width: 720px)')
    if (!mq) return
    const on = () => mq.matches && shut.current()
    mq.addEventListener?.('change', on)
    return () => mq.removeEventListener?.('change', on)
  }, [])
  const id = `bd-h-${g.game_id}-${v.stat}`
  return createPortal(
    <>
      <div ref={scrim} className="bd-scrim" onClick={onClose} aria-hidden="true" />
      <div ref={sheet} className="bd-sheet" role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}>
        <i className="grab" aria-hidden="true" />
        <div className="scroll">
          <BetDetails v={v} g={g} onClose={onClose} titleId={id} />
        </div>
      </div>
    </>,
    document.body,
  )
}
