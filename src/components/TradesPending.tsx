import type { ReactNode } from 'react'
import { Target } from '@phosphor-icons/react'
import { percent } from '../lib/progress'
import { WaitingPart } from './Waiting'
import './TradesPending.css'

/** Where the run is while the page shows free agents and trades are still screened. */
export interface TradesStatus {
  progress: number
  /** False once the run has stopped without finishing (it failed or was cancelled). */
  running: boolean
}

function Status({ status, onRetry }: { status: TradesStatus; onRetry: () => void }) {
  if (!status.running) {
    return (
      <p className="tp-status small" role="status">
        <span className="muted">Trades didn't finish.</span>{' '}
        <button type="button" className="link" onClick={onRetry}>
          Try again
        </button>
      </p>
    )
  }
  return (
    <div className="tp-status small" role="status">
      <span className="muted tp-what">Screening trades</span>
      <span className="tnum tp-pct">{percent(status.progress)}</span>
    </div>
  )
}

/** The trade list's place while trades are screened: its heading, where the run is, and the stage its rows will stand on. */
export function TradesPending({ status, onRetry }: { status: TradesStatus; onRetry: () => void }) {
  return (
    <section className="card flush trades-panel tp-panel" aria-labelledby="trades-title" aria-busy={status.running}>
      <div className="card-head">
        <h2 id="trades-title" data-part-lamp="">
          Trades to offer
        </h2>
        <Status status={status} onRetry={onRetry} />
      </div>
      {status.running && <WaitingPart className="tp-wait" />}
    </section>
  )
}

/**
 * Best Move weighs trades against free agents, so it waits for the trades: the lead's shell with
 * where the run is, the stage the move will stand on, and the season band (``foot``) already in place.
 * Without a ``status`` it is the shell alone (the sample page, while another team's move loads).
 */
export function BestMovePending({
  status,
  onRetry,
  foot,
}: {
  status?: TradesStatus
  onRetry?: () => void
  foot?: ReactNode
}) {
  const running = status?.running ?? true
  return (
    <section className="card best mvl mvl-wait" aria-labelledby="tp-best-title" aria-busy={running}>
      <div className="mvl-grid">
        <div className="mvl-move">
          <header className="mvl-h">
            <h2 className="mvl-title" id="tp-best-title" data-part-lamp="">
              <Target size={20} aria-hidden="true" />
              Best move
            </h2>
            {status && onRetry && <Status status={status} onRetry={onRetry} />}
          </header>
          {running && <WaitingPart className="tp-best-wait" />}
        </div>
        {foot}
      </div>
    </section>
  )
}
