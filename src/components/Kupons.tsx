import { CaretRight, Check, Clock, Lightning, LinkSimple, ShieldCheck, Ticket, User, X } from '@phosphor-icons/react'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, FocusEvent, PointerEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { WHY_NOT, couponsOf, fmtOdds, legWhy, whyNot } from '../lib/coupons'
import type { Coupon, CouponKind, CouponSlot, CouponSpec, Leg } from '../lib/coupons'
import { STAT_NAME, STAT_UNIT, betFace, clock, nightLabel } from '../lib/iddaaCompare'
import type { BookCompare, Line } from '../lib/iddaaCompare'
import { bringKupon } from '../lib/kuponFront'
import { kuponTally } from '../lib/kuponTally'
import { teamLight } from '../lib/nbaTeams'
import { usePlayerCard } from '../lib/playerCard'
import type { CardBet } from '../lib/playerCard'
import { happenedOf, worldOf } from '../lib/kuponWorlds'
import { useMediaQuery } from '../lib/useMediaQuery'
import { Chance } from './EstimateBits'
import { KuponFigures } from './KuponFigures'
import { KuponStack } from './KuponStack'
import { KuponRecordView, NightHistory, SlipState } from './KuponNight'
import { leadsOf, slotOf } from '../lib/kuponNight'
import type { KuponNight, KuponRecord, Lead } from '../lib/kuponNight'
import { RivalsTab } from './RivalsTab'
import { WhyPanel, WorldLine } from './WhyWorlds'
import { PlayerInline, PlayerList } from './PlayerInline'
import { PlayerHead, TeamLogo } from './PlayerHead'
import './Kupons.css'

/** Tonight's Kupons (The Slip Rail, Can 2026-11-23): iddaa's bet slips at the top of Our Estimates,
 *  built from iddaa's own odds and our chance for each pick (lib/coupons). From 900px they sit side by
 *  side in a fixed order; under it they stack (KuponStack). "Kupon" is iddaa's own word, kept in Turkish and always set in italics.
 *  Comparison only: nothing here feeds the model. */
/** Opens a game's match card on its Form view, on the side the pick backs. */
export type OpenMatch = (gameId: number, side: 'away' | 'home') => void

/** Under this the rail turns into the stack: three slips in a row are too narrow below 900px. */
const STACK = '(max-width: 899px)'

export function Kupons({
  data,
  lines,
  onMatch,
  night = null,
  record = null,
  figures = null,
}: {
  data: BookCompare
  lines: Line[]
  onMatch?: OpenMatch
  /** Every Kupon the server built tonight (POST /api/book-compare/kupons); null: the slips are built here. */
  night?: KuponNight | null
  /** One row per settled Kupon over the last nights (POST /api/book-compare/kupons/record). */
  record?: KuponRecord | null
  /** The page head's spot for the night's figures (how many Kupons landed, are alive, lost). */
  figures?: HTMLElement | null
}) {
  const phone = useMediaQuery(STACK)
  const [lit, setLit] = useState<{ group: CouponKind; leg: string | null } | null>(null)
  // The copy whose seal is pointed at or focused: a dotted line runs from it to its original's mark.
  const [point, setPoint] = useState<{ from: CouponKind; to: CouponKind } | null>(null)
  // The night as the server kept it (Can 2026-11-29): before the cut each slip is the kind's latest version, not
  // fixed yet; once the last pass has run, the Kupons it saved (1 to 3 a kind), the one shown picked on the slip.
  const kept = night && night.day === data.day && Array.isArray(night.versions) && night.versions.length > 0 ? night : null
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!kept) return
    const t = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(t)
  }, [kept])
  const [pick, setPick] = useState<Partial<Record<CouponKind, number>>>({})
  const leads = useMemo(() => (kept ? leadsOf(kept, now) : null), [kept, now])
  const atOf = (l: Lead) => Math.min(pick[l.kind] ?? l.pick, Math.max(0, l.versions.length - 1))
  const slots = useMemo(() => {
    if (!leads) return couponsOf(lines)
    const shownAt = (k: string) => {
      const l = leads.find((x) => x.kind === k)
      return l ? l.versions[atOf(l)]?.at : undefined
    }
    return leads.map((l) => {
      const v = l.versions[atOf(l)] ?? null
      const slot = slotOf(l.kind, v, lines, data.games)
      // a carbon copy only while its original shows the same look; else its picks are printed in full
      if (v && slot.same && shownAt(slot.same) !== v.at) slot.same = null
      return slot
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leads, lines, data.games, pick])
  const shots = useMemo(() => whyNot(lines), [lines])
  // Three slips while game bets are out (lib/coupons GAME_LEGS). With them back there are four, and
  // while Matches Only has the same picks as Highest Confidence one slip holds both (Can 2026-11-22),
  // so the rail drops to three and Surprise still ends it.
  const twin = slots.find((s) => s.spec.kind === 'matches' && s.same === 'safe') ?? null
  const shown = twin ? slots.filter((s) => s !== twin) : slots
  if (!kept && !slots.some((s) => s.coupon)) return null
  const tally = kuponTally(shown)
  /** A saved Kupon picked on a slip: it slides in from the side of its time. */
  const turn = (kind: CouponKind, to: number) => {
    const l = leads?.find((x) => x.kind === kind)
    if (!l) return
    const was = atOf(l)
    if (to === was) return
    setPick((p) => ({ ...p, [kind]: to }))
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    requestAnimationFrame(() =>
      document.querySelectorAll<HTMLElement>(`#ic-ku-${kind} .ic-ku-mid, #ic-ku-${kind} .ic-ku-picks`).forEach((el) =>
        el.animate?.(
          [
            { opacity: 0, transform: `translateX(${to > was ? 16 : -16}px)` },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 260, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
        ),
      ),
    )
  }
  const stateOf = (kind: CouponKind): ReactNode => {
    const l = leads?.find((x) => x.kind === kind)
    if (!l || !kept) return null
    return <SlipState lead={l} at={atOf(l)} cut={kept.cut} title={COUPON_TITLE[kind]} onPick={(i) => turn(kind, i)} />
  }
  const none = (kind: CouponKind) => !!leads?.find((x) => x.kind === kind && x.fixed && !x.versions.length)

  const latest = data.day === data.days[data.days.length - 1]
  const final = data.games.length > 0 && data.games.every((g) => g.status === 'final')
  const waiting = slots.some((s) => s.why === 'waiting')
  const left = data.games.filter((g) => g.status !== 'final').length
  // A Kupon with an earlier one's picks is its carbon copy (Can 2026-11-28): the copy and its original
  // are one group, and pointing at or focusing either lights the group (and the pick under the pointer).
  const groupOf = (s: CouponSlot): CouponKind | null => {
    const root = s.same ?? s.spec.kind
    return shown.filter((o) => o.coupon && (o.same ?? o.spec.kind) === root).length > 1 ? root : null
  }
  const link = (group: CouponKind | null, leg: string | null) =>
    setLit((was) => (group == null ? null : was?.group === group && was.leg === leg ? was : { group, leg }))
  const unlink = (group: CouponKind) => setLit((was) => (was?.group === group ? null : was))
  const goTo = (kind: CouponKind) => {
    if (phone) bringKupon(kind)
    const to = document.getElementById(`ic-ku-${kind}`)
    if (!to) return
    to.scrollIntoView?.({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
    const h = to.querySelector<HTMLElement>('h3')
    if (!h) return
    h.tabIndex = -1
    h.focus({ preventScroll: true })
  }
  const slip = (s: CouponSlot, hidden: boolean): ReactNode => {
    if (!s.coupon)
      return (
        <QuietSlip
          key={s.spec.kind}
          slot={s}
          left={latest && !final ? left : null}
          hidden={hidden}
          state={stateOf(s.spec.kind)}
          cut={none(s.spec.kind) ? kept?.cut ?? null : null}
        />
      )
    const group = groupOf(s)
    const at = shown.indexOf(s)
    const orig = s.same ? slots.find((o) => o.spec.kind === s.same)!.spec : null
    return (
      <KuponSlip
        key={s.spec.kind}
        slot={s}
        coupon={s.coupon}
        lines={lines}
        waiting={waiting}
        also={s.spec.kind === 'safe' && twin ? twin.spec : null}
        sameAs={orig}
        pinned={!phone && orig != null && shown[at - 1]?.spec.kind === orig.kind}
        next={shown[at + 1]?.spec ?? null}
        onGo={goTo}
        lit={group != null && lit?.group === group}
        aimed={point?.to === s.spec.kind}
        litLeg={group != null && lit?.group === group ? lit.leg : null}
        onLink={group ? (leg) => (leg === false ? unlink(group) : link(group, leg)) : undefined}
        onPoint={
          orig && !phone
            ? (on) =>
                setPoint((was) =>
                  on ? { from: s.spec.kind, to: orig.kind } : was?.from === s.spec.kind ? null : was,
                )
            : undefined
        }
        onMatch={onMatch}
        hidden={hidden}
        state={stateOf(s.spec.kind)}
      />
    )
  }
  return (
    <section className="ic-ku" aria-labelledby="ic-ku-h">
      {figures && tally && createPortal(<KuponFigures tally={tally} />, figures)}
      <div className="ic-ku-head">
        <h2 id="ic-ku-h">
          <Ticket size={22} aria-hidden="true" />
          <span>
            {latest ? (final ? "Last night's " : "Tonight's ") : null}
            <i>Kupons</i>
            {latest ? null : ` for ${nightLabel(data.date)}`}
          </span>
        </h2>
        <span className="ic-ku-hint">iddaa's bet slips</span>
      </div>
      {phone ? (
        <KuponStack slots={shown} twin={twin} slip={slip} icon={(k) => <Ico k={k} />} />
      ) : (
        <div className="ic-ku-railbox">
          <ol className={`ic-ku-rail${shown.length === 3 ? ' three' : ''}`}>{shown.map((s) => slip(s, false))}</ol>
          {point && <PointLine from={point.from} to={point.to} />}
        </div>
      )}
      {kept && <NightHistory night={kept} now={now} live={!final} phone={phone} />}
      {record && Array.isArray(record.rows) && record.rows.length > 0 && <KuponRecordView record={record} phone={phone} />}
      {shots.length > 0 && <WhyNot legs={shots} onMatch={onMatch} />}
    </section>
  )
}

/** The slip's mark: Phosphor regular at 20px; Matches Only keeps its two circles. */
function Ico({ k, size = 20, bold = false }: { k: CouponKind; size?: number; bold?: boolean }) {
  const weight = bold ? 'bold' : 'regular'
  if (k === 'safe') return <ShieldCheck className="ic-ku-ico" size={size} weight={weight} aria-hidden="true" />
  if (k === 'players') return <User className="ic-ku-ico" size={size} weight={weight} aria-hidden="true" />
  if (k === 'surprise') return <Lightning className="ic-ku-ico" size={size} weight={weight} aria-hidden="true" />
  return (
    <svg className="ic-ku-ico ic-ku-two" viewBox="0 0 20 20" width={size} height={size} aria-hidden="true">
      <circle cx="7.4" cy="10" r="4.6" />
      <circle cx="12.6" cy="10" r="4.6" />
    </svg>
  )
}

const MARKET: Record<string, string> = { WIN: 'Match result', MAR: 'Handicap', TOT: 'Total points' }
const COUPON_TITLE: Record<CouponKind, string> = { safe: 'Highest Confidence', players: 'Players Only', matches: 'Matches Only', surprise: 'Surprise' }
const pctOf = (v: number) => Math.round(v * 100)
const lastName = (name: string) => name.split(' ').slice(1).join(' ') || name

const whoOf = (l: Leg) => ({ id: l.line.playerId ?? 0, name: l.line.name })
/** Who, with his club for the face's ring: a name inside a sentence gets a small face too. */
const faceOf = (l: Leg) => ({ ...whoOf(l), pro_team: l.line.team })

/** "Brunson 22+", "BOS −8.5", "Under 231.5": a leg named short. A player's face and name open his card. */
function ShortOf({ leg: l }: { leg: Leg }) {
  if (l.kind !== 'player') return <>{l.bet}</>
  return (
    <>
      <PlayerInline player={faceOf(l)} size={22}>
        {lastName(l.line.name)}
      </PlayerInline>{' '}
      {l.bet}
    </>
  )
}

/** What the game gave the leg: "Got 19", "Final 108–115". */
function gotOf(l: Leg): string {
  const g = l.line.game
  if (l.kind === 'game' && l.stat !== 'TOT') return `Final ${g.away_score ?? ''}–${g.home_score ?? ''}`
  return l.line.actual == null ? '' : `Got ${Math.round(l.line.actual * 10) / 10}`
}

/** The odds a leg counts at: a void leg (the player sat out) pays 1.00. */
const oddOf = (l: Leg) => (l.result === 'void' ? 1 : l.odd)

function KuponSlip({
  slot,
  coupon: c,
  lines,
  waiting,
  also = null,
  sameAs,
  pinned = false,
  next = null,
  onGo,
  lit = false,
  aimed = false,
  litLeg = null,
  onLink,
  onPoint,
  onMatch,
  hidden = false,
  state = null,
}: {
  slot: CouponSlot
  coupon: Coupon
  /** Tonight's lines, for the Rivals tab: every bet that could have taken each pick's place. */
  lines: Line[]
  waiting: boolean
  /** A second Kupon with exactly these picks, shown in the same slip (Matches Only while the same). */
  also?: CouponSpec | null
  /** The earlier Kupon with exactly these picks: this slip is printed as its carbon copy. */
  sameAs: CouponSpec | null
  /** The copy sits right after its original in the rail: a pin joins them across the gap. */
  pinned?: boolean
  /** The slip after this one, for the copy's skip link. */
  next?: CouponSpec | null
  onGo?: (kind: CouponKind) => void
  /** This slip's group (an original and its copies) is pointed at or focused. */
  lit?: boolean
  /** A copy's seal is pointing at this slip: its mark answers the line. */
  aimed?: boolean
  litLeg?: string | null
  /** Set while this slip has a twin: lights the group, with the pick under the pointer (or null);
   *  false puts it out. */
  onLink?: (leg: string | null | false) => void
  /** The seal is pointed at or focused (true) or left (false): the rail draws the line to the original. */
  onPoint?: (on: boolean) => void
  onMatch?: OpenMatch
  /** Tucked behind the front slip in the phone stack. */
  hidden?: boolean
  /** When the shown Kupon was built and whether it is fixed: its saved times once the pass has run (KuponNight). */
  state?: ReactNode
}) {
  const { spec } = slot
  const n = c.legs.length
  const done = c.result != null
  const won = c.result === 'won'
  const gameOnly = waiting && !also && !sameAs && c.legs.every((l) => l.kind === 'game') && spec.only !== 'game'
  // "Until player bets come in" only while they are still to come; once they are in, it's tonight.
  const same = waiting ? 'Same picks until player bets come in' : 'Same picks tonight'
  const legAt = (t: EventTarget | null) =>
    t instanceof Element ? (t.closest<HTMLElement>('[data-ku]')?.dataset.ku ?? null) : null
  const hover = onLink
    ? {
        onPointerOver: (e: PointerEvent) => e.pointerType !== 'touch' && onLink(legAt(e.target)),
        onPointerLeave: (e: PointerEvent) => e.pointerType !== 'touch' && onLink(false),
        onFocus: (e: FocusEvent) => onLink(legAt(e.target)),
        onBlur: (e: FocusEvent) => !e.currentTarget.contains(e.relatedTarget as Node | null) && onLink(false),
      }
    : {}
  const legs = (label: string) => (
    <ol className="ic-ku-legs" aria-label={label}>
      {c.legs.map((l, i) => (
        <li
          key={l.id}
          className={litLeg === l.id ? 'lit' : undefined}
          style={{ '--i': i } as CSSProperties}
          data-leg={l.line.id}
          data-ku={l.id}
        >
          <KuponLeg leg={l} onMatch={onMatch} kupon={c} lines={lines} />
        </li>
      ))}
    </ol>
  )
  return (
    <li
      className={`ic-ku-slip${won ? ' won' : ''}${c.result === 'lost' ? ' lost' : ''}${lit ? ' lit' : ''}${aimed ? ' aimed' : ''}`}
      id={`ic-ku-${spec.kind}`}
      hidden={hidden}
      {...hover}
    >
      <div className="ic-ku-sh">
        {also ? (
          <h3 className="ic-ku-names">
            <span>
              <Ico k={spec.kind} />
              {spec.title}
            </span>
            <span className="sr-only"> and </span>
            <span>
              <Ico k={also.kind} />
              {also.title}
            </span>
          </h3>
        ) : (
          <h3>
            <span>
              <Ico k={spec.kind} />
              {spec.title}
            </span>
          </h3>
        )}
        {state}
        {also && !done && (
          <p className="ic-ku-same">
            <LinkSimple size={14} aria-hidden="true" />
            {same}
          </p>
        )}
        <span className="ic-ku-n">
          <span className="num">{n}</span> {n === 1 ? 'pick' : 'picks'}
        </span>
      </div>
      <div className="ic-ku-mid">
        <div className="ic-ku-tot">
          <div>
            <span className="lab">Total odds</span>
            <b className="big num">{fmtOdds(won ? c.odds : c.listed)}</b>
            <span className="prod num">{c.legs.map((l) => fmtOdds(won ? oddOf(l) : l.odd)).join(' × ')}</span>
          </div>
          <div className="r">
            {done ? (
              <>
                <span className="lab">Result</span>
                {won ? (
                  <b className="out ok">
                    <Check size={16} weight="bold" aria-hidden="true" />
                    Won
                  </b>
                ) : (
                  <b className="out no">
                    {c.broke.length === 1 ? (
                      // one span, so the flex row keeps the words together as one line of text
                      <span>
                        Lost on <ShortOf leg={c.broke[0]} />
                      </span>
                    ) : (
                      `Lost on ${c.broke.length} picks`
                    )}
                  </b>
                )}
                <span className="was">
                  Probability was <span className="num">~{pctOf(c.chance)}%</span>
                </span>
              </>
            ) : (
              <>
                <span className="lab">Probability</span>
                <b className="big num">
                  <span className="tl">~</span>
                  {pctOf(c.chance)}%
                </b>
              </>
            )}
          </div>
        </div>
        {c.voided.length > 0 && (
          <p className="ic-ku-note">
            <span>
              <PlayerList players={c.voided.map(faceOf)} name={(p) => lastName(p.name)} />{' '}
              sat out, so iddaa counts that pick at <span className="num">1.00</span>.
            </span>
          </p>
        )}
        {gameOnly && !done && (
          <p className="ic-ku-note">
            <Clock size={14} aria-hidden="true" />
            Game lines only for now. May change when player bets come in.
          </p>
        )}
      </div>
      {sameAs ? (
        // The carbon copy: the same rows a step lighter, with the original stamped across the seam.
        <div className="ic-ku-picks copy">
          <div className="cc-seam">
            {pinned && <span className="cc-pin" aria-hidden="true" />}
            <SameStamp kind={sameAs.kind} title={sameAs.title} waiting={waiting && !done} onGo={onGo} onPoint={onPoint} />
          </div>
          {next && (
            <a className="cc-skip" href={`#ic-ku-${next.kind}`}>
              Skip to {next.title}
            </a>
          )}
          {legs(`${spec.title}, same picks as ${sameAs.title}${waiting && !done ? ' until player bets come in' : ''}`)}
        </div>
      ) : (
        <div className="ic-ku-picks">
          <div className="ic-ku-seam" aria-hidden="true" />
          <div className="ic-ku-cols" aria-hidden="true">
            <span>Bet</span>
            <span>Odds</span>
            <span>
              <span className="cn-l">Our chance</span>
              <span className="cn-s">Chance</span>
            </span>
          </div>
          {legs(`${spec.title} picks`)}
        </div>
      )}
    </li>
  )
}

/** The seal on a copy's seam (Can 2026-11-28): the original's mark cut out of a clean round seal,
 *  centred on the tear line. Pointing at it (or focusing it) draws a dotted line, bending its way to
 *  the original's mark (PointLine); a click brings the original into view. While player bets are still
 *  to come, 19:00 sits beside it. */
function SameStamp({
  kind,
  title,
  waiting,
  onGo,
  onPoint,
}: {
  kind: CouponKind
  title: string
  waiting: boolean
  onGo?: (kind: CouponKind) => void
  onPoint?: (on: boolean) => void
}) {
  return (
    <>
      <button
        type="button"
        className="cc-stamp"
        aria-label={`Show ${title}`}
        onClick={() => onGo?.(kind)}
        onPointerEnter={(e) => e.pointerType !== 'touch' && onPoint?.(true)}
        onPointerLeave={(e) => e.pointerType !== 'touch' && onPoint?.(false)}
        onFocus={() => onPoint?.(true)}
        onBlur={() => onPoint?.(false)}
      >
        <span className="cc-seal">
          <Ico k={kind} size={22} bold />
        </span>
      </button>
      {waiting && (
        <span className="cc-till">
          <Clock size={13} aria-hidden="true" />
          <span className="num">19:00</span>
        </span>
      )}
    </>
  )
}

type Pt = { x: number; y: number }
type Bend = [Pt, Pt, Pt] // a cubic's two handles and its end

/** Walks a chain of cubics into points along the line (no DOM: same in tests). */
function walk(start: Pt, bends: Bend[], step = 20): Pt[] {
  const out = [start]
  let p0 = start
  for (const [c1, c2, p] of bends) {
    for (let i = 1; i <= step; i++) {
      const t = i / step
      const u = 1 - t
      const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t
      out.push({ x: a * p0.x + b * c1.x + c * c2.x + d * p.x, y: a * p0.y + b * c1.y + c * c2.y + d * p.y })
    }
    p0 = p
  }
  return out
}

/** The pen line from a copy's seal to its original's mark (Can 2026-11-28: not direct, a few
 *  turns, a proper pointer; then one line, not dots; then "a bit fancy, not robotic"). It keeps clear of every
 *  number and label: it swoops off the seal along the copy's empty seam row, rises up the gap beside the copy,
 *  rolls over the top of the slips, drifts along the empty strip above them and falls onto the mark. Every turn
 *  is a loose curve, the strip has a slight lift and the drop leans in, like a hand. It is drawn with a nib: hairline
 *  off the seal, full in the middle, easing off into a small open arrowhead in the same ink whose two strokes differ a
 *  little. It draws itself in, and the mark answers with a small pop as it lands (Kupons.css .aimed). */
function PointLine({ from, to }: { from: CouponKind; to: CouponKind }) {
  const ref = useRef<SVGSVGElement>(null)
  const id = useId()
  const [line, setLine] = useState<{ ink: string; spine: string; head: string } | null>(null)
  useLayoutEffect(() => {
    const box = ref.current?.parentElement
    const seal = document.querySelector(`#ic-ku-${from} .cc-stamp`)
    const copy = document.getElementById(`ic-ku-${from}`)
    const mark = document.querySelector(`#ic-ku-${to} .ic-ku-sh h3 .ic-ku-ico`)
    const name = document.querySelector(`#ic-ku-${to} .ic-ku-sh h3`)
    const prev = copy?.previousElementSibling
    if (!box || !seal || !copy || !mark || !name || !prev) return setLine(null)
    const o = box.getBoundingClientRect()
    const at = (r: DOMRect) => ({ l: r.left - o.left, r: r.right - o.left, t: r.top - o.top, b: r.bottom - o.top })
    const sl = at(seal.getBoundingClientRect())
    const mk = at(mark.getBoundingClientRect())
    const gx = (at(prev.getBoundingClientRect()).r + at(copy.getBoundingClientRect()).l) / 2
    const sy = (sl.t + sl.b) / 2
    const top = Math.min(at(copy.getBoundingClientRect()).t, at(name.closest('li')!.getBoundingClientRect()).t)
    const lane = top - 14 // the empty strip above the slips
    const low = sl.b - 4 // the copy's empty seam row, under the tear line
    const ex = (mk.l + mk.r) / 2
    const P = (x: number, y: number): Pt => ({ x, y })
    const start = P(sl.l - 6, sy + 2) // just off the seal's side
    const tip = P(ex - 1, mk.t - 5) // the arrow's point, just above the mark
    const run = gx - 34 - (ex + 30) // the strip's length
    const bends: Bend[] = [
      // swoop off the seal into the seam row and glide along it to the gap
      [P(start.x - 3, low + 1), P(gx + 50, low + 1), P(gx + 11, low)],
      // turn up, loosely
      [P(gx + 2, low), P(gx, low - 8), P(gx, low - 28)],
      // rise up the gap with a slight sway
      [P(gx - 2.5, (low + lane) / 2 + 10), P(gx + 2.5, lane + 44), P(gx, lane + 26)],
      // roll over the top of the slips
      [P(gx, lane + 9), P(gx - 11, lane), P(gx - 34, lane)],
      // drift along the strip with a small lift
      [P(gx - 34 - run * 0.35, lane - 0.5), P(ex + 30 + run * 0.35, lane + 5), P(ex + 30, lane + 1)],
      // and lean in onto the mark
      [P(ex + 13, lane - 1), P(ex + 2, tip.y - 14), tip],
    ]
    const f = (p: Pt) => `${Math.round(p.x * 10) / 10} ${Math.round(p.y * 10) / 10}`
    const spine = [`M ${f(start)}`, ...bends.map(([a, b, c]) => `C ${f(a)} ${f(b)} ${f(c)}`)].join(' ')
    // the nib: the line's width along its length, then its two edges as one filled shape
    const pts = walk(start, bends)
    const len = [0]
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y))
    const total = len[len.length - 1] || 1
    const ease = (t: number) => t * t * (3 - 2 * t)
    const width = (u: number) => (u < 0.45 ? 0.5 + 1.9 * ease(u / 0.45) : 2.4 - 0.8 * ease((u - 0.45) / 0.55))
    const left: string[] = []
    const right: string[] = []
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)]
      const b = pts[Math.min(pts.length - 1, i + 1)]
      const dx = b.x - a.x, dy = b.y - a.y
      const n = Math.hypot(dx, dy) || 1
      const h = width(len[i] / total) / 2
      left.push(f(P(p.x - (dy / n) * h, p.y + (dx / n) * h)))
      right.push(f(P(p.x + (dy / n) * h, p.y - (dx / n) * h)))
    })
    const ink = `M ${left.join(' L ')} L ${right.reverse().join(' L ')} Z`
    // the head: two quick strokes back from the tip along the line's last lean, one a touch longer, each with a slight bow
    const c2 = bends[bends.length - 1][1]
    const back = Math.atan2(c2.y - tip.y, c2.x - tip.x)
    const arm = (side: number, l: number) => {
      const a = back + side * 0.56
      const end = P(tip.x + Math.cos(a) * l, tip.y + Math.sin(a) * l)
      const bow = P((tip.x + end.x) / 2 + Math.cos(a + side * Math.PI / 2) * 0.9, (tip.y + end.y) / 2 + Math.sin(a + side * Math.PI / 2) * 0.9)
      return `M ${f(end)} Q ${f(bow)} ${f(tip)}`
    }
    setLine({ ink, spine, head: `${arm(-1, 9.5)} ${arm(1, 8)}` })
  }, [from, to])
  const mask = `cc-pen-${id.replace(/:/g, '')}`
  return (
    <svg ref={ref} className="cc-line" aria-hidden="true">
      {line && (
        <>
          <mask id={mask}>
            <path className="cc-draw" d={line.spine} pathLength={1} />
          </mask>
          <path className="cc-ink" d={line.ink} mask={`url(#${mask})`} />
          <path className="cc-head" d={line.head} />
        </>
      )}
    </svg>
  )
}

/** A Kupon the night can't fill: a quiet slip with the reason. */
function QuietSlip({
  slot,
  left,
  hidden = false,
  state = null,
  cut = null,
}: {
  slot: CouponSlot
  left: number | null
  hidden?: boolean
  state?: ReactNode
  /** The last pass saved none of this kind: the cut it ran at. */
  cut?: string | null
}) {
  const { spec } = slot
  const wait = slot.why === 'waiting' && cut == null
  // "Needs 3 games, one pick each" only when that is the reason: too few games still to come.
  const few = !wait && spec.perGame == null && left != null && left < spec.min
  return (
    <li className="ic-ku-slip quiet" id={`ic-ku-${spec.kind}`} hidden={hidden}>
      <div className="ic-ku-sh">
        <h3>
          <span>
            <Ico k={spec.kind} />
            {spec.title}
          </span>
        </h3>
        {state}
        <span className="ic-ku-n">
          {wait ? (
            <>
              At <span className="num">19:00</span>
            </>
          ) : (
            'Not tonight'
          )}
        </span>
      </div>
      <p className="ic-ku-qp">
        {cut != null ? (
          <>
            None saved at <span className="num">{clock(cut)}</span>
          </>
        ) : wait ? (
          <>
            Player bets usually come in after <span className="num">19:00</span>
          </>
        ) : slot.why === 'untrusted' ? (
          // Can 2026-11-29: never fill Highest Confidence with legs that are not worth their price
          <>Too few bets tonight are worth their price.</>
        ) : few ? (
          <>
            Needs <span className="num">{spec.min}</span> games, one pick each.{' '}
            <span className="nw">
              <span className="num">{left}</span> {left === 1 ? 'is' : 'are'} left tonight.
            </span>
          </>
        ) : (
          <>
            The picks can't reach total odds of about <span className="num">{fmtOdds(spec.target)}</span>.
          </>
        )}
      </p>
    </li>
  )
}

/** The mark: a 36px face with a 16px club badge, or the two clubs as 24px discs. */
function Mark({ leg: l }: { leg: Leg }) {
  const g = l.line.game
  if (l.kind === 'player')
    return (
      <span className="ic-ku-mk face" aria-hidden="true">
        <PlayerHead player={{ id: l.line.playerId ?? 0, name: l.line.name }} team={l.line.team} size={36} />
        {l.line.team && <Disc team={l.line.team} size={16} />}
      </span>
    )
  return (
    <span className="ic-ku-mk pair" aria-hidden="true">
      <Disc team={g.away} size={24} />
      <Disc team={g.home} size={24} />
    </span>
  )
}

/** A club logo on a disc, lit by the club's colour (the one place club colour shows). */
function Disc({ team, size }: { team: string; size: number }) {
  return (
    <span className="ic-ku-disc" style={{ '--tc': teamLight(team) ?? 'transparent', '--s': `${size}px` } as CSSProperties}>
      <TeamLogo abbrev={team} size={size} fallback />
    </span>
  )
}

/** A player leg's card (Back of the Slip, Can 2026-11-28): the leg itself in the header, under the name
 *  the Kupon that carries it (none on a Why not slip), and the card opens on Why. A Kupon's leg also
 *  gets Rivals: why the engine took this bet and not any other tonight. */
function betOf(l: Leg, kupon: Coupon | null, lines: Line[] | null): CardBet {
  const g = l.line.game
  return {
    meta: [STAT_NAME[l.stat], `${g.away} @ ${g.home}`, clock(g.tip)].join(' · '),
    kupon: kupon ? (
      <p className="ic-kw-ku">
        <Ico k={kupon.spec.kind} />
        <span>
          {kupon.spec.title} · <span className="num">{fmtOdds(kupon.listed)}</span> ·{' '}
          <span className="num">~{pctOf(kupon.chance)}%</span>
        </span>
      </p>
    ) : null,
    stub: (
      <span className="ic-kw-stub">
        <b className="num">
          {l.bet}
          <small> {STAT_UNIT[l.stat]}</small>
        </b>
        <b className="num">{oddOf(l).toFixed(2)}</b>
        <Chance value={l.chance} />
      </span>
    ),
    tabs: [
      {
        id: 'why',
        label: 'Why',
        panel: <WhyPanel leg={l} />,
      },
      ...(kupon && lines
        ? [{ id: 'rivals', label: 'Rivals', panel: <RivalsTab lines={lines} coupon={kupon} slot={l} /> }]
        : []),
    ],
  }
}

/** One leg: a single 64px button. A player's leg opens his card on its whys (the caret says the leg
 *  has a back), a game's leg the match card. */
function KuponLeg({
  leg: l,
  onMatch,
  kupon = null,
  lines = null,
}: {
  leg: Leg
  onMatch?: OpenMatch
  kupon?: Coupon | null
  lines?: Line[] | null
}) {
  const card = usePlayerCard()
  const g = l.line.game
  const player = l.kind === 'player'
  const p = pctOf(l.chance)
  const res = l.result
  const got = gotOf(l)
  const why = legWhy(l)
  const side = player ? l.line.team : (betFace(l.line)?.dot ?? l.line.team)
  const sideOf: 'away' | 'home' = side === g.home ? 'home' : 'away'
  const who = whoOf(l)
  const open = player
    ? card && who.id > 0
      ? () => card.open(who, { bet: betOf(l, kupon, lines) })
      : null
    : onMatch
      ? () => onMatch(g.game_id, sideOf)
      : null
  const when = res === 'void' ? 'Sat out' : res ? got : clock(g.tip)
  // the stat word leaves the sub-line in a narrow slip (Kupons.css): the bet already says "points" or "to win"
  const what = player ? STAT_NAME[l.stat] : MARKET[l.stat]
  const rest = (player ? [`${g.away} @ ${g.home}`, when] : [when]).filter(Boolean).join(' · ')
  // A settled player bet with a teammate who might have sat says which of his two worlds happened.
  const mate = player && res != null && res !== 'void' ? worldOf(l) : null
  const world = happenedOf(mate)
  const words = [
    player ? `${l.line.name}, ${l.bet} ${STAT_UNIT[l.stat]}` : `${g.away} @ ${g.home}, ${MARKET[l.stat]} ${l.bet}`,
    res ? null : clock(g.tip),
    `odds ${oddOf(l).toFixed(2)}`,
    `our chance ${p}%`,
    res === 'won' ? `won, ${got.toLowerCase()}` : res === 'lost' ? `lost, ${got.toLowerCase()}` : null,
    res === 'void' ? 'sat out, counted at 1.00' : null,
    mate && world ? `${mate.name} ${world === 'sits' ? 'sat' : 'played'}` : null,
    why,
  ]
    .filter(Boolean)
    .join(', ')
  const cls = `ic-ku-leg${res ? ` ${res}` : ''}`
  const body = (
    <span className="ic-ku-in" aria-hidden={open ? undefined : true}>
      <Mark leg={l} />
      <span className="who">
        <b>
          {res === 'won' && <Check className="rs" size={12} weight="bold" aria-hidden="true" />}
          {res === 'lost' && <X className="rs" size={12} weight="bold" aria-hidden="true" />}
          {player ? l.line.name : `${g.away} @ ${g.home}`}
        </b>
        <span>
          {what && <span className="st">{rest ? `${what} · ` : what}</span>}
          {rest}
        </span>
      </span>
      <b className="bet num">
        {l.bet}
        {player && <small> {STAT_UNIT[l.stat]}</small>}
      </b>
      <b className="odd num">{oddOf(l).toFixed(2)}</b>
      <Chance value={l.chance} className="ch" />
      {(why || world) && (
        <span className="why">
          {world && <WorldLine leg={l} />}
          {world && why && ' · '}
          {why}
        </span>
      )}
      {open && player && <CaretRight className="cv" size={14} weight="bold" aria-hidden="true" />}
    </span>
  )
  if (!open)
    return (
      <div className={cls}>
        <span className="sr-only">{words}</span>
        {body}
      </div>
    )
  return (
    <button
      type="button"
      className={cls}
      aria-haspopup="dialog"
      aria-label={`${words}. Opens ${player ? 'its whys' : 'the match card'}`}
      onPointerEnter={(e) => player && card && e.pointerType === 'mouse' && card.prefetch(who)}
      onPointerDown={() => player && card?.prefetch(who)}
      onClick={open}
    >
      {body}
    </button>
  )
}

/** Why not (Can 2026-11-22): single long shots where our chance beats what the odds need, each on its
 *  own slip like a one-pick Kupon. */
function WhyNot({ legs, onMatch }: { legs: Leg[]; onMatch?: OpenMatch }) {
  return (
    <section className="ic-ku-wn" aria-labelledby="ic-ku-wn-h">
      <div className="ic-ku-head">
        <h3 id="ic-ku-wn-h">Why not</h3>
        <span className="ic-ku-hint">
          Single bets at <span className="num">{fmtOdds(WHY_NOT.minOdd)}</span>+ where our chance is clearly above what
          the odds need
        </span>
      </div>
      <ol className="ic-ku-rail">
        {legs.map((l) => {
          const done = l.result != null && l.result !== 'void'
          return (
            <li key={l.id} className="ic-ku-slip wn">
              <ol className="ic-ku-legs" aria-label="Why not pick">
                <li data-leg={l.line.id}>
                  <KuponLeg leg={l} onMatch={onMatch} />
                </li>
              </ol>
              <p className="ic-ku-need">
                The odds need <b className="num">{pctOf(1 / l.odd)}%</b> · {done ? 'ours was' : 'ours'}{' '}
                <b className="num">{pctOf(l.chance)}%</b>
              </p>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
