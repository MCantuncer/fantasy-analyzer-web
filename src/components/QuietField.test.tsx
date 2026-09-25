import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Game, GameLine, LineupSpot } from '../api/client'
import { setPlayerCardHost } from '../lib/playerCard'
import { buildRows } from '../lib/myPlayers'
import { Field, Row, Rows, Slide, Totals } from './QuietField'

afterEach(() => {
  cleanup()
  setPlayerCardHost(null)
})

const spot = (id: number, name: string, game_id: number | null): LineupSpot => ({
  player_id: id,
  name,
  pro_team_id: 1,
  slot: 'PG',
  slot_id: 0,
  starting: true,
  injury_status: 'ACTIVE',
  game_id,
  eligible: ['PG'],
})

const line = (id: number): GameLine => ({
  player_id: id,
  name: `Player ${id}`,
  pro_team_id: 1,
  position: '',
  owner_team_id: 3,
  minutes: 30,
  pts: 21,
  reb: 5,
  ast: 4,
  stl: 1,
  blk: 0,
  tpm: 2,
  to: 2,
  fgm: 6,
  fga: 12,
  ftm: 2,
  fta: 2,
  starter: true,
})

const game = (id: number, lines: GameLine[]): Game => ({
  id,
  start: '2026-11-11T01:00:00Z',
  status: 'live',
  clock: 'Q4 4:12',
  away: { pro_team_id: 1, abbrev: 'BOS', name: 'Boston', score: 98 },
  home: { pro_team_id: 2, abbrev: 'PHI', name: 'Philadelphia', score: 94 },
  lines,
})

function renderRow(s: LineupSpot, games: Game[]) {
  const [row] = buildRows([s], games)
  return render(
    <Field label="Your starters today" head>
      <Rows label="Starters">
        <Row row={row} />
      </Rows>
    </Field>,
  )
}

describe('Quiet Field row', () => {
  it('makes face, name and game line one button that opens the card', () => {
    const open = vi.fn()
    act(() => setPlayerCardHost({ open, prefetch: () => {} }))
    const { container } = renderRow(spot(7, 'Jayson Tatum', 1), [game(1, [line(7)])])
    const buttons = container.querySelectorAll('.tm-who button')
    expect(buttons).toHaveLength(1)
    const pick = buttons[0]
    expect(pick.classList.contains('tm-pick')).toBe(true)
    expect(pick.querySelector('.head')).not.toBeNull()
    expect(pick.querySelector('.tm-nm')?.textContent).toBe('J. Tatum')
    expect(pick.querySelector('.tm-st')?.textContent).toContain('Q4 4:12')
    fireEvent.click(screen.getByRole('button', { name: /Tatum/ }))
    expect(open).toHaveBeenCalledWith({ id: 7, name: 'Jayson Tatum' })
  })

  it('lets a row without figures run its words across the stat columns; a played row has all ten', () => {
    const idle = renderRow(spot(8, 'Jalen Brunson', null), [])
    const idleRow = idle.container.querySelector('.tm-row')!
    expect(idleRow.classList.contains('tm-q')).toBe(true)
    expect(within(idleRow as HTMLElement).getAllByRole('cell')).toHaveLength(1)
    expect(idleRow.querySelector('.ss-note .tm-note')).not.toBeNull()
    idle.unmount()

    const played = renderRow(spot(7, 'Jayson Tatum', 1), [game(1, [line(7)])])
    const playedRow = played.container.querySelector('.tm-row')!
    expect(playedRow.classList.contains('tm-q')).toBe(false)
    expect(within(playedRow as HTMLElement).getAllByRole('cell').map((c) => c.textContent)).toEqual([
      '30', '6/12.500', '2/21.000', '2', '5', '4', '1', '0', '2', '21',
    ])
    // minutes are a strip of light read against a full game
    expect((playedRow as HTMLElement).style.getPropertyValue('--m')).toBe('0.625')
    expect(playedRow.querySelector('.ss-tr')).not.toBeNull()
  })

  it('gives a live game row zeros under the stat heads and the clock under his name, in or not yet in', () => {
    const fresh = { ...line(9), minutes: 0, pts: 0, reb: 0, ast: 0, stl: 0, tpm: 0, to: 0, fgm: 0, fga: 0, ftm: 0, fta: 0 }
    for (const lines of [[], [{ ...fresh, on_court: true }]]) {
      const r = renderRow(spot(9, 'Cam Spencer', 1), [game(1, lines)])
      const row = r.container.querySelector('.tm-row')!
      expect(row.classList.contains('tm-q')).toBe(false)
      expect(row.classList.contains('tm-card')).toBe(true)
      expect(row.querySelector('.tm-l2 .tm-st')?.textContent).toContain('Q4 4:12')
      expect(row.querySelector('.ss-pts')!.textContent).toBe('0')
      // No line yet: he hasn't checked in, so the mark is the hollow one.
      expect(row.querySelector('.tm-mk')?.classList.contains(lines.length ? 'oncourt' : 'sitting')).toBe(true)
      r.unmount()
    }
  })

  it("puts a finished night's grade after the name as a plain letter, and leaves the slot alone", () => {
    act(() => setPlayerCardHost({ open: vi.fn(), prefetch: () => {} }))
    const final: Game = { ...game(1, [line(7)]), status: 'final', clock: null }
    const { container } = renderRow(spot(7, 'Jayson Tatum', 1), [final])
    const grade = container.querySelector('.tm-who > .tm-grade')!
    expect(grade).not.toBeNull()
    expect(grade.getAttribute('role')).toBe('img')
    expect(grade.getAttribute('aria-label')).toMatch(/^grade [ABCDF]/)
    // after the card button: the name, then its letter
    expect(grade.previousElementSibling?.classList.contains('tm-pick')).toBe(true)
    expect(container.querySelector('.tm-spine .tm-grade')).toBeNull()
    expect(container.querySelector('.tm-spine')?.textContent).toBe('PG')
  })
})

describe('Quiet Field sheet', () => {
  it('is one table: a head only when asked, the Grade column named only on a graded night, totals without a strip', () => {
    const [row] = buildRows([spot(7, 'Jayson Tatum', 1)], [game(1, [line(7)])])
    const sheet = (head: boolean, graded: boolean) =>
      render(
        <Field label="Your starters today" head={head} graded={graded}>
          <Rows label="Starters">
            <Row row={row} />
          </Rows>
          <Totals label="Starters so far" totals={{ played: 1, on: 1, min: 30, fgm: 6, fga: 12, ftm: 2, fta: 2, tpm: 2, reb: 5, ast: 4, stl: 1, blk: 0, to: 2, pts: 21 }} />
        </Field>,
      )
    const bare = sheet(false, false)
    expect(screen.getByRole('table', { name: 'Your starters today' })).toBeInTheDocument()
    expect(screen.queryByRole('columnheader')).toBeNull()
    expect(screen.getByRole('rowgroup', { name: 'Starters' }).querySelectorAll('.tm-row')).toHaveLength(1)
    const total = bare.container.querySelector('.tm-tot')!
    expect(total).toHaveClass('ss-tot')
    expect(total.querySelector('.ss-tr')).toBeNull()
    expect(total.querySelector('.ss-pts')!.textContent).toBe('21')
    bare.unmount()

    const plain = sheet(true, false)
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Player', 'MIN', 'FG', 'FT', '3PM', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PTS',
    ])
    plain.unmount()

    sheet(true, true)
    expect(screen.getAllByRole('columnheader')[0].textContent).toBe('Grade')
  })
})

describe('Quiet Field slide', () => {
  it('draws no counts line of its own; a caller can still put one above (My Players)', () => {
    const bare = render(
      <Slide>
        <p>rows</p>
      </Slide>,
    )
    expect(bare.container.querySelector('.tm-slide-head')).toBeNull()
    bare.unmount()

    const withHead = render(
      <Slide head={<span>9 to come</span>}>
        <p>rows</p>
      </Slide>,
    )
    expect(withHead.container.querySelector('.tm-slide-head')?.textContent).toBe('9 to come')
    // nothing slides any more: no pager, no scroller
    expect(screen.queryByRole('button')).toBeNull()
  })
})
