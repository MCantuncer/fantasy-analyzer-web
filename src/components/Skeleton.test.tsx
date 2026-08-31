import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GIVE_UP_SECONDS, ScoresSkeleton } from './Skeleton'

const answers = vi.fn<() => Promise<boolean>>()
vi.mock('../api/client', () => ({ serverAnswers: () => answers() }))

async function wait(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

describe('slow load pill', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    answers.mockReset()
  })

  it('says the server is restarting while it does not answer, then that it is down instead of counting on', async () => {
    answers.mockResolvedValue(false)
    render(<ScoresSkeleton />)
    expect(screen.queryByText(/restarting/)).toBeNull()

    await wait(7_000)
    expect(screen.getByText(/The server is restarting/)).toBeTruthy()

    await wait(GIVE_UP_SECONDS * 1000)
    expect(screen.queryByText(/restarting/)).toBeNull()
    expect(screen.getByRole('alert').textContent).toContain("The server isn't answering right now")
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
  })

  it('never blames the server when it answers and the load is just slow', async () => {
    answers.mockResolvedValue(true)
    render(<ScoresSkeleton />)
    await wait(7_000)
    expect(screen.getByText('Still loading')).toBeTruthy()
    expect(screen.queryByText(/restarting|Waking/)).toBeNull()
  })
})
