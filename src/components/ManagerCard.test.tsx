import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchManagerStyles, fetchTeamCard, type FantasyTeamCard, type OverviewTeam } from '../api/client'
import { closeManagerCard, openManagerCard } from '../lib/managerCard'
import fixture from '../test/team-card.json'
import { ManagerCardHost } from './ManagerCard'
import { TeamLink } from './TeamLink'

vi.mock('../api/client', async (orig) => ({
  ...(await orig<object>()),
  fetchTeamCard: vi.fn(),
  fetchManagerStyles: vi.fn(),
}))

const CARD = fixture as unknown as FantasyTeamCard
const TEAMS = [
  { id: 1, name: 'Night Shift' },
  { id: 3, name: 'Kucukesat Aspavas' },
  { id: 4, name: 'Antalya Apaches' },
  { id: 5, name: 'Eryaman Lakers' },
] as OverviewTeam[]
const REF = { leagueId: 1, season: 2027 }

function host(extra: Partial<Parameters<typeof ManagerCardHost>[0]> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <TeamLink teamId={1}>Night Shift</TeamLink>
      <ManagerCardHost
        leagueRef={REF}
        creds={null}
        teams={TEAMS}
        myTeamId={3}
        report={null}
        running={false}
        {...extra}
      />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.mocked(fetchTeamCard).mockImplementation(async (_ref, id) => ({ ...CARD, team_id: id }))
  vi.mocked(fetchManagerStyles).mockRejectedValue(new Error('not in this test'))
})

afterEach(() => {
  act(() => closeManagerCard())
  cleanup()
  vi.clearAllMocks()
})

describe('TeamLink', () => {
  it('is plain text outside a league', () => {
    render(<TeamLink teamId={1}>Night Shift</TeamLink>)
    expect(screen.queryByRole('button', { name: 'Night Shift' })).toBeNull()
    expect(screen.getByText('Night Shift')).toBeTruthy()
  })
})

describe('ManagerCardHost', () => {
  it('opens from a team name with the manager, facts and nine lanes', async () => {
    host()
    fireEvent.click(screen.getByRole('button', { name: 'Night Shift' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Night Shift' })).toBeTruthy()
    await waitFor(() => expect(within(dialog).getByText('Pat Lee')).toBeTruthy())
    expect(within(dialog).getByText('cat record')).toBeTruthy()
    expect(dialog.querySelectorAll('.mg-lane')).toHaveLength(9)
    // From your seat: every lane is lit by one side, coloured for you or against you.
    const goods = [...dialog.querySelectorAll('.mg-lane')].map((l) => l.getAttribute('data-good'))
    expect(goods.every((g) => g === '1' || g === '0')).toBe(true)
  })

  it('says the trade idea is still running while the analysis works', async () => {
    host({ running: true })
    act(() => openManagerCard(1))
    const dialog = await screen.findByRole('dialog')
    await waitFor(() => expect(within(dialog).getByText('Still running')).toBeTruthy())
  })

  it('shows the roster on Rotation and the moves on Front Office', async () => {
    host()
    act(() => openManagerCard(1))
    const dialog = await screen.findByRole('dialog')
    await waitFor(() => expect(dialog.querySelectorAll('.mg-lane')).toHaveLength(9))
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Rotation' }))
    for (const p of CARD.roster) expect(within(dialog).getAllByText(p.name).length).toBeGreaterThan(0)
    fireEvent.click(within(dialog).getByRole('tab', { name: 'Front Office' }))
    expect(within(dialog).getByText('Waiver order')).toBeTruthy()
    expect(within(dialog).getByText('Last adds')).toBeTruthy()
  })

  it('your own card has one wall and no trade idea', async () => {
    host()
    act(() => openManagerCard(3))
    const dialog = await screen.findByRole('dialog')
    await waitFor(() => expect(dialog.querySelector('.mg-stage.mg-solo')).not.toBeNull())
    expect(within(dialog).queryByText('Trade idea')).toBeNull()
  })

  it('closes on Escape and gives focus back to the name', async () => {
    host()
    const link = screen.getByRole('button', { name: 'Night Shift' })
    link.focus()
    fireEvent.click(link)
    const dialog = await screen.findByRole('dialog')
    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.activeElement).toBe(link)
  })
})
