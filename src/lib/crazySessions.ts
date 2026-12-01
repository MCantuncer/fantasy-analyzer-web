import type { CrazyMoonshot, CrazyOne, CrazySession } from '../api/client'

/* Crazy 1's two looks a night (Can 2026-12-01, "Early Picks" and "Actual Picks"): his moonshot picks frozen
   when the night's calls open (22:30 Istanbul) and again 90 minutes before the first tip-off, once the
   first fives and the late injury news are in. Each keeps its own calls and record. */

export type SessionName = CrazySession['name']

/** The switch's words, in his voice: the evening's hunch, then his last word before tip-off. */
export const SESSION_LABEL: Record<SessionName, string> = { early: 'First Hunch', actual: 'Last Word' }

/** What each session is, for screen readers. */
export const SESSION_ABOUT: Record<SessionName, string> = {
  early: 'my picks as the night’s calls open',
  actual: 'my picks 90 minutes before the first tip, with the fives and late news in',
}

/** The session to show: the one picked, while this night has it, else the one the night opens on. */
export function sessionShown(
  data: Pick<CrazyOne, 'session' | 'sessions'>,
  picked: SessionName | null,
): CrazySession | null {
  const all = data.sessions ?? []
  return all.find((s) => s.name === picked) ?? all.find((s) => s.name === data.session) ?? all[0] ?? null
}

/** The night as one session sees it: its calls, its record, and when its calls land while still to come.
    A night without sessions (an older API) reads as it is. */
export function sessionView(data: CrazyOne, session: CrazySession | null): CrazyOne {
  if (!session) return data
  return {
    ...data,
    booms: session.booms ?? [],
    boom_record: session.boom_record,
    calls_from: session.calls_from ?? null,
  }
}

/** Whether a session called this moonshot: its picks for the night (``called_in``), and on an API without
    sessions his calls, which were the last look before tip-off. */
export function calledBy(m: Pick<CrazyMoonshot, 'called' | 'called_in'>, session: SessionName): boolean {
  return m.called_in ? m.called_in.includes(session) : session === 'actual' && m.called
}
