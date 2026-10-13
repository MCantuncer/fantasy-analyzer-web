import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  fetchNbaTeam,
  fetchNbaTeamTonight,
  fetchPlayerIndex,
  type IndexedPlayer,
  type NbaTeamInfo,
  type NbaTeamTonight,
  type OverviewTeam,
  type TonightPlayer,
} from '../api/client'
import { setPlayerCardHost } from '../lib/playerCard'
import { closeTeamCard, openTeamCard } from '../lib/teamCard'
import { PlayerSearch, PlayerSearchKey } from './PlayerSearch'
import { TeamCardHost } from './TeamCard'

vi.mock('../api/client', async (orig) => ({
  ...(await orig<object>()),
  fetchPlayerIndex: vi.fn(),
  fetchNbaTeam: vi.fn(),
  fetchNbaTeamTonight: vi.fn(),
}))

function p(player_id: number, name: string, owner_team_id: number | null, extra: Partial<IndexedPlayer> = {}) {
  return {
    player_id,
    name,
    owner_team_id,
    pro_team: 'DEN',
    position: 'C',
    percent_owned: 50,
    injury_status: null,
    ...extra,
  } as IndexedPlayer
}

const PLAYERS = [
  p(1, 'Nikola Jokic', 5, { percent_owned: 100 }),
  p(2, 'Christian Braun', 3, { position: 'SG', percent_owned: 43 }),
  p(3, 'Cameron Johnson', null, { position: 'SF', percent_owned: 13 }),
  p(4, 'Spencer Jones', null, { position: 'SF', percent_owned: 0.2 }),
  p(5, 'Josh Hart', null, { pro_team: 'NY' }),
  p(6, 'Jarnell Stokes', null, { percent_owned: 0, on_roster: false }),
  p(7, 'Jamal Murray', 5, { position: 'PG', percent_owned: 99 }),
  p(8, 'Aaron Gordon', 5, { position: 'PF', percent_owned: 70 }),
  p(9, 'Peyton Watson', null, { position: 'SF', percent_owned: 30 }),
  p(10, 'Julian Strawther', null, { position: 'SG', percent_owned: 2 }),
]
const TEAMS = [
  { id: 3, name: 'Kucukesat Aspavas' },
  { id: 5, name: 'Antalya Apaches' },
] as OverviewTeam[]

function result(won: boolean, opponent: string, home: boolean, by: number, top: string, pts: number) {
  return {
    game_id: Math.round(Math.random() * 1e9),
    date: '2026-11-14',
    start: '2026-11-15T00:00:00Z',
    home,
    opponent,
    opponent_name: opponent,
    points: won ? 110 + by : 110,
    opponent_points: won ? 110 : 110 + by,
    won,
    top: { player_id: top === 'Nikola Jokic' ? 1 : 9, name: top, pts, reb: 8, ast: 8 },
  }
}

const DEN: NbaTeamInfo = {
  abbrev: 'DEN',
  name: 'Denver Nuggets',
  wins: 7,
  losses: 4,
  streak: 'W2',
  // Most recent first.
  latest: [
    result(true, 'NO', false, 8, 'Nikola Jokic', 26),
    result(true, 'MEM', false, 5, 'Jamal Murray', 30),
    result(false, 'HOU', false, 10, 'Jamal Murray', 38),
    result(true, 'IND', false, 12, 'Nikola Jokic', 19),
    result(true, 'TOR', true, 19, 'Nikola Jokic', 31),
  ],
  next_game: null,
}

function tp(player_id: number, name: string, position: string, extra: Partial<TonightPlayer> = {}): TonightPlayer {
  return {
    player_id,
    name,
    position,
    injury_status: null,
    minutes: 30,
    points: 12,
    played: 10,
    games: 10,
    missed_in_a_row: 0,
    play: null,
    ...extra,
  }
}

const TIP = new Date(Date.now() + 10 * 3600_000).toISOString()

const DEN_TONIGHT: NbaTeamTonight = {
  abbrev: 'DEN',
  game: {
    game_id: 401,
    day: 30,
    date: '2026-12-01',
    start: TIP,
    home: true,
    opponent: 'ATL',
    opponent_name: 'Atlanta Hawks',
    status: 'scheduled',
  },
  five: {
    stage: 'expected',
    date: '2026-12-01',
    starters: [
      { player_id: 1, name: 'Nikola Jokic', position: 'C' },
      { player_id: 3, name: 'Cameron Johnson', position: 'SF' },
      { player_id: 7, name: 'Jamal Murray', position: 'PG' },
      { player_id: 2, name: 'Christian Braun', position: 'SG' },
      { player_id: 9, name: 'Peyton Watson', position: 'F' },
    ],
    inactive: [],
  },
  players: [
    tp(1, 'Nikola Jokic', 'C', { minutes: 36 }),
    tp(7, 'Jamal Murray', 'PG', { minutes: 34 }),
    tp(2, 'Christian Braun', 'SG', {
      minutes: 31,
      injury_status: 'DAY_TO_DAY',
      play: { tag: 'Questionable', chance: 0.62, basis: 'Questionable players play about 6 in 10.', news: null, upgraded: false },
    }),
    tp(3, 'Cameron Johnson', 'SF', { minutes: 28 }),
    tp(9, 'Peyton Watson', 'SF', { minutes: 24 }),
    tp(8, 'Aaron Gordon', 'PF', {
      minutes: 30,
      injury_status: 'OUT',
      missed_in_a_row: 4,
      played: 6,
      play: { tag: 'Out', chance: 0, basis: 'Ruled out.', news: null, upgraded: false },
    }),
    tp(10, 'Julian Strawther', 'SG', { minutes: 15, missed_in_a_row: 3, played: 7 }),
    tp(4, 'Spencer Jones', 'SF', { minutes: 6 }),
  ],
  checked_at: new Date().toISOString(),
}

const ATL: NbaTeamInfo = { ...DEN, abbrev: 'ATL', name: 'Atlanta Hawks', wins: 9, losses: 3, streak: 'L1' }
const ATL_TONIGHT: NbaTeamTonight = {
  ...DEN_TONIGHT,
  abbrev: 'ATL',
  game: { ...DEN_TONIGHT.game!, home: false, opponent: 'DEN', opponent_name: 'Denver Nuggets' },
  five: null,
  players: [],
}

const open = vi.fn()

function setup() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PlayerSearchKey />
      <PlayerSearch leagueRef={{ leagueId: 1, season: 2027 }} creds={null} teams={TEAMS} myTeamId={3} />
      <TeamCardHost leagueRef={{ leagueId: 1, season: 2027 }} creds={null} teams={TEAMS} myTeamId={3} />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.mocked(fetchPlayerIndex).mockResolvedValue({ league_id: 1, season: 2027, players: PLAYERS })
  vi.mocked(fetchNbaTeam).mockImplementation(async (_ref, team) => (team === 'ATL' ? ATL : DEN))
  vi.mocked(fetchNbaTeamTonight).mockImplementation(async (_ref, team) => (team === 'ATL' ? ATL_TONIGHT : DEN_TONIGHT))
  setPlayerCardHost({ open, prefetch: vi.fn() })
})

afterEach(() => {
  closeTeamCard()
  cleanup()
  setPlayerCardHost(null)
  open.mockReset()
})

async function openDenver() {
  fireEvent.click(screen.getByRole('button', { name: 'Find a player' }))
  const input = screen.getByRole('combobox')
  fireEvent.change(input, { target: { value: 'nugg' } })
  const team = await screen.findByRole('option', { name: /^Denver Nuggets, NBA team/ })
  await waitFor(() => expect(team.getAttribute('aria-label')).toContain('yours: Christian Braun'))
  fireEvent.click(team)
  return screen.findByRole('dialog', { name: 'Denver Nuggets' })
}

describe('TeamCard', () => {
  it('search finds a team above its players, with your stake', async () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Find a player' }))
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'den' } })
    const team = await screen.findByRole('option', { name: /^Denver Nuggets, NBA team/ })
    await waitFor(() => expect(team.getAttribute('aria-label')).toContain('2 free agents worth a look'))
    expect(screen.getAllByRole('option')[0]).toBe(team)
  })

  it("opens on tonight: the game, the five in position order, each one's chance, the bench", async () => {
    setup()
    const dialog = await openDenver()
    expect(document.activeElement?.textContent).toBe('Denver Nuggets')
    await screen.findByText('Tonight')
    expect(within(dialog).getByRole('button', { name: /Atlanta Hawks/ })).toBeTruthy()
    expect(within(dialog).getByText('Expected').getAttribute('aria-current')).toBe('step')
    // The five, PG to C; a healthy starter "plays" (no number), the questionable one has his chance.
    const doors = [...dialog.querySelectorAll('.tc-dr .tc-dhit')].map((d) => d.getAttribute('aria-label'))
    expect(doors.map((d) => d?.split(',')[0])).toEqual([
      'Jamal Murray',
      'Christian Braun',
      'Cameron Johnson',
      'Peyton Watson',
      'Nikola Jokic',
    ])
    expect(doors[0]).toContain('plays')
    expect(doors[1]).toContain('questionable, 62% to play')
    // Why opens in place under the doors.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Christian Braun: 62% to play, why' }))
    expect(within(dialog).getByText('Questionable players play about 6 in 10.')).toBeTruthy()
    // Bench by minutes; a healthy player who sat 3 in a row says so; ruled out is sidelined with no number.
    const rows = () =>
      [...dialog.querySelectorAll('.tc-row .tc-hit')].map((r) => r.getAttribute('aria-label')?.split(',')[0])
    expect(rows()).toEqual(['Julian Strawther', 'Aaron Gordon'])
    expect(within(dialog).getByText('Missed 3')).toBeTruthy()
    expect(within(dialog).getByText('Sidelined')).toBeTruthy()
    expect(dialog.querySelectorAll('.tc-pin')).toHaveLength(0)
    // The 6-minute free agent folds into the deep bench.
    fireEvent.click(within(dialog).getByRole('button', { name: /Deep Bench/ }))
    expect(rows()).toContain('Spencer Jones')
    // Last 5, oldest first, each opponent a link to its card.
    expect(within(dialog).getAllByRole('listitem', { name: /^(Won|Lost) / })).toHaveLength(5)
  })

  it('a door opens his card; Esc closes only the top card', async () => {
    setup()
    const dialog = await openDenver()
    const braun = await within(dialog).findByRole('button', { name: /^Christian Braun, SG, yours/ })
    fireEvent.click(braun)
    expect(open).toHaveBeenCalledWith({ id: 2, name: 'Christian Braun' })
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Denver Nuggets' })).toBeNull())
    expect(dialog.isConnected).toBe(false)
    // The search is still there, its field focused again.
    expect(document.activeElement).toBe(screen.getByRole('combobox'))
  })

  it("the opponent's card opens on top; Back pops it, and an open team is popped back to", async () => {
    setup()
    const dialog = await openDenver()
    await screen.findByText('Tonight')
    fireEvent.click(dialog.querySelector<HTMLElement>('.tc-opp-link')!)
    const atl = await screen.findByRole('dialog', { name: 'Atlanta Hawks' })
    expect(screen.queryByRole('dialog', { name: 'Denver Nuggets' })).toBeNull()
    // Denver is already open underneath: its link goes back, it doesn't stack a second Denver.
    await within(atl).findByText('Tonight')
    fireEvent.click(atl.querySelector<HTMLElement>('.tc-opp-link')!)
    await screen.findByRole('dialog', { name: 'Denver Nuggets' })
    expect(screen.queryByRole('dialog', { name: 'Atlanta Hawks' })).toBeNull()
    fireEvent.click(screen.getByRole('dialog').querySelector<HTMLElement>('.tc-opp-link')!)
    await screen.findByRole('dialog', { name: 'Atlanta Hawks' })
    fireEvent.click(screen.getByRole('button', { name: 'Back to Denver Nuggets' }))
    await screen.findByRole('dialog', { name: 'Denver Nuggets' })
  })

  it("a team opened from a player's card brings that card back on Back", async () => {
    setup()
    openTeamCard('DEN', { from: { id: 1, name: 'Nikola Jokic' } })
    await screen.findByRole('dialog', { name: 'Denver Nuggets' })
    fireEvent.click(screen.getByRole('button', { name: 'Back to Nikola Jokic' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Denver Nuggets' })).toBeNull())
    expect(open).toHaveBeenCalledWith({ id: 1, name: 'Nikola Jokic' })
  })
})
