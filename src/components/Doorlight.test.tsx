import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { markNavigation, writePageUrl } from '../lib/pageHistory'
import { Doorlight } from './Doorlight'

describe('Doorlight', () => {
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('stays away after a tab tap', () => {
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
    window.history.replaceState(null, '', '/?league=1&tab=league')
    render(<Doorlight />)
    act(() => {
      markNavigation()
      writePageUrl('?league=1&tab=moves')
    })
    expect(screen.queryByRole('navigation', { name: 'Return' })).toBeNull()
  })

  it('names the page and part a link came from, and takes you back like the browser does', () => {
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
    window.history.replaceState(null, '', '/?league=1&tab=league')
    render(<Doorlight />)
    act(() => {
      markNavigation({ from: { page: 'League', section: 'Game plan', tab: 'league' } })
      writePageUrl('?league=1&tab=moves')
    })
    const door = screen.getByRole('link', { name: 'Back to League, Game plan' })
    expect(door).toHaveAttribute('href', '/?league=1&tab=league')
    expect(door.textContent).toBe('LeagueGame plan')
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    fireEvent.click(door)
    expect(back).toHaveBeenCalledOnce()
    back.mockRestore()
  })

  it('lets a new tab open the page left by its address', () => {
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
    window.history.replaceState(null, '', '/?league=1&tab=league')
    render(<Doorlight />)
    act(() => {
      markNavigation({ from: { page: 'League' } })
      writePageUrl('?league=1&tab=moves')
    })
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {})
    fireEvent.click(screen.getByRole('link', { name: 'Back to League' }), { metaKey: true })
    expect(back).not.toHaveBeenCalled()
    back.mockRestore()
  })
})
