import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COUPONS } from '../lib/coupons'
import type { Coupon, CouponKind, CouponSlot, Leg } from '../lib/coupons'
import { setStagedGame, useShownGame } from '../lib/gameStage'
import type { CompareGame, Line, QuarterBet } from '../lib/iddaaCompare'
import { setPlayerCardHost } from '../lib/playerCard'
import { KuponWires } from './KuponWires'

const game = (id: number, away: string, home: string, tip: string, status: CompareGame['status'] = 'scheduled'): CompareGame => ({
  game_id: id,
  away,
  home,
  tip,
  checked: '',
  status,
  away_score: status === 'final' ? 116 : null,
  home_score: status === 'final' ? 91 : null,
  markets: [],
  players: [],
})

// given out of order: the board puts them in tip order
const GAMES = [
  game(3, 'POR', 'PHX', '2026-11-29T02:30:00Z'),
  game(1, 'ORL', 'WSH', '2026-11-28T22:00:00Z', 'final'),
  game(2, 'BKN', 'CHA', '2026-11-29T00:00:00Z', 'live'),
]

const leg = (id: string, name: string, playerId: number, gameId: number, result: Leg['result'], bet = '15+'): Leg => ({
  id,
  line: { name, playerId, team: 'ORL', actual: result ? 22 : null, game: GAMES.find((g) => g.game_id === gameId)! } as Line,
  kind: 'player',
  stat: 'PTS',
  gameId,
  bet,
  at: 15,
  odd: 1.74,
  chance: 0.6,
  result,
})

const slot = (kind: CouponKind, legs: Leg[] | null, why: CouponSlot['why'] = null): CouponSlot => {
  const spec = COUPONS.find((c) => c.kind === kind)!
  if (!legs) return { spec, coupon: null, alts: [], why, same: null }
  const lost = legs.some((l) => l.result === 'lost')
  const open = legs.some((l) => l.result == null)
  const coupon = { spec, legs, listed: 4.03, odds: 4.03, chance: 0.3, result: lost ? 'lost' : open ? null : 'won' } as Coupon
  return { spec, coupon, alts: [], why: null, same: null }
}

const SLOTS = [
  slot('safe', [leg('bane', 'Desmond Bane', 11, 1, 'won'), leg('white', 'Coby White', 12, 2, 'won', '20+')]),
  slot('players', [leg('bane', 'Desmond Bane', 11, 1, 'won'), leg('black', 'Anthony Black', 13, 1, 'lost')]),
  slot('surprise', null, 'short'),
]

/** A game line with a bet on it, settled or not. */
const BET: Partial<Record<Line['stat'], [string, number]>> = { MAR: ['ORL −4.5', 1.85], TOT: ['Over 219.5', 1.9], WIN: ['ORL to win', 1.45] }
const pick = (gameId: number, stat: Line['stat'], hit: boolean | null) => {
  const g = GAMES.find((x) => x.game_id === gameId)!
  const [label, odd] = BET[stat]!
  // the handicap and the total as the final 116-91 gave them
  const actual = hit == null ? null : stat === 'TOT' ? 207 : 25
  return { kind: 'game', stat, game: g, team: g.away, other: g.home, barem: { label, odd }, oursHit: hit, actual } as Line
}

const LINES = [pick(1, 'MAR', true), pick(1, 'TOT', false), pick(1, 'WIN', true), pick(3, 'WIN', null)]

function Asked() {
  return <output>{useShownGame()?.id ?? 'none'}</output>
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-29T01:00:00Z'))
  setPlayerCardHost({ open: vi.fn(), close: vi.fn() } as never)
})

afterEach(() => {
  cleanup()
  setPlayerCardHost(null)
  act(() => setStagedGame(null))
  vi.useRealTimers()
})

const board = () => screen.getByRole('region', { name: "Kupons across the night's games" })

describe('KuponWires', () => {
  it('heads a column for each game in tip order, saying where it stands', () => {
    render(<KuponWires games={GAMES} lines={LINES} slots={SLOTS} />)
    const heads = within(board()).getAllByRole('button', { name: / at / })
    expect(heads.map((h) => h.textContent)).toEqual(['ORL @ WSHFinal 116-91', 'BKN @ CHALive', expect.stringMatching(/^POR @ PHX\d\d:\d\d$/)])
    expect(heads.map((h) => h.getAttribute('aria-label'))).toEqual([
      'ORL at WSH, final 116-91',
      'BKN at CHA, live',
      expect.stringMatching(/^POR at PHX, tips \d\d:\d\d$/),
    ])
  })

  it('puts a game on the Game picks stage from its head, and lights the column of the game on stage', () => {
    render(
      <>
        <KuponWires games={GAMES} lines={LINES} slots={SLOTS} />
        <Asked />
      </>,
    )
    expect(board().querySelector('.kw-beam')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /POR at PHX/ }))
    expect(screen.getByRole('status').textContent).toBe('3')
    act(() => setStagedGame(3))
    expect(screen.getByRole('button', { name: /POR at PHX/ }).getAttribute('aria-pressed')).toBe('true')
    expect(board().querySelector('.kw-beam')).toBeTruthy()
    // the third column of three
    expect(board().style.getPropertyValue('--kw-sel')).toBe('2')
  })

  it('strings each Kupon through its picks, by name, with what the game gave them', () => {
    render(<KuponWires games={GAMES} lines={LINES} slots={SLOTS} />)
    const safe = within(board()).getByRole('group', { name: 'Highest Confidence' })
    expect(safe.getAttribute('data-is')).toBe('won')
    expect([...safe.querySelectorAll('.kw-pk')].map((p) => p.querySelector('.kw-lb')!.textContent)).toEqual([
      'Bane 15+ pts22 pts, won',
      'White 20+ pts22 pts, won',
    ])
    expect(within(safe).getByRole('button', { name: 'Bane' })).toBeTruthy()
    expect(safe.querySelector('.kw-tot')!.textContent).toBe('4.03Won')
    const players = within(board()).getByRole('group', { name: 'Players Only' })
    expect(players.getAttribute('data-is')).toBe('lost')
    expect([...players.querySelectorAll('.kw-pk')].map((p) => p.getAttribute('data-state'))).toEqual(['hit', 'miss'])
    expect([...players.querySelectorAll('.kw-wr')].map((w) => w.getAttribute('data-kind'))).toEqual(['run', 'dead'])
    expect(players.querySelector('.kw-tot')!.textContent).toBe('4.03Lost')
  })

  it("links a Kupon's name, its picks and their games: pointing at one keeps the others lit", () => {
    render(<KuponWires games={GAMES} lines={LINES} slots={SLOTS} />)
    const players = within(board()).getByRole('group', { name: 'Players Only' })
    expect(players.getAttribute('data-k')).toBe('kupon:players')
    expect(players.querySelector('.kw-nm')!.getAttribute('data-h')).toBe('kupon:players')
    const black = players.querySelector('.kw-pk[data-leg="black"]')!
    expect(black.getAttribute('data-h')).toBe('pick:black')
    expect(black.getAttribute('data-k')!.split(' ')).toEqual(['pick:black', 'game:1', 'kupon:players'])
    // the game's head points at its game alone, and stays lit with every pick and Kupon played in it
    const head = within(board()).getAllByRole('button', { name: / at / })[0]
    expect(head.getAttribute('data-h')).toBe('game:1')
    expect(head.getAttribute('data-k')!.split(' ')).toEqual(['game:1', 'pick:bane', 'kupon:safe', 'kupon:players', 'pick:black'])
  })

  it('rings the pick that landed the first Kupon to come in, and only that one', () => {
    render(<KuponWires games={GAMES} lines={LINES} slots={SLOTS} />)
    const rings = board().querySelectorAll('.pen-ring')
    expect(rings).toHaveLength(1)
    expect(rings[0].closest('.kw-pk')!.getAttribute('data-leg')).toBe('white')
  })

  it('keeps a Kupon the night could not fill as a hollow wire', () => {
    render(<KuponWires games={GAMES} lines={LINES} slots={SLOTS} />)
    const surprise = within(board()).getByRole('group', { name: 'Surprise' })
    expect(surprise.getAttribute('data-is')).toBe('none')
    expect([...surprise.querySelectorAll('.kw-wr')].map((w) => w.getAttribute('data-kind'))).toEqual(['ghost'])
    expect(surprise.querySelector('.kw-tot')!.textContent).toBe('Not tonight')
  })

  it("shows each game's own picks at the foot: a mark a bet, the count once they are settled", () => {
    render(<KuponWires games={GAMES} lines={LINES} slots={SLOTS} />)
    const cells = [...within(board()).getByRole('group', { name: 'Game picks' }).querySelectorAll('.kw-cell')]
    expect(cells.map((c) => [...c.querySelectorAll('.kw-ms .kw-mk')].map((m) => m.getAttribute('data-state')))).toEqual([
      ['hit', 'miss', 'hit'],
      [],
      ['wait'],
    ])
    expect(cells.map((c) => c.querySelector(':scope > .num')?.textContent ?? '')).toEqual(['2 of 3', '', '1 bet'])
  })

  it("spells a game's picks out under its marks: the market, the bet, and what the game gave it", () => {
    render(<KuponWires games={GAMES} lines={LINES} slots={SLOTS} />)
    const foot = within(board()).getByRole('group', { name: 'Game picks' })
    const done = within(foot).getByRole('button', { name: /^Game picks, ORL @ WSH/ })
    expect(done.querySelector('.kw-sh-h')!.textContent).toBe('ORL @ WSHFinal 116-91')
    expect([...done.querySelectorAll('.kw-sh-r')].map((r) => [r.getAttribute('data-state'), r.textContent])).toEqual([
      ['hit', 'HandicapORL −4.5Got ORL −25'],
      ['miss', 'Total pointsOver 219.5Got 207'],
      ['hit', 'Match resultORL to winGot ORL −25'],
    ])
    expect(done.getAttribute('aria-label')).toBe(
      'Game picks, ORL @ WSH: Handicap ORL −4.5, won, got ORL −25; Total points Over 219.5, lost, got 207; Match result ORL to win, won, got ORL −25',
    )
    // still to tip: the price stands where the result will
    const open = within(foot).getByRole('button', { name: /^Game picks, POR @ PHX/ })
    expect(open.querySelector('.kw-sh-r')!.textContent).toBe('Match resultORL to winOdds 1.45')
    // a game with no pick is no button
    expect(within(foot).queryByRole('button', { name: /BKN @ CHA/ })).toBeNull()
  })

  it("puts a game on the stage from its picks at the foot", () => {
    render(
      <>
        <KuponWires games={GAMES} lines={LINES} slots={SLOTS} />
        <Asked />
      </>,
    )
    fireEvent.click(screen.getByRole('button', { name: /^Game picks, POR @ PHX/ }))
    expect(screen.getByRole('status').textContent).toBe('3')
  })

  it("says the night's count of game picks under the foot row's name when the page gives it", () => {
    render(<KuponWires games={GAMES} lines={LINES} slots={SLOTS} picksNote={<>4 bets</>} />)
    const foot = within(board()).getByRole('group', { name: 'Game picks' })
    expect(foot.querySelector('.kw-nm')!.textContent).toBe('Game picks4 bets')
  })

  it("tags a game still to finish with its best quarter value, as the list of matches did", () => {
    const quarter = (edge: number, hit: boolean | null = null) => ({ market: 'q_total', period: 1, line: 56.5, ours: 58, sides: [], pick: 'over', edge, actual: null, result: null, hit }) as QuarterBet
    const games = GAMES.map((g) => (g.game_id === 3 ? { ...g, quarters: [quarter(0.06), quarter(0.14), quarter(-0.2)] } : g))
    render(<KuponWires games={games} lines={LINES} slots={SLOTS} />)
    const cell = [...within(board()).getByRole('group', { name: 'Game picks' }).querySelectorAll('.kw-cell')][2]
    // its one game bet, then a small mark for each of the two quarter bets with value
    expect([...cell.querySelectorAll('.kw-ms .kw-mk')].map((m) => m.className)).toEqual(['kw-mk', 'kw-mk kw-q', 'kw-mk kw-q'])
    expect(cell.querySelector(':scope > .num')!.textContent).toBe('3 bets +0.14')
    // the quarter bets are spelled out after the game's own, each by its quarter
    expect([...cell.querySelectorAll('.kw-sh-r')].map((r) => r.textContent).slice(1)).toEqual([
      '1st quarter totalOver 56.5',
      '1st quarter totalOver 56.5',
    ])
  })

  it('stands Now after the games that have tipped, and draws nothing with no game', () => {
    const { unmount } = render(<KuponWires games={GAMES} lines={LINES} slots={SLOTS} />)
    expect(board().style.getPropertyValue('--kw-now')).toBe('2')
    expect(board().querySelector('.kw-now')!.getAttribute('data-state')).toBe('live')
    unmount()
    const { container } = render(<KuponWires games={[]} lines={[]} slots={[]} />)
    expect(container.innerHTML).toBe('')
  })
})
