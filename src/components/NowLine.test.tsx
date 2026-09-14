import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { NowLine } from './NowLine'

describe('the Now line', () => {
  it('is live and upright unless told otherwise, and says nothing to a screen reader', () => {
    const { container } = render(<NowLine className="mine" style={{ left: '40%' }} />)
    const line = container.querySelector<HTMLElement>('.nowline')!
    expect(line.dataset.state).toBe('live')
    expect(line.className).toBe('nowline mine')
    expect(line.style.left).toBe('40%')
    expect(line.getAttribute('aria-hidden')).toBe('true')
  })

  it('lies down along its axis and carries the quiet and final states', () => {
    const { container, rerender } = render(<NowLine lying state="quiet" />)
    const line = container.querySelector<HTMLElement>('.nowline')!
    expect(line.className).toBe('nowline lying')
    expect(line.dataset.state).toBe('quiet')
    rerender(<NowLine lying state="final" />)
    expect(line.dataset.state).toBe('final')
  })
})
