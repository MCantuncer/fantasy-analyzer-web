import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { game, line } from '../test/fixtures'
import { usToday } from '../lib/scores'
import { ScoresMatchup, type MatchupSides } from './ScoresMatchup'

afterEach(cleanup)

const SIDES: MatchupSides = {
  you: { name: 'Kucukesat Aspavas', colour: 'gold' },
  rival: { id: 5, name: 'Los Avokados', colour: 'green' },
}
const mine = line({ player_id: 1, name: 'Amen Thompson', owner_team_id: 3, pts: 20, reb: 10, ast: 4, to: 1 })
const theirs = line({ player_id: 2, name: 'Alperen Sengun', owner_team_id: 5, pts: 29, reb: 10, ast: 2, to: 3 })

describe('ScoresMatchup', () => {
  it('is not there before a player of yours has played', () => {
    const { container } = render(<ScoresMatchup games={[game({ lines: [theirs] })]} date={usToday()} teamId={3} sides={SIDES} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('reads a category as yours, the margin signed for you, and theirs', () => {
    render(<ScoresMatchup games={[game({ lines: [mine, theirs] })]} date={usToday()} teamId={3} sides={SIDES} />)
    expect(screen.getByRole('heading', { name: 'Tonight in your matchup, against Los Avokados' })).toBeInTheDocument()
    const row = (stat: string) => screen.getByRole('rowheader', { name: stat }).closest('[role="row"]') as HTMLElement
    const cells = (stat: string) => within(row(stat)).getAllByRole('cell').map((c) => c.textContent)
    expect(cells('PTS')).toEqual(['20', '−9', '29'])
    expect(row('PTS')).toHaveAttribute('data-lead', 'them')
    expect(cells('REB')).toEqual(['10', '=', '10'])
    expect(cells('AST')).toEqual(['4', '+2', '2'])
    // Fewer turnovers is the lead: the margin is signed for you.
    expect(cells('TO')).toEqual(['1', '+2', '3'])
    expect(row('TO')).toHaveAttribute('data-lead', 'you')
    expect(screen.getByText(/led with 20 pts/)).toBeInTheDocument()
  })

  it('stands as your column alone until your rival has played', () => {
    render(<ScoresMatchup games={[game({ status: 'live', lines: [mine] })]} date={usToday()} teamId={3} sides={SIDES} />)
    expect(screen.getByText("They haven't played tonight")).toBeInTheDocument()
    const ledger = screen.getByRole('table', { name: 'Your categories' })
    expect(within(ledger).getAllByRole('row')).toHaveLength(9)
    expect(within(ledger).queryAllByRole('columnheader')).toHaveLength(0)
  })

  it('is your night when the week has no opponent', () => {
    render(<ScoresMatchup games={[game({ status: 'live', lines: [mine] })]} date="2026-10-23" teamId={3} sides={{ ...SIDES, rival: null }} />)
    expect(screen.getByRole('heading', { name: 'Your night so far' })).toBeInTheDocument()
  })
})
