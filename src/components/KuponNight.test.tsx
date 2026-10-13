import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { KuponNight, KuponRecord, KuponVersion, Lead } from '../lib/kuponNight'
import { KuponRecordView, NightHistory, SlipState } from './KuponNight'

const T = (h: number) => new Date(Date.parse('2026-11-28T23:45:00Z') + h * 3600e3).toISOString()
const STOCK = { games: 5, open: 5, priced: 4, players: 11, rungs: 24 }
let id = 0
const ver = (h: number, kind: KuponVersion['kind'], names: string[], over: Partial<KuponVersion> = {}): KuponVersion => ({
  id: ++id,
  at: T(h),
  kind,
  rank: 0,
  why: null,
  same: null,
  stock: STOCK,
  legs: names.map((name, i) => ({
    game_id: i + 1,
    player_id: 100 + i,
    name,
    team: 'CHA',
    stat: 'ast',
    n: 8,
    odd: 1.6,
    ours: 0.7,
    tip: T(0),
    result: null,
    actual: null,
  })),
  odds: 4.02,
  chance: 0.33,
  locks: T(0),
  result: null,
  paid: null,
  saved: false,
  left_out: null,
  now: null,
  ...over,
})

function media() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce'),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }))
}

beforeEach(media)
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('SlipState: what a slip shows under its name', () => {
  it('before the cut: when it was built, and until when it can change', () => {
    const lead: Lead = { kind: 'safe', versions: [ver(-5.75, 'safe', ['LaMelo Ball'])], fixed: false, pick: 0 }
    render(<SlipState lead={lead} at={0} cut={T(-3.25)} title="Highest Confidence" onPick={() => {}} />)
    expect(screen.getByLabelText(/Built at .*, can change until/)).toBeTruthy()
  })

  it('after the pass: the saved ones as tabs; arrows move the pick', () => {
    const onPick = vi.fn()
    const lead: Lead = {
      kind: 'safe',
      versions: [ver(-4.5, 'safe', ['A B'], { saved: true }), ver(-3.75, 'safe', ['C D'], { saved: true, chance: 0.302, odds: 4.01 })],
      fixed: true,
      pick: 1,
    }
    render(<SlipState lead={lead} at={1} cut={T(-3.25)} title="Highest Confidence" onPick={onPick} />)
    const tabs = screen.getAllByRole('tab')
    expect(tabs).toHaveLength(2)
    expect(tabs[1].getAttribute('aria-selected')).toBe('true')
    expect(tabs[1].textContent).toContain('4.01 · 30%')
    fireEvent.keyDown(tabs[1], { key: 'ArrowRight' })
    expect(onPick).toHaveBeenCalledWith(0)
    fireEvent.click(tabs[0])
    expect(onPick).toHaveBeenLastCalledWith(0)
  })
})

describe('NightHistory: shut a strip, open a grid', () => {
  const night: KuponNight = {
    season: 2027,
    day: 41,
    date: '2026-11-28',
    days: [41],
    first_tip: T(0),
    cut: T(-3.25),
    versions: [
      ver(-7, 'safe', ['Jalen Brunson', 'LaMelo Ball'], { left_out: 'weaker', chance: 0.26 }),
      ver(-4.5, 'safe', ['LaMelo Ball', 'Cade Cunningham'], { saved: true }),
      ver(-4.5, 'players', ['LaMelo Ball', 'Cade Cunningham'], { saved: true, same: 'safe' }),
      ver(-4.5, 'surprise', ['A B', 'C D', 'E F'], { left_out: 'chance', odds: 12.47, chance: 0.102, now: [12.47, 0.081] }),
    ],
  }

  it('starts shut: a button with the count and the saved', () => {
    render(<NightHistory night={night} now={Date.parse(T(-1))} live phone={false} />)
    const b = screen.getByRole('button', { name: '4 Kupons built, 2 saved' })
    expect(b.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('opens into the grid; the reason shows on sight; the header or Esc folds it back', () => {
    render(<NightHistory night={night} now={Date.parse(T(-1))} live phone={false} />)
    fireEvent.click(screen.getByRole('button', { name: /4 Kupons built/ }))
    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Built at',
      'Highest Confidence',
      'Players Only',
      'Surprise',
    ])
    expect(table.textContent).toContain('Weaker')
    expect(table.textContent).toContain('Chance fell to 8%')
    // the dropped pick (Brunson) shows struck under the saved one, with no result
    const brunson = within(table).getAllByText('Brunson').map((n) => n.closest('li')?.className ?? '')
    expect(brunson).toHaveLength(2)
    expect(brunson[1]).toContain('is-dropped')
    const head = screen.getByRole('button', { name: /Fold/ })
    expect(head.getAttribute('aria-expanded')).toBe('true')
    fireEvent.keyDown(head, { key: 'Escape' })
    expect(screen.queryByRole('table')).toBeNull()
  })

  it("shows a match bet with its team's logo and the bet in words, never as a player", () => {
    const match = ver(-4.5, 'safe', ['LaMelo Ball'], { saved: true })
    const bets = [
      { name: 'MIA to win', team: 'MIA', stat: 'winner', n: 0 },
      { name: 'ATL +3.5', team: 'ATL', stat: 'margin', n: 3.5 },
    ].map((b, i) => ({ ...match.legs[0], ...b, game_id: 10 + i, player_id: null }))
    const withMatch: KuponNight = { ...night, versions: [{ ...match, legs: [...bets, match.legs[0]] }] }
    render(<NightHistory night={withMatch} now={Date.parse(T(-1))} live phone={false} />)
    fireEvent.click(screen.getByRole('button', { name: /Kupons? built/ }))
    const picks = [...screen.getByRole('table').querySelectorAll('li.kn-p')]
    const text = picks.map((li) => li.querySelector('.pk')!.textContent!.replace(/\s+/g, ' ').trim())
    expect(text).toEqual(['MIA to win', 'ATL +3.5', 'Ball 8+ AST'])
    // a logo where the face would be, and no "0+ WINNER" or "3.5+ MARGIN"
    expect(picks.slice(0, 2).every((li) => li.querySelector('.match-bet img.team-logo'))).toBe(true)
    expect(screen.getByRole('table').textContent).not.toMatch(/WINNER|MARGIN/)
  })

  it('phones: one kind at a time, picked from tabs', () => {
    render(<NightHistory night={night} now={Date.parse(T(-1))} live phone />)
    fireEvent.click(screen.getByRole('button', { name: /4 Kupons built/ }))
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(['Highest Confidence', 'Players Only', 'Surprise'])
    fireEvent.click(tabs[2])
    expect(screen.getByRole('table').textContent).toContain('Chance fell')
    expect(screen.getByRole('table').textContent).not.toContain('Weaker')
  })
})

describe('KuponRecordView', () => {
  const row = (h: number, won: boolean, saved = false) => ({
    day: 40,
    kind: 'safe' as const,
    at: T(h),
    to_first_tip: -h,
    to_cut: -3.25 - h,
    stock: STOCK,
    legs: 3,
    odds: 4,
    chance: 0.3,
    result: won ? ('won' as const) : ('lost' as const),
    paid: won ? 4 : null,
    saved,
  })
  const record: KuponRecord = { season: 2027, nights: 6, rows: [row(-7, true, true), row(-7.25, false), row(-1, false)] }

  it('shows said, happened, needed, n and signed units per band, and switches to stock', () => {
    render(<KuponRecordView record={record} phone={false} />)
    const rows = screen.getAllByRole('row')
    // two clock bands, then the saved ones
    expect(rows).toHaveLength(3)
    expect(rows[0].textContent).toContain('Before 21:00')
    expect(rows[0].textContent).toContain('Said 30% · Won 50% · Needed 25%')
    expect(rows[0].textContent).toContain('2 Kupons')
    expect(rows[0].textContent).toContain('+2.00') // +3 for the win at 4.00, −1 for the loss
    expect(rows[0].textContent).toContain('Needed 25%') // 2 Kupons over 8 in odds
    expect(rows[2].textContent).toContain('Saved')
    fireEvent.click(screen.getByRole('tab', { name: 'By Stock' }))
    expect(screen.getAllByRole('row')[0].textContent).toContain('Half the games or more')
  })
})
