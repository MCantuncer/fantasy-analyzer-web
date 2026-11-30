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
    render(<KuponFigures tally={{ landed: 1, alive: 1, lost: 2 }} />)
    expect(figures()).toEqual(['1 Kupon landed', '1 alive', '2 lost'])
  })

  it('draws no figure for a count of none', () => {
    render(<KuponFigures tally={{ landed: 0, alive: 3, lost: 0 }} />)
    expect(figures()).toEqual(['3 Kupons alive'])
  })
})
