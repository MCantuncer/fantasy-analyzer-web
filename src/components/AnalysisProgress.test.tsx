import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnalysisCard } from './AnalysisProgress'

const answers = vi.fn<() => Promise<boolean>>()
vi.mock('../api/client', () => ({ serverAnswers: () => answers() }))

async function wait(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

const card = () => render(<AnalysisCard progress={0} stage="Starting" onBrowse={() => {}} waking />)

describe('loading card before the league answers', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    answers.mockReset()
  })

  it('says the server is restarting only when it does not answer', async () => {
    answers.mockResolvedValue(false)
    card()
    expect(screen.getByText('Reaching the server…')).toBeTruthy()
    await wait(5_000)
    expect(screen.getByText('The server is restarting…')).toBeTruthy()
    expect(screen.getByText(/Back in under a minute/)).toBeTruthy()
    expect(screen.queryByText(/naps/)).toBeNull()
    expect((screen.getByRole('button', { name: /Scores/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('says the league is loading when the server answers, and lets the other pages open', async () => {
    answers.mockResolvedValue(true)
    card()
    await wait(5_000)
    expect(screen.getByText('Loading your league…')).toBeTruthy()
    expect(screen.queryByText(/restarting|Back in under a minute|naps/)).toBeNull()
    expect((screen.getByRole('button', { name: /Scores/ }) as HTMLButtonElement).disabled).toBe(false)
  })
})
