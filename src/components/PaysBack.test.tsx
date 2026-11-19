import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { BookCut } from '../lib/iddaaCompare'
import { PaysBack } from './PaysBack'

const CUT: BookCut = {
  markets: [
    { family: 'total_ranges', markets: 83, overround: 1.524, payback: 0.656 },
    { family: 'two_way', markets: 4472, overround: 1.212, payback: 0.825 },
  ],
  bands: [
    {
      odds_from: 1.33,
      odds_to: 1.6,
      rungs: 1916,
      hits: 968,
      ours: 0.501,
      implied: 0.679,
      net: -492.13,
    },
    {
      odds_from: 12,
      odds_to: null,
      rungs: 1985,
      hits: 44,
      ours: 0.022,
      implied: 0.053,
      net: -1158.75,
    },
    {
      odds_from: 6,
      odds_to: 12,
      rungs: 0,
      hits: 0,
      ours: null,
      implied: null,
      net: 0,
    },
  ],
}

const rows = (c: HTMLElement) =>
  [...c.querySelectorAll('.pb-row')].map((r) => [
    r.querySelector('.pb-l > span')?.textContent,
    r.querySelector('.pb-n')?.textContent,
  ])

describe('What each bet pays back', () => {
  it('game bets best first, player rungs by odds, per 100 staked', () => {
    const { container } = render(<PaysBack cut={CUT} />)
    expect(screen.getByText('What each bet pays back')).toBeTruthy()
    expect(rows(container)).toEqual([
      ['Two\u2011way lines', '83'],
      ['Total points range', '66'],
      ['1.33–1.6', '74'], // (1916 − 492.13) / 1916
      ['12+', '42'],
    ])
    expect(screen.getByText('4,555 markets')).toBeTruthy()
    expect(screen.getByText('3,901 settled rungs')).toBeTruthy()
    expect(screen.getByText('968 of 1,916 landed')).toBeTruthy()
    expect(
      screen.getByRole('img', {
        name: 'Two\u2011way lines: 83 back for every 100, the book keeps 17',
      }),
    ).toBeTruthy()
  })
  it('no book chances on the card', () => {
    const { container } = render(<PaysBack cut={CUT} />)
    expect(container.textContent).not.toMatch(/%/)
  })
  it('nothing saved yet: no card', () => {
    const { container } = render(<PaysBack cut={{ markets: [], bands: [] }} />)
    expect(container.innerHTML).toBe('')
  })
})
