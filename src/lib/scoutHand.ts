// Steady or Swingy (PlayerRef.pts_tag) and the card's spread (PlayerCardExtras.pts_spread): the words
// and what screen readers hear. Pure functions only; ScoutHand.tsx and Spread.tsx draw them.
import type { components } from '../api/schema'

export type PtsTag = 'steady' | 'swingy'
export type PtsSpread = components['schemas']['PtsSpread']

export const TAG_WORD: Record<PtsTag, string> = { steady: 'Steady', swingy: 'Swingy' }

/** Swingy's letters, over and under the rule (em); Steady stays level. */
export const SWING_OFFSETS = [-0.11, 0.1, -0.05, 0.07, -0.14, 0.06]

/** Points off his line that earn a night full ink. */
export const FAR_POINTS = 10

/** The word as screen readers hear it after a name: ", swingy". */
export function tagSaid(tag: PtsTag | null | undefined): string {
  return tag ? `, ${TAG_WORD[tag].toLowerCase()}` : ''
}

export function farNights(spread: PtsSpread): number {
  return spread.nights.filter((n) => Math.abs(n.did - n.line) >= FAR_POINTS).length
}

/** What the spread says, for screen readers. */
export function spreadSaid(spread: PtsSpread, line: number, tag: PtsTag | null): string {
  const far = farNights(spread)
  return (
    `${tag ? `${TAG_WORD[tag]}. ` : ''}His last ${spread.nights.length} nights against our points line: ` +
    `${far} ${far === 1 ? 'was' : 'were'} ${FAR_POINTS} or more off. Next game: our line ${Math.round(line)}, ` +
    `most nights ${Math.round(spread.low)} to ${Math.round(spread.high)}.`
  )
}
