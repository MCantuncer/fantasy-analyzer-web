import { describe, expect, it } from 'vitest'
import { penArc, penBook, penHook, penRing, penStrike, penUnderline } from './pen'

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

describe('penHook', () => {
  const seat = { left: 100, top: 100, width: 26, height: 26 }
  const nums = (d: string) => (d.match(/-?\d+\.\d/g) ?? []).map(Number)
  const end = (d: string) => nums(d).slice(-2)

  it('side by side: rings the seat and lands just left of his face, with the word over the gap', () => {
    const face = { left: 240, top: 104, width: 26, height: 26 }
    const h = penHook(seat, face, { left: 600, top: 100, width: 40, height: 20 }, 50, 18)
    const [x, y] = end(h.d)
    expect(x).toBeLessThan(face.left)
    expect(x).toBeGreaterThan(face.left - 12)
    expect(y).toBeGreaterThan(face.top)
    expect(y).toBeLessThan(face.top + face.height)
    // the word sits between the seat and the face
    expect(h.x).toBeGreaterThan(seat.left + seat.width)
    expect(h.x + 50).toBeLessThan(face.left)
  })

  it('stacked: rings the seat, drops, and runs under the mark from left to right', () => {
    const mark = { left: 90, top: 200, width: 40, height: 20 }
    const h = penHook(seat, { left: 0, top: 196, width: 26, height: 26 }, mark, 50, 18)
    const [x, y] = end(h.d)
    expect(x).toBeGreaterThanOrEqual(mark.left + mark.width)
    expect(y).toBeGreaterThanOrEqual(mark.top + mark.height)
    expect(y).toBeLessThan(mark.top + mark.height + 8)
    // the word rides the drop: left of it, under the seat and above the mark
    expect(h.x + 50).toBeLessThan(mark.left)
    expect(h.y).toBeGreaterThan(seat.top + seat.height)
    expect(h.y + 18).toBeLessThan(mark.top)
  })

  it('starts on the ring round the seat either way', () => {
    for (const face of [{ left: 240, top: 104, width: 26, height: 26 }, { left: 0, top: 196, width: 26, height: 26 }]) {
      const [x, y] = nums(penHook(seat, face, { left: 90, top: 200, width: 40, height: 20 }, 50, 18).d)
      expect(Math.hypot(x - 113, y - 113)).toBeGreaterThan(13)
      expect(Math.hypot(x - 113, y - 113)).toBeLessThan(26)
    }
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
