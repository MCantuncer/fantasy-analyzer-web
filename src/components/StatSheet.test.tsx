import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { statLine } from '../lib/statLine'
import type { StatLine } from '../lib/statLine'
import { StatHead, StatRow, StatSheet, StatWho } from './StatSheet'

const LINE: StatLine = { min: 30, fgm: 2, fga: 8, ftm: 9, fta: 10, tpm: 0, reb: 5, ast: 4, stl: 1, blk: 2, to: 1, pts: 13 }

describe('the stat sheet', () => {
  it('is a table in the one column order, with the made share under FG and FT', () => {
    render(
      <StatSheet label="Your lineup tonight">
        <StatHead />
        <StatRow who={<StatWho name="K. George" sub="SG · Final" />} line={LINE} />
      </StatSheet>,
    )
    const table = screen.getByRole('table', { name: 'Your lineup tonight' })
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Player', 'MIN', 'FG', 'FT', '3PM', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PTS',
    ])
    expect(within(table).getByRole('rowheader').textContent).toBe('K. GeorgeSG · Final')
    expect(within(table).getAllByRole('cell').map((c) => c.textContent)).toEqual([
      '30', '2/8.250', '9/10.900', '0', '5', '4', '1', '2', '1', '13',
    ])
  })

  it('ties each stat name to its category when asked; minutes are no category, and an untied head lights nothing', () => {
    const { rerender } = render(
      <StatSheet label="Lineup">
        <StatHead linked />
      </StatSheet>,
    )
    const keys = () => screen.getAllByRole('columnheader').map((h) => h.getAttribute('data-h'))
    expect(keys()).toEqual([null, null, 'cat:FG%', 'cat:FT%', 'cat:3PM', 'cat:REB', 'cat:AST', 'cat:STL', 'cat:BLK', 'cat:TO', 'cat:PTS'])
    expect(screen.getByRole('columnheader', { name: 'REB' }).getAttribute('data-k')).toBe('cat:REB')
    rerender(
      <StatSheet label="Lineup">
        <StatHead />
      </StatSheet>,
    )
    expect(keys().every((k) => k === null)).toBe(true)
  })

  it('draws minutes as a share of a full game, quiets a zero, and weighs the points', () => {
    const { container } = render(
      <StatSheet label="Lineup">
        <StatRow who="K. George" line={LINE} data-k="p:1" />
        <StatRow who="B. Bench" line={{ ...LINE, min: 60, fga: 0, fgm: 0 }} />
      </StatSheet>,
    )
    const [a, b] = container.querySelectorAll<HTMLElement>('.ss-r')
    expect(a.style.getPropertyValue('--m')).toBe('0.625')
    expect(a.dataset.k).toBe('p:1')
    expect(a.querySelector('.ss-tr')).not.toBeNull()
    expect([...a.querySelectorAll('.ss-z')].map((c) => c.textContent)).toEqual(['0'])
    expect(a.querySelector('.ss-pts')!.textContent).toBe('13')
    // overtime never runs past the column, and no attempts is a quiet "—"
    expect(b.style.getPropertyValue('--m')).toBe('1')
    expect(b.querySelector('.ss-z')!.textContent).toBe('0/0—')
  })

  it('keeps the place of someone who has not played, prints a total without the strip, and adds the owner column', () => {
    const { container } = render(
      <StatSheet label="Box score" own>
        <StatHead own="Owner" />
        <StatRow who="D. Mitchell" own="You" line={null} />
        <StatRow who="Totals" own={null} line={LINE} total />
      </StatSheet>,
    )
    expect(container.querySelector('.ss')!.className).toBe('ss ss-own')
    expect(screen.getAllByRole('columnheader')).toHaveLength(12)
    const [rest, total] = container.querySelectorAll<HTMLElement>('.ss-r')
    expect(rest.className).toBe('ss-r ss-nostat')
    expect(within(rest).getAllByRole('cell').map((c) => c.textContent)).toEqual(['You', '', '', '', '', '', '', '', '', '', ''])
    expect(total.className).toBe('ss-r ss-tot')
    expect(total.querySelector('.ss-tr')).toBeNull()
    expect(total.style.getPropertyValue('--m')).toBe('')
  })

  it('sorts by a stat name when the page asks for it, and stands the sorted column in full ink', () => {
    const onSort = vi.fn()
    const { container } = render(
      <StatSheet label="Box score" lit="REB">
        <StatHead sort={{ column: 'REB', dir: 'asc', onSort, title: (c) => `Sort by ${c}` }} />
        <StatRow who="A. Thompson" line={LINE} />
      </StatSheet>,
    )
    // Minutes are no category: their name stays plain text.
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['FG', 'FT', '3PM', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PTS'])
    expect(screen.getByRole('columnheader', { name: 'REB' })).toHaveAttribute('aria-sort', 'ascending')
    expect(screen.getByRole('columnheader', { name: 'AST' })).not.toHaveAttribute('aria-sort')
    expect(container.querySelectorAll('.ss-r .ss-lit')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'AST' }))
    expect(onSort).toHaveBeenCalledWith('AST')
    expect(screen.getByRole('button', { name: 'AST' })).toHaveAttribute('title', 'Sort by AST')
  })

  it('runs words across the stat columns for someone with no figures', () => {
    const { container } = render(
      <StatSheet label="Lineup">
        <StatRow who="K. George" line={null} note="next Mon @ CHA" />
        <StatRow who="B. Bench" line={LINE} note="never shown beside figures" />
      </StatSheet>,
    )
    const [idle, played] = container.querySelectorAll<HTMLElement>('.ss-r')
    expect(idle.className).toBe('ss-r ss-nostat ss-words')
    expect(within(idle).getAllByRole('cell').map((c) => c.textContent)).toEqual(['next Mon @ CHA'])
    expect(idle.querySelector('.ss-note')).not.toBeNull()
    expect(played.querySelector('.ss-note')).toBeNull()
    expect(within(played).getAllByRole('cell')).toHaveLength(10)
  })

  it("marks the figures that moved a night's grade and prints minutes against his average", () => {
    const { container } = render(
      <StatSheet label="Lineup">
        <StatRow
          who="K. George"
          line={{ ...LINE, tpm: 0 }}
          drives={new Map([['FT', 'up'], ['FG', 'down'], ['3PM', 'down']])}
          minDelta={-6}
        />
        <StatRow who="B. Bench" line={LINE} minDelta={0} />
      </StatSheet>,
    )
    const [a, b] = container.querySelectorAll<HTMLElement>('.ss-r')
    expect(a.querySelector('.ss-drv-up')!.textContent).toBe('9/10.900, helped most')
    expect([...a.querySelectorAll('.ss-drv-down')].map((c) => c.textContent)).toEqual(['2/8.250, hurt most', '0, hurt most'])
    // a zero that moved the grade keeps its ink
    expect(a.querySelector('.ss-drv.ss-z')).toBeNull()
    expect(a.querySelector('.ss-md')!.textContent).toBe('−6 minutes against his average')
    expect(b.querySelector('.ss-md')!.textContent).toBe('±0 minutes against his average')
    expect(b.querySelector('.ss-drv')).toBeNull()
  })

  it('reads a game line and a lineup total the same way', () => {
    const rest = { fgm: 1, fga: 2, ftm: 3, fta: 4, tpm: 5, reb: 6, ast: 7, stl: 8, blk: 9, to: 10, pts: 11 }
    expect(statLine({ ...rest, minutes: 22 } as never).min).toBe(22)
    expect(statLine({ ...rest, min: 31, played: 2, on: 1 })).toEqual({ ...rest, min: 31 })
  })
})
