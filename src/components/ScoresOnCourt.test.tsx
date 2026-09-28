import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { game, line } from '../test/fixtures'
import type { MatchupSides } from './ScoresMatchup'
import { ScoresOnCourt } from './ScoresOnCourt'

afterEach(cleanup)

const SIDES: MatchupSides = {
  you: { name: 'Kucukesat Aspavas', colour: 'gold' },
  rival: { id: 5, name: 'Los Avokados', colour: 'green' },
}
const hou = { pro_team_id: 10, abbrev: 'HOU', name: 'Houston Rockets', score: 125 }
const sa = { pro_team_id: 24, abbrev: 'SA', name: 'San Antonio Spurs', score: 121 }
const mine = line({ player_id: 1, name: 'Amen Thompson', pro_team_id: 10, owner_team_id: 3, pts: 20 })
const theirs = line({ player_id: 2, name: 'Victor Wembanyama', pro_team_id: 24, owner_team_id: 5, pts: 25 })
const other = line({ player_id: 3, name: 'Someone Else', pro_team_id: 24, owner_team_id: 8, pts: 40 })

const group = (name: string) => screen.getByRole('rowgroup', { name })
const names = (name: string) =>
  within(group(name))
    .getAllByRole('rowheader')
    .map((h) => h.querySelector('.ss-nm b')?.textContent)

describe('ScoresOnCourt', () => {
  it('is not there until a game with a player of the matchup has started', () => {
    const { container } = render(
      <ScoresOnCourt games={[game({ status: 'scheduled', lines: [mine] }), game({ id: 2, lines: [other] })]} upcoming={new Map()} teamId={3} sides={SIDES} />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('lists your side, then theirs, each player with where his game stands', () => {
    render(<ScoresOnCourt games={[game({ away: hou, home: sa, lines: [mine, theirs, other] })]} upcoming={new Map()} teamId={3} sides={SIDES} />)
    expect(screen.getByRole('heading', { name: 'Your matchup, on court' })).toBeInTheDocument()
    expect(names('Kucukesat Aspavas')).toEqual(['A. Thompson'])
    expect(names('Los Avokados')).toEqual(['V. Wembanyama'])
    expect(within(group('Kucukesat Aspavas')).getByText(/Final · HOU 125–121/)).toBeInTheDocument()
    expect(within(group('Los Avokados')).getByText(/Final · SA 121–125/)).toBeInTheDocument()
    expect(screen.queryByText('S. Else')).toBeNull()
  })

  it('ties a row to his name beside the lanes, and keeps it lit when a category is pointed at', () => {
    const { container } = render(
      <ScoresOnCourt games={[game({ status: 'live', away: hou, home: sa, lines: [mine] })]} upcoming={new Map()} teamId={3} sides={SIDES} />,
    )
    const row = container.querySelector('.ss-r') as HTMLElement
    expect(row).toHaveAttribute('data-h', 'p:1')
    expect(row.getAttribute('data-k')?.split(' ')).toEqual(expect.arrayContaining(['p:1', 'cat:REB', 'cat:PTS']))
    expect(row).toHaveClass('oc-on')
  })

  it('keeps a player of yours whose club plays without him, with no figures', () => {
    const fixture = [
      { player_id: 1, name: 'Amen Thompson', injury_status: 'ACTIVE', pro_team_id: 10 },
      { player_id: 7, name: 'Fred VanVleet', injury_status: 'OUT', pro_team_id: 10 },
      { player_id: 8, name: 'Reed Sheppard', injury_status: 'ACTIVE', pro_team_id: 10 },
    ]
    render(
      <ScoresOnCourt
        games={[game({ id: 1, status: 'live', away: hou, home: sa, lines: [mine] })]}
        upcoming={new Map([[1, fixture]])}
        teamId={3}
        sides={{ ...SIDES, rival: null }}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Your players, on court' })).toBeInTheDocument()
    expect(names('Kucukesat Aspavas')).toEqual(['A. Thompson', 'F. VanVleet', 'R. Sheppard'])
    expect(screen.getByText('OUT')).toBeInTheDocument()
    expect(screen.getByText('Not in yet')).toBeInTheDocument()
  })
})
