import { describe, expect, it } from 'vitest'
import { crossing, followCrossing } from './crossing'

describe('the crossing light', () => {
  it('runs between the highest and the lowest beam, whichever wall they leave', () => {
    expect(crossing([540], [160, 244])).toEqual({ top: 160, bottom: 540 })
    expect(crossing([90, 150], [244])).toEqual({ top: 90, bottom: 244 })
  })

  it('has nothing to cross unless both walls have a player in the deal', () => {
    expect(crossing([], [160])).toBeNull()
    expect(crossing([540], [])).toBeNull()
  })

  it('marks the seam of a table with a deal on it, and clears the mark when it stops', () => {
    const table = document.createElement('div')
    table.innerHTML =
      '<div class="tt-give"><div class="park-row park-in"></div></div><div class="tt-mid"></div><div class="park-get"><div class="park-card"></div></div>'
    const mid = table.querySelector<HTMLElement>('.tt-mid')!
    const stop = followCrossing(table)
    expect(mid.hasAttribute('data-cross')).toBe(true)
    expect(mid.style.getPropertyValue('--cross-top')).toBe('0px')
    stop()
    expect(mid.hasAttribute('data-cross')).toBe(false)

    table.querySelector('.park-card')!.remove()
    followCrossing(table)
    expect(mid.hasAttribute('data-cross')).toBe(false)
  })

  it("follows another table's beams when the page names them", () => {
    const table = document.createElement('div')
    table.innerHTML =
      '<button class="tf-offer" aria-current="true"></button><button class="tf-offer"></button><div class="tt-mid"></div><div class="tf-card"></div>'
    const mid = table.querySelector<HTMLElement>('.tt-mid')!
    const stop = followCrossing(table, { give: '.tf-offer[aria-current]', get: '.tf-card' })
    expect(mid.hasAttribute('data-cross')).toBe(true)
    stop()
    expect(mid.hasAttribute('data-cross')).toBe(false)
    expect(followCrossing(table, { give: '.tf-offer[aria-current]', get: '.tf-none' })).toBeTypeOf('function')
    expect(mid.hasAttribute('data-cross')).toBe(false)
  })
})
