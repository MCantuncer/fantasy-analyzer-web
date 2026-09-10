import { render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { describe, expect, it } from 'vitest'
import { PenArc, PenCorrection, PenPage, PenRing, PenUnderline } from './Pen'

const inks = (kind: string) => document.querySelectorAll(`svg[data-pen="${kind}"]`).length

function Arc() {
  const a = useRef<HTMLSpanElement>(null)
  const b = useRef<HTMLSpanElement>(null)
  return (
    <>
      <span ref={a}>AST −7</span>
      <span ref={b}>+5</span>
      <PenArc from={a} to={b} />
    </>
  )
}

describe('Pen', () => {
  it('keeps the words readable and hides the ink from screen readers', () => {
    render(<PenRing>4 of 5</PenRing>)
    expect(screen.getByText('4 of 5')).toBeInTheDocument()
    expect(document.querySelector('svg[data-pen="ring"]')).toHaveAttribute('aria-hidden', 'true')
  })

  it('writes the word of a correction as real text', () => {
    render(<PenCorrection word="left out">Bench</PenCorrection>)
    expect(screen.getByText('Bench')).toBeInTheDocument()
    expect(screen.getByText('left out')).toBeInTheDocument()
  })

  it('draws every mark when no page is counting', () => {
    render(
      <>
        <PenRing>a</PenRing>
        <PenRing>b</PenRing>
      </>,
    )
    expect(inks('ring')).toBe(2)
  })

  it('never draws two of a kind on a page: the first is drawn, the next keeps its words', () => {
    render(
      <PenPage>
        <PenRing>first</PenRing>
        <PenRing>second</PenRing>
        <PenUnderline>pick</PenUnderline>
      </PenPage>,
    )
    expect(inks('ring')).toBe(1)
    expect(screen.getByText('first').querySelector('svg')).not.toBeNull()
    expect(screen.getByText('second').querySelector('svg')).toBeNull()
    expect(inks('underline')).toBe(1)
  })

  it('draws three marks a page at most', () => {
    render(
      <PenPage>
        <PenRing>a</PenRing>
        <PenUnderline>b</PenUnderline>
        <PenCorrection word="left out">c</PenCorrection>
        <Arc />
      </PenPage>,
    )
    expect(inks('ring') + inks('underline') + inks('correction') + inks('arc')).toBe(3)
    expect(inks('arc')).toBe(0)
  })

  it('gives a mark that leaves to the next one waiting', () => {
    const { rerender } = render(
      <PenPage>
        <PenRing key="a">first</PenRing>
        <PenRing key="b">second</PenRing>
      </PenPage>,
    )
    rerender(
      <PenPage>
        <PenRing key="b">second</PenRing>
      </PenPage>,
    )
    expect(screen.getByText('second').querySelector('svg')).not.toBeNull()
  })
})
