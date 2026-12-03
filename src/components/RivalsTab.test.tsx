import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { couponsOf } from '../lib/coupons'
import { linesOf } from '../lib/iddaaCompare'
import type { BookCompare, CompareGame, ComparePlayer } from '../lib/iddaaCompare'
import { RivalsTab } from './RivalsTab'

afterEach(cleanup)

// The night from lib/couponRivals.test: Highest Confidence keeps Embiid 20+, Jokic 28+ and Brunson 22+.
const NOW = new Date('2026-11-22T12:00:00Z')

function scorer(name: string, team: string, rungs: [number, number, number][]): ComparePlayer {
  return {
    name,
    player_id: null,
    team,
    stat: 'pts',
    played: null,
    ladder: [],
    rungs: rungs.map(([n, odd, ours]) => ({ n, odd, book: 0.5, ours, value: null, hit: null })),
    ours: 24,
    book: 22.5,
    actual: null,
    gap: 1.5,
    ours_hit: null,
    book_hit: null,
    closer: null,
  }
}

function game(id: number, away: string, home: string, players: ComparePlayer[]): CompareGame {
  return {
    game_id: id,
    away,
    home,
    tip: '2026-11-23T00:00:00Z',
    checked: '',
    status: 'scheduled',
    away_score: null,
    home_score: null,
    markets: [],
    players,
  }
}

const night = (games: CompareGame[]): BookCompare => ({
  season: 2027,
  day: 35,
  date: '2026-11-22',
  days: [35],
  nights: [{ day: 35, date: '2026-11-22', games: games.length }],
  bands: { pts: 5, reb: 2, ast: 2, stl: 1, blk: 1, three_pm: 1, team_pts: 8, total: 12, margin: 8 },
  look: { checked: null, ok: null, error: null, games: games.length, matched: games.length },
  games,
  tally: [],
})

// Highest Confidence keeps Embiid 20+, Jokic 28+ and Brunson 22+: 1.40 x 2.10 x 1.47 = 4.32 at 30.4%.
const LINES = linesOf(
  night([
    game(1, 'MIA', 'PHI', [
      scorer('Joel Embiid', 'PHI', [
        [20, 1.4, 0.8],
        [25, 1.75, 0.62],
        [30, 2.9, 0.3],
      ]),
    ]),
    game(2, 'LAL', 'DEN', [
      scorer('Nikola Jokic', 'DEN', [
        [22, 1.3, 0.81], // 1.30: too short to use
        [28, 2.1, 0.65],
      ]),
    ]),
    game(3, 'NYK', 'CHA', [
      scorer('Jalen Brunson', 'NYK', [
        [22, 1.47, 0.76],
        [27, 2.2, 0.6],
      ]),
    ]),
    game(7, 'GSW', 'PHX', [
      scorer('Stephen Curry', 'GSW', [[25, 2.0, 0.65]]), // the same chance, 4.12: farther from 4.50
      scorer('Devin Booker', 'PHX', [[27, 2.3, 0.65]]), // the same chance, 4.73: farther too, but nearer than Curry
      scorer('Kevin Durant', 'PHX', [[24, 2.2, 0.6]]), // a lower chance
      scorer('Bradley Beal', 'PHX', [[20, 1.2, 0.9]]), // 1.20: too short to use
      scorer('Ja Morant', 'GSW', [[30, 3.5, 0.6]]), // 7.20 with the other two: out of range
    ]),
  ]),
  NOW,
)

const safe = () => couponsOf(LINES).find((s) => s.spec.kind === 'safe')!.coupon!
const jokic = () => safe().legs.find((l) => l.line.name === 'Nikola Jokic')!

describe('RivalsTab', () => {
  it("lists every bet that could take the slot in the engine's order, each with why it isn't there", () => {
    render(<RivalsTab lines={LINES} coupon={safe()} slot={jokic()} />)
    const list = screen.getByRole('list', { name: /could take this slot/ })
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(7) // Jokic himself, then the six rivals (Embiid 30+ at 30% is under the pools' floor)
    expect(rows[0]).toHaveTextContent('Nikola Jokic')
    expect(rows[1]).toHaveTextContent('Devin Booker')
    expect(rows[1]).toHaveTextContent('Lost The Tie')
    expect(rows[3]).toHaveTextContent('Kevin Durant')
    expect(rows[3]).toHaveTextContent('Worse Swap')
    expect(rows[4]).toHaveTextContent('Same Player')
    expect(rows[6]).toHaveTextContent('Ja Morant')
    expect(rows[6]).toHaveTextContent('Breaks The Range')
    // the bets under the floor have a bin of their own in tonight's field
    expect(screen.getByText('Under 60%')).toBeInTheDocument()
    // an exact tie on chance shares its rank
    expect(within(rows[0]).getByLabelText('Rank =1')).toBeInTheDocument()
    expect(within(rows[1]).getByLabelText('Rank =1')).toBeInTheDocument()
  })

  it('drops a picked rival into the slot and shows what the Kupon was', () => {
    const { container } = render(<RivalsTab lines={LINES} coupon={safe()} slot={jokic()} />)
    expect(container.querySelector('.ic-kw-swap .was')).toHaveTextContent('')
    const durant = screen.getByRole('button', { name: /^Kevin Durant/ })
    fireEvent.click(durant)
    expect(durant).toHaveAttribute('aria-pressed', 'true')
    expect(container.querySelector('.ic-kw-swap .was')).toHaveTextContent('was 4.32')
    fireEvent.click(durant)
    expect(durant).toHaveAttribute('aria-pressed', 'false')
  })
})
