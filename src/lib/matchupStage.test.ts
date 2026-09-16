import { describe, expect, it } from 'vitest'
import type { PairCell } from './catStrip'
import { DEEP, landing, lightReach, marginText } from './matchupStage'

const cell = (stat: string, a: number | null, b: number | null, leader: PairCell['leader']): PairCell => ({
  stat,
  a,
  b,
  aSub: null,
  bSub: null,
  leader,
  subLeader: 'none',
  reach: 0,
  close: false,
})

describe('lightReach', () => {
  it('a lead of a fifth of the bigger number reaches the far wall, half of that reaches half way', () => {
    expect(lightReach(cell('REB', 100, 80, 'a'))).toBe(1)
    expect(lightReach(cell('REB', 100, 90, 'a'))).toBeCloseTo(0.5)
    expect(lightReach(cell('PTS', 80, 100, 'b'))).toBe(1)
    expect(lightReach(cell('REB', 300, 100, 'a'))).toBe(1)
  })

  it('shooting counts .100 as the far wall', () => {
    expect(lightReach(cell('FG%', 0.5, 0.45, 'a'))).toBeCloseTo(0.5)
    expect(lightReach(cell('FT%', 0.7, 0.81, 'b'))).toBe(1)
  })

  it('the narrowest lead keeps a sliver of light, and no leader has none', () => {
    expect(lightReach(cell('PTS', 500, 499, 'a'))).toBe(0.035)
    expect(lightReach(cell('STL', 30, 30, 'tie'))).toBe(0)
    expect(lightReach(cell('STL', null, null, 'none'))).toBe(0)
    expect(lightReach(cell('BLK', 20, 16.5, 'a'))).toBeGreaterThan(DEEP)
  })
})

describe('marginText', () => {
  it('prints the plain difference from the first seat, signed', () => {
    expect(marginText(cell('REB', 168, 144, 'a'))).toBe('+24')
    expect(marginText(cell('AST', 106, 108, 'b'))).toBe('−2')
    expect(marginText(cell('FG%', 0.509, 0.481, 'a'))).toBe('+.028')
    expect(marginText(cell('FT%', 0.719, 0.81, 'b'))).toBe('−.091')
  })

  it('a turnover lead reads minus, a tie reads =, and nothing reads nothing', () => {
    expect(marginText(cell('TO', 50, 58, 'a'))).toBe('−8')
    expect(marginText(cell('STL', 37, 37, 'tie'))).toBe('=')
    expect(marginText(cell('STL', null, null, 'none'))).toBe('')
  })
})

describe('landing', () => {
  it('stands on the side it lands, to the light\'s own scale, with its margin signed', () => {
    expect(landing(14.4, 144)).toEqual({ side: 'a', reach: 0.5, text: '+14' })
    expect(landing(-28.8, 144)).toEqual({ side: 'b', reach: 1, text: '−29' })
  })

  it('a small margin still stands clear of the wall, and level lands nowhere', () => {
    expect(landing(0.6, 144)?.reach).toBe(0.035)
    expect(landing(0.4, 144)).toBeNull()
    expect(landing(3, 0)).toBeNull()
  })
})
