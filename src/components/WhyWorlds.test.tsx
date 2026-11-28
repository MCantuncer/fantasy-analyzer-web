import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Leg } from '../lib/coupons'
import { WhyPanel, WorldLine } from './WhyWorlds'

afterEach(cleanup)

const leg = (played: boolean | null, actual: number | null = null, worlds = true): Leg =>
  ({
    id: 'duren-reb-10',
    kind: 'player',
    stat: 'REB',
    at: 10,
    bet: '10+',
    chance: 0.72,
    odd: 1.5,
    line: {
      stat: 'REB',
      name: 'Jalen Duren',
      playerId: 4433621,
      team: 'DET',
      ours: 11.9,
      book: 10.5,
      actual,
      rungs: [{ n: 10, odd: 1.5, book: 0.62, ours: 0.72, value: 0.08, hit: null, worlds: [[0.64, 0.8]] }],
      game: { away: 'MIL', home: 'DET' },
      build: {
        line: 11.9,
        usual: 10.9,
        usual_minutes: 29.5,
        minutes: 30.6,
        reasons: [
          { kind: 'teammate_doubt', text: 'Stewart may sit', minutes: 1.1, change: 0.7 },
          { kind: 'opponent', text: 'Against MIL', minutes: 0, change: 0.3 },
        ],
        trees: -0.1,
        rest: 0.1,
        recent: [13, 9, 12],
        recent_minutes: [31, 28, 30],
        worlds: worlds
          ? [{ player_id: 7, name: 'Isaiah Stewart', sits: 0.44, if_plays: 11.2, if_sits: 12.8, minutes: 2.5, played }]
          : [],
      },
    },
  }) as unknown as Leg

const ruler = () => screen.getByRole('img', { name: /^Our number \d/ })

describe('WhyPanel', () => {
  it('shows our call, with both worlds of the teammate who may sit as two parts of one bar', () => {
    render(<WhyPanel leg={leg(null)} />)
    const plays = screen.getByRole('button', { name: /^If Isaiah Stewart plays/ })
    const sits = screen.getByRole('button', { name: /^If Isaiah Stewart sits/ })
    expect(plays).toHaveAccessibleName('If Isaiah Stewart plays, 56% likely: our number 11.2 rebounds, 64% for 10+')
    expect(sits).toHaveAccessibleName('If Isaiah Stewart sits, 44% likely: our number 12.8 rebounds, 80% for 10+')
    expect(plays).toHaveAttribute('aria-pressed', 'false')
    expect(sits).toHaveAttribute('aria-pressed', 'false')
    expect(ruler()).toHaveAccessibleName(/^Our number 11\.9 rebounds/) // neither is pressed: our call
    expect(screen.queryByText('Ours', { exact: true, selector: '.lbl' })).toBeNull() // no third number beside them
  })

  it('turns the answer and the build into a world, and back', () => {
    render(<WhyPanel leg={leg(null)} />)
    const sits = screen.getByRole('button', { name: /^If Isaiah Stewart sits/ })
    fireEvent.click(sits)
    expect(sits).toHaveAttribute('aria-pressed', 'true')
    expect(ruler()).toHaveAccessibleName(/^Our number 12\.8 rebounds.*80% of nights/)
    expect(screen.getByRole('img', { name: /piece by piece/ })).toHaveAccessibleName(/Stewart out \+1\.6.*ours 12\.8/)
    fireEvent.click(screen.getByRole('button', { name: /^If Isaiah Stewart plays/ }))
    expect(ruler()).toHaveAccessibleName(/^Our number 11\.2 rebounds/)
    fireEvent.click(screen.getByRole('button', { name: /^If Isaiah Stewart plays/ })) // again: our call is back
    expect(ruler()).toHaveAccessibleName(/^Our number 11\.9 rebounds/)
  })

  it('opens on the world that happened once the game is over', () => {
    const { container } = render(<WhyPanel leg={leg(false, 13)} />)
    const sat = screen.getByRole('button', { name: /^Isaiah Stewart sat/ })
    expect(sat).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /^Isaiah Stewart played/ })).toHaveClass('is-dead')
    expect(ruler()).toHaveAccessibleName(/^Our number 12\.8 rebounds/)
    expect(container.querySelector('.ic-kw-ruler .got.hit')).toHaveTextContent('Got 13')
  })

  it('is the plain answer and build for a bet with one world', () => {
    render(<WhyPanel leg={leg(null, null, false)} />)
    expect(screen.queryByRole('group')).toBeNull()
    expect(ruler()).toHaveAccessibleName(/^Our number 11\.9 rebounds/)
  })
})

describe('WorldLine', () => {
  it('says which world happened on a settled row, and nothing before', () => {
    const { container, rerender } = render(<WorldLine leg={leg(null)} />)
    expect(container).toBeEmptyDOMElement()
    rerender(<WorldLine leg={leg(true, 9)} />)
    expect(container).toHaveTextContent('Stewart played')
    rerender(<WorldLine leg={leg(false, 13)} />)
    expect(container).toHaveTextContent('Stewart sat')
    expect(container.querySelector('.ic-kw-pen.strike')).not.toBeNull()
  })
})
