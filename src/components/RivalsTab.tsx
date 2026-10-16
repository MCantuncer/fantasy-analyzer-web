import { useId, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import type { Coupon, Leg } from '../lib/coupons'
import { POOL, fmtOdds } from '../lib/coupons'
import { rivalsOf } from '../lib/couponRivals'
import type { Rival, RivalWhy } from '../lib/couponRivals'
import { MIN_ODD, STAT_UNIT } from '../lib/iddaaCompare'
import type { Line } from '../lib/iddaaCompare'
import { spreadOf } from '../lib/kuponWhy'
import { useMediaQuery } from '../lib/useMediaQuery'
import { PlayerHead } from './PlayerHead'
import './KuponRivals.css'

const f1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1)
const pct1 = (v: number) => `${(v * 100).toFixed(1)}%`
const sgn = (v: number) => {
  const r = Math.round(v * 10) / 10
  return r === 0 ? '0.0' : `${r > 0 ? '+' : '−'}${Math.abs(r).toFixed(1)}`
}
const EPS = 1e-9
const SHOWN = 10

/** Why a rival isn't in the slot, as a chip (Title Case: chips are names). */
const WHY: Record<RivalWhy, string> = {
  worse: 'Worse Swap',
  tie: 'Lost The Tie',
  range: 'Breaks The Range',
  full: 'Game Full',
  linked: 'Same Player',
  better: 'Not Searched',
}

/** A Kupon bet's Rivals tab (Back of the Slip, Can 2026-11-28: "why the engine picked this and not any
 *  other bet tonight, not just 51% vs 54%"). On top, the Kupon itself: its picks with this slot ringed
 *  in gold, its total odds and chance, and the odds range it must land in. Then every bet that could take
 *  the slot in the engine's order, each with the pieces that decide it (cushion over the rung against
 *  how much a night swings, last 10, minutes) and what the Kupon would be with it. Tap one to drop it
 *  into the slot above. Last, where tonight's other bets went before the search. */
export function RivalsTab({ lines, coupon, slot }: { lines: Line[]; coupon: Coupon; slot: Leg }) {
  const r = useMemo(() => rivalsOf(lines, coupon, slot), [lines, coupon, slot])
  const [sel, setSel] = useState<Rival | null>(null)
  const [more, setMore] = useState(0)
  const ids = useId()
  const open = r.rivals.filter((x) => x.why === 'worse' || x.why === 'tie' || x.why === 'better')
  // ranks: the engine's order among those that can take the slot, ours included; an exact tie shares one
  const ranked = [
    { leg: slot, chance: r.chance, total: r.total, miss: r.miss, me: true },
    ...open.map((x) => ({ ...x, me: false })),
  ].sort((a, b) => b.chance - a.chance || a.miss - b.miss)
  const rankOf = new Map<string, string>()
  ranked.forEach((x, i) => {
    const first = ranked.findIndex((y) => Math.abs(y.chance - x.chance) <= EPS)
    const tied = ranked.some((y, j) => j !== i && Math.abs(y.chance - x.chance) <= EPS)
    rankOf.set(x.leg.id, `${tied ? '=' : ''}${first + 1}`)
  })
  const shown = r.rivals.slice(0, SHOWN + more)
  const left = r.rivals.length - shown.length
  const pick = (x: Rival) => setSel((s) => (s?.leg.id === x.leg.id ? null : x))
  return (
    <div className="ic-kw-rvt">
      <SwapStrip id={`${ids}-swap`} coupon={coupon} slot={slot} base={r} sel={sel} />
      <p className="sr-only" aria-live="polite">
        {sel
          ? `With ${sel.leg.line.name} ${sel.leg.bet}: total odds ${fmtOdds(sel.total)}, Kupon chance ${pct1(sel.chance)}${
              sel.why === 'tie' ? `, the same; ${fmtOdds(r.total)} is nearer ${fmtOdds(coupon.spec.target)}` : ''
            }.`
          : ''}
      </p>
      <div className="ic-kw-rh" aria-hidden="true">
        <span />
        <span>Bet</span>
        <span>Cushion</span>
        <span>Last 10</span>
        <span>Minutes</span>
        <span>If swapped</span>
      </div>
      <ol className="ic-kw-rvs" aria-label="Bets that could take this slot, the engine's order">
        <li>
          <Row leg={slot} rank={rankOf.get(slot.id) ?? '1'} me total={r.total} chance={r.chance} />
        </li>
        {shown.map((x) => (
          <li key={x.leg.id}>
            <Row
              leg={x.leg}
              rank={rankOf.get(x.leg.id) ?? '–'}
              why={x.why}
              total={x.total}
              chance={x.chance}
              tie={x.why === 'tie'}
              selected={sel?.leg.id === x.leg.id}
              onPick={() => pick(x)}
              controls={`${ids}-swap`}
            />
          </li>
        ))}
      </ol>
      {left > 0 && (
        <button type="button" className="ic-kw-more" onClick={() => setMore((m) => m + 20)}>
          {left > 20 ? (
            <>
              20 more <span className="num">· {left} left</span>
            </>
          ) : (
            `${left} more`
          )}
        </button>
      )}
      <Field field={r.field} games={new Set(lines.map((l) => l.game.game_id)).size} coupon={coupon} slot={slot} />
    </div>
  )
}

/** The Kupon as it stands (or with the picked rival in the slot): its picks, total odds, chance, and the
 *  odds range with its target. On an exact tie the two totals' distances to the target are drawn. */
function SwapStrip({
  id,
  coupon,
  slot,
  base,
  sel,
}: {
  id: string
  coupon: Coupon
  slot: Leg
  base: { total: number; chance: number }
  sel: Rival | null
}) {
  const phone = useMediaQuery('(max-width: 640px)')
  const total = sel ? sel.total : base.total
  const chance = sel ? sel.chance : base.chance
  const tie = sel?.why === 'tie'
  return (
    <div className="ic-kw-swap" id={id}>
      <div className="slots">
        {coupon.legs.map((l) => {
          const me = l.id === slot.id
          const leg = me && sel ? sel.leg : l
          return (
            <span key={l.id} className={`slot${me ? ' me' : ''}${me && sel ? ' drop' : ''}`}>
              <span className="ring" key={leg.id}>
                <PlayerHead player={{ id: leg.line.playerId ?? 0, name: leg.line.name }} size={34} />
              </span>
              <span className="num">{leg.odd.toFixed(2)}</span>
            </span>
          )
        })}
      </div>
      <div className="totals">
        <div>
          <span className="lab">Total odds</span>
          <b className="num">{fmtOdds(total)}</b>
          <span className="was num">{sel ? `was ${fmtOdds(base.total)}` : ''}</span>
        </div>
        <div>
          <span className="lab">Kupon chance</span>
          <b className="num">
            {tie && <span className="eq">=</span>}
            {pct1(chance)}
          </b>
          <span className="was num">{sel ? `was ${pct1(base.chance)}` : ''}</span>
        </div>
      </div>
      <Range coupon={coupon} now={base.total} next={sel ? sel.total : null} tie={tie} W={phone ? 340 : 680} />
    </div>
  )
}

function Range({
  coupon,
  now,
  next,
  tie,
  W,
}: {
  coupon: Coupon
  now: number
  next: number | null
  tie: boolean
  W: number
}) {
  const { lo, hi, target } = coupon.spec
  const pad = (hi - lo) * 0.3
  const a = Math.min(lo - pad, now, next ?? now) - 0.05
  const b = Math.max(hi + pad, now, next ?? now) + 0.05
  const x = (v: number) => ((v - a) / (b - a)) * (W - 80) + 40
  const y = 28
  const arc = (v: number, dy: number, keep: boolean) => (
    <g className={keep ? 'gap keep' : 'gap'}>
      <path d={`M${x(v)} ${y}C${x(v)} ${y + dy} ${x(target)} ${y + dy} ${x(target)} ${y}`} />
      <text x={(x(v) + x(target)) / 2} y={y + dy + (dy < 0 ? 2 : 10)} textAnchor="middle">
        {Math.abs(target - v).toFixed(2)}
      </text>
    </g>
  )
  const label =
    `Total odds must land in ${fmtOdds(lo)} to ${fmtOdds(hi)}; a tie goes to the total nearer ${fmtOdds(target)}. ` +
    `Now ${fmtOdds(now)}${next != null ? `; with the rival ${fmtOdds(next)}` : ''}`
  return (
    <svg className="range" viewBox={`0 0 ${W} 58`} role="img" aria-label={label}>
      <rect className="band" x={x(lo)} y={y - 4} width={x(hi) - x(lo)} height="8" rx="4" />
      <text className="end" x={x(lo) - 8} y={y + 4} textAnchor="end">
        {fmtOdds(lo)}
      </text>
      <text className="end" x={x(hi) + 8} y={y + 4}>
        {fmtOdds(hi)}
      </text>
      <line className="aim" x1={x(target)} x2={x(target)} y1={y - 7} y2={y + 7} />
      <text className="aim-t" x={x(target) + 7} y={y + 19}>
        {fmtOdds(target)}
      </text>
      {tie && next != null && (
        <>
          {arc(now, -22, true)}
          {arc(next, 22, false)}
        </>
      )}
      <circle className={next != null ? 'now was' : 'now'} cx={x(now)} cy={y} r="6.5" />
      {next != null && <circle className="next" cx={x(next)} cy={y} r="6.5" />}
    </svg>
  )
}

/** One bet that could take the slot (or the slot's own): rank, the bet, the pieces, if swapped. */
function Row({
  leg,
  rank,
  me = false,
  why,
  total,
  chance,
  tie = false,
  selected = false,
  onPick,
  controls,
}: {
  leg: Leg
  rank: string
  me?: boolean
  why?: RivalWhy
  total: number
  chance: number
  tie?: boolean
  selected?: boolean
  onPick?: () => void
  controls?: string
}) {
  const l = leg.line
  const unit = STAT_UNIT[leg.stat]
  const b = l.build
  const sd = l.ours != null ? spreadOf(leg.stat, l.ours, leg.at, leg.chance) : null
  const recent = (b?.recent ?? []).slice(0, 10).reverse()
  const hits = recent.filter((v) => v >= leg.at).length
  const dMin = b?.minutes != null && b.usual_minutes != null ? b.minutes - b.usual_minutes : null
  // the reason that moves his minutes most, in its own words ("Ivey out")
  const minWhy = b?.reasons
    .filter((x) => Math.abs(x.minutes) >= 0.5)
    .sort((p, q) => Math.abs(q.minutes) - Math.abs(p.minutes))[0]?.text
  const body = (
    <>
      <span className="rk num" aria-label={`Rank ${rank}`}>
        {rank}
      </span>
      <span className="bt">
        <span className={me ? 'face me' : 'face'}>
          <PlayerHead player={{ id: l.playerId ?? 0, name: l.name }} size={34} team={l.team || undefined} />
        </span>
        <span className="tx">
          <span className="l1">{l.name}</span>
          <span className="l2 num">
            {leg.bet} <small>{unit}</small> · {leg.odd.toFixed(2)} · {Math.round(leg.chance * 100)}%
          </span>
        </span>
      </span>
      <span className="trio">
        {l.ours != null && sd != null ? (
          <span className="cu">
            <Cushion cushion={l.ours - leg.at} sd={sd} me={me} />
            <span className="v num">
              {f1(l.ours - leg.at)}
              <small>±{f1(sd)}</small>
            </span>
          </span>
        ) : (
          <span />
        )}
        {recent.length ? (
          <span className="l10">
            <Mini recent={recent} rung={leg.at} />
            <b className="num">
              {hits}
              <small>/{recent.length}</small>
            </b>
          </span>
        ) : (
          <span />
        )}
        {dMin != null ? (
          <span className="mn">
            <b className="num">{sgn(dMin)}</b>
            {minWhy && <span className="w">{minWhy}</span>}
          </span>
        ) : (
          <span />
        )}
      </span>
      <span className="ifs">
        {why && <span className="chip">{WHY[why]}</span>}
        <span className="k num">
          {fmtOdds(total)} <small>·</small> {tie && <span className="eq">=</span>}
          {pct1(chance)}
        </span>
      </span>
    </>
  )
  if (me)
    return (
      <div className="ic-kw-rv me" aria-label={`This bet, rank ${rank}`}>
        {body}
      </div>
    )
  return (
    <button
      type="button"
      className="ic-kw-rv"
      aria-pressed={selected}
      aria-controls={controls}
      onClick={onPick}
      aria-label={`${l.name}, ${leg.bet} ${unit}, odds ${leg.odd.toFixed(2)}, our chance ${Math.round(leg.chance * 100)}%. ${
        why ? WHY[why] : ''
      }: the Kupon would be ${fmtOdds(total)} at ${pct1(chance)}. Rank ${rank}.`}
    >
      {body}
    </button>
  )
}

/** The rung at a fixed spot, our number past it by the cushion, and his usual miss either side (±sd):
 *  a cushion well inside the whisker is a thin one. */
function Cushion({ cushion, sd, me }: { cushion: number; sd: number; me: boolean }) {
  const W = 56
  const H = 22
  const u = W * 0.36
  const x0 = W * 0.18
  const xd = Math.min(W + 8, Math.max(-8, x0 + (cushion / sd) * u))
  return (
    <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <line className="track" x1="0" x2={W} y1={H / 2} y2={H / 2} />
      <path
        className="whisk"
        d={`M${xd - u} ${H / 2}H${xd + u}M${xd - u} ${H / 2 - 4}V${H / 2 + 4}M${xd + u} ${H / 2 - 4}V${H / 2 + 4}`}
      />
      <line className={me ? 'rung me' : 'rung'} x1={x0} x2={x0} y1="1" y2={H - 1} />
      <circle cx={xd} cy={H / 2} r="4.5" />
    </svg>
  )
}

function Mini({ recent, rung }: { recent: number[]; rung: number }) {
  const mx = Math.max(...recent, rung) * 1.1 || 1
  const y = (v: number) => 18 - (v / mx) * 18
  return (
    <svg viewBox="0 0 46 18" aria-hidden="true">
      {recent.map((v, i) => (
        <rect
          key={i}
          className={v >= rung ? 'hit' : 'miss'}
          x={i * 4.6 + 0.6}
          y={y(v)}
          width="3.2"
          height={Math.max(0.8, 18 - y(v))}
          rx="1"
        />
      ))}
      <line x1="0" x2="46" y1={y(rung - 0.5)} y2={y(rung - 0.5)} />
    </svg>
  )
}

/** Where tonight's bets went before the search; a bin with none isn't drawn. The searched bin shows the
 *  Kupon's own picks, this one in gold. */
function Field({
  field: f,
  games,
  coupon,
  slot,
}: {
  field: ReturnType<typeof rivalsOf>['field']
  games: number
  coupon: Coupon
  slot: Leg
}) {
  const bins = [
    { k: 'short', t: 'Too Short', n: f.short, c: `odds ${MIN_ODD.toFixed(2)} or under` },
    { k: 'far', t: 'Book Far Off', n: f.far, c: 'the book reads him very differently' },
    { k: 'none', t: 'No Chance Of Ours', n: f.none, c: 'no number of ours for the rung' },
    { k: 'weak', t: `Under ${Math.round(POOL.floor * 100)}%`, n: f.weak, c: 'we call it less likely than that' },
    { k: 'beaten', t: 'Beaten In Its Game', n: f.beaten, c: 'a bet there is likelier and pays more' },
  ].filter((b) => b.n > 0)
  return (
    <section className="ic-kw-field" aria-label={`Tonight: ${f.all} bets`}>
      <h3>
        Tonight
        <span className="num">
          {f.all} bets · {games} games
        </span>
      </h3>
      <div className="bins">
        {bins.map((b) => (
          <div key={b.k} className="bin">
            <div className="t">
              <span>{b.t}</span>
              <b className="num">{b.n}</b>
            </div>
            <div className="pile" aria-hidden="true" style={{ '--n': Math.min(b.n, 120) } as CSSProperties}>
              {Array.from({ length: Math.min(b.n, 120) }, (_, i) => (
                <i key={i} />
              ))}
            </div>
            <div className="c">{b.c}</div>
          </div>
        ))}
        <div className="bin fit">
          <div className="t">
            <span>Searched</span>
            <b className="num">{f.searched}</b>
          </div>
          <div className="pile">
            {coupon.legs.map((l) => (
              <span key={l.id} className={l.id === slot.id ? 'face me' : 'face'}>
                <PlayerHead player={{ id: l.line.playerId ?? 0, name: l.line.name }} size={26} />
              </span>
            ))}
            <span className="rest" aria-hidden="true">
              {Array.from({ length: Math.max(0, Math.min(f.searched - coupon.legs.length, 40)) }, (_, i) => (
                <i key={i} />
              ))}
            </span>
          </div>
          <div className="c">{coupon.legs.length} picked</div>
        </div>
      </div>
    </section>
  )
}
