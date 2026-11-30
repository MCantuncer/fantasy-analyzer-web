import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { game, line } from '../test/fixtures'
import { BoxQuarters, TeamSheet, type Owner } from './ScoresBoxSheet'

afterEach(cleanup)

const OWNERS = new Map<number, Owner>([[3, { abbrev: 'KEA', name: 'Kucukesat Aspavas', colour: 'gold' }]])

describe('TeamSheet', () => {
  const g = game({
    lines: [
      line({ player_id: 1, name: 'Alperen Sengun', position: 'C', starter: true, minutes: 34, pts: 29 }),
      line({ player_id: 2, name: 'Amen Thompson', position: 'SF', starter: true, owner_team_id: 3, minutes: 36, pts: 20 }),
      line({ player_id: 3, name: 'Tari Eason', position: 'PF', minutes: 18, pts: 12 }),
      line({ player_id: 4, name: 'Victor Wembanyama', pro_team_id: 24, pts: 25 }),
    ],
  })
  const show = (sort: Parameters<typeof TeamSheet>[0]['sort'] = null) =>
    render(<TeamSheet game={g} side={g.away} teamId={3} rivalId={null} owners={OWNERS} sort={sort} onSort={() => {}} fiveFirst />)

  it('lists the starters by minutes, the bench under its cut, and the club totals last', () => {
    show()
    const sheet = screen.getByRole('table', { name: 'Houston Rockets box score' })
    const [starters, bench] = sheet.querySelectorAll('[role="rowgroup"]')
    expect([...starters.querySelectorAll('.bx-name')].map((n) => n.textContent)).toEqual(['A. Thompson', 'A. Sengun'])
    expect(bench).toHaveTextContent('Bench1')
    expect(bench.querySelector('.bx-name')).toHaveTextContent('T. Eason')
    // His position stands after his name; the other club's players are not on this sheet.
    expect(starters.querySelector('.bx-pos')).toHaveTextContent('SF')
    expect(sheet).not.toHaveTextContent('Wembanyama')
    const team = within(sheet).getByRole('row', { name: /^Team/ })
    expect(team.querySelector('.ss-min')).toHaveTextContent('88')
    expect(team.querySelector('.ss-pts')).toHaveTextContent('61')
    expect(team.querySelector('.ss-tr')).toBeNull()
  })

  it('ranks the whole club together under a sort, the starters still told apart', () => {
    show({ cat: 'pts', dir: 'asc' })
    const sheet = screen.getByRole('table', { name: 'Houston Rockets box score' })
    expect(sheet.querySelectorAll('[role="rowgroup"]')).toHaveLength(1)
    expect([...sheet.querySelectorAll('.bx-name')].map((n) => n.textContent)).toEqual(['T. Eason', 'A. Thompson', 'A. Sengun'])
    expect(sheet.querySelectorAll('.sc-starter')).toHaveLength(2)
    expect(within(sheet).getByRole('columnheader', { name: 'PTS' })).toHaveAttribute('aria-sort', 'ascending')
  })

  it('slides its rows sideways under the pinned names, the column names following them', () => {
    show()
    const sheet = screen.getByRole('table', { name: 'Houston Rockets box score' })
    const slide = sheet.querySelector<HTMLElement>('.bx-slide')!
    expect(slide.querySelectorAll('[role="row"]').length).toBeGreaterThan(0)
    slide.scrollLeft = 90
    fireEvent.scroll(slide)
    expect(sheet.querySelector<HTMLElement>('.ss-h')!.style.getPropertyValue('--bx-x')).toBe('-90px')
  })
})

describe('BoxQuarters', () => {
  it('prints each side by quarter with the total, and names an overtime', () => {
    render(<BoxQuarters game={game({ quarters: { away: [30, 25, 28, 27, 4], home: [26, 25, 34, 25, 0] } })} />)
    const table = screen.getByRole('table', { name: 'Score by quarter' })
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Club', 'Q1', 'Q2', 'Q3', 'Q4', 'OT', 'T'])
    const [, away] = within(table).getAllByRole('row')
    expect(within(away).getAllByRole('cell').map((c) => c.textContent)).toEqual(['30', '25', '28', '27', '4', '114'])
  })

  it('is not there for a game with no quarters', () => {
    const { container } = render(<BoxQuarters game={game({})} />)
    expect(container).toBeEmptyDOMElement()
  })
})
