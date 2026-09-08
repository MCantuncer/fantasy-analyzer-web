import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useRoomLight } from './useRoomLight'

function Page({ active, tabs = true }: { active: string | null; tabs?: boolean }) {
  const room = useRoomLight(active)
  return (
    <>
      {tabs && (
        <nav className="sn-tabs">
          {['moves', 'league'].map((id) => (
            <button key={id} role="tab" aria-selected={active === id}>
              {id}
            </button>
          ))}
        </nav>
      )}
      <main ref={room} />
    </>
  )
}

/** jsdom lays nothing out: give the room and each tab a box. */
function fakeLayout(container: HTMLElement, tabs: Record<string, { left: number; width: number }>) {
  const main = container.querySelector('main')!
  main.getBoundingClientRect = () => ({ left: 40, width: 1200 }) as DOMRect
  container.querySelectorAll<HTMLElement>('[role="tab"]').forEach((tab) => {
    tab.getBoundingClientRect = () => tabs[tab.textContent ?? ''] as DOMRect
  })
  return main
}

describe('useRoomLight', () => {
  it("puts the light under the open tab's centre and leans it toward the middle of the room", () => {
    const { container } = render(<Page active="moves" />)
    const main = fakeLayout(container, { moves: { left: 60, width: 100 }, league: { left: 590, width: 100 } })
    window.dispatchEvent(new Event('resize'))
    expect(main.style.getPropertyValue('--tab-x')).toBe('70px')
    // far left of the room: the light swings right, into the room
    expect(main.style.getPropertyValue('--lean')).toBe('16deg')
  })

  it('stands the light straight under a tab in the middle of the room', () => {
    const { container } = render(<Page active="league" />)
    const main = fakeLayout(container, { moves: { left: 60, width: 100 }, league: { left: 590, width: 100 } })
    window.dispatchEvent(new Event('resize'))
    expect(main.style.getPropertyValue('--tab-x')).toBe('600px')
    expect(main.style.getPropertyValue('--lean')).toBe('0deg')
  })

  it('replays the opening when you change section', () => {
    const { container, rerender } = render(<Page active="moves" />)
    const main = container.querySelector('main')!
    const first = main.dataset.beat
    expect(first).toBeTruthy()
    rerender(<Page active="league" />)
    expect(main.dataset.beat).not.toBe(first)
    rerender(<Page active="league" />)
    expect(main.dataset.beat).not.toBe(first)
  })

  it('leaves the room alone when the tabs are hidden or there are none', () => {
    const hidden = render(<Page active="moves" />)
    const main = fakeLayout(hidden.container, { moves: { left: 0, width: 0 }, league: { left: 0, width: 0 } })
    window.dispatchEvent(new Event('resize'))
    expect(main.style.getPropertyValue('--tab-x')).toBe('')

    const none = render(<Page active={null} tabs={false} />)
    const bare = none.container.querySelector('main')!
    expect(bare.dataset.beat).toBeUndefined()
    expect(bare.style.getPropertyValue('--tab-x')).toBe('')
  })
})
