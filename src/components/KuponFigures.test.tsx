import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { KuponFigures } from './KuponFigures'

afterEach(cleanup)

const figures = () =>
  within(screen.getByRole('list', { name: 'Kupons' }))
    .getAllByRole('listitem')
    .map((f) => f.textContent)

describe('KuponFigures', () => {
  it('says how the Kupons stand, the word on the first figure only', () => {
    render(<KuponFigures tally={{ landed: 1, alive: 1, lost: 2, kinds: { landed: ['safe'], alive: ['matches'], lost: ['players', 'surprise'] } }} />)
    expect(figures()).toEqual(['1 Kupon landed', '1 alive', '2 lost'])
  })

  it('draws no figure for a count of none', () => {
    render(<KuponFigures tally={{ landed: 0, alive: 3, lost: 0, kinds: { landed: [], alive: ['safe', 'players', 'surprise'], lost: [] } }} />)
    expect(figures()).toEqual(['3 Kupons alive'])
  })

  it('lights the Kupons a figure counts', () => {
    render(<KuponFigures tally={{ landed: 1, alive: 0, lost: 2, kinds: { landed: ['safe'], alive: [], lost: ['players', 'surprise'] } }} />)
    const [landed, lost] = within(screen.getByRole('list', { name: 'Kupons' })).getAllByRole('listitem')
    expect(landed.getAttribute('data-h')).toBe('kupon:safe')
    expect(lost.getAttribute('data-h')).toBe('kupon:players kupon:surprise')
  })
})
