import type { BookCut, CutBand } from '../lib/iddaaCompare'
import './PaysBack.css'

/** What each kind of bet pays back (Can 2026-11-22, "books give us small wins and take the larger ones"):
 *  for every 100 staked, what comes back. Game bets by kind, at the middle price of all saved markets;
 *  player rungs by odds band, with one unit on every settled rung at the book's odds. The filled part of
 *  a bar comes back, the hatched part is what the book keeps. Only the odds and the results: no book
 *  chances (Can 2026-12-02). */
export function PaysBack({ cut }: { cut: BookCut }) {
  const kinds = [...cut.markets].sort((a, b) => b.payback - a.payback)
  const bands = cut.bands.filter((b) => b.rungs > 0)
  if (!kinds.length && !bands.length) return null
  const markets = kinds.reduce((s, m) => s + m.markets, 0)
  const rungs = bands.reduce((s, b) => s + b.rungs, 0)
  return (
    <div className="vr-rec-card wide pb">
      <h3>
        What each bet pays back<small>for every 100 staked</small>
      </h3>
      <p className="pb-key" aria-hidden="true">
        <i className="back" /> comes back <i className="kept" /> the book keeps
      </p>
      <div className="pb-halves">
        {kinds.length > 0 && (
          <div className="pb-half">
            <h4>
              Game bets<small>{markets.toLocaleString('en')} markets</small>
            </h4>
            <ul className="pb-rows">
              {kinds.map((m) => (
                <Row key={m.family} label={KIND[m.family] ?? 'Other'} back={m.payback * 100} />
              ))}
            </ul>
          </div>
        )}
        {bands.length > 0 && (
          <div className="pb-half">
            <h4>
              Player rungs, by odds
              <small>{rungs.toLocaleString('en')} settled rungs</small>
            </h4>
            <ul className="pb-rows">
              {bands.map((b) => (
                <Row
                  key={b.odds_from}
                  label={bandName(b)}
                  back={((b.rungs + b.net) / b.rungs) * 100}
                  sub={`${b.hits.toLocaleString('en')} of ${b.rungs.toLocaleString('en')} landed`}
                  num
                />
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}

function Row({ label, back, sub, num = false }: { label: string; back: number; sub?: string; num?: boolean }) {
  const r = Math.round(back)
  const w = `${Math.max(0, Math.min(100, back)).toFixed(1)}%`
  return (
    <li className="pb-row">
      <span className="pb-l">
        <span className={num ? 'num' : undefined}>{label}</span>
        {sub && <small>{sub}</small>}
      </span>
      <span className="pb-bar" role="img" aria-label={`${label}: ${r} back for every 100, the book keeps ${100 - r}`}>
        <i className="back" style={{ width: w }} />
      </span>
      <b className="pb-n num">{r}</b>
    </li>
  )
}

const KIND: Record<string, string> = {
  two_way: 'Two\u2011way lines',
  three_way: 'Three\u2011way result',
  combo: 'Winner + total',
  margin_bands: 'Winning margin',
  top_quarter: 'Top\u2011scoring quarter',
  half_full: 'Half\u2011time / full\u2011time',
  total_ranges: 'Total points range',
}

const odd = (v: number) => String(Number(v.toFixed(2)))

function bandName(b: CutBand): string {
  return b.odds_to == null ? `${odd(b.odds_from)}+` : `${odd(b.odds_from)}–${odd(b.odds_to)}`
}
