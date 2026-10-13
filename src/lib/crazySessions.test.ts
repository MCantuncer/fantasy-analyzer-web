import { describe, expect, it } from 'vitest'
import type { CrazyOne, CrazySession } from '../api/client'
import { calledBy, sessionShown, sessionView } from './crazySessions'

const rec = { nights: 0, picks: 0, caught: 0, expected: 0, leading: false, by_night: [] }
const early: CrazySession = { name: 'early', opens: 'a', taken: 'a', booms: [], boom_record: rec }
const actual: CrazySession = { name: 'actual', opens: 'b', calls_from: 'b', booms: [], boom_record: { ...rec, picks: 4 } }

describe('crazySessions', () => {
  it('shows the picked session while the night has it, else the night’s own', () => {
    const night = { session: 'early' as const, sessions: [early, actual] }
    expect(sessionShown(night, null)?.name).toBe('early')
    expect(sessionShown(night, 'actual')?.name).toBe('actual')
    expect(sessionShown({ session: 'actual', sessions: [actual] }, 'early')?.name).toBe('actual')
    expect(sessionShown({}, 'early')).toBeNull()
  })

  it('reads the night through one session', () => {
    const night = { booms: [{}], boom_record: rec, calls_from: 'x' } as unknown as CrazyOne
    const v = sessionView(night, actual)
    expect(v.booms).toEqual([]) // its own calls
    expect(v.boom_record?.picks).toBe(4)
    expect(v.calls_from).toBe('b')
    expect(sessionView(night, early).calls_from).toBeNull()
    expect(sessionView(night, null)).toBe(night)
  })

  it('a moonshot is called by the sessions that picked it', () => {
    expect(calledBy({ called: true, called_in: ['early'] }, 'early')).toBe(true)
    expect(calledBy({ called: true, called_in: ['early'] }, 'actual')).toBe(false)
    expect(calledBy({ called: true }, 'actual')).toBe(true) // an API without sessions: his last look
    expect(calledBy({ called: true }, 'early')).toBe(false)
  })
})
