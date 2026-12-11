import { describe, expect, it } from 'vitest'
import { farNights, spreadSaid, tagSaid, type PtsSpread } from './scoutHand'

const spread: PtsSpread = {
  j: 1.18,
  width: 8.17,
  low: 14.4,
  high: 33.4,
  nights: [
    { season: 2026, did: 39, line: 23, z: 1.98 },
    { season: 2027, did: 14, line: 24, z: -1.22 },
    { season: 2027, did: 25, line: 24, z: 0.12 },
  ],
}

describe('Steady / Swingy words', () => {
  it('says the tag after a name, or nothing', () => {
    expect(tagSaid('swingy')).toBe(', swingy')
    expect(tagSaid('steady')).toBe(', steady')
    expect(tagSaid(null)).toBe('')
    expect(tagSaid(undefined)).toBe('')
  })

  it('counts nights 10 or more points off his line', () => {
    expect(farNights(spread)).toBe(2)
  })

  it('reads the spread the way the drawing shows it', () => {
    expect(spreadSaid(spread, 24.2, 'swingy')).toBe(
      'Swingy. His last 3 nights against our points line: 2 were 10 or more off. Next game: our line 24, most nights 14 to 33.',
    )
    expect(spreadSaid({ ...spread, nights: spread.nights.slice(1, 2) }, 24, null)).toBe(
      'His last 1 nights against our points line: 1 was 10 or more off. Next game: our line 24, most nights 14 to 33.',
    )
  })
})
