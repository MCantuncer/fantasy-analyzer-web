import { CaretDown, CaretUp, Check, Lightning, LockSimple, LockSimpleOpen, ShieldCheck, User, X } from '@phosphor-icons/react'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent } from 'react'
import { fmtOdds } from '../lib/coupons'
import { clock } from '../lib/iddaaCompare'
import {
  KINDS,
  LEFT_OUT,
  bandsOf,
  gridOf,
  savedBand,
  savedOf,
  isMatchLeg,
  pickKey,
  statOf,
  stripOf,
} from '../lib/kuponNight'
import type { Band, BandBy, Cell, CellPick, Strip, KuponNight, KuponRecord, KuponVersion, Lead, Mark, NightKind, Row } from '../lib/kuponNight'
import { FRONT_KEY } from './KuponStack'
import { NowLine } from './NowLine'
import { MatchBet } from './MatchBet'
import { PlayerInline } from './PlayerInline'
import { unitsSigned } from '../lib/ourRecord'
import './KuponNight.css'

/** Every Kupon of the night in one place (Can 2026-11-29). Three parts, all under the slips:
 *  - on each slip, its state: before the cut the time it was built and the cut it holds until; after the last
 *    pass the Kupons it saved for the kind, as tabs (SlipState);
 *  - the night: shut, a strip of one tick per version along the night with the cut across it and a count;
 *    open, a grid with a row per look and a column per kind, the cut and Now as lines across (NightHistory);
 *  - the record across nights: by the Istanbul clock or by stock, said / happened / needed / units (KuponRecordView). */

const TITLE: Record<NightKind, string> = { safe: 'Highest Confidence', players: 'Players Only', surprise: 'Surprise' }
const pct = (v: number) => Math.round(v * 100)
const lastName = (name: string) => name.split(' ').slice(1).join(' ') || name
const still = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** A kind's mark, as on the slips. */
export function KindMark({ k, size = 18, bold = false }: { k: string; size?: number; bold?: boolean }) {
  const weight = bold ? 'bold' : 'regular'
  if (k === 'players') return <User className="kn-ico" size={size} weight={weight} aria-hidden="true" />
  if (k === 'surprise') return <Lightning className="kn-ico" size={size} weight={weight} aria-hidden="true" />
  return <ShieldCheck className="kn-ico" size={size} weight={weight} aria-hidden="true" />
}

/** The Carbon Copy seal, small: the original's mark cut out of an ink disc (same picks as that kind). */
function Seal({ kind }: { kind: string }) {
  return (
    <span className="kn-seal" aria-hidden="true">
      <KindMark k={kind} size={11} bold />
    </span>
  )
}

// ---------- pen touches: a strike for what's out, an underline for what's new ----------

const hash = (seed: number | string) => {
  let h = 2166136261
  const s = String(seed)
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

const RINGS = [
  'M14.6 3.9C11.7 2.4 5.6 3 3.7 7.6 2 11.9 5.1 16.4 10.2 16.4 15 16.4 17.6 12.7 16.6 8.7 16.1 6.6 14.3 5 12 4.5',
  'M5.2 4.6C8.6 2.6 14.9 3.1 16.6 7.4 18.3 11.8 15.2 16.6 10 16.5 5.1 16.4 2.6 12.6 3.5 8.6 4 6.6 5.9 5.1 8.3 4.7',
  'M15.8 5.6C13.3 2.9 6.7 2.9 4.2 6.8 2.1 10.4 4.3 16 10.1 16.2 15.4 16.4 17.9 12.9 17.2 9 16.8 7.2 15.6 5.8 13.6 5',
  'M13.8 3.6C10.4 2.2 4.7 3.6 3.6 8.2 2.6 12.6 6.1 16.7 10.8 16.3 15.5 15.9 17.6 11.8 16.4 7.6 15.6 5.1 12.4 3.9 9.4 4.4',
]

/** A loose pen ring round a saved Kupon's dot (a judgement: the pass kept it); never the same loop twice. */
function PenRing({ seed }: { seed: number }) {
  const h = hash(seed)
  return (
    <svg className="kn-ring" viewBox="0 0 20 20" aria-hidden="true">
      <path d={RINGS[h % RINGS.length]} transform={`rotate(${(h >>> 8) % 360} 10 10.2)`} pathLength={1} />
    </svg>
  )
}

/** One stroke across, a little uphill: struck out. */
function PenStrike({ seed }: { seed: number | string }) {
  const h = hash(seed)
  const a = 7 + (h % 3)
  const b = 5 + ((h >>> 4) % 3)
  return (
    <svg className="kn-strike" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true">
      <path d={`M1 ${a + 1}C24 ${a} 52 ${b + 2} 99 ${b - 1}`} pathLength={1} />
    </svg>
  )
}

/** A quick pen line under a new pick. */
function PenUnder({ seed }: { seed: number | string }) {
  const h = hash(seed)
  const d = 4 + (h % 3)
  return (
    <svg className="kn-under" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
      <path d={`M1 ${d}C30 ${d + 2.5} 64 ${d - 1} 99 ${d + 1.5}`} pathLength={1} />
    </svg>
  )
}

// ---------- on each slip: built when, and the saved ones ----------

/** Under a slip's name. Before the cut: when this version was built, and the cut it can change until. After
 *  the pass: one saved Kupon is a lock and its time; two or three are tabs, each with its time and numbers
 *  (and how it did), so they compare without switching. */
export function SlipState({
  lead,
  at,
  cut,
  title,
  onPick,
}: {
  lead: Lead
  at: number
  cut: string | null
  title: string
  onPick: (i: number) => void
}) {
  const vs = lead.versions
  if (!vs.length) return null
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const to =
      e.key === 'ArrowRight' ? (at + 1) % vs.length : e.key === 'ArrowLeft' ? (at - 1 + vs.length) % vs.length : e.key === 'Home' ? 0 : e.key === 'End' ? vs.length - 1 : null
    if (to == null) return
    e.preventDefault()
    onPick(to)
    const tabs = e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')
    tabs[to]?.focus()
  }
  const tray = (label: string) => (
    <div className="kn-tray" role="tablist" aria-label={label} onKeyDown={key} style={{ '--n': vs.length } as CSSProperties}>
      {vs.map((v, i) => (
        <SavedTab key={v.id} v={v} on={i === at} onPick={() => onPick(i)} />
      ))}
    </div>
  )
  if (!lead.fixed) {
    // before the cut: Highest Confidence may hold 2-3 Kupons at once, as tabs, none fixed yet
    const v = vs[Math.min(at, vs.length - 1)]
    const state = (
      <p className="kn-state" aria-label={`Built at ${clock(v.at)}, can change until ${cut ? clock(cut) : 'the cut'}`}>
        <LockSimpleOpen size={14} weight="bold" aria-hidden="true" />
        <span className="num t">{clock(v.at)}</span>
        {cut && (
          <span className="till">
            · can change until <span className="num">{clock(cut)}</span>
          </span>
        )}
      </p>
    )
    if (vs.length === 1) return state
    return (
      <>
        {state}
        {tray(`${title} Kupons tonight`)}
      </>
    )
  }
  // "Saved at 23:30": fixed, in words; one saved Kupon adds when it was built, two or three are tabs
  const head = (
    <p className="kn-state is-fixed">
      <LockSimple size={14} weight="fill" aria-hidden="true" />
      <span className="t">
        {vs.length > 1 ? (
          <>
            <span className="num">{vs.length}</span> saved
          </>
        ) : (
          'Saved'
        )}{' '}
        at <span className="num">{cut ? clock(cut) : ''}</span>
      </span>
      {vs.length === 1 && (
        <span className="till">
          · built <span className="num">{clock(vs[0].at)}</span>
        </span>
      )}
    </p>
  )
  if (vs.length === 1) return head
  return (
    <>
      {head}
      {tray(`Saved ${title} Kupons`)}
    </>
  )
}

function SavedTab({ v, on, onPick }: { v: KuponVersion; on: boolean; onPick: () => void }) {
  const words = [
    `Built at ${clock(v.at)}`,
    v.same ? `same picks as ${TITLE[v.same as NightKind] ?? v.same}` : null,
    v.odds != null ? `total odds ${fmtOdds(v.odds)}` : null,
    v.chance != null ? `about ${pct(v.chance)}%` : null,
    v.result ?? null,
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <button type="button" role="tab" aria-selected={on} tabIndex={on ? 0 : -1} className="kn-tab" aria-label={words} onClick={onPick}>
      <span className="r1">
        <span className="num t">{clock(v.at)}</span>
        {v.same && <Seal kind={v.same} />}
        {v.result === 'won' && <Check className="res ok" size={13} weight="bold" aria-hidden="true" />}
        {v.result === 'lost' && <X className="res no" size={13} weight="bold" aria-hidden="true" />}
      </span>
      {v.odds != null && v.chance != null && (
        <span className="r2 num">
          {fmtOdds(v.odds)} · {pct(v.chance)}%
        </span>
      )}
    </button>
  )
}

// ---------- the night: shut a strip, open a grid ----------

const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'

/** Pin a clone where its box is, above the page, so it can fly with transforms alone. */
function ghostOf(n: HTMLElement): { node: HTMLElement; rect: DOMRect } {
  const rect = n.getBoundingClientRect()
  const node = n.cloneNode(true) as HTMLElement
  const cs = getComputedStyle(n)
  Object.assign(node.style, {
    position: 'fixed',
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    margin: '0',
    zIndex: '60',
    pointerEvents: 'none',
    transformOrigin: '0 0',
    color: cs.color,
    backgroundColor: cs.backgroundColor,
    fontSize: cs.fontSize,
    fontWeight: cs.fontWeight,
    fontFamily: cs.fontFamily,
    lineHeight: cs.lineHeight,
  })
  return { node, rect }
}

interface Flight {
  ghosts: Map<string, { node: HTMLElement; rect: DOMRect }>
  h: number
}

export function NightHistory({ night, now, live, phone }: { night: KuponNight; now: number; live: boolean; phone: boolean }) {
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<NightKind>('safe')
  const box = useRef<HTMLDivElement>(null)
  const flight = useRef<Flight | null>(null)
  const busy = useRef(false)
  const grid = useMemo(() => gridOf(night, now, live), [night, now, live])
  const saved = savedOf(night, now)
  const strip = useMemo(() => stripOf(night, now, live), [night, now, live])
  const count = strip.ticks.length
  const settled = saved.length > 0 && saved.every((v) => v.result != null)
  const wins = saved.filter((v) => v.result === 'won').length
  const label = `${count} Kupons built${saved.length ? `, ${saved.length} saved` : ''}${settled ? `, ${wins} won` : ''}`

  const toggle = (next: boolean) => {
    const el = box.current
    if (next === open || !el || busy.current) return
    if (next && phone) {
      // phones show one kind at a time: the one in front of the stack
      try {
        const k = localStorage.getItem(FRONT_KEY)
        if (k && (KINDS as readonly string[]).includes(k)) setKind(k as NightKind)
      } catch {
        // no storage: the first kind
      }
    }
    const ghosts = new Map<string, { node: HTMLElement; rect: DOMRect }>()
    if (!still())
      el.querySelectorAll<HTMLElement>('[data-fly]').forEach((n) => {
        const r = n.getBoundingClientRect()
        if (r.width > 0 && r.bottom > -200 && r.top < window.innerHeight + 200) ghosts.set(n.dataset.fly!, ghostOf(n))
      })
    flight.current = { ghosts, h: el.getBoundingClientRect().height }
    if (next || still() || typeof el.animate !== 'function') {
      setOpen(next)
      return
    }
    // folding: the rows step back into their ticks first, then the strip takes their place
    busy.current = true
    const parts = [...el.querySelectorAll<HTMLElement>('.kn-fade')]
    const fades = parts.map((p) => p.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: EASE, fill: 'forwards' }))
    const shut = () => setOpen(false)
    if (fades.length) fades[fades.length - 1].finished.then(shut, shut)
    else shut()
  }

  useLayoutEffect(() => {
    const f = flight.current
    const el = box.current
    flight.current = null
    if (!f || !el) return
    el.querySelector<HTMLElement>(open ? '.kn-head' : '.kn-strip')?.focus({ preventScroll: true })
    const done = () => {
      busy.current = false
    }
    if (still() || typeof el.animate !== 'function') {
      el.querySelector<HTMLElement>(open ? '.kn-body' : '.kn-strip')?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 160 })
      done()
      return
    }
    const h = el.getBoundingClientRect().height
    el.style.overflow = 'clip'
    el.animate([{ height: `${f.h}px` }, { height: `${h}px` }], { duration: open ? 560 : 480, easing: EASE }).onfinish = () => {
      el.style.overflow = ''
      done()
    }
    if (open) {
      // the rows rise in after their ticks, top first
      const parts = [...el.querySelectorAll<HTMLElement>('.kn-fade')]
      parts.forEach((p, i) =>
        p.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], {
          duration: 320,
          delay: 200 + Math.min(i, 40) * 12,
          easing: EASE,
          fill: 'backwards',
        }),
      )
      el.querySelectorAll<HTMLElement>('.kn-mark .rule').forEach((r) =>
        r.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 420, delay: 160, easing: EASE, fill: 'backwards' }),
      )
    } else {
      el.querySelector<HTMLElement>('.kn-strip')?.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 360, easing: EASE })
    }
    // every tick flies to its new place: from the strip into its cell, or back
    const targets = [...el.querySelectorAll<HTMLElement>('[data-fly]')]
    targets.forEach((t, i) => {
      const g = f.ghosts.get(t.dataset.fly!)
      if (!g) return
      const end = t.getBoundingClientRect()
      if (end.width === 0) return
      document.body.appendChild(g.node)
      t.style.visibility = 'hidden'
      const sx = end.width / g.rect.width
      const sy = end.height / g.rect.height
      const dx = end.left - g.rect.left
      const dy = end.top - g.rect.top
      const hop = Math.min(18, Math.abs(dy) * 0.06 + 4) * (open ? -1 : 1)
      g.node
        .animate(
          [
            { transform: 'translate(0, 0) scale(1, 1)' },
            { transform: `translate(${dx * 0.5}px, ${dy * 0.5 + hop}px) scale(${(1 + sx) / 2}, ${(1 + sy) / 2})`, offset: 0.5 },
            { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
          ],
          { duration: 440 + Math.min(200, Math.abs(dy) * 0.1), delay: Math.min(i, 30) * 10, easing: EASE, fill: 'both' },
        )
        .finished.then(
          () => undefined,
          () => undefined,
        )
        .finally(() => {
          t.style.visibility = ''
          g.node.remove()
        })
    })
    // ghosts with nowhere to land (a kind not shown on a phone) fade where they are
    f.ghosts.forEach((g, k) => {
      if (targets.some((t) => t.dataset.fly === k)) return
      document.body.appendChild(g.node)
      g.node.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' }).onfinish = () => g.node.remove()
    })
  }, [open])

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && open) {
      e.stopPropagation()
      toggle(false)
    }
  }

  return (
    <div ref={box} className={`kn${open ? ' is-open' : ''}`} onKeyDown={onKey}>
      <h3 className="kn-h">
        {open ? (
          <button type="button" className="kn-head" aria-expanded={true} aria-controls="kn-body" aria-label={`${label}. Fold`} onClick={() => toggle(false)}>
            <Count count={count} saved={saved.length} wins={settled ? wins : null} />
            <CaretUp className="cv" size={16} weight="bold" aria-hidden="true" />
          </button>
        ) : (
          <button type="button" className="kn-strip" aria-expanded={false} aria-controls="kn-body" aria-label={label} onClick={() => toggle(true)}>
            <Count count={count} saved={saved.length} wins={settled ? wins : null} />
            <Ticks strip={strip} cut={night.cut} />
            <CaretDown className="cv" size={16} weight="bold" aria-hidden="true" />
          </button>
        )}
      </h3>
      <div className="kn-body" id="kn-body" hidden={!open}>
        {open && <Grid grid={grid} kind={kind} onKind={setKind} phone={phone} cut={night.cut} />}
      </div>
    </div>
  )
}

/** "22 Kupon versions · 6 saved · 4 won": the count the strip and the header share. */
function Count({ count, saved, wins }: { count: number; saved: number; wins: number | null }) {
  return (
    <span className="kn-count" aria-hidden="true">
      <b className="num n" data-fly="count">
        {count}
      </b>
      <span className="w">
        <i>Kupons</i> built
      </span>
      {saved > 0 && (
        <span className="sv">
          <span className="kn-dot is-saved">
            <PenRing seed={7} />
          </span>
          <b className="num">{saved}</b> saved
        </span>
      )}
      {wins != null && (
        <span className="wn">
          <Check size={13} weight="bold" />
          <b className="num">{wins}</b> won
        </span>
      )}
    </span>
  )
}

/** The night, shut: a dot for every Kupon built, along the clock from the first look; a column where one look built
 *  several. Saved ones ringed in pen (the same ring as "saved" beside the count), left-out ones faint. The line is
 *  solid up to Now and faint ahead of it; the cut stands across it with its time. */
function Ticks({ strip, cut }: { strip: Strip; cut: string | null }) {
  const nowX = strip.now ?? 1
  return (
    <span className="kn-ticks" aria-hidden="true">
      <span className="kn-tl">
        <span className="kn-line" style={{ width: `${nowX * 100}%` }} />
        <span className="kn-line ahead" style={{ left: `${nowX * 100}%` }} />
        {strip.cut != null && <span className="kn-cutrule" style={{ left: `${strip.cut * 100}%` }} />}
        {strip.now != null && <NowLine className="kn-nowrule" style={{ left: `${strip.now * 100}%` }} />}
        {strip.ticks.map((t) => (
          <span
            key={t.id}
            className={`kn-dot${t.saved ? ' is-saved' : ''}${t.out ? ' is-out' : ''}${t.late ? ' is-late' : ''}`}
            style={{ left: `${t.x * 100}%`, bottom: `${6 + t.stack * 10}px` }}
            data-fly={`v${t.id}`}
          >
            {t.saved && <PenRing seed={t.id} />}
          </span>
        ))}
      </span>
      {strip.cut != null && cut && (
        <span className="kn-cutlab num" style={{ left: `${strip.cut * 100}%` }}>
          <LockSimple size={10} weight="fill" />
          {clock(cut)}
        </span>
      )}
      {strip.now != null && (strip.cut == null || Math.abs(strip.now - strip.cut) > 0.14) && (
        <span className="kn-nowlab" style={{ left: `${strip.now * 100}%` }}>
          Now
        </span>
      )}
    </span>
  )
}

function Grid({
  grid,
  kind,
  onKind,
  phone,
  cut,
}: {
  grid: { rows: Row[]; marks: Mark[] }
  kind: NightKind
  onKind: (k: NightKind) => void
  phone: boolean
  cut: string | null
}) {
  const kinds = phone ? [kind] : [...KINDS]
  const rows = phone ? grid.rows.filter((r) => r.cells[kind]) : grid.rows
  // a mark sits before the first shown row after it
  const before = (m: Mark) => {
    const at = grid.rows[m.before]?.at
    const i = at == null ? -1 : rows.findIndex((r) => r.at >= at)
    return i < 0 ? rows.length : i
  }
  // a kind's lane starts at its first version
  const first = Object.fromEntries(KINDS.map((k) => [k, grid.rows.findIndex((r) => r.cells[k])])) as Record<NightKind, number>
  const marksAt = (i: number) => grid.marks.filter((m) => before(m) === i)
  // pointing at a pick lights the same pick in every version of the night
  const lit = useRef<string | null>(null)
  const light = (e: { target: EventTarget | null; currentTarget: HTMLElement }) => {
    const k = e.target instanceof Element ? (e.target.closest<HTMLElement>('[data-pick]')?.dataset.pick ?? null) : null
    if (k === lit.current) return
    lit.current = k
    e.currentTarget.querySelectorAll('.kn-p.lit').forEach((n) => n.classList.remove('lit'))
    if (k) e.currentTarget.querySelectorAll(`[data-pick="${CSS.escape(k)}"]`).forEach((n) => n.classList.add('lit'))
  }
  const unlight = (e: { currentTarget: HTMLElement }) => {
    lit.current = null
    e.currentTarget.querySelectorAll('.kn-p.lit').forEach((n) => n.classList.remove('lit'))
  }
  const keyTabs = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = KINDS.indexOf(kind)
    const to = e.key === 'ArrowRight' ? (at + 1) % 3 : e.key === 'ArrowLeft' ? (at + 2) % 3 : null
    if (to == null) return
    e.preventDefault()
    onKind(KINDS[to])
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[to]?.focus()
  }
  return (
    <>
      {phone && (
        <div className="kn-kinds kn-fade" role="tablist" aria-label="Kupon kind" onKeyDown={keyTabs}>
          {KINDS.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={k === kind}
              tabIndex={k === kind ? 0 : -1}
              aria-controls="kn-table"
              onClick={() => onKind(k)}
            >
              <KindMark k={k} size={16} />
              <span>{TITLE[k]}</span>
            </button>
          ))}
        </div>
      )}
      <table className={`kn-table${phone ? ' is-one' : ''}`} id="kn-table" onPointerOver={light} onFocus={light} onPointerLeave={unlight} onBlur={unlight}>
        <caption className="sr-only">Every Kupon version tonight, by when it was built</caption>
        <colgroup>
          <col className="kn-col-at" />
          {kinds.map((k) => (
            <col key={k} />
          ))}
        </colgroup>
        <thead className={phone ? 'kn-thead-sr' : 'kn-fade'}>
          <tr>
            <th scope="col">
              <span className="sr-only">Built at</span>
            </th>
            {kinds.map((k) => (
              <th key={k} scope="col">
                <span className="kh">
                  <KindMark k={k} size={16} />
                  {TITLE[k]}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <RowAndMarks key={r.at} row={r} marks={marksAt(i)} kinds={kinds} cut={cut} lane={(k) => first[k] >= 0 && grid.rows.indexOf(r) >= first[k]} />
          ))}
          {marksAt(rows.length).map((m) => (
            <MarkRow key={m.kind} m={m} span={kinds.length} />
          ))}
        </tbody>
      </table>
    </>
  )
}

function RowAndMarks({
  row,
  marks,
  kinds,
  cut,
  lane,
}: {
  row: Row
  marks: Mark[]
  kinds: NightKind[]
  cut: string | null
  lane: (k: NightKind) => boolean
}) {
  return (
    <>
      {marks.map((m) => (
        <MarkRow key={m.kind} m={m} span={kinds.length} />
      ))}
      <tr className="kn-row">
        <th scope="row" className="kn-at">
          <span className="kn-fade">
            <span className="num t">{clock(row.iso)}</span>
            <span className="kn-st">
              <span>
                <span className="num">{row.stock.priced}</span> of <span className="num">{row.stock.open}</span> games
              </span>
              <span>
                <span className="num">{row.stock.players}</span> players
              </span>
            </span>
          </span>
        </th>
        {kinds.map((k) => {
          const cs = row.cells[k]
          return (
            <td key={k} className={`kn-c${lane(k) ? ' lane' : ''}${cs ? '' : ' is-empty'}`}>
              {cs?.map((c) => <VersionCell key={c.v.id} c={c} cut={cut} />)}
            </td>
          )
        })}
      </tr>
    </>
  )
}

function cellClass(c: Cell): string {
  // the cell's own state on its version box (a look may hold 2-3 of a kind)
  const v = c.v
  return `${v.saved ? ' is-saved' : ''}${v.left_out ? ' is-out' : ''}${c.late ? ' is-late' : ''}${v.same ? ' is-twin' : ''}${!v.legs.length ? ' is-none' : ''}`
}

/** A line across the grid: the cut (a lock and its time), the first tip, Now (gold). */
function MarkRow({ m, span }: { m: Mark; span: number }) {
  const iso = new Date(m.at).toISOString()
  return (
    <tr className={`kn-mark is-${m.kind}`}>
      <th scope="row">
        <span className="lab">
          {m.kind === 'cut' && <LockSimple size={13} weight="fill" aria-hidden="true" />}
          {m.kind === 'now' && <span className="w">Now</span>}
          <span className="num">{clock(iso)}</span>
          {m.kind === 'tip' && <span className="w">first tip</span>}
          {m.kind === 'cut' && <span className="w">cut</span>}
        </span>
      </th>
      <td colSpan={span}>
        {m.kind === 'now' ? <NowLine lying /> : <span className="rule" aria-hidden="true" />}
      </td>
    </tr>
  )
}

/** One version: its tick, its numbers (and how it did, or why the pass left it out), and its picks against the
 *  version before: a pen line under a new pick, a strike through a dropped one. */
function VersionCell({ c, cut }: { c: Cell; cut: string | null }) {
  const v = c.v
  const why = v.left_out ? LEFT_OUT[v.left_out] : null
  const twin = v.same ? (TITLE[v.same as NightKind] ?? v.same) : null
  const nums =
    v.odds != null && v.chance != null ? (
      <span className="nums num">
        {fmtOdds(v.odds)} · {pct(v.chance)}%
      </span>
    ) : null
  const fell = v.left_out === 'odds' || v.left_out === 'chance'
  const said = [
    why ? `left out: ${why.long}` : null,
    c.copyOf ? `copies the one saved at ${clock(c.copyOf.at)}` : null,
    c.drift && !fell ? `at the pass ${fmtOdds(c.drift[0])}, ${pct(c.drift[1])}%` : null,
    twin ? `as ${twin}` : null,
    v.result,
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <div className={`kn-v kn-fade${cellClass(c)}`}>
      <span className={`kn-dot${v.saved ? ' is-saved' : ''}`} data-fly={`v${v.id}`} aria-hidden="true">
        {v.saved && <PenRing seed={v.id} />}
      </span>
      <div className="kn-vb">
        <p className="kn-vh">
          {v.saved && (
            <span className="sv">
              <LockSimple size={13} weight="fill" aria-hidden="true" />
              Saved
            </span>
          )}
          {twin && (
            <span className="tw">
              <Seal kind={v.same!} />
              Same picks
            </span>
          )}
          {!v.legs.length ? (
            <span className="none">{v.why === 'waiting' ? 'No player bets yet' : v.why === 'untrusted' ? 'No fair picks' : "Can't fill"}</span>
          ) : why ? (
            <>
              <span className="struck">
                {nums}
                <PenStrike seed={v.id} />
              </span>
              <span className="kn-why">
                {why.word}
                {fell && v.now && (
                  <>
                    {' '}
                    to <span className="num">{v.left_out === 'odds' ? fmtOdds(v.now[0]) : `${pct(v.now[1])}%`}</span>
                  </>
                )}
                {c.copyOf && (
                  <>
                    {' '}
                    of <span className="num">{clock(c.copyOf.at)}</span>
                  </>
                )}
              </span>
            </>
          ) : (
            <>
              {nums}
              {c.drift && (
                <span className="drift">
                  <span className="num">{pct(c.drift[1])}%</span>
                  {cut && (
                    <>
                      {' '}
                      at <span className="num">{clock(cut)}</span>
                    </>
                  )}
                </span>
              )}
            </>
          )}
          {v.result === 'won' && (
            <span className="res ok">
              <Check size={13} weight="bold" aria-hidden="true" />
              Won
            </span>
          )}
          {v.result === 'lost' && (
            <span className="res no">
              <X size={13} weight="bold" aria-hidden="true" />
              Lost
            </span>
          )}
          {said && <span className="sr-only">, {said}</span>}
        </p>
        {!twin && c.picks.length > 0 && (
          <ul className="kn-picks">
            {c.picks.map((p) => (
              <PickItem key={`${p.state}-${p.leg.game_id}-${p.leg.name}-${p.leg.stat}-${p.leg.n}`} p={p} seed={`${v.id}${p.leg.name}`} />
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function PickItem({ p, seed }: { p: CellPick; seed: string }) {
  const key = pickKey(p.leg)
  const l = p.leg
  const stat = statOf(l.stat)
  const dropped = p.state === 'dropped'
  const res = dropped ? null : l.result
  return (
    <li className={`kn-p is-${p.state}`} data-pick={key}>
      <span className="pk">
        {isMatchLeg(l) ? (
          // a match bet (Highest Confidence): the team's logo where a face would be, "PHI to win", "BOS +4.5"
          <MatchBet bet={l.name} betClass="num bet" />
        ) : (
          <>
            <PlayerInline player={{ id: l.player_id ?? 0, name: l.name, pro_team: l.team }} size={20}>
              {lastName(l.name)}
            </PlayerInline>{' '}
            <span className="num bet">
              {l.n}+ {stat}
            </span>
          </>
        )}
        {p.state === 'new' && <PenUnder seed={seed} />}
        {dropped && <PenStrike seed={seed} />}
      </span>
      {res === 'won' && <Check className="res ok" size={12} weight="bold" aria-hidden="true" />}
      {res === 'lost' && <X className="res no" size={12} weight="bold" aria-hidden="true" />}
      <span className="sr-only">
        {p.state === 'new' ? ', new' : dropped ? ', dropped' : ''}
        {res ? `, ${res}` : ''}
      </span>
    </li>
  )
}

// ---------- the record: said, happened, needed, units by band ----------

export function KuponRecordView({ record, phone }: { record: KuponRecord; phone: boolean }) {
  const [by, setBy] = useState<BandBy>('time')
  // a kind at a time: a Surprise at 15 and a Highest Confidence at 4.5 need very different shares to break even,
  // so a band mixing them could beat its "needed" and still lose money
  const kinds = KINDS.filter((k) => record.rows.some((r) => r.kind === k))
  const [pickKind, setKind] = useState<NightKind>('safe')
  const kind = kinds.includes(pickKind) ? pickKind : (kinds[0] ?? 'safe')
  const rows = useMemo(() => record.rows.filter((r) => r.kind === kind), [record.rows, kind])
  const bands = useMemo(() => bandsOf(rows, by), [rows, by])
  const saved = useMemo(() => savedBand(rows), [rows])
  if (!bands.length) return null
  const keyKind = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = kinds.indexOf(kind)
    const to = e.key === 'ArrowRight' ? (at + 1) % kinds.length : e.key === 'ArrowLeft' ? (at - 1 + kinds.length) % kinds.length : null
    if (to == null) return
    e.preventDefault()
    setKind(kinds[to])
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[to]?.focus()
  }
  const keySeg = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const to: BandBy = by === 'time' ? 'stock' : 'time'
    setBy(to)
    e.currentTarget.querySelector<HTMLButtonElement>(`[data-by="${to}"]`)?.focus()
  }
  return (
    <section className="kr" aria-labelledby="kr-h">
      <div className="kr-head">
        <h3 id="kr-h">
          <i>Kupon</i> record
        </h3>
        <span className="kr-sub">
          <span className="num">{record.nights}</span> nights
        </span>
        <div className="kr-seg" role="tablist" aria-label="Record by" onKeyDown={keySeg}>
          {(['time', 'stock'] as const).map((b) => (
            <button
              key={b}
              type="button"
              role="tab"
              data-by={b}
              aria-selected={by === b}
              tabIndex={by === b ? 0 : -1}
              aria-controls="kr-table"
              onClick={() => setBy(b)}
            >
              {b === 'time' ? 'By Time' : 'By Stock'}
            </button>
          ))}
        </div>
      </div>
      {kinds.length > 1 && (
        <div className="kn-kinds kr-kinds" role="tablist" aria-label="Kupon kind" onKeyDown={keyKind}>
          {kinds.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={k === kind}
              tabIndex={k === kind ? 0 : -1}
              aria-controls="kr-table"
              onClick={() => setKind(k)}
            >
              <KindMark k={k} size={16} />
              <span>{TITLE[k]}</span>
            </button>
          ))}
        </div>
      )}
      <div className={`kr-table${phone ? ' is-phone' : ''}`} id="kr-table" role="table" aria-label={`${TITLE[kind]} Kupon record by ${by}`}>
        {bands.map((b) => (
          <BandRow key={b.key} b={b} />
        ))}
        {saved.n > 0 && <BandRow b={saved} saved />}
      </div>
    </section>
  )
}

/** One band, in words: Said 31% · Won 25% · Needed 22%, how many, and the units (coloured by their sign). */
function BandRow({ b, saved = false }: { b: Band; saved?: boolean }) {
  const sign = b.units > 0.005 ? 'up' : b.units < -0.005 ? 'down' : 'even'
  return (
    <div className={`kr-row is-${sign}${saved ? ' is-saved' : ''}`} role="row">
      <span role="rowheader" className="c-band">
        {saved && <LockSimple size={14} weight="fill" aria-hidden="true" />}
        <span className="bl">{b.label}</span>
      </span>
      <span role="cell" className="c-sums">
        Said <b className="num">{pct(b.said)}%</b>
        <span className="dot"> · </span>
        Won <b className="num won">{pct(b.won)}%</b>
        <span className="dot"> · </span>
        Needed <b className="num">{pct(b.need)}%</b>
      </span>
      <span role="cell" className="c-n">
        <span className="num">{b.n}</span> {b.n === 1 ? 'Kupon' : 'Kupons'}
      </span>
      <span role="cell" className="c-u">
        <b className="num">{unitsSigned(b.units)}</b> units
      </span>
    </div>
  )
}
