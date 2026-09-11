import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GIVE_UP_SECONDS, Waiting, WaitingPart } from './Waiting'

const answers = vi.fn<() => Promise<boolean>>()
vi.mock('../api/client', () => ({ serverAnswers: () => answers() }))

async function wait(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

describe('a page waiting for its data', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    answers.mockReset()
  })

  it('says nothing while the wait is short: one status line for screen readers, no words on screen', async () => {
    answers.mockResolvedValue(true)
    const { container } = render(<Waiting label="Loading the scoreboard" />)
    const stage = container.querySelector('.wt')!
    expect(stage.getAttribute('aria-busy')).toBe('true')
    expect(screen.getByRole('status').textContent).toBe('Loading the scoreboard')
    expect(screen.getByRole('status').className).toBe('sr-only')
    await wait(5_000)
    expect(container.querySelector('.wt-fact')).toBeNull()
    // no grey boxes
    expect(container.querySelector('.sk-bone')).toBeNull()
  })

  it('says the server is restarting while it does not answer, then that it is down instead of counting on', async () => {
    answers.mockResolvedValue(false)
    render(<Waiting label="Loading the scoreboard" />)
    expect(screen.queryByText(/restarting/)).toBeNull()

    await wait(7_000)
    expect(screen.getByText(/The server is restarting/)).toBeTruthy()
    expect(screen.getByText('7s')).toBeTruthy()

    await wait(GIVE_UP_SECONDS * 1000)
    expect(screen.queryByText(/restarting/)).toBeNull()
    expect(screen.getByRole('alert').textContent).toContain("The server isn't answering right now")
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
  })

  it('never blames the server when it answers and the load is just slow', async () => {
    answers.mockResolvedValue(true)
    render(<Waiting label="Loading the scoreboard" />)
    await wait(7_000)
    expect(screen.getByText('Still loading')).toBeTruthy()
    expect(screen.queryByText(/restarting|Waking/)).toBeNull()
  })
})

describe('a part of a standing page waiting for its data', () => {
  afterEach(cleanup)

  it('is a bare stage under the part\'s own name: no grey boxes, no words of its own', () => {
    const { container } = render(
      <section aria-busy="true" aria-label="My Players loading">
        <h2 data-part-lamp="">My Players</h2>
        <WaitingPart className="mp-wait" />
      </section>,
    )
    const stage = container.querySelector('.wt.wt-part.mp-wait')!
    expect(stage.textContent).toBe('')
    expect(container.querySelector('.sk-bone')).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('says its one status line for screen readers when the part has no other words for the wait', () => {
    render(<WaitingPart label="Loading the best move" />)
    expect(screen.getByRole('status').textContent).toBe('Loading the best move')
    expect(screen.getByRole('status').className).toBe('sr-only')
  })
})
