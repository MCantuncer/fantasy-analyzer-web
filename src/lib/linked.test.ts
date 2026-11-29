import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { catKey, linked, lives, startLinking } from './linked'

function page() {
  document.body.innerHTML = `
    <ul>
      <li id="ast" data-k="cat:AST" data-h="cat:AST">AST</li>
      <li id="fg" data-k="cat:FG%" data-h="cat:FG%">FG%</li>
    </ul>
    <ol>
      <li id="helps" data-k="cat:AST cat:STL"><span id="tag" data-k="cat:AST">AST</span><button id="add">Add</button></li>
      <li id="other" data-k="cat:FG%"></li>
      <li id="none" data-k=""></li>
    </ol>
    <p id="plain">words</p>`
}
const el = (id: string) => document.getElementById(id)!
const hot = () => [...document.querySelectorAll('[data-hot]')].map((e) => e.id)
const linking = () => document.documentElement.hasAttribute('data-linking')
const point = (id: string, pointerType = 'mouse') =>
  el(id).dispatchEvent(Object.assign(new Event('pointerover', { bubbles: true }), { pointerType }))
const press = (id: string, pointerType: string) =>
  el(id).dispatchEvent(Object.assign(new Event('pointerdown', { bubbles: true }), { pointerType }))
const tap = (id: string) => {
  press(id, 'touch')
  el(id).dispatchEvent(new MouseEvent('click', { bubbles: true }))
}

describe('linked things', () => {
  let stop: () => void
  beforeEach(() => {
    vi.useFakeTimers()
    page()
    stop = startLinking()
  })
  afterEach(() => {
    stop()
    vi.useRealTimers()
  })

  it('writes the keys a thing lives under, and the ones it lights when pointed at', () => {
    expect(lives(catKey('AST'), catKey('STL'))).toEqual({ 'data-k': 'cat:AST cat:STL' })
    expect(linked(catKey('FG%'))).toEqual({ 'data-k': 'cat:FG%', 'data-h': 'cat:FG%' })
  })

  it('lights everything that shares the key once the pointer rests, and nothing while it only passes', () => {
    point('ast')
    vi.advanceTimersByTime(40)
    expect(linking()).toBe(false)
    point('plain')
    vi.advanceTimersByTime(500)
    expect(linking()).toBe(false)

    point('ast')
    vi.advanceTimersByTime(100)
    expect(linking()).toBe(true)
    expect(hot()).toEqual(['ast', 'helps', 'tag'])
  })

  it('moves to the next thing at once, crosses a gap without letting go, and lets go after it', () => {
    point('ast')
    vi.advanceTimersByTime(100)
    point('plain')
    vi.advanceTimersByTime(30)
    point('fg')
    vi.advanceTimersByTime(0)
    expect(hot()).toEqual(['fg', 'other'])
    point('plain')
    vi.advanceTimersByTime(100)
    expect(linking()).toBe(false)
    expect(hot()).toEqual([])
  })

  it('lets go on a press and on a key, so what they open never comes up dimmed', () => {
    point('ast')
    vi.advanceTimersByTime(100)
    press('ast', 'mouse')
    expect(linking()).toBe(false)
    point('fg')
    vi.advanceTimersByTime(100)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }))
    expect(linking()).toBe(false)
  })

  it('on a touch screen a tap lights, the same tap or a tap elsewhere lets go, and a control keeps its tap', () => {
    point('ast', 'touch')
    vi.advanceTimersByTime(200)
    expect(linking()).toBe(false)

    tap('ast')
    expect(hot()).toEqual(['ast', 'helps', 'tag'])
    tap('ast')
    expect(linking()).toBe(false)

    tap('fg')
    expect(hot()).toEqual(['fg', 'other'])
    tap('add')
    expect(linking()).toBe(false)
    tap('fg')
    tap('plain')
    expect(linking()).toBe(false)
  })
})
