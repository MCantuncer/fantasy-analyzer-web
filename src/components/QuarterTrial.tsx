import { useId, useState } from 'react'
import type { CSSProperties } from 'react'
import { CaretDown, LockSimple, Ticket } from '@phosphor-icons/react'
import type { QuarterRecord } from '../lib/iddaaCompare'
import { unitsSigned } from '../lib/ourRecord'
import { markRows, markScale, shortDate, waterOf } from '../lib/quarterTrial'
import type { MarkRow } from '../lib/quarterTrial'
import './QuarterTrial.css'

const pct = (v: number) => `${Math.round(v * 100)}%`
const tone = (v: number) => (v > 0 ? 'up' : v < 0 ? 'down' : '')

/** The quarter bets' trial for Kupons, under the Game picks head (Can 2026-11-28: the old one-line
 *  record didn't say what it was or why it was there). The break-even line is the water: the value
 *  picks' running units sink below it or climb above it night by night, from the trial's first day
 *  to the review, where the Kupon they haven't earned yet sits locked on the line. Open: the same
 *  picks market by market, what the book's price said, what we said and what they won. */
export function QuarterTrial({ rec }: { rec: QuarterRecord | null | undefined }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  if (!rec || rec.all.bets === 0) return null
  const trial = rec.trial ?? null
  const water = trial ? waterOf(trial) : null
  const edge = rec.edge
  const rows = markRows(rec)
  const review = trial ? shortDate(trial.review) : null
  const said = `Quarter bets on trial${review ? ` until ${review}` : ''}: value picks won ${edge.won} of ${edge.bets}, ${unitsSigned(edge.returned)} units. Not in Kupons.`
  return (
    <section className={`qt${open ? ' open' : ''}`} aria-label={said}>
      <div className="qt-head">
        <h3 className="qt-t">
          Quarter bets <span>On trial</span>
        </h3>
        {rows.length > 0 && (
          <button
            type="button"
            className="qt-more"
            aria-expanded={open}
            aria-controls={id}
            aria-label={open ? 'Hide the record by market' : 'Show the record by market'}
            onClick={() => setOpen((o) => !o)}
          >
            <CaretDown size={18} weight="bold" aria-hidden="true" />
          </button>
        )}
      </div>
      {water && trial ? (
        <Water water={water} won={edge.won} bets={edge.bets} start={shortDate(trial.start)} review={review ?? ''} />
      ) : (
        <p className="qt-flat">
          <b className={`num ${tone(edge.returned)}`}>{unitsSigned(edge.returned)}</b>
          <span className="num">
            {edge.won}/{edge.bets}
          </span>{' '}
          value picks
          <Kupon />
        </p>
      )}
      {open && rows.length > 0 && <Marks id={id} rows={rows} />}
    </section>
  )
}

function Kupon() {
  return (
    <span className="qt-kupon" title="Not in Kupons">
      <Ticket size={20} aria-hidden="true" />
      <i>
        <LockSimple size={11} weight="bold" aria-hidden="true" />
      </i>
    </span>
  )
}

function Water({
  water,
  won,
  bets,
  start,
  review,
}: {
  water: NonNullable<ReturnType<typeof waterOf>>
  won: number
  bets: number
  start: string
  review: string
}) {
  const clip = useId().replace(/:/g, '')
  const { points, ahead, lo, hi, last } = water
  const y = (v: number) => 8 + ((hi - v) / (hi - lo || 1)) * 84
  const line = y(0)
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${(p.x * 1000).toFixed(1)} ${y(p.v).toFixed(2)}`).join(' ')
  const end = points[points.length - 1]
  const area = `${path} L${(end.x * 1000).toFixed(1)} ${line.toFixed(2)} Z`
  const flip = end.x > 0.62
  return (
    <div className="qt-water" style={{ '--line': `${line}%` } as CSSProperties}>
      <div className="qt-plot">
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <clipPath id={`${clip}a`}>
              <rect x="0" y="0" width="1000" height={line} />
            </clipPath>
            <clipPath id={`${clip}b`}>
              <rect x="0" y={line} width="1000" height={100 - line} />
            </clipPath>
          </defs>
          <path className="qt-area up" d={area} clipPath={`url(#${clip}a)`} />
          <path className="qt-area down" d={area} clipPath={`url(#${clip}b)`} />
          <path className="qt-run up" d={path} pathLength={1} clipPath={`url(#${clip}a)`} />
          <path className="qt-run down" d={path} pathLength={1} clipPath={`url(#${clip}b)`} />
        </svg>
        <i className="qt-surface" aria-hidden="true" />
        {ahead.map((x) => (
          <i key={x} className="qt-tick" style={{ left: `${x * 100}%` }} aria-hidden="true" />
        ))}
        {points.slice(1).map((p) => (
          <i key={p.x} className="qt-dot" style={{ left: `${p.x * 100}%`, top: `${y(p.v)}%` }} aria-hidden="true" />
        ))}
        <i
          className={`qt-plumb ${tone(last)}`}
          style={{ left: `${end.x * 100}%`, top: `${Math.min(line, y(last))}%`, height: `${Math.abs(y(last) - line)}%` }}
          aria-hidden="true"
        />
        <span
          className={`qt-now${flip ? ' flip' : ''}${last > 0 ? ' high' : ''}`}
          style={{ left: `${end.x * 100}%`, top: `${last > 0 ? y(last) : line}%` }}
        >
          <b className={`num ${tone(last)}`}>{unitsSigned(last)}</b>
          <small>
            <span className="num">
              {won}/{bets}
            </span>{' '}
            value picks
          </small>
        </span>
        <span className="qt-gate" style={{ top: `${line}%` }}>
          <Kupon />
        </span>
      </div>
      <div className="qt-days" aria-hidden="true">
        <span className="num">{start}</span>
        <span className="num">{review}</span>
      </div>
    </div>
  )
}

function Marks({ id, rows }: { id: string; rows: MarkRow[] }) {
  const [lo, hi] = markScale(rows)
  const x = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`
  return (
    <div className="qt-marks" id={id}>
      {rows.map((r, i) => {
        const book = r.s.book ?? r.won
        const ours = r.s.ours ?? r.won
        const t = tone(r.s.returned)
        const beat = r.won >= book ? 'up' : 'down' // the marks: did they win as often as the book's price said
        return (
          <div key={r.key} className={`qt-mk${i === 0 ? ' lead' : ''}${r.key === 'all' ? ' all' : ''}`}>
            <span className="qt-mk-n">{r.label}</span>
            <span className="qt-mk-g" aria-label={`Book ${pct(book)}, ours ${pct(ours)}, won ${pct(r.won)}`}>
              <i className="track" />
              <i
                className="claim"
                style={{ left: x(Math.min(book, ours)), width: `calc(${x(Math.max(book, ours))} - ${x(Math.min(book, ours))})` }}
              />
              <i
                className={`gap ${beat}`}
                style={{ left: x(Math.min(book, r.won)), width: `calc(${x(Math.max(book, r.won))} - ${x(Math.min(book, r.won))})` }}
              />
              <i className="book" style={{ left: x(book) }} />
              <i className="ours" style={{ left: x(ours) }} />
              <i className={`won ${beat}`} style={{ left: x(r.won) }} />
              {i === 0 && (
                <>
                  <em className="lb lb-book" style={{ left: x(book) }}>
                    Book <b className="num">{pct(book)}</b>
                  </em>
                  <em className="lb lb-ours" style={{ left: x(ours) }}>
                    Ours <b className="num">{pct(ours)}</b>
                  </em>
                  <em className="lb lb-won" style={{ left: x(r.won) }}>
                    Won <b className="num">{pct(r.won)}</b>
                  </em>
                </>
              )}
            </span>
            <span className="qt-mk-c num">
              <b>{r.s.won}</b>/{r.s.bets}
            </span>
            <b className={`qt-mk-u num ${t}`}>{unitsSigned(r.s.returned)}</b>
          </div>
        )
      })}
    </div>
  )
}
