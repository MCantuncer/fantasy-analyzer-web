import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Riser } from '../lib/aheadOfWire'
import { AheadOfWire } from './AheadOfWire'
import fixture from './AheadOfWire.fixture.json'

// League A on 2026-12-01, as the API built it (api app/analysis/risers.py).
const risers = fixture as unknown as Riser[]

describe('Ahead of the wire', () => {
  it('opens the first Try and lists the rest as rows with their jump, cause and verdict', () => {
    render(<AheadOfWire risers={risers} leagueId={744636428} />)
    expect(screen.getByRole('heading', { name: 'Ahead of the wire' })).toBeInTheDocument()
    const card = screen.getByRole('article', { name: 'Isaiah Joe' })
    expect(within(card).getByText('Try')).toBeInTheDocument()
    expect(within(card).getByText('Cade Cunningham')).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: /Add on ESPN/ })).toHaveAttribute(
      'href',
      'https://fantasy.espn.com/basketball/players/add?leagueId=744636428',
    )
    // The wall says what it shows in words for a screen reader.
    expect(within(card).getAllByRole('img')[0]).toHaveAccessibleName(/Minutes, his team's last 8 games/)
    const row = screen.getByRole('button', { name: /Ousmane Dieng/ })
    expect(row).toHaveTextContent('Turner out')
    expect(row).toHaveTextContent('+12.4')
    expect(row).toHaveTextContent('Watch')
  })

  it('opens a row in place of the open card, and a Watch has no add button', () => {
    render(<AheadOfWire risers={risers} />)
    fireEvent.click(screen.getByRole('button', { name: /Ousmane Dieng/ }))
    const card = screen.getByRole('article', { name: 'Ousmane Dieng' })
    expect(within(card).queryByRole('link', { name: /Add on ESPN/ })).toBeNull()
    expect(within(card).getByText('Jaime Jaquez Jr.')).toBeInTheDocument()
    expect(screen.queryByRole('article', { name: 'Isaiah Joe' })).toBeNull()
    expect(screen.getByRole('button', { name: /Isaiah Joe/ })).toBeInTheDocument()
  })

  it('says so when no free agent jumped', () => {
    render(<AheadOfWire risers={[]} />)
    expect(screen.getByText('No free agent jumped 8+ minutes')).toBeInTheDocument()
  })
})
