import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { linesOf } from '../lib/iddaaCompare'
import type { BookCompare, CompareGame, CompareMarket, ComparePlayer, Line } from '../lib/iddaaCompare'
import { setPlayerCardHost } from '../lib/playerCard'
import { Kupons } from './Kupons'

// These fixtures were built with game bets on the slips. Game bets are out of the Kupons for now
// (lib/coupons GAME_LEGS); the parts of a slip that draw them (a game leg, the merged Matches Only
// slip) stay, so these tests turn them on and one test below reads the rail as it ships.
const gameBets = vi.hoisted(() => ({ on: true }))
vi.mock('../lib/coupons', async (original) => {
  const m = await original<typeof import('../lib/coupons')>()
  return { ...m, couponsOf: (lines: Line[]) => m.couponsOf(lines, gameBets.on) }
})

afterEach(() => {
  cleanup()
  setPlayerCardHost(null)
  gameBets.on = true
})

const NOW = new Date('2026-11-22T12:00:00Z')

const win = (team: string, ours: number, pick: number, hit: boolean | null = null): CompareMarket => ({
  market: 'winner',
  team,
  book_team: team,
  won: '',
  ours,
  book: 0.6,
  actual: null,
  gap: ours - 0.6,
  ours_hit: hit,
  book_hit: null,
  closer: null,
  odds: [
    { side: 'pick', odd: pick },
    { side: 'other', odd: 2.4 },
  ],
})

const scorer = (name: string, id: number, team: string): ComparePlayer => ({
  name,
  player_id: id,
  team,
  stat: 'pts',
  played: null,
  ladder: [],
  rungs: [{ n: 20, odd: 2.1, book: 0.5, ours: 0.6, value: null, hit: null }],
  ours: 21,
  book: 20.5,
  actual: null,
  gap: 0.5,
  ours_hit: null,
  book_hit: null,
  closer: null,
})

const game = (id: number, away: string, home: string, m: CompareMarket, players: ComparePlayer[] = []): CompareGame => ({
  game_id: id,
  away,
  home,
  tip: '2026-11-23T00:00:00Z',
  checked: '',
  status: 'scheduled',
  away_score: null,
  home_score: null,
  markets: [m],
  players,
})

function night(players = false): BookCompare {
  const games = [
    game(1, 'MIA', 'PHI', win('PHI', 0.78, 1.55)),
    game(2, 'IND', 'NY', win('NY', 0.75, 1.5)),
    game(3, 'BOS', 'ORL', win('BOS', 0.66, 1.8), players ? [scorer('Ann Shooter', 77, 'ORL')] : []),
    game(4, 'SAC', 'HOU', win('HOU', 0.62, 1.7), players ? [scorer('Bo Scorer', 78, 'SAC')] : []),
  ]
  return {
    season: 2027,
    day: 35,
    date: '2026-11-22',
    days: [35],
    nights: [{ day: 35, date: '2026-11-22', games: games.length }],
    bands: { pts: 5, reb: 2, ast: 2, stl: 1, blk: 1, three_pm: 1, team_pts: 8, total: 12, margin: 8 },
    look: { checked: null, ok: null, error: null, games: games.length, matched: games.length },
    games,
    tally: [],
  }
}

/** Last night settled: every game pick won, Ann Shooter's 20+ lost and Bo Scorer sat out. */
function lostAndSatOut(): BookCompare {
  const data = night(true)
  data.games = data.games.map((g) => ({
    ...g,
    status: 'final',
    away_score: 100,
    home_score: 99,
    markets: g.markets.map((m) => ({ ...m, ours_hit: true })),
    players: g.players.map((p) =>
      p.player_id === 77
        ? { ...p, played: true, actual: 12, rungs: (p.rungs ?? []).map((r) => ({ ...r, hit: false })) }
        : { ...p, played: false },
    ),
  }))
  return data
}

const show = (data: BookCompare, onMatch = vi.fn()) =>
  render(<Kupons data={data} lines={linesOf(data, NOW)} onMatch={onMatch} />)

describe("Tonight's Kupons", () => {
  it('heads the section with a visible hint, not a tooltip or the old rules', () => {
    show(night())
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe("Tonight's Kupons")
    expect(screen.getByText("iddaa's bet slips")).toBeTruthy()
    expect(screen.queryByRole('tooltip')).toBeNull()
    expect(screen.queryByText(/How we build them/)).toBeNull()
  })

  it('as it ships: three slips, match bets only on Highest Confidence, which fills before player bets come in', () => {
    gameBets.on = false
    const { container, unmount } = show(night(true))
    const rail = container.querySelector('.ic-ku-rail') as HTMLElement
    expect(rail).toHaveClass('three')
    expect([...rail.children].map((li) => li.id)).toEqual(['ic-ku-safe', 'ic-ku-players', 'ic-ku-surprise'])
    expect(screen.queryByText('Matches Only')).toBeNull()
    const players = container.querySelector('#ic-ku-players') as HTMLElement
    expect(within(players).getAllByRole('listitem')).toHaveLength(2) // Ann Shooter 20+ and Bo Scorer 20+
    unmount()
    // no player bets yet: Highest Confidence from the winner bets, the others wait
    const early = show(night()).container
    expect(within(early.querySelector('#ic-ku-safe') as HTMLElement).getByText('NY to win')).toBeTruthy()
    expect(early.querySelector('#ic-ku-players')).toHaveClass('quiet')
  })

  it('leaves Highest Confidence empty when too few bets are worth their price, the others still fill', () => {
    gameBets.on = false
    const data = night()
    const cheap = (name: string, id: number, team: string): ComparePlayer => ({
      ...scorer(name, id, team),
      rungs: [{ n: 12, odd: 1.6, book: 0.55, ours: 0.6, value: null, hit: null }], // 0.96: under its price
    })
    data.games = data.games.map((g, i) => ({
      ...g,
      markets: g.markets.map((m) => ({ ...m, ours: 0.55 })), // the winner bets under their price too (and under the pools' floor)
      players: i > 0 ? [cheap(`P${i}`, 80 + i, g.home)] : g.players,
    }))
    const { container } = show(data)
    const safe = container.querySelector('#ic-ku-safe') as HTMLElement
    expect(safe).toHaveClass('quiet')
    expect(within(safe).getByText('Too few bets tonight are worth their price.')).toBeInTheDocument()
    expect(container.querySelector('#ic-ku-players')).not.toHaveClass('quiet')
  })

  it('writes the sum under the total odds and shows the probability beside it', () => {
    const { container } = show(night())
    const slip = container.querySelector('#ic-ku-safe') as HTMLElement
    expect(slip.querySelector('.prod')!.textContent).toBe('1.55 × 1.50 × 1.80')
    expect(within(slip).getByText('Total odds')).toBeTruthy()
    expect(within(slip).getByText('Probability')).toBeTruthy()
  })

  it('links a slip to its Kupon and each pick to itself, so the wires above answer', () => {
    const { container } = show(night())
    const slip = container.querySelector('#ic-ku-safe') as HTMLElement
    expect(slip.getAttribute('data-k')).toBe('kupon:safe')
    const leg = slip.querySelector('.ic-ku-legs > li') as HTMLElement
    const id = leg.dataset.ku
    expect(leg.getAttribute('data-h')).toBe(`pick:${id}`)
    expect(leg.getAttribute('data-k')).toMatch(new RegExp(`^pick:${id} game:\\d+ kupon:safe$`))
  })

  it('says the merged slip waits on player bets only while they are still to come', () => {
    const { container, unmount } = show(night())
    expect(within(container.querySelector('#ic-ku-safe') as HTMLElement).getByText('Matches Only')).toBeTruthy()
    expect(screen.getByText('Same picks until player bets come in')).toBeTruthy()
    const players = container.querySelector('#ic-ku-players') as HTMLElement
    expect(players.classList.contains('quiet')).toBe(true)
    expect(players.textContent).toContain('Player bets usually come in after 19:00')
    unmount()

    show(night(true))
    expect(screen.getByText('Same picks tonight')).toBeTruthy()
    expect(screen.queryByText('Same picks until player bets come in')).toBeNull()
  })

  it("opens the match card from a game leg, one button with no ring or popover inside", () => {
    const onMatch = vi.fn()
    show(night(), onMatch)
    const leg = screen.getByRole('button', { name: /^IND @ NY, Match result NY to win.*Opens the match card$/ })
    expect(leg.querySelector('button')).toBeNull()
    expect(leg.querySelector('.ic-ch')!.textContent).toBe('75%') // the engine's own chance
    fireEvent.click(leg)
    expect(onMatch).toHaveBeenCalledWith(2, 'home')
    expect(screen.queryByRole('button', { name: /^Our chance/ })).toBeNull()
  })

  it("opens the player's card from a player leg", () => {
    const open = vi.fn()
    act(() => setPlayerCardHost({ open, prefetch: () => {} }))
    show(night(true))
    fireEvent.click(screen.getByRole('button', { name: /^Ann Shooter, 20\+ points.*Opens its whys$/ }))
    expect(open).toHaveBeenCalledWith(
      { id: 77, name: 'Ann Shooter' },
      { bet: expect.objectContaining({ meta: expect.stringMatching(/^Points · /) }) },
    )
    // The card opens on the bet's Why, then its Rivals, ahead of his game log and news.
    const { bet } = open.mock.calls[0][1]
    expect(bet.tabs.map((t: { id: string }) => t.id)).toEqual(['why', 'rivals'])
  })

  it('keeps a player leg as plain text with no card to open', () => {
    show(night(true))
    expect(screen.queryByRole('button', { name: /Ann Shooter/ })).toBeNull()
    expect(screen.getAllByText('Ann Shooter').length).toBeGreaterThan(0)
  })

  it('swaps the probability for the result once the night is in', () => {
    const data = night()
    const hits: Record<number, boolean> = { 1: true, 2: false, 3: true, 4: true }
    data.games = data.games.map((g) => ({
      ...g,
      status: 'final',
      away_score: 100,
      home_score: 99,
      markets: g.markets.map((m) => ({ ...m, ours_hit: hits[g.game_id] })),
    }))
    const { container } = show(data)
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe("Last night's Kupons")
    const slip = container.querySelector('#ic-ku-safe') as HTMLElement
    // the match bet in the sentence: NY's logo, then "NY to win"
    const lost = within(slip).getAllByText(
      (_, el) => el?.textContent?.replace(/\s+/g, ' ').trim() === 'Lost on NY to win' && !!el.querySelector('.match-bet'),
    )
    expect(lost[lost.length - 1].querySelector('.match-bet img.team-logo')).toBeTruthy()
    expect(within(slip).queryByText('Probability')).toBeNull()
    expect(slip.querySelector('.was')!.textContent).toMatch(/^Probability was ~\d+%$/)
    expect(slip.querySelectorAll('.ic-ku-leg.lost')).toHaveLength(1)
    expect(slip.querySelectorAll('.ic-ku-leg.won')).toHaveLength(2)
  })
  it("fills the page head's spot with how the Kupons stand, and leaves it empty with no Kupon", () => {
    const spot = document.createElement('div')
    document.body.append(spot)
    // no player bets yet: Highest Confidence alone is built (Matches Only is its copy, in the same slip)
    const open = render(<Kupons data={night()} lines={linesOf(night(), NOW)} figures={spot} />)
    const figures = () => [...spot.querySelectorAll('li')].map((f) => f.textContent)
    expect(figures()).toEqual(['1 Kupon alive'])
    open.unmount()
    expect(spot.innerHTML).toBe('')
    // every game pick lost
    const data = night()
    data.games = data.games.map((g) => ({
      ...g,
      status: 'final',
      away_score: 100,
      home_score: 99,
      markets: g.markets.map((m) => ({ ...m, ours_hit: false })),
    }))
    const done = render(<Kupons data={data} lines={linesOf(data, NOW)} figures={spot} />)
    expect(figures()).toEqual(['1 Kupon lost'])
    done.unmount()
    // as it ships, with no player bets and no winner bet worth its price: no Kupon
    gameBets.on = false
    const cheap = night()
    cheap.games = cheap.games.map((g) => ({ ...g, markets: g.markets.map((m) => ({ ...m, ours: 0.55 })) }))
    render(<Kupons data={cheap} lines={linesOf(cheap, NOW)} figures={spot} />)
    expect(spot.innerHTML).toBe('')
    spot.remove()
  })
  it("opens the player's card from the name a Kupon lost on and from a name that sat out", () => {
    const open = vi.fn()
    act(() => setPlayerCardHost({ open, prefetch: () => {} }))
    const { container } = show(lostAndSatOut())
    const lost = [...container.querySelectorAll('.ic-ku-tot .out.no')].find((el) => el.textContent === 'Lost on Shooter 20+')
    expect(lost).toBeTruthy()
    // Each name in a sentence carries a small face that opens the same card.
    expect(lost!.querySelector('.pin .head')).not.toBeNull()
    fireEvent.click(within(lost as HTMLElement).getByRole('button', { name: 'Shooter' }))
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: 77, name: 'Ann Shooter' }))
    const sat = [...container.querySelectorAll('.ic-ku-note')].find((el) => el.textContent?.startsWith('Scorer sat out'))
    expect(sat!.textContent).toBe('Scorer sat out, so iddaa counts that pick at 1.00.')
    expect(sat!.querySelector('.pin .head')).not.toBeNull()
    fireEvent.click(within(sat as HTMLElement).getByRole('button', { name: 'Scorer' }))
    expect(open).toHaveBeenLastCalledWith(expect.objectContaining({ id: 78, name: 'Bo Scorer' }))
  })

  it('keeps the lost-on and sat-out names as plain text with no card to open', () => {
    const { container } = show(lostAndSatOut())
    expect([...container.querySelectorAll('.ic-ku-tot .out.no')].some((el) => el.textContent === 'Lost on Shooter 20+')).toBe(true)
    expect(container.querySelector('.ic-ku-tot button, .ic-ku-note button')).toBeNull()
  })
})

/** Players Only lands on Highest Confidence's picks: three sure scorers beat every game line. */
function twinNight(): BookCompare {
  const sure = (name: string, id: number, team: string): ComparePlayer => ({
    ...scorer(name, id, team),
    rungs: [{ n: 20, odd: 1.65, book: 0.55, ours: 0.76, value: 0.25, hit: null }],
  })
  const data = night()
  data.games = [
    game(1, 'MIA', 'PHI', win('PHI', 0.6, 1.66), [sure('Ann Shooter', 77, 'PHI')]),
    game(2, 'IND', 'NY', win('NY', 0.6, 1.66), [sure('Bo Scorer', 78, 'NY')]),
    game(3, 'BOS', 'ORL', win('BOS', 0.6, 1.66), [sure('Cy Bucket', 79, 'BOS')]),
    game(4, 'SAC', 'HOU', win('HOU', 0.6, 1.66)),
  ]
  return data
}

describe('a Kupon with the same picks as an earlier one', () => {
  it('is printed as its carbon copy: the same rows, the original sealed on the seam, no sentence', () => {
    const { container } = show(twinNight())
    const copy = container.querySelector('#ic-ku-players') as HTMLElement
    expect(copy.querySelector('.ic-ku-picks.copy')).toBeTruthy()
    expect(copy.textContent).not.toMatch(/Same \d picks/)
    const list = within(copy).getByRole('list', { name: 'Players Only, same picks as Highest Confidence' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(3)
    expect(within(copy).getByRole('button', { name: 'Show Highest Confidence' })).toBeTruthy()
    // right after its original in the rail, so a pin joins them
    expect(copy.querySelector('.cc-pin')).toBeTruthy()
    expect(container.querySelector('#ic-ku-safe .cc-stamp')).toBeNull()
  })

  it('pointing at a pick lights both slips and the same pick in the original', () => {
    const { container } = show(twinNight())
    const copy = container.querySelector('#ic-ku-players') as HTMLElement
    const orig = container.querySelector('#ic-ku-safe') as HTMLElement
    const leg = copy.querySelectorAll('.ic-ku-legs > li')[1] as HTMLElement
    fireEvent.pointerOver(leg.querySelector('.ic-ku-leg')!, { pointerType: 'mouse' })
    expect(copy.classList.contains('lit')).toBe(true)
    expect(orig.classList.contains('lit')).toBe(true)
    const twinLeg = orig.querySelector(`[data-ku="${leg.dataset.ku}"]`)!
    expect(twinLeg.classList.contains('lit')).toBe(true)
    expect((container.querySelector('#ic-ku-surprise') as HTMLElement | null)?.classList.contains('lit') ?? false).toBe(false)
    fireEvent.pointerLeave(copy, { pointerType: 'mouse' })
    expect(orig.classList.contains('lit')).toBe(false)
  })

  it('pointing at the seal draws a dotted line to the original, leaving takes it away', () => {
    const { container } = show(twinNight())
    const seal = screen.getByRole('button', { name: 'Show Highest Confidence' })
    expect(container.querySelector('.cc-line')).toBeNull()
    fireEvent.pointerEnter(seal, { pointerType: 'mouse' })
    const line = container.querySelector('.ic-ku-railbox > svg.cc-line')!
    expect(line.getAttribute('aria-hidden')).toBe('true')
    expect(line.querySelector('.cc-ink')?.getAttribute('d')).toMatch(/^M /)
    fireEvent.pointerLeave(seal, { pointerType: 'mouse' })
    expect(container.querySelector('.cc-line')).toBeNull()
  })

  it('the seal brings the original into view and focus', () => {
    const { container } = show(twinNight())
    fireEvent.click(screen.getByRole('button', { name: 'Show Highest Confidence' }))
    expect(document.activeElement).toBe(container.querySelector('#ic-ku-safe h3'))
  })
})
