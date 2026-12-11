import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { PtsSpread } from '../lib/scoutHand'
import { Spread } from './Spread'

afterEach(cleanup)

const nights = (n: number, z: (i: number) => number, season = 2027) =>
  Array.from({ length: n }, (_, i) => ({ season, did: 20 + z(i) * 7, line: 20, z: z(i) }))

const spread = (over: Partial<PtsSpread> = {}): PtsSpread => ({
  j: 1.2,
  width: 7.6,
  low: 10.9,
  high: 29.1,
  nights: [...nights(10, (i) => (i % 2 ? 1.6 : -1.6), 2026), ...nights(20, (i) => (i === 3 ? 3.2 : i % 2 ? 0.4 : -0.6))],
  ...over,
})

describe('Spread', () => {
  it('draws every night as a stem and a dot, a clamp past 2.5, and names itself', () => {
    const { container, getByRole } = render(<Spread spread={spread()} line={20} tag="swingy" />)
    expect(container.querySelectorAll('.sp-dt')).toHaveLength(30)
    expect(container.querySelectorAll('.sp-st')).toHaveLength(30)
    expect(container.querySelectorAll('.sp-cap')).toHaveLength(1)
    // Nights 10+ off (|1.6 x 7| = 11.2 and 3.2 x 7) are in full ink.
    expect(container.querySelectorAll('.sp-dt.sp-far')).toHaveLength(11)
    expect(getByRole('img')).toHaveAccessibleName(
      'Swingy. His last 30 nights against our points line: 11 were 10 or more off. Next game: our line 20, most nights 11 to 29.',
    )
    expect([...container.querySelectorAll('.sp-ev')].map((t) => t.textContent)).toEqual(['29', '11'])
    expect(container.querySelector('.sp-hw')?.textContent).toBe('Swingy')
    expect(container.querySelector('.sp-dt title')?.textContent).toBe('9 pts · our line 20')
  })

  it('leaves the hand off for a player between the two, and keeps the figures', () => {
    const { container } = render(<Spread spread={spread({ j: 1.0 })} line={20} tag={null} />)
    expect(container.querySelector('.sp-hw')).toBeNull()
    expect(container.querySelectorAll('.sp-ev')).toHaveLength(2)
  })

  it('writes steady level', () => {
    const { container } = render(<Spread spread={spread({ j: 0.85 })} line={20} tag="steady" />)
    const dys = [...container.querySelectorAll('.sp-hw tspan')].map((t) => Number(t.getAttribute('dy')))
    expect(dys.every((d) => d === 0)).toBe(true)
  })
})
