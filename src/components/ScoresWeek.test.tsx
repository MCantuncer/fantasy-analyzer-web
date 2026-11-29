import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { FixtureDay } from '../api/client'
import { usToday } from '../lib/scores'
import { AllNbaGames, ScoresWeek } from './ScoresWeek'

afterEach(cleanup)

const day = (n: number, date: string, sits: number[] = []): FixtureDay => ({
  day: n,
  date,
  sits,
  games: [
    {
      id: n,
      start: `${date}T23:00:00Z`,
      away: { pro_team_id: 2, abbrev: 'BOS', name: 'Boston Celtics', score: null },
      home: { pro_team_id: 9, abbrev: 'GS', name: 'Golden State Warriors', score: null },
      my_players: [{ player_id: 1, name: 'Jayson Tatum', injury_status: 'ACTIVE', pro_team_id: 2 }],
    },
  ],
})

describe('ScoresWeek', () => {
  it('leaves out the sits legend when nobody sits', () => {
    render(<ScoresWeek week={[day(1, '2026-11-22')]} onPick={() => {}} />)
    const week = screen.getByRole('region', { name: 'Still to play this week' })
    expect(week).toHaveTextContent('1 start left')
    expect(week).not.toHaveTextContent('sits:')
    expect(week.querySelector('.card')).toBeNull()
    // One day left is a list: the day stands in the line with the opponent, and no column heads are drawn.
    expect(
      within(week).getByRole('rowheader', { name: 'J. Tatum' }).parentElement!.querySelector('.sw-op'),
    ).toHaveTextContent('Sun@GS')
    expect(within(week).queryAllByRole('columnheader')).toHaveLength(0)
  })

  it('is a grid once more than one day is left: a head per day and the starts', () => {
    render(<ScoresWeek week={[day(1, '2026-11-21', [1]), day(2, '2026-11-22')]} onPick={() => {}} />)
    const week = screen.getByRole('region', { name: 'Still to play this week' })
    expect(within(week).getByRole('columnheader', { name: 'Starts' })).toBeInTheDocument()
    expect(within(week).getByRole('button', { name: 'Sat 21, 1 sit' })).toHaveAttribute(
      'title',
      'Games on Sat 21 · 1 player sits: more games than lineup spots',
    )
    const row = within(week).getByRole('rowheader', { name: 'J. Tatum' }).parentElement!
    expect([...row.querySelectorAll('.sw-op')].map((c) => c.textContent)).toEqual(['@GS', '@GS'])
    expect(row.querySelector('.sw-starts')).toHaveTextContent('1')
  })

  it('says who sits with the badge and the summary, never a legend in words', () => {
    render(<ScoresWeek week={[day(1, '2026-11-22', [1])]} onPick={() => {}} />)
    const week = screen.getByRole('region', { name: 'Still to play this week' })
    expect(week).not.toHaveTextContent('sits: more games that day than your lineup spots')
    expect(week).toHaveTextContent('1 player sits on full days')
  })

  it("marks today's column with the gold dot and picks a day from its header", () => {
    const onPick = vi.fn()
    const { container } = render(<ScoresWeek week={[day(4, usToday()), day(5, '2099-01-02')]} onPick={onPick} />)
    expect(container.querySelectorAll('.sw-today')).toHaveLength(1)
    const today = screen.getByRole('button', { name: /, today$/ })
    expect(today.querySelector('.sw-today')).not.toBeNull()
    fireEvent.click(today)
    expect(onPick).toHaveBeenCalledWith(4)
  })
})

describe('AllNbaGames', () => {
  it('counts every game left and opens them day by day', () => {
    const onPick = vi.fn()
    render(<AllNbaGames week={[day(4, '2026-11-21'), day(5, '2026-11-22')]} onPick={onPick} />)
    const row = screen.getByRole('button', { name: 'All 2 NBA games Sat 21 to Sun 22' })
    expect(row).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText(/1 game$/)).toBeNull()
    fireEvent.click(row)
    expect(row).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Sun 22 · 1 game' }))
    expect(onPick).toHaveBeenCalledWith(5)
  })
})
