import { render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PenArc, PenCorrection, PenHook, PenPage, PenRing, PenUnderline } from './Pen'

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

/** Two things one above the other in a lane 60 wide: `from` low, `to` at the given top. */
function Stacked({ toTop }: { toTop: number }) {
  const a = useRef<HTMLSpanElement>(null)
  const b = useRef<HTMLSpanElement>(null)
  return (
    <>
      <span ref={a} data-r="0,250,60,16">
        −2
      </span>
      <span ref={b} data-r={`24,${toTop},11,11`} />
      <PenArc from={a} to={b} />
    </>
  )
}

function Hook({ withSeat = true }: { withSeat?: boolean }) {
  const seat = useRef<HTMLSpanElement>(null)
  const face = useRef<HTMLSpanElement>(null)
  const mark = useRef<HTMLElement>(null)
  return (
    <>
      {withSeat && <span ref={seat}>G</span>}
      <span ref={face}>face</span>
      <b ref={mark}>14 pts</b>
      <PenHook seat={seat} face={face} mark={mark} word="left out" />
    </>
  )
}

const box = (x: number, y: number, w: number, h: number) =>
  ({ x, y, left: x, top: y, right: x + w, bottom: y + h, width: w, height: h, toJSON: () => ({}) }) as DOMRect

describe('PenArc between two stacked things', () => {
  afterEach(() => vi.restoreAllMocks())
  const measured = () =>
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const r = this.getAttribute('data-r')?.split(',').map(Number)
      return r ? box(r[0], r[1], r[2], r[3]) : box(0, 0, 60, 300)
    })

  it('leaves the side that faces the other, bows out to the right and stops short of it', () => {
    measured()
    render(<Stacked toTop={30} />)
    const d = document.querySelector('svg[data-pen="arc"] path')!.getAttribute('d')!
    // From just above the lower thing to just under the upper one.
    expect(d.startsWith('M32.0 247.0 C')).toBe(true)
    expect(d).toContain(' 34.5 45.0 l')
    const [c1x] = d.split('C')[1].trim().split(/[ ,]/).map(Number)
    expect(c1x).toBeGreaterThan(40)
    expect(c1x).toBeLessThanOrEqual(32 + 22 * 1.1)
  })

  it('draws nothing between two things closer than a short stroke', () => {
    measured()
    render(<Stacked toTop={226} />)
    expect(document.querySelector('svg[data-pen="arc"]')).not.toBeNull()
    expect(document.querySelector('svg[data-pen="arc"] path')).toBeNull()
  })
})

describe('Pen', () => {
  it('a hook is the page ring: its ink and its word are decoration, and a second ring stays undrawn', () => {
    render(
      <PenPage>
        <Hook />
        <PenRing>4 of 5</PenRing>
      </PenPage>,
    )
    expect(inks('ring')).toBe(1)
    expect(document.querySelector('svg.pen-hook')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText('left out')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText('4 of 5')).toBeInTheDocument()
  })

  it('a hook with no seat on the page draws no stroke and shows no word', () => {
    render(<Hook withSeat={false} />)
    expect(document.querySelector('svg.pen-hook path')).toBeNull()
    expect(screen.getByText('left out')).not.toBeVisible()
  })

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
