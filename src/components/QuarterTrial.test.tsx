import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { QuarterTrial } from './QuarterTrial'

const sums = (bets: number, won: number, returned: number) => ({ bets, won, ours: 0.6, book: 0.5, returned, need: 0.54 })
const rec = {
  all: sums(454, 236, -73.2),
  edge: sums(65, 32, -12.05),
  by_market: { q_total: { all: sums(176, 93, -24.6), edge: sums(22, 12, -2.1) } },
  trial: {
    start: '2026-11-24',
    review: '2026-12-08',
    series: [
      { date: '2026-11-24', bets: 90, won: 47, returned: -14, edge_bets: 13, edge_won: 6, edge_returned: -3.1 },
      { date: '2026-11-25', bets: 90, won: 47, returned: -14, edge_bets: 13, edge_won: 7, edge_returned: -8.95 },
    ],
  },
}

describe('QuarterTrial', () => {
  it('shows the value picks under the break-even line, the dates and the locked Kupon', () => {
    const { container } = render(<QuarterTrial rec={rec} />)
    expect(screen.getByRole('heading', { name: 'Quarter bets On trial' })).toBeInTheDocument()
    expect(container).toHaveTextContent('−12.05')
    expect(container).toHaveTextContent('49% won · 54% needed')
    expect(container).toHaveTextContent('Nov 24')
    expect(container).toHaveTextContent('Dec 8')
    expect(screen.getByTitle('Not in Kupons')).toBeInTheDocument()
    expect(container.querySelectorAll('.qt-dot')).toHaveLength(2)
  })

  it('opens market by market against the book', () => {
    render(<QuarterTrial rec={rec} />)
    const more = screen.getByRole('button', { name: 'Show the record by market and price' })
    fireEvent.click(more)
    expect(more).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Quarter total')).toBeInTheDocument()
    expect(screen.getByText('All picks')).toBeInTheDocument()
    expect(screen.getByLabelText('Needed 54%, ours 60%, won 49%')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'By Odds' }))
    expect(screen.getByRole('button', { name: 'By Odds' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText('Quarter total')).not.toBeInTheDocument()
  })

  it('reads without the trial, and stays away with nothing settled', () => {
    const { container, rerender } = render(<QuarterTrial rec={{ ...rec, trial: null }} />)
    expect(container).toHaveTextContent('−12.05')
    rerender(<QuarterTrial rec={{ ...rec, trial: null, edge: { ...rec.edge, need: null } }} />)
    expect(container).toHaveTextContent('32/65 won')
    rerender(<QuarterTrial rec={{ ...rec, all: sums(0, 0, 0) }} />)
    expect(container).toBeEmptyDOMElement()
  })
})
