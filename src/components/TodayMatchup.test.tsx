import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { DayLineup, LineupSpot, ScoreDay } from '../api/client'
import { setPlayerCardHost } from '../lib/playerCard'
import type { TodayData } from '../lib/todayData'
import { game, line } from '../test/fixtures'
import { TodayLoading, TodayMatchup } from './TodayMatchup'

beforeEach(() => act(() => setPlayerCardHost({ open: () => {}, prefetch: () => {} })))
afterEach(() => {
  cleanup()
  setPlayerCardHost(null)
})

const spot = (player_id: number, name: string, slot: string, game_id: number | null, over: Partial<LineupSpot> = {}): LineupSpot => ({
  player_id,
  name,
  pro_team_id: 10,
  slot,
  slot_id: 0,
  starting: slot !== 'BE' && slot !== 'IR',
  injury_status: 'ACTIVE',
  game_id,
  eligible: ['G', 'UTIL'],
  ...over,
})

const scores = (quiet = false): ScoreDay => ({
  league_id: 1,
  season: 2027,
  day: 41,
  date: '2026-11-29',
  live: !quiet,
  updated_at: '2026-11-29T21:29:00Z',
  complete: true,
  days: [],
  week: [],
  games: quiet
    ? [game({ id: 1, status: 'scheduled' }), game({ id: 2, status: 'scheduled' }), game({ id: 3, status: 'scheduled' })]
    : [
        game({
          id: 1,
          status: 'final',
          lines: [
            line({ player_id: 1, name: 'Keyonte George', minutes: 30, pts: 13, reb: 5, ast: 4 }),
            line({ player_id: 7, name: 'Anthony Black', minutes: 28, pts: 14, reb: 3, ast: 5, tpm: 2, stl: 0, blk: 0 }),
          ],
        }),
        game({
          id: 2,
          status: 'live',
          clock: 'Q1 11:42',
          lines: [
            line({ player_id: 2, name: 'Amen Thompson', minutes: 1, pts: 0, reb: 0 }),
            line({ player_id: 20, name: 'Jalen Brunson', minutes: 6, pts: 9, reb: 1 }),
          ],
        }),
        game({ id: 3, status: 'scheduled', start: '2026-11-30T03:30:00Z' }),
      ],
})

const lineup = (team_id: number, spots: LineupSpot[], open_slots: string[] = []): DayLineup => ({
  league_id: 1,
  season: 2027,
  team_id,
  day: 41,
  date: '2026-11-29',
  spots,
  open_slots,
  fetched_at: '2026-11-29T21:29:00Z',
})

const data = (opts: { quiet?: boolean; open?: string[] } = {}): TodayData => ({
  scores: scores(opts.quiet),
  lineups: [
    lineup(
      3,
      [
        spot(1, 'Keyonte George', 'SG', 1),
        spot(2, 'Amen Thompson', 'SF', 2),
        spot(3, 'Cam Spencer', 'UTIL', 3),
        spot(4, 'Donovan Mitchell', 'PG', null),
        spot(5, 'Aday Mara', 'C', 2, { injury_status: 'OUT' }),
        spot(7, 'Anthony Black', 'BE', 1),
        spot(8, 'Devin Vassell', 'BE', null),
        spot(9, 'Paolo Banchero', 'IR', null, { injury_status: 'OUT' }),
      ],
      opts.open ?? ['G'],
    ),
    lineup(6, [spot(20, 'Jalen Brunson', 'PG', 2), spot(21, 'Kevin Durant', 'SF', 3)]),
  ],
  stale: false,
  refetch: () => {},
})

const ME = { id: 3, name: 'Kucukesat Aspavas', colour: '#f5b53d', week: [] }
const THEM = { id: 6, name: 'Aachen ShowManners', colour: '#ff7a3d', week: [] }
const show = (d: TodayData = data()) => render(<TodayMatchup data={d} me={ME} them={THEM} myId={3} />)
const names = (list: HTMLElement) => within(list).getAllByRole('listitem').map((li) => li.querySelector('.lu-nm b')!.textContent)

describe('TodayMatchup', () => {
  it('opens on your lineup as one stat sheet: the total, who has played, then who is still to come', () => {
    show()
    const table = screen.getByRole('table', { name: 'Your starters today' })
    expect(within(table).getAllByRole('rowheader').map((h) => h.querySelector('.ss-nm b')?.textContent ?? h.textContent)).toEqual([
      'Starters so far',
      'K. George',
      'A. Thompson',
      'C. Spencer',
    ])
    expect(screen.getByText('today · 1 live · 1 done · 1 to come')).toBeTruthy()
    // someone still to come keeps his place and shows no figures
    const soon = within(table).getAllByRole('row').at(-1)!
    expect(within(soon).getAllByRole('cell').every((c) => c.textContent === '')).toBe(true)
  })

  it('says each day in words: a result, a live clock, a ruled-out player whose team plays', () => {
    show()
    expect(within(screen.getByRole('button', { name: /K\. George/ })).getByText('Final · W 114–110')).toBeTruthy()
    expect(screen.getByText('Q1 11:42 · HOU 114–110')).toBeTruthy()
    const mara = screen.getByRole('button', { name: /A\. Mara/ })
    expect(within(mara).getByText('OUT')).toBeTruthy()
    expect(within(mara).getByText('HOU playing')).toBeTruthy()
  })

  it('cuts the wall by who brought each number and ties a share to its player and its category', () => {
    show()
    const pts = [...document.querySelectorAll('.lu-ws')].at(-1)!
    expect([...pts.querySelectorAll('i')].map((i) => i.getAttribute('data-k'))).toEqual(['p:1 cat:PTS'])
    const min = document.querySelectorAll('.lu-ws')[0]
    expect([...min.querySelectorAll('i')].map((i) => i.getAttribute('data-k'))).toEqual(['p:1', 'p:2'])
    expect(min.querySelector('i.live')).toBe(min.querySelectorAll('i')[1])
  })

  it('a row lights its player and stays standing when a category is pointed at', () => {
    show()
    const row = screen.getByRole('button', { name: /K\. George/ }).closest('[role="row"]')!
    expect(row.getAttribute('data-h')).toBe('p:1')
    expect(row.getAttribute('data-k')!.split(' ')).toEqual(expect.arrayContaining(['p:1', 'cat:REB', 'cat:FG%']))
  })

  it('lists who gives nothing today with the empty slot, and the bench with whoever played first', () => {
    show()
    expect(names(screen.getByRole('list', { name: 'Starters who give nothing today' }))).toEqual(['D. Mitchell', 'A. Mara', 'Empty slot'])
    const bench = screen.getByRole('list', { name: 'Bench' })
    expect(names(bench)).toEqual(['A. Black', 'D. Vassell', 'P. Banchero'])
    expect(within(bench).getByText('5 ast · 3 reb · 2 3pm')).toBeTruthy()
    expect(within(bench).getByText('IR')).toBeTruthy()
  })

  it('left out: says it in words, and the pen draws its one hook from the empty seat', () => {
    show()
    expect(screen.getByText('Left out: G was empty')).toBeTruthy()
    expect(document.querySelectorAll('svg.pen-hook')).toHaveLength(1)
    expect(document.querySelector('.lu-seat .lu-hole')).toBeTruthy()
  })

  it('draws no pen stroke when there is no seat he could have filled', () => {
    const d = data({ open: [] })
    d.lineups[0].spots = d.lineups[0].spots.filter((s) => s.player_id !== 4 && s.player_id !== 5)
    show(d)
    expect(document.querySelector('svg.pen-hook')).toBeNull()
    expect(screen.queryByText(/^Left out/)).toBeNull()
    // his line is still said in full
    expect(screen.getByText('5 ast · 3 reb · 2 3pm')).toBeTruthy()
  })

  it('shows one team at a time and switches to the other', () => {
    show()
    const pick = within(screen.getByRole('group', { name: 'Team' }))
    expect(pick.getByRole('button', { name: /Kucukesat Aspavas/ })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(pick.getByRole('button', { name: /Aachen ShowManners/ }))
    expect(screen.getByRole('region', { name: 'Aachen ShowManners players' })).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Your players' })).toBeNull()
    expect(screen.getByText('today · 1 live · 1 to come')).toBeTruthy()
    expect(screen.getByRole('button', { name: /J\. Brunson/ })).toBeTruthy()
  })

  it('before anyone has played: no total row, a closed wall, and everyone under Now', () => {
    show(data({ quiet: true }))
    const table = screen.getByRole('table', { name: 'Your starters today' })
    expect(within(table).queryByText('Starters so far')).toBeNull()
    expect(document.querySelectorAll('.lu-ws i')).toHaveLength(0)
    expect(document.querySelector('.lu-lit')).toBeNull()
    expect(screen.getByText('today · 3 to come')).toBeTruthy()
  })
})

describe('TodayLoading', () => {
  it('stands the head as it will stand, with a switch that cannot be used yet', () => {
    render(<TodayLoading sides={[ME, THEM]} />)
    expect(screen.getByLabelText("Loading today's matchup")).toHaveAttribute('aria-busy', 'true')
    for (const b of within(screen.getByRole('group', { name: 'Team' })).getAllByRole('button')) {
      expect(b).toHaveAttribute('aria-disabled', 'true')
    }
  })
})
