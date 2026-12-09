import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COUPONS, gamePools } from '../lib/coupons'
import type { Coupon, CouponKind, CouponSlot, Leg } from '../lib/coupons'
import { setStagedGame, useShownGame } from '../lib/gameStage'
import type { CompareGame, Line } from '../lib/iddaaCompare'
import { setPlayerCardHost } from '../lib/playerCard'
import { fitSteps, shortName } from '../lib/kuponWires'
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
const G = (id: number) => GAMES.find((g) => g.game_id === id)!

/** A player's points ladder: [rung, odds, our chance]. Settled games give `actual`. */
const player = (id: number, name: string, gameId: number, rungs: [number, number, number][], actual: number | null = null) =>
  ({
    id: `p${id}`,
    kind: 'player',
    stat: 'PTS',
    name,
    playerId: id,
    team: G(gameId).away,
    ours: null,
    book: null,
    game: G(gameId),
    rungs: rungs.map(([n, odd, ours]) => ({ n, odd, ours, book: 1 / odd, value: ours * odd - 1, hit: null })),
    played: null,
    actual,
  }) as unknown as Line

/** A match bet our model prices: its label, odds and our chance. */
const match = (gameId: number, stat: Line['stat'], label: string, odd: number, sure: number) =>
  ({
    id: `g${gameId}${stat}`,
    kind: 'game',
    stat,
    game: G(gameId),
    team: G(gameId).away,
    other: G(gameId).home,
    barem: { label, odd, at: 0, sure },
    oursHit: null,
    actual: null,
  }) as unknown as Line

const LINES = [
  // ORL @ WSH, final: three players, two make the pool. Bane's 15+ is his best value under 2.15; his 25+ at 3.1 is
  // a Surprise rung, never the pool's
  player(11, 'Desmond Bane', 1, [[15, 1.74, 0.7], [25, 3.1, 0.4]], 22),
  player(13, 'Anthony Black', 1, [[10, 1.6, 0.61]], 8),
  player(14, 'Jonathan Isaac', 1, [[6, 1.5, 0.6]], 9),
  match(1, 'WIN', 'ORL to win', 1.45, 0.72),
  match(1, 'MAR', 'ORL −4.5', 1.85, 0.6),
  match(1, 'TOT', 'Over 219.5', 1.9, 0.61),
  // BKN @ CHA, live: one player
  player(12, 'Coby White', 2, [[20, 1.8, 0.62]]),
  // POR @ PHX: the book has no player bets yet, only its total
  match(3, 'TOT', 'Under 231.5', 1.88, 0.62),
]

const POOLS = gamePools(LINES)
const pooled = (gameId: number, name: string) => POOLS.get(gameId)!.players.find((l) => l.line.name === name)!
const BANE = pooled(1, 'Desmond Bane')
const BLACK = pooled(1, 'Anthony Black')
const WHITE = pooled(2, 'Coby White')
const surprise = (id: string, base: Leg, bet: string, odd: number): Leg => ({ ...base, id, bet, at: parseInt(bet), odd, chance: 0.4, result: null })

const slot = (kind: CouponKind, legs: Leg[] | null, why: CouponSlot['why'] = null): CouponSlot => {
  const spec = COUPONS.find((c) => c.kind === kind)!
  if (!legs) return { spec, coupon: null, alts: [], why, same: null }
  const lost = legs.some((l) => l.result === 'lost')
  const open = legs.some((l) => l.result == null)
  const coupon = { spec, legs, listed: 4.03, odds: 4.03, chance: 0.3, result: lost ? 'lost' : open ? null : 'won' } as Coupon
  return { spec, coupon, alts: [], why: null, same: null }
}

const SLOTS = [
  slot('safe', [BANE, WHITE]),
  slot('players', [BANE, BLACK]),
  slot('surprise', [surprise('bane-25', BANE, '25+', 3.1)]),
]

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

const board = () => screen.getByRole('region', { name: "Each game's picks and the Kupons built from them" })
const stubs = () => [...within(board()).getByRole('group', { name: 'Game picks' }).querySelectorAll<HTMLElement>('.kw-stub')]
const names = (el: Element) => [...el.querySelectorAll('.kw-pk-nm')].map((n) => n.textContent)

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

  it("holds each game's own pool: its two best player picks, then its side bet and its total", () => {
    render(<KuponWires games={GAMES} lines={LINES} slots={SLOTS} />)
    const [orl, bkn, por] = stubs()
    // Isaac (1.50 x 60%) is third in ORL @ WSH, under Bane (1.74 x 70%) and Black (1.60 x 61%)
    expect(names(orl.querySelector('.kw-pl')!)).toEqual(['Bane', 'Black'])
    expect([...orl.querySelectorAll('.kw-pk-bt')].map((b) => b.textContent)).toEqual(['15+ pts', '10+ pts'])
    // the winner (never the handicap, though ORL −4.5 pays more for our chance), then the total
    expect([...orl.querySelectorAll('.kw-mb-bt')].map((b) => b.textContent)).toEqual(['ORL to win', 'Over 219.5'])
    expect(names(bkn)).toEqual(['White'])
    // a game the book has no player bets on says so, and still shows its match bets
    expect(names(por)).toEqual([])
    expect(within(por).getByText('No player bets yet')).toBeTruthy()
    expect([...por.querySelectorAll('.kw-mb-bt')].map((b) => b.textContent)).toEqual(['Under 231.5'])
  })

  it('shows no pick we call under 60%: the stub says none is strong enough, and a weak match bet is left out', () => {
    // Coby White's 20+ at 55% and the POR @ PHX total at 56% (Can 2026-12-03: "eliminate weak ones", "we can go with 60%")
    const lines = LINES.map((l) =>
      l.id === 'p12' ? player(12, 'Coby White', 2, [[20, 1.8, 0.55]]) : l.id === 'g3TOT' ? match(3, 'TOT', 'Under 231.5', 1.88, 0.56) : l,
    )
    render(<KuponWires games={GAMES} lines={lines} slots={[slot('players', [BANE, BLACK])]} />)
    const [, bkn, por] = stubs()
    expect(names(bkn)).toEqual([])
    // the book does price him: not "No player bets yet"
    expect(within(bkn).getByText('None at 60%+')).toBeTruthy()
    expect(within(por).getByText('No player bets yet')).toBeTruthy()
    expect(por.querySelectorAll('.kw-mb')).toHaveLength(0)
  })

  it('draws our chance against the price, gold only when the odds pay what our chance says they should', () => {
    render(<KuponWires games={GAMES} lines={LINES} slots={SLOTS} />)
    const bane = stubs()[0].querySelector('.kw-pk')!
    const bar = bane.querySelector('.kw-cb')!
    expect((bar.querySelector('i') as HTMLElement).style.width).toBe('70%')
    // the tick sits at what 1.74 needs: 57.5%
    expect((bar.querySelector('s') as HTMLElement).style.left).toBe('57.5%')
    expect(bar.hasAttribute('data-worth')).toBe(true)
    // value under 1: Black 1.60 x 61% = 0.98 is no gold
    expect(stubs()[0].querySelectorAll('.kw-pk')[1].querySelector('.kw-cb')!.hasAttribute('data-worth')).toBe(false)
  })

  it('marks a pick in its stub with each Kupon that took it', () => {
    render(<KuponWires games={GAMES} lines={LINES} slots={SLOTS} />)
    const marks = (el: Element) => [...el.querySelectorAll('.kw-pk-mk [data-kp]')].map((m) => m.getAttribute('data-kp'))
    const [bane, black] = stubs()[0].querySelectorAll('.kw-pk')
    expect(marks(bane)).toEqual(['safe', 'players'])
    expect(marks(black)).toEqual(['players'])
    expect(bane.querySelector('.sr-only')!.textContent).toContain('on Highest Confidence and Players Only')
  })

  it("hangs each Kupon's picks on its wire under their game, and a pick both took once, between the two", () => {
    render(<KuponWires games={GAMES} lines={LINES} slots={SLOTS} />)
    const hung = [...board().querySelectorAll('.kw-hang')].map((h) => [h.getAttribute('data-on'), h.querySelector('.kw-pk')!.getAttribute('data-leg')])
    expect(hung).toEqual(
      expect.arrayContaining([
        ['both', BANE.id],
        ['players', BLACK.id],
        ['safe', WHITE.id],
      ]),
    )
    expect(hung).toHaveLength(3)
    // each hangs from its stub on a string; Surprise's picks are not strung
    expect(board().querySelectorAll('.kw-str')).toHaveLength(3)
    expect(board().querySelector('.kw-wild .kw-str')).toBeNull()
    // the wires name their Kupons, and run to their totals
    expect([...board().querySelectorAll('.kw-hangs .kw-nm b')].map((b) => b.textContent)).toEqual(['Highest Confidence', 'Players Only'])
    expect([...board().querySelectorAll('.kw-hangs .kw-tot')].map((t) => t.textContent)).toEqual(['Total odds4.0330% to land', '4.03Lost'])
  })

  it("links a game's stub with its picks and the Kupons that took them", () => {
    render(<KuponWires games={GAMES} lines={LINES} slots={SLOTS} />)
    const orl = stubs()[0]
    expect(orl.getAttribute('data-k')!.split(' ')).toEqual(
      expect.arrayContaining(['game:1', `pick:${BANE.id}`, 'kupon:safe', 'kupon:players', `pick:${BLACK.id}`]),
    )
    const bane = orl.querySelector('.kw-pk')!
    expect(bane.getAttribute('data-h')).toBe(`pick:${BANE.id}`)
    expect(bane.getAttribute('data-k')!.split(' ')).toEqual([`pick:${BANE.id}`, 'kupon:safe', 'kupon:players'])
  })

  it('gives Surprise a lane of its own with any pick, and a hollow one the night could not fill', () => {
    const { unmount } = render(<KuponWires games={GAMES} lines={LINES} slots={SLOTS} />)
    const lane = board().querySelector('.kw-wild')!
    expect([...lane.querySelectorAll('.kw-pk-bt')].map((b) => b.textContent)).toEqual(['25+ pts'])
    expect(lane.querySelector('.kw-nm b')!.textContent).toBe('Surprise')
    unmount()
    render(<KuponWires games={GAMES} lines={LINES} slots={[...SLOTS.slice(0, 2), slot('surprise', null, 'short')]} />)
    const empty = board().querySelector('.kw-wild')!
    expect(empty.getAttribute('data-is')).toBe('none')
    expect(empty.querySelector('.kw-tot')!.textContent).toBe('Not tonight')
  })

  it('rings the total of the first Kupon to come in, and only that one', () => {
    const won = [slot('safe', [{ ...BANE, result: 'won' }]), slot('players', [{ ...BANE, result: 'won' }, BLACK]), slot('surprise', null, 'short')]
    render(<KuponWires games={GAMES} lines={LINES} slots={won} />)
    const rings = board().querySelectorAll('.pen-ring')
    expect(rings).toHaveLength(1)
    expect(rings[0].closest('.kw-tot')!.textContent).toBe('Total odds4.03Won')
  })

  it("says the night's count of game picks under the pools' name when the page gives it", () => {
    render(<KuponWires games={GAMES} lines={LINES} slots={SLOTS} picksNote={<>4 bets</>} />)
    expect(within(board()).getByRole('group', { name: 'Game picks' }).querySelector('.kw-nm')!.textContent).toBe('Game picks4 bets')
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

describe('a pick card name (Can 2026-12-01: "Couldn\'t fit Kentavious Caldwell-Pope")', () => {
  it('carries the last name and steps down until it fits; only a hyphenated name may take two lines', () => {
    expect(shortName('Kentavious Caldwell-Pope')).toBe('Caldwell-Pope')
    expect(shortName('Jaren Jackson Jr.')).toBe('Jackson Jr.')
    expect(fitSteps('Caldwell-Pope')).toEqual(['', 'sm', 'xs', 'two'])
    expect(fitSteps('Antetokounmpo')).toEqual(['', 'sm', 'xs'])
  })
})
