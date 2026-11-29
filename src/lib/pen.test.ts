import { describe, expect, it } from 'vitest'
import { penArc, penBook, penRing, penStrike, penUnderline } from './pen'

describe('pen paths', () => {
  it('draws the same line for the same seed, and another for another', () => {
    expect(penRing(80, 24, 3)).toBe(penRing(80, 24, 3))
    expect(penRing(80, 24, 3)).not.toBe(penRing(80, 24, 4))
    expect(penUnderline(80, 24, 2)).toBe(penUnderline(80, 24, 2))
  })

  it('runs an underline under the box and a strike through it', () => {
    const ys = (d: string) => [...d.matchAll(/-?\d+\.\d\s(-?\d+\.\d)/g)].map((m) => +m[1])
    expect(Math.min(...ys(penUnderline(100, 20)))).toBeGreaterThan(20)
    const s = ys(penStrike(100, 20))
    expect(Math.min(...s)).toBeGreaterThan(0)
    expect(Math.max(...s)).toBeLessThan(20)
  })

  it('draws an arc from its start to its end and finishes with one barb', () => {
    const d = penArc(10, 100, 210, 60)
    expect(d.startsWith('M10.0 100.0 C')).toBe(true)
    expect(d).toMatch(/ 210\.0 60\.0 l-?\d/)
  })
})

describe('penBook', () => {
  it('lets the first of a kind draw, three kinds at most, and passes a freed turn on', () => {
    const b = penBook()
    b.claim('ring', 'a')
    b.claim('ring', 'b')
    b.claim('underline', 'c')
    b.claim('correction', 'd')
    b.claim('arc', 'e')
    expect(b.draws('ring', 'a')).toBe(true)
    expect(b.draws('ring', 'b')).toBe(false)
    expect(b.draws('arc', 'e')).toBe(false)
    b.release('ring', 'a')
    expect(b.draws('ring', 'b')).toBe(true)
    b.release('underline', 'c')
    expect(b.draws('arc', 'e')).toBe(true)
  })
})
