import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { CategoryScore, DayLineup, LineupSpot, PickupIdea, ScoreDay } from '../api/client'
import { todayLine } from '../lib/matchupSheet'
import type { TodayData } from '../lib/todayData'
import type { WeekPlan } from '../lib/weekPlan'
import { game, line } from '../test/fixtures'
import { FlipLine, MatchupSheet, type SheetSide } from './MatchupSheet'

afterEach(cleanup)

// The Line Score snapshot: Kucukesat Aspavas against Çayyolu Bastards, 2–5–2 today, 4–4–1 this week.
const STATS = ['FG%', 'FT%', '3PM', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PTS']
const week = (values: number[], results: string): CategoryScore[] =>
  STATS.map((stat, i) => ({ stat, value: values[i], result: results[i] }))
const KA: SheetSide = {
  id: 3,
  name: 'Kucukesat Aspavas',
  colour: '#f5b53d',
  week: week([0.509, 0.744, 60, 225, 134, 37, 25, 62, 539], 'WLLWLTWWL'),
  left: 21,
}
const CB: SheetSide = {
  id: 6,
  name: 'Çayyolu Bastards',
  colour: '#a3e35a',
  week: week([0.476, 0.746, 82, 181, 144, 37, 11, 69, 669], 'LWWLWTLLW'),
  left: 22,
}

const SCORES: ScoreDay = {
  league_id: 1,
  season: 2027,
  day: 34,
  date: '2026-11-22',
  live: true,
  updated_at: '2026-11-21T21:29:00Z',
  complete: true,
  days: [],
  week: [],
  games: [
    game({
      id: 1,
      status: 'live',
      clock: 'Q3 2:10',
      lines: [
        line({
          player_id: 1,
          name: 'Donovan Mitchell',
          fgm: 5,
          fga: 10,
          ftm: 2,
          fta: 2,
          tpm: 1,
          reb: 6,
          ast: 5,
          stl: 1,
          blk: 0,
          to: 3,
          pts: 21,
        }),
        line({
          player_id: 2,
          name: 'Jalen Brunson',
          fgm: 3,
          fga: 7,
          ftm: 4,
          fta: 4,
          tpm: 5,
          reb: 30,
          ast: 16,
          stl: 5,
          blk: 0,
          to: 5,
          pts: 53,
        }),
      ],
    }),
    game({ id: 2, status: 'scheduled', start: '2026-11-22T00:30:00Z', lines: [] }),
  ],
}

const spot = (player_id: number, name: string, slot: string, game_id: number | null): LineupSpot => ({
  player_id,
  name,
  pro_team_id: 10,
  slot,
  slot_id: 0,
  starting: slot !== 'BE' && slot !== 'IR',
  injury_status: 'ACTIVE',
  game_id,
  eligible: ['UTIL'],
})
const lineup = (team_id: number, spots: LineupSpot[]): DayLineup => ({
  league_id: 1,
  season: 2027,
  team_id,
  day: 34,
  date: '2026-11-22',
  spots,
  open_slots: [],
  fetched_at: '2026-11-21T21:29:00Z',
})
const TODAY: TodayData = {
  scores: SCORES,
  lineups: [
    lineup(3, [
      spot(1, 'Donovan Mitchell', 'PG', 1),
      spot(3, 'Jayson Tatum', 'SF', 2),
      spot(5, 'Ajay Mitchell', 'BE', null),
    ]),
    lineup(6, [spot(2, 'Jalen Brunson', 'PG', 1), spot(4, 'Kevin Durant', 'SF', 2), spot(6, 'Cam Thomas', 'SF', 2)]),
  ],
  stale: false,
  refetch: () => {},
}

const sheet = (over: Partial<Parameters<typeof MatchupSheet>[0]> = {}) =>
  render(
    <MatchupSheet
      title="Your matchup"
      a={KA}
      b={CB}
      mine
      week={{ wins: 4, losses: 4, ties: 1 }}
      view="today"
      canToday
      onView={() => {}}
      today={TODAY}
      myId={3}
      {...over}
    />,
  )

const items = () => within(screen.getByRole('list', { name: /categories/ })).getAllByRole('listitem')

describe('todayLine', () => {
  it("reads today's score, who's still to come and the strip's figures from the two lineups", () => {
    const l = todayLine(TODAY)
    expect(l.rec).toEqual({ wins: 2, losses: 5, ties: 2 })
    expect(l.toCome).toEqual([1, 2])
    expect(l.live).toBe(true)
    expect(l.figures[0].find((v) => v.stat === 'FG%')!.value).toBe(0.5)
    expect(l.figures[1].find((v) => v.stat === 'FG%')!.value).toBe(0.429)
  })
})

describe('MatchupSheet', () => {
  it('Today: the score reads 2–5–2 with the week under it, and the lineup is open', () => {
    sheet()
    expect(screen.getByRole('img', { name: /Today 2 won, 5 lost, 2 tied\. Week 4–4–1\./ })).toBeTruthy()
    expect(screen.getByText('Live')).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Your players' })).toBeTruthy()
    // The sheet draws the score and the categories itself: the lineup under it is one team's stat sheet.
    expect(screen.getAllByRole('table')).toHaveLength(1)
    expect(screen.getByRole('table', { name: 'Your starters today' })).toBeTruthy()
  })

  it('the strip has nine labelled categories, close on the four the week can still flip', () => {
    sheet()
    const list = items()
    expect(list).toHaveLength(9)
    expect(list[0].getAttribute('aria-label')).toBe('FG%: you .500, Bastards .429, you lead. Week .509 to .476')
    const close = list.filter((li) => li.getAttribute('aria-label')!.includes('Close this week'))
    expect(close.map((li) => li.getAttribute('aria-label')!.split(':')[0])).toEqual(['FT%', 'AST', 'STL', 'TO'])
  })

  it('marks your team with a "You" tag beside its season, once', () => {
    sheet({ a: { ...KA, standing: '22–23–0 · 6th' } })
    const seat = document.querySelector('.stg-id')!
    expect(seat.querySelector('.stg-nm')!.textContent).toBe('Kucukesat Aspavas')
    expect(seat.querySelector('.stg-rc')!.textContent).toBe('You22–23–0 · 6th')
    expect(document.querySelectorAll('.youtag')).toHaveLength(1)
  })

  it('the light comes through the wall of whoever leads, as far as the lead, with the margin at its edge', () => {
    sheet({ view: 'week' })
    const lane = (stat: string) => items().find((li) => li.getAttribute('aria-label')!.startsWith(`${stat}:`))!
    // REB 225 to 181: you lead by a fifth of the bigger number, so the light is at the far wall.
    expect(lane('REB').dataset.lead).toBe('a')
    expect(Number(lane('REB').style.getPropertyValue('--stg-a'))).toBeCloseTo(0.978, 3)
    expect(lane('REB').style.getPropertyValue('--stg-b')).toBe('0')
    expect(lane('REB').querySelector('.stg-mg')!.textContent).toBe('+44')
    // TO 62 to 69: fewer wins, so the lead is yours and the plain difference reads −7.
    expect(lane('TO').dataset.lead).toBe('a')
    expect(lane('TO').querySelector('.stg-mg')!.textContent).toBe('−7')
    expect(lane('FT%').dataset.lead).toBe('b')
    expect(lane('FT%').querySelector('.stg-mg')!.textContent).toBe('−.002')
    expect(lane('STL').dataset.lead).toBe('tie')
    expect(lane('STL').querySelector('.stg-mg')!.textContent).toBe('=')
  })

  it('counts what is left and what is close, and the close count lights the close lanes', () => {
    sheet({ view: 'week' })
    const counts = [...document.querySelectorAll('.stg-counts li')]
    expect(counts.map((li) => li.textContent)).toEqual(['21your games left', '22their games left', '4close'])
    expect(counts[2].getAttribute('data-h')).toBe('close')
    const close = items().filter((li) => li.getAttribute('data-k')!.split(' ').includes('close'))
    expect(close.map((li) => li.getAttribute('data-h'))).toEqual(['cat:FT%', 'cat:AST', 'cat:STL', 'cat:TO'])
  })

  it('Week: the week score on top, today under it, and the week extras instead of the lineup', () => {
    sheet({ view: 'week', weekExtras: <p>Projected final</p> })
    expect(screen.getByRole('img', { name: /This week 4 won, 4 lost, 1 tied\. Today 2–5–2\./ })).toBeTruthy()
    expect(screen.getByText('Projected final')).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Your players' })).toBeNull()
    // The week drives the light, and today's figures sit under the week's.
    expect(items()[0].getAttribute('aria-label')).toBe('FG%: you .509, Bastards .476, you lead. Today .500 to .429')
  })

  it("someone else's matchup: week only, no side taken, no badge", () => {
    sheet({ title: 'Matchup of the week', mine: false, view: 'week', canToday: false, today: null, myId: null })
    expect(screen.queryByRole('group', { name: 'Today or the whole week' })).toBeNull()
    expect(document.querySelector('.stg.mine')).toBeNull()
    expect(document.querySelector('.stg-counts')!.textContent).toBe("21Aspavas' games left22Bastards' games left4close")
    expect(screen.queryByRole('img', { name: 'your team' })).toBeNull()
    expect(document.querySelector('.youtag')).toBeNull()
  })
})

// AST stands 134–144; as is it lands −6, with the pickup +2: on your side of the floor.
const PLAN: WeekPlan = {
  stat: 'AST',
  now: { mine: 134, theirs: 144 },
  asIs: -6,
  rows: [
    { id: 1, name: 'Donovan Mitchell', starts: 2, adds: 11.8 },
    { id: 3, name: 'Jayson Tatum', starts: 1, adds: 6.1 },
  ],
  more: { starts: 0, adds: 0 },
  mine: { starts: 3, adds: 17.9 },
  theirs: { starts: 4, adds: 13.9 },
  add: {
    idea: {
      add: { id: 50, name: 'Tre Jones', pro_team: 'CHI', positions: ['PG'], injury_status: 'ACTIVE' },
      drop: { id: 5, name: 'Ajay Mitchell', pro_team: 'OKC', positions: ['SG'], injury_status: 'ACTIVE' },
      availability: 'FREEAGENT',
    } as unknown as PickupIdea,
    adds: 8.2,
    lands: 2.2,
  },
  lands: 2.2,
  flips: true,
  scale: 172,
}

describe('the Game plan beside the stage', () => {
  it('says the category, where it stands, where it lands, who still plays and the pickup', () => {
    let seen = 0
    sheet({ view: 'week', plan: PLAN, through: 'Sun 29', onSeeMove: () => seen++ })
    const card = within(screen.getByRole('complementary', { name: 'Game plan' }))
    expect(card.getByText('through Sun 29')).toBeTruthy()
    expect(card.getByText('134–144')).toBeTruthy()
    const marks = within(card.getByRole('list', { name: 'AST margin from your side' })).getAllByRole('listitem')
    expect(marks.map((li) => li.textContent)).toEqual(['−6as is', '+2pickup'])
    const rows = within(card.getByRole('list', { name: 'Who still plays for your AST' })).getAllByRole('listitem')
    expect(rows.map((li) => li.textContent)).toEqual(['Donovan Mitchell2 starts+11.8', 'Jayson Tatum+6.1'])
    expect(card.getByText(/You, 3 starts/).textContent).toBe('You, 3 starts+17.9')
    expect(card.getByText(/Them, 4 starts/).textContent).toBe('Them, 4 starts+13.9')
    expect(card.getByText('Free agent · for Mitchell')).toBeTruthy()
    fireEvent.click(card.getByRole('button', { name: 'See the move' }))
    expect(seen).toBe(1)
  })

  it('Week: a landing on the other side is drawn on its own lane, a ring with its margin', () => {
    sheet({ view: 'week', plan: PLAN })
    const ast = items().find((li) => li.getAttribute('data-h') === 'cat:AST')!
    expect(ast.getAttribute('aria-label')).toMatch(/Bastards lead.*\. On course for \+2$/)
    expect(ast.querySelector('.stg-land.a')!.textContent).toBe('+2')
    expect(ast.querySelector('svg[data-pen="arc"]')).not.toBeNull()
    expect(document.querySelectorAll('.stg-land')).toHaveLength(1)
    // The card and its lane answer to the same category.
    expect(screen.getByRole('complementary', { name: 'Game plan' }).getAttribute('data-k')).toContain('cat:AST')
  })

  it('Today: the card stays, the landing is not drawn on today\'s light', () => {
    sheet({ view: 'today', plan: PLAN })
    expect(screen.getByRole('complementary', { name: 'Game plan' })).toBeTruthy()
    expect(document.querySelector('.stg-land')).toBeNull()
    expect(document.querySelector('svg[data-pen="arc"]')).toBeNull()
  })

  it('holds its place while the projection is on its way', () => {
    sheet({ view: 'week', planPending: true })
    const card = screen.getByRole('complementary', { name: 'Game plan' })
    expect(card.getAttribute('aria-busy')).toBe('true')
    expect(within(card).getByRole('status').textContent).toBe('Working out the game plan')
    expect(document.querySelector('.stg-body.planned')).not.toBeNull()
  })

  it('a landing on the side it already stands gets no ring and no arc', () => {
    sheet({ view: 'week', plan: { ...PLAN, add: null, lands: -6, flips: false } })
    expect(document.querySelector('.stg-land')).toBeNull()
    expect(document.querySelector('svg[data-pen="arc"]')).toBeNull()
    expect(screen.queryByRole('button', { name: 'See the move' })).toBeNull()
  })
})

describe('FlipLine', () => {
  it('puts the categories of the flip hint in ink, next to a soft trade check', () => {
    let checked = 0
    render(<FlipLine hint="Flip FT%, AST or STL to win the week" onCheckTrade={() => checked++} />)
    expect([...document.querySelectorAll('.lms-hint b')].map((b) => b.textContent)).toEqual(['FT%', 'AST', 'STL'])
    expect(document.querySelector('.lms-hint')!.textContent).toBe('Flip FT%, AST or STL to win the week')
    fireEvent.click(screen.getByRole('button', { name: /Check a Trade With Them/ }))
    expect(checked).toBe(1)
  })

  it('is absent with nothing to flip and no trade check', () => {
    const { container } = render(<FlipLine hint={null} />)
    expect(container.firstChild).toBeNull()
  })
})
