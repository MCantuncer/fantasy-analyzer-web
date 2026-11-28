import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Leg } from '../lib/coupons'
import { WhyBuild } from './WhyBuild'

afterEach(cleanup)

const leg = (build: Record<string, unknown> | null): Leg =>
  ({
    id: 'cade-ast-8',
    kind: 'player',
    stat: 'AST',
    at: 8,
    chance: 0.7,
    odd: 1.5,
    line: {
      stat: 'AST',
      name: 'Cade Cunningham',
      playerId: 4432166,
      team: 'DET',
      ours: 9.6,
      book: 8.5,
      rungs: [{ n: 8, odd: 1.5, book: 0.62, ours: 0.7, value: 0.05, hit: null }],
      game: { away: 'MIL', home: 'DET' },
      build,
    },
  }) as unknown as Leg

const build = {
  line: 9.6,
  usual: 8.7,
  usual_minutes: 34,
  minutes: 35.5,
  reasons: [
    { kind: 'teammates_out', text: 'Ivey out', minutes: 1.4, change: 0.5 },
    { kind: 'opponent', text: 'Against MIL', minutes: 0, change: 0.4 },
    { kind: 'back_to_back', text: 'Second night of a back-to-back', minutes: -0.6, change: -0.2 },
  ],
  trees: 0.1,
  rest: 0.2,
  recent: [10, 8, 9],
  recent_minutes: [36, 32, 33],
}

describe('WhyBuild', () => {
  it('reads our number piece by piece, from his usual night to ours, against the rung', () => {
    render(<WhyBuild leg={leg(build)} />)
    const chart = screen.getByRole('img', { name: /^Our number, piece by piece/ })
    expect(chart).toHaveAccessibleName(
      'Our number, piece by piece: his usual night 8.7 assists, Ivey out +0.5, Against MIL +0.4, ' +
        'Second night of a back-to-back −0.2, Team fit +0.2, Our past misses +0.1, ours 9.6; the rung 8+',
    )
    expect(screen.getByText('Ivey out')).toBeInTheDocument()
    expect(screen.getByText('Allows +5%')).toBeInTheDocument() // 0.4 of his usual 8.7
    expect(screen.getByText('Back-to-back')).toBeInTheDocument()
  })

  it('draws a teammate who may sit as a block with a dashed rest: what his sitting would add in full', () => {
    const stewart = {
      player_id: 7,
      name: 'Isaiah Stewart',
      sits: 0.44,
      if_plays: 9.2,
      if_sits: 10.1,
      minutes: 2.5,
      played: null,
    }
    const doubtful = {
      ...build,
      reasons: [
        { kind: 'teammate_doubt', text: 'Stewart may sit', minutes: 1.1, change: 0.4 },
        ...build.reasons.slice(1),
      ],
      rest: 0.3,
    }
    const { container, rerender } = render(<WhyBuild leg={leg(doubtful)} doubt={stewart} />)
    expect(container.querySelectorAll('.ic-kw-wf .maybe')).toHaveLength(1)
    expect(screen.getByText('44%')).toBeInTheDocument() // the key: Stewart 44% out
    expect(container.querySelector('.ic-kw-keys')).toHaveTextContent('Stewart 44% out')
    // In one of his worlds (no doubt passed) the same reason is a plain block.
    rerender(<WhyBuild leg={leg(doubtful)} />)
    expect(container.querySelector('.ic-kw-wf .maybe')).toBeNull()
  })

  it('sets his minutes and our chance beside the book in the tiles', () => {
    render(<WhyBuild leg={leg(build)} />)
    expect(screen.getByText('Expected minutes 35.5, his usual 34.0.')).toBeInTheDocument()
    expect(screen.getByText("Our chance 70%, the book's 62%; the book's line 8.5.")).toBeInTheDocument()
  })

  it('keeps the tiles but no build for a line saved without its game', () => {
    render(<WhyBuild leg={leg({ ...build, usual: null })} />)
    expect(screen.queryByRole('img', { name: /piece by piece/ })).toBeNull()
    expect(screen.getByText(/^Our chance 70%/)).toBeInTheDocument()
  })
})
