import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ScoreDay } from '../api/client'
import { game } from '../test/fixtures'
import { usToday } from '../lib/scores'
import { DayStrip, ScoresHead } from './ScoresHead'

afterEach(cleanup)

const call = { away: 101, home: 112, chance: 0.82 }
const final = (id: number, away: number, home: number) =>
  game({
    id,
    status: 'final',
    call,
    away: { pro_team_id: 1, abbrev: 'AAA', name: 'A A', score: away },
    home: { pro_team_id: 2, abbrev: 'BBB', name: 'B B', score: home },
  })
const later = (id: number, start = '2026-10-24T02:00:00Z') => game({ id, status: 'scheduled', call, start })
const live = (id: number) => game({ id, status: 'live', clock: 'Q2 4:00' })

const day = (games: ScoreDay['games'], date = '2026-10-23'): ScoreDay =>
  ({
    day: 4,
    date,
    games,
    days: [
      { day: 2, date: '2026-10-21', games: 9 },
      { day: 3, date: '2026-10-22', games: 1 },
      { day: 4, date, games: games.length },
      { day: 5, date: '2026-10-24', games: 7 },
    ],
    week: [],
    live: games.some((g) => g.status === 'live'),
    complete: true,
  }) as unknown as ScoreDay

const head = (data: ScoreDay, over: Partial<Parameters<typeof ScoresHead>[0]> = {}) =>
  render(<ScoresHead data={data} lens="all" onLens={() => {}} mine={1} players={2} pending={false} onPick={() => {}} {...over} />)
const figures = () => screen.getByRole('list', { name: 'The night in figures' })

describe('ScoresHead', () => {
  it('names the night and says where it stands', () => {
    head(day([live(1), final(2, 100, 110)], usToday()))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Tonight')
    expect(document.querySelector('.sh-state')).toHaveAttribute('data-state', 'live')
    expect(document.querySelector('.sh-state')).toHaveTextContent('Live')
  })

  it('calls another day by its weekday, and a finished one Final', () => {
    head(day([final(1, 100, 110)]))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Friday')
    expect(document.querySelector('.sh-state')).toHaveTextContent('Final')
  })

  it('says when the first game tips on a night that has not started, and the next on one that has', () => {
    const { unmount } = head(day([later(1), later(2, '2026-10-24T00:30:00Z')]))
    expect(document.querySelector('.sh-state')).toHaveTextContent(/^First tip \d/)
    unmount()
    head(day([final(1, 100, 110), later(2)]))
    expect(document.querySelector('.sh-state')).toHaveTextContent(/^Next tip \d/)
  })

  it('counts live and final only on a mixed night', () => {
    const { unmount } = head(day([live(1), final(2, 100, 110), later(3)]))
    expect(figures()).toHaveTextContent('1live1final2your players')
    unmount()
    head(day([final(1, 100, 110), final(2, 120, 100)]))
    expect(figures().textContent).toMatch(/^2your players/)
  })

  it('rings the tally of calls we got right, with how far off a team we were', () => {
    head(day([final(1, 100, 110), final(2, 120, 100)]))
    const called = document.querySelector('.sh-called')!
    expect(called).toHaveTextContent('1 of 2our calls right')
    expect(called.querySelector('.pen-ring')).not.toBeNull()
    expect(figures()).toHaveTextContent(/9pts off a team$/)
  })

  it('draws no ring round a night with nothing called, and no tally before a final', () => {
    const { unmount } = head(day([final(2, 120, 100)]))
    expect(document.querySelector('.sh-called')).toHaveTextContent('0 of 1')
    expect(document.querySelector('.sh-called .pen-ring')).toBeNull()
    unmount()
    head(day([later(1)]))
    expect(document.querySelector('.sh-called')).toBeNull()
  })

  it('holds its figures back while the scores are on their way', () => {
    head(day([final(1, 100, 110)]), { pending: true })
    expect(figures()).toBeEmptyDOMElement()
    expect(screen.getByRole('radio', { name: 'Mine, still counting' })).toBeInTheDocument()
  })

  it('jumps to any day of the season from the date', () => {
    const onPick = vi.fn()
    head(day([final(1, 100, 110)]), { onPick })
    const picker = screen.getByLabelText('Jump to a day')
    expect(within(picker).getByRole('option', { name: 'Fri, Oct 23 · 1 game' })).toBeInTheDocument()
    fireEvent.change(picker, { target: { value: '2' } })
    expect(onPick).toHaveBeenCalledWith(2)
  })
})

describe('DayStrip', () => {
  it('lists the days round the open one, marks it, and steps either way', () => {
    const onPick = vi.fn()
    render(<DayStrip data={day([final(1, 100, 110)])} onPick={onPick} />)
    const strip = screen.getByRole('navigation', { name: 'Game days' })
    expect(within(strip).getByRole('button', { name: 'Fri 23, 1 games' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(strip).getByRole('button', { name: 'Wed 21, 9 games' }))
    expect(onPick).toHaveBeenLastCalledWith(2)
    fireEvent.click(within(strip).getByRole('button', { name: 'Later day' }))
    expect(onPick).toHaveBeenLastCalledWith(5)
    fireEvent.click(within(strip).getByRole('button', { name: 'Earlier day' }))
    expect(onPick).toHaveBeenLastCalledWith(3)
  })

  it('marks tonight with its dot', () => {
    render(<DayStrip data={day([later(1)], usToday())} onPick={() => {}} />)
    const tonight = screen.getByRole('button', { name: /, tonight, 1 games$/ })
    expect(tonight.querySelector('.sh-dot')).not.toBeNull()
  })
})
