import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Game } from '../api/client'
import { nightScale } from '../lib/nightClock'
import { game } from '../test/fixtures'
import { GameLane, NightClock, NightFrame, NightHead, type LaneSides } from './ScoresNight'

afterEach(cleanup)

const MIN = 60_000
const TIP = new Date('2026-10-23T23:00:00Z').getTime()
const SIDES: LaneSides = { you: { name: 'Kucukesat Aspavas', colour: 'gold' }, rival: null }

function lane(g: Game, now: number, over: Partial<Parameters<typeof GameLane>[0]> = {}) {
  const scale = nightScale([g], now)!
  return render(
    <GameLane game={g} scale={scale} now={now} players={[]} sides={SIDES} open={false} index={0} onPick={() => {}} {...over} />,
  )
}

describe('GameLane', () => {
  it('hangs a scoreboard plate on Now: BONUS on the club that shoots, the count, timeouts as bars', () => {
    const side = (fouls: number[], to_give: number, timeouts: number) => ({
      fouls,
      spent: fouls.map(() => to_give === 0),
      to_give,
      timeouts,
    })
    const whistle = { away: side([3, 2], 2, 5), home: side([4, 4], 0, 3) }
    const g = game({ status: 'live', clock: 'Q2 3:00', quarters: { away: [30, 20], home: [28, 22] }, whistle })
    const { container, rerender } = lane(g, TIP + 40 * MIN)
    const rows = [...container.querySelectorAll('.fz-row')]
    expect(rows[0]).toHaveAttribute('data-bonus')
    expect(rows[0].textContent).toBe('BONUS')
    expect(rows[1]).not.toHaveAttribute('data-bonus')
    expect(rows[1].textContent).toBe('4')
    expect(rows.map((r) => r.querySelectorAll('.fz-to i').length)).toEqual([5, 3])
    expect(container.querySelector('.nc-lane')).toHaveClass('fz-on')
    expect(container.querySelector('.nc-main')!.textContent).toContain(`${g.away.name} in the bonus: 2 team fouls this period`)
    expect(container.querySelector('[aria-live="polite"]')).toBeEmptyDOMElement()

    // The other way round on the next poll: said aloud once.
    const scale = nightScale([g], TIP + 40 * MIN)!
    const next = { ...g, whistle: { away: side([3, 4], 0, 5), home: side([4, 4], 0, 3) } }
    rerender(
      <GameLane game={next} scale={scale} now={TIP + 40 * MIN} players={[]} sides={SIDES} open={false} index={0} onPick={() => {}} />,
    )
    expect(container.querySelector('[aria-live="polite"]')!.textContent).toBe(`${g.home.name} in the bonus.`)

    // At halftime only the timeouts stay; once it is over, no plate.
    const half = lane({ ...g, clock: 'Half' }, TIP + 40 * MIN).container
    expect(half.querySelector('.fz-plate')).toHaveAttribute('data-break')
    expect(half.querySelector('.fz-row[data-bonus]')).toBeNull()
    expect(lane({ ...g, status: 'final' }, TIP + 600 * MIN).container.querySelector('.fz-plate')).toBeNull()
  })

  it('lights each played quarter from the side of the club that won it, and leaves a level one dark', () => {
    const g = game({ quarters: { away: [30, 25, 28, 31], home: [26, 25, 34, 25] } })
    const { container } = lane(g, TIP + 600 * MIN)
    const panes = [...container.querySelectorAll('.nc-pane')]
    expect(panes.map((p) => p.getAttribute('data-kind'))).toEqual(['played', 'played', 'played', 'played'])
    expect(panes.map((p) => p.querySelector('.nc-light')?.getAttribute('data-side') ?? null)).toEqual([
      'away',
      null,
      'home',
      'away',
    ])
    expect(panes[0].querySelector('.nc-qa')).toHaveClass('won')
    expect(panes[0].querySelector('.nc-qh')).not.toHaveClass('won')
    expect(panes[2].textContent).toBe('2834')
    expect(screen.getByText('Final')).toBeInTheDocument()
  })

  it("shows each club's logo beside its name", () => {
    const { container } = lane(game({ status: 'scheduled' }), TIP - 60 * MIN)
    expect(container.querySelectorAll('.nc-team .team-logo')).toHaveLength(2)
  })

  it('stands a game still to come as four hollow panes, and is no button with nothing to open', () => {
    const { container } = lane(game({ status: 'scheduled' }), TIP - 60 * MIN)
    expect([...container.querySelectorAll('.nc-pane')].map((p) => p.getAttribute('data-kind'))).toEqual([
      'ahead',
      'ahead',
      'ahead',
      'ahead',
    ])
    expect(container.querySelector('[data-game]')!.tagName).toBe('DIV')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('marks our call hollow while the game is open, with a dot once right and a cross once wrong', () => {
    const call = { away: 110, home: 104, chance: 0.69 }
    const mark = (c: HTMLElement) => c.querySelector('.nc-calls .nc-mark')!.getAttribute('data-mark')
    const open = lane(game({ status: 'live', clock: 'Q2 3:00', call }), TIP + 40 * MIN)
    expect(mark(open.container)).toBe('open')
    // We had the away club, 69% sure: the mark sits on its row.
    expect(open.container.querySelector('.nc-calls .fav')!.textContent).toBe('11069%')
    cleanup()
    expect(mark(lane(game({ call }), TIP + 600 * MIN).container)).toBe('hit')
    cleanup()
    const lost = game({
      call,
      away: { pro_team_id: 10, abbrev: 'HOU', name: 'Houston Rockets', score: 99 },
      home: { pro_team_id: 24, abbrev: 'SA', name: 'San Antonio Spurs', score: 108 },
    })
    expect(mark(lane(lost, TIP + 600 * MIN).container)).toBe('miss')
  })

  it('says a final went to overtime', () => {
    const g = game({
      away: { pro_team_id: 10, abbrev: 'HOU', name: 'Houston Rockets', score: 125 },
      home: { pro_team_id: 24, abbrev: 'SA', name: 'San Antonio Spurs', score: 121 },
      quarters: { away: [30, 25, 28, 31], home: [26, 25, 34, 29] },
    })
    const { container } = lane(g, TIP + 600 * MIN)
    expect(screen.getByText('Final · OT')).toBeInTheDocument()
    expect(container.querySelectorAll('.nc-pane')).toHaveLength(5)
  })

  it('offers our call as a Pro feature where a Free account has none', () => {
    lane(game({ status: 'scheduled' }), TIP - 60 * MIN, { proCall: true })
    expect(screen.getByRole('button', { name: /Our call, Pro feature/ })).toBeInTheDocument()
  })
})

describe('NightHead and NightClock', () => {
  it('names the columns, and draws now only while it is on the night', () => {
    const g = game({ status: 'live', clock: 'Q2 3:00' })
    const on = nightScale([g], TIP + 40 * MIN)!
    const { container, rerender } = render(
      <div>
        <NightHead scale={on} calls matchup />
        <NightClock scale={on} live />
      </div>,
    )
    expect(screen.getByText('Score')).toBeInTheDocument()
    expect(screen.getByText('In your matchup')).toBeInTheDocument()
    expect(container.querySelector('.nc-h-call .nc-mark')).toHaveAttribute('data-mark', 'open')
    expect(container.querySelectorAll('.nc-hr')).toHaveLength(on.hours.length)
    expect(container.querySelector('.nc-now .nowline')).toHaveAttribute('data-state', 'live')

    const over = nightScale([game({})], TIP + 900 * MIN)!
    rerender(
      <div>
        <NightHead scale={over} calls={false} matchup={false} />
        <NightClock scale={over} live={false} />
      </div>,
    )
    expect(container.querySelector('.nc-now')).toBeNull()
    expect(screen.queryByText('Our call')).toBeNull()
    expect(screen.getByText('Your players')).toBeInTheDocument()
  })
})

describe('NightFrame', () => {
  const QUARTERS = { away: [30, 25, 28, 31], home: [26, 25, 34, 25] }

  it('slides every lane, the hours and the clock together when one lane is swiped', () => {
    const g = game({ quarters: QUARTERS })
    const now = TIP + 600 * MIN
    const scale = nightScale([g], now)!
    const lane = (i: number) => (
      <GameLane game={g} scale={scale} now={now} players={[]} sides={SIDES} open={false} index={i} onPick={() => {}} />
    )
    const { container } = render(
      <NightFrame scale={scale} night="d1">
        <NightHead scale={scale} calls matchup={false} />
        <NightClock scale={scale} live={false} />
        {lane(0)}
        {lane(1)}
      </NightFrame>,
    )
    const frame = container.querySelector<HTMLElement>('.nc')!
    expect(frame.style.getPropertyValue('--nc-span')).not.toBe('')
    const [a, b] = [...container.querySelectorAll<HTMLElement>('.nc-axis')]
    a.scrollLeft = 120
    fireEvent.scroll(a)
    expect(b.scrollLeft).toBe(120)
    for (const el of container.querySelectorAll<HTMLElement>('.nc-slide')) expect(el.style.transform).toBe('translateX(-120px)')
    expect(frame.dataset.more).toContain('left')
  })

  it('opens the box from a tap on the panes, as from the lane itself', () => {
    const onPick = vi.fn()
    const { container } = lane(game({ quarters: QUARTERS }), TIP + 600 * MIN, { onPick })
    fireEvent.click(container.querySelector('.nc-axis')!)
    expect(onPick).toHaveBeenCalledTimes(1)
  })
})
