import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { markNavigation, savedScroll, writePageUrl } from './pageHistory'

describe('pageHistory', () => {
  const scrollTo = vi.fn()
  beforeEach(() => {
    scrollTo.mockClear()
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo
  })
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('gives a page the visitor moved to its own entry, so Back returns to the one before', () => {
    window.history.replaceState(null, '', '/?league=1&tab=league')
    const before = window.history.length
    markNavigation()
    writePageUrl('?league=1&tab=moves')
    expect(window.history.length).toBe(before + 1)
    expect(window.location.search).toBe('?league=1&tab=moves')
    expect(scrollTo).toHaveBeenCalledWith({ top: 0 })
  })

  it('leaves the scroll alone for a switch made inside the page', () => {
    window.history.replaceState(null, '', '/?scout=1')
    markNavigation({ keepScroll: true })
    writePageUrl('?scout=2')
    expect(window.location.search).toBe('?scout=2')
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('edits the entry in place when nobody asked for another page', () => {
    window.history.replaceState(null, '', '/?league=1')
    const before = window.history.length
    writePageUrl('?league=1&season=2027')
    expect(window.history.length).toBe(before)
    expect(window.location.search).toBe('?league=1&season=2027')
  })

  it('adds no entry when the tap lands on the page already open', () => {
    window.history.replaceState(null, '', '/?league=1&tab=moves')
    const before = window.history.length
    markNavigation()
    writePageUrl('?league=1&tab=moves')
    expect(window.history.length).toBe(before)
    // and the mark is used up: a later automatic write still replaces
    writePageUrl('?league=1&tab=moves&film=last')
    expect(window.history.length).toBe(before)
  })

  it('keeps the scroll position with the entry being left', () => {
    window.history.replaceState({ other: 1 }, '', '/?league=1&tab=league')
    window.scrollY = 640
    markNavigation()
    writePageUrl('?league=1&tab=moves')
    expect(window.history.state).toBeNull()
    window.history.back()
    return new Promise<void>((done) =>
      window.addEventListener(
        'popstate',
        (e) => {
          expect(savedScroll(e.state)).toBe(640)
          expect((e.state as { other: number }).other).toBe(1)
          done()
        },
        { once: true },
      ),
    )
  })

  it('reads only a sensible saved scroll', () => {
    expect(savedScroll(null)).toBeNull()
    expect(savedScroll({ scrollY: -3 })).toBeNull()
    expect(savedScroll({ scrollY: 'x' })).toBeNull()
    expect(savedScroll({ scrollY: 12 })).toBe(12)
  })
})
