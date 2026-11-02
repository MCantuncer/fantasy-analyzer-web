import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchCrazyOne } from '../api/client'
import type { CrazyBoom, CrazyBoomRecord, CrazyGame, CrazyOne as CrazyData } from '../api/client'
import { setPlayerCardHost } from '../lib/playerCard'
import { CrazyDoor } from './CrazyDoor'
import { CrazyOne } from './CrazyOne'

vi.mock('../api/client', async (orig) => ({ ...(await orig<object>()), fetchCrazyOne: vi.fn() }))
const fetchMock = vi.mocked(fetchCrazyOne)

afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  setPlayerCardHost(null)
})

const okc: CrazyGame = {
  game_id: 1,
  day: 37,
  away: 'MIN',
  home: 'OKC',
  tip: '2026-11-26T01:30:00Z',
  final: null,
  ours: { away: 111, home: 109.3, home_chance: 0.444 },
  crazy: { away: 109.5, home: 110.4, home_chance: 0.53 },
  book_home_chance: 0.558,
  swing: 0.086,
  beliefs: [{ belief: 'rivalry', team: 'OKC', points: 2.4 }],
}
const quiet: CrazyGame = {
  ...okc,
  game_id: 2,
  away: 'BOS',
  home: 'NYK',
  ours: { away: 108, home: 112, home_chance: 0.62 },
  crazy: { away: 108, home: 112, home_chance: 0.62 },
  swing: 0,
  beliefs: [],
  final: [101, 115],
  crazy_hit: true,
  ours_hit: true,
}

const ant: CrazyBoom = {
  game_id: 1,
  day: 37,
  player: 4594268,
  name: 'Anthony Edwards',
  team: 'MIN',
  opponent: 'OKC',
  home: false,
  tip: '2026-11-26T01:30:00Z',
  stat: 'pts',
  line: 26.4,
  bar: 40,
  ours: 0.1,
  crazy: 0.13,
  beliefs: [
    { belief: 'hot', value: 33.3, push: 0.018 },
    { belief: 'swings', value: 9.1, push: 0.011 },
  ],
}
const rudy: CrazyBoom = {
  ...ant,
  game_id: 2,
  player: 3032976,
  name: 'Rudy Gobert',
  team: 'NYK',
  opponent: 'BOS',
  home: true,
  stat: 'reb',
  line: 11,
  bar: 18,
  ours: 0.09,
  crazy: 0.1,
  beliefs: [{ belief: 'done_it', value: 19, push: 0.01 }],
}
const antReb: CrazyBoom = { ...ant, stat: 'reb', line: 6, bar: 11, ours: 0.06, crazy: 0.07, beliefs: [] }
const booked: CrazyBoomRecord = {
  nights: 2,
  picks: 3,
  caught: 1,
  expected: 0.3,
  edge: 0.35,
  edge_low: -0.6,
  edge_high: 1.3,
  leading: false,
  by_night: [
    {
      day: 36,
      caught: 1,
      expected: 0.2,
      near_caught: 0,
      picks: [
        {
          player: 1,
          name: 'Coby White',
          team: 'CHI',
          game_id: 7,
          opponent: 'CHA',
          home: true,
          stat: 'pts',
          line: 19.4,
          bar: 30,
          ours: 0.12,
          crazy: 0.15,
          got: 33,
          boom: true,
        },
        {
          player: 2,
          name: 'Jalen Duren',
          team: 'DET',
          game_id: 8,
          opponent: 'IND',
          home: false,
          stat: 'reb',
          line: 11.2,
          bar: 18,
          ours: 0.08,
          crazy: 0.09,
          got: 12,
          boom: false,
        },
      ],
    },
    {
      day: 35,
      caught: 0,
      expected: 0.1,
      near_caught: 0,
      picks: [
        {
          player: 3,
          name: 'Naz Reid',
          team: 'MIN',
          game_id: 9,
          opponent: 'UTAH',
          home: true,
          stat: 'pts',
          line: 14,
          bar: 22,
          ours: 0.1,
          crazy: 0.12,
          got: 9,
          boom: false,
        },
      ],
    },
  ],
}

function data(over: Partial<CrazyData> = {}): CrazyData {
  return {
    season: 2027,
    day: 37,
    days: [36, 37],
    games: [quiet, okc],
    record: {
      games: 1,
      crazy_hits: 1,
      ours_hits: 1,
      edge: null,
      edge_low: null,
      edge_high: null,
      leading: false,
      bold: [],
    },
    booms: [rudy, ant, antReb],
    boom_record: booked,
    ...over,
  }
}

function show(onBack = vi.fn()) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <CrazyOne onBack={onBack} />
    </QueryClientProvider>,
  )
  return onBack
}

describe('CrazyDoor', () => {
  it('is a labelled button that opens the world', () => {
    const open = vi.fn()
    render(<CrazyDoor onOpen={open} />)
    fireEvent.click(screen.getByRole('button', { name: "Go to Crazy 1's World" }))
    expect(open).toHaveBeenCalled()
  })

  it('looks at where the hover started (reduced motion: turns without orbiting)', () => {
    const mm = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: q.includes('reduce'), media: q })) as typeof window.matchMedia
    try {
      render(<CrazyDoor onOpen={vi.fn()} />)
      const door = screen.getByRole('button', { name: "Go to Crazy 1's World" })
      const moon = door.querySelector('g')!
      expect(moon.getAttribute('transform')).toBe('rotate(-42.00 13 13)')
      fireEvent.pointerEnter(door, { clientX: -20, clientY: 0, pointerType: 'mouse' })
      expect(moon.getAttribute('transform')).toBe('rotate(-180.00 13 13)')
      fireEvent.pointerLeave(door)
      fireEvent.pointerEnter(door, { clientX: 0, clientY: 20, pointerType: 'touch' })
      expect(moon.getAttribute('transform')).toBe('rotate(-180.00 13 13)')
    } finally {
      window.matchMedia = mm
    }
  })
})

describe('CrazyOne', () => {
  it('the face’s moon looks at a hovering pointer too, round the face’s own centre', async () => {
    const mm = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: q.includes('reduce'), media: q })) as typeof window.matchMedia
    try {
      fetchMock.mockResolvedValue(data())
      show()
      await screen.findByText(/^Three long shots I’m taking tonight\./)
      const face = document.querySelector('.cz-face')!
      const moon = face.querySelector('g')!
      expect(moon.getAttribute('transform')).toBe('rotate(-42.00 66 66)')
      fireEvent.pointerEnter(face, { clientX: 0, clientY: 20, pointerType: 'mouse' })
      expect(moon.getAttribute('transform')).toBe('rotate(90.00 66 66)')
    } finally {
      window.matchMedia = mm
    }
  })

  it('opens on tonight’s sky with the likeliest boom in the card, in its own voice', async () => {
    fetchMock.mockResolvedValue(data())
    show()
    expect(await screen.findByText(/^Three long shots I’m taking tonight\./)).toBeTruthy()
    expect(screen.getByText('Crazy 1’s call, not Our call')).toBeTruthy()
    const card = screen.getByRole('complementary', { name: 'Moonshot: Anthony Edwards' })
    expect(card.textContent).toContain('Goes off 40+')
    expect(card.textContent).toContain('Hot hand. 33.3 points a game over his last 3, on a 26.4 line.')
    expect(card.textContent).toContain('+3.0 points of chance more than Our call')
    const sky = screen.getByRole('region', { name: 'Tonight’s sky of moonshots' })
    expect(within(sky).getAllByRole('button', { name: /Our chance/ })).toHaveLength(3)
  })

  it('switches the card from a star and between his stats', async () => {
    fetchMock.mockResolvedValue(data())
    show()
    fireEvent.click(await screen.findByRole('button', { name: /^Rudy Gobert, REB 18\+/ }))
    const card = screen.getByRole('complementary', { name: 'Moonshot: Rudy Gobert' })
    expect(card.textContent).toContain('He had 19 rebounds in one of his last 10.')
    expect(within(card).queryByRole('group', { name: 'Stat' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^Anthony Edwards, REB 11\+/ }))
    const both = screen.getByRole('complementary', { name: 'Moonshot: Anthony Edwards' })
    fireEvent.click(within(both).getByRole('button', { name: 'PTS' }))
    expect(screen.getByRole('complementary').textContent).toContain('Goes off 40+')
  })

  it('settles a call in his own face: told you when it went way over, he behaved when it didn’t', async () => {
    fetchMock.mockResolvedValue(
      data({
        booms: [
          { ...ant, boom: true, got: 44 },
          { ...rudy, boom: false, got: 9 },
        ],
      }),
    )
    show()
    const card = await screen.findByRole('complementary', { name: 'Moonshot: Anthony Edwards' })
    expect(card.textContent).toContain('Told you · 44 PTS')
    expect(card.querySelector('.cz-vd.is-told')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Rudy Gobert, REB 18\+.*he behaved$/ }))
    const miss = screen.getByRole('complementary', { name: 'Moonshot: Rudy Gobert' })
    expect(miss.textContent).toContain('He behaved · 9 REB')
    expect(miss.querySelector('.cz-vd.is-angel')).toBeTruthy()
  })

  it('draws a belief through the calls it touches and dims the rest', async () => {
    fetchMock.mockResolvedValue(data())
    show()
    const chip = await screen.findByRole('button', { name: /^Done it lately 1/ })
    fireEvent.click(chip)
    expect(chip.getAttribute('aria-pressed')).toBe('true')
    const col = (name: RegExp) => screen.getByRole('button', { name }).closest('.cz-star-col')!
    expect(col(/^Rudy Gobert,/).className).toContain('is-lit')
    expect(col(/^Anthony Edwards, PTS/).className).toContain('is-dim')
    fireEvent.click(chip)
    expect(col(/^Anthony Edwards, PTS/).className).not.toContain('is-dim')
  })

  it('pulls a call open for its reasons, and lists the filter’s calls only', async () => {
    fetchMock.mockResolvedValue(data())
    show()
    fireEvent.click(await screen.findByRole('button', { name: /^3 moonshots/ }))
    const row = screen.getByRole('button', { name: /Anthony Edwards.*PTS line/ })
    expect(row.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(row)
    expect(row.getAttribute('aria-expanded')).toBe('true')
    expect(row.closest('li')!.textContent).toContain('Wild swings: His points swing by ±9.1 a night over his last 10.')
    fireEvent.click(screen.getByRole('button', { name: 'Rebounds' }))
    expect(screen.queryByRole('button', { name: /Anthony Edwards.*PTS line/ })).toBeNull()
    expect(screen.getByRole('button', { name: /Rudy Gobert.*REB line/ })).toBeTruthy()
  })

  it('keeps his moonshots folded into the mark and the count, opens them, and folds them back from the title', async () => {
    fetchMock.mockResolvedValue(data({ booms: [rudy, ant, { ...antReb, crazy: 0.061 }] }))
    show()
    const strip = await screen.findByRole('button', { name: '3 moonshots; on 2 I lean past Our call' })
    expect(strip.getAttribute('aria-expanded')).toBe('false')
    expect(strip.textContent).toContain('3')
    expect(screen.queryByRole('button', { name: /Anthony Edwards.*PTS line/ })).toBeNull()

    fireEvent.click(strip)
    const title = screen.getByRole('button', { name: /Moonshots I’m taking/ })
    expect(title.getAttribute('aria-expanded')).toBe('true')
    expect(screen.queryByRole('button', { name: /^3 moonshots/ })).toBeNull()
    // the ones he leans on come first with how far, in the row's own whole points; an echo of Our call reads as one
    const rows = [...document.querySelectorAll('.cz-ms-open .cz-row')]
    expect(rows.map((r) => r.querySelector('.cz-row-who b')!.textContent)).toEqual([
      'Anthony Edwards',
      'Rudy Gobert',
      'Anthony Edwards',
    ])
    expect(rows[0].querySelector('.cz-gap')!.textContent).toBe('+3 points over Our call')
    expect(rows[1].querySelector('.cz-gap')!.textContent).toBe('+1 points over Our call')
    expect(rows[2].classList.contains('is-quiet')).toBe(true)
    expect(rows[2].textContent).toContain('Our call = Crazy 1')
    expect(rows[2].querySelector('.cz-gap')!.textContent).toBe('')

    fireEvent.click(title)
    expect(screen.getByRole('button', { name: /^3 moonshots/ }).getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('button', { name: /Anthony Edwards.*PTS line/ })).toBeNull()
  })

  it('opens his card from his name and face, in the moonshot card, a call row and a read mark', async () => {
    const open = vi.fn()
    act(() => setPlayerCardHost({ open, prefetch: () => {} }))
    fetchMock.mockResolvedValue(data())
    show()
    const card = await screen.findByRole('complementary', { name: 'Moonshot: Anthony Edwards' })
    const name = within(card).getByRole('button', { name: 'Anthony Edwards' })
    expect(name.closest('h3')).not.toBeNull()
    fireEvent.click(name)
    expect(open).toHaveBeenLastCalledWith({ id: 4594268, name: 'Anthony Edwards' })
    // the face is the name's quiet twin: it opens the same card, out of the tab order
    const face = card.querySelector('.pc-link-face')!
    expect(face.getAttribute('tabindex')).toBe('-1')
    fireEvent.click(face)
    expect(open).toHaveBeenCalledTimes(2)

    // in a row, his name opens the card and leaves the row shut; the row's toggle still opens it
    fireEvent.click(screen.getByRole('button', { name: /^3 moonshots/ }))
    const toggle = screen.getByRole('button', { name: /Rudy Gobert.*REB line/ })
    const row = toggle.closest('li')!
    fireEvent.click(within(row).getByRole('button', { name: 'Rudy Gobert' }))
    expect(open).toHaveBeenLastCalledWith({ id: 3032976, name: 'Rudy Gobert' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: 'Coby White PTS: told you' }))
    fireEvent.click(screen.getByRole('button', { name: 'Coby White' }))
    expect(open).toHaveBeenLastCalledWith({ id: 1, name: 'Coby White' })
  })

  it('keeps names plain outside a league, where there is no card to open', async () => {
    fetchMock.mockResolvedValue(data())
    show()
    const card = await screen.findByRole('complementary', { name: 'Moonshot: Anthony Edwards' })
    expect(within(card).queryByRole('button', { name: 'Anthony Edwards' })).toBeNull()
    expect(within(card).getByRole('heading', { name: 'Anthony Edwards' })).toBeTruthy()
  })

  it('lists the games that could break and the ones it leaves to Our call, with hits in words', async () => {
    fetchMock.mockResolvedValue(data())
    show()
    const rows = (await screen.findAllByRole('listitem')).filter((li) => li.classList.contains('cz-game'))
    expect(rows).toHaveLength(1)
    expect(rows[0].textContent).toContain('Upset alert')
    expect(rows[0].textContent).toContain('Other winner')
    const calm = screen.getByText('Same as Our call:').parentElement!
    expect(calm.textContent).toContain('BOS @ NYK')
    expect(calm.textContent).toContain('Crazy 1 hit')
  })

  it('shows a total belief as the total, agreeing on the winner', async () => {
    const shows: CrazyGame = {
      ...quiet,
      game_id: 3,
      final: null,
      crazy_hit: null,
      ours_hit: null,
      crazy: { away: 107.5, home: 111.5, home_chance: 0.62 },
      beliefs: [{ belief: 'one_man', team: '', points: -1 }],
    }
    fetchMock.mockResolvedValue(data({ games: [okc, shows] }))
    show()
    expect(await screen.findByText('I agree on the winner.')).toBeTruthy()
    expect(screen.getByText('Low-scoring watch')).toBeTruthy()
    expect(screen.getByText(/Two one-man shows total/)).toBeTruthy()
    expect(screen.getByText(/^Total/).textContent).toContain('220.0 → 219.0')
  })

  it('turns a belief over to its seasons', async () => {
    fetchMock.mockResolvedValue(data())
    show()
    const card = (await screen.findByText('Hot hand', { selector: 'h4' })).closest('li')!
    fireEvent.click(within(card).getByRole('button', { name: 'Turn over' }))
    expect(within(card).getByRole('table').textContent).toContain('21-22+10%')
    expect(within(card).getByRole('table').textContent).toContain('26-27 so far−5%')
    expect(within(card).getByRole('button', { name: 'Turn back' })).toBeTruthy()
    expect(screen.queryByText('Soft defense tonight')).toBeNull()
  })

  it('opens the player myths and the game myths in their own pop-ups', async () => {
    fetchMock.mockResolvedValue(data())
    show()
    const players = await screen.findByRole('button', { name: /Player myths I refuse/ })
    fireEvent.click(players)
    const sheet = screen.getByRole('dialog', { name: 'Player myths I refuse' })
    expect(within(sheet).getByText('Soft defense tonight')).toBeTruthy()
    expect(within(sheet).queryByText('Coach vs coach')).toBeNull()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Game myths I refuse/ }))
    const games = screen.getByRole('dialog', { name: 'Game myths I refuse' })
    expect(within(games).getByText('Coach vs coach')).toBeTruthy()
    fireEvent.click(within(games).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('leads a two-bar call with his big night and keeps the moon number beside it, on the call and the record', async () => {
    // Klay on a 13.3 line (api app/booms.py near): 17+ is the call, 28+ the moon; he got 18
    const klay: CrazyBoom = {
      ...ant,
      player: 6475,
      name: 'Klay Thompson',
      line: 13.3,
      bar: 28,
      ours: 0.0242,
      crazy: 0.03,
      beliefs: [{ belief: 'watch', value: 0.03, push: 0.006 }],
      got: 18,
      boom: false,
      near: { bar: 17, ours: 0.293, crazy: 0.313, hit: true },
    }
    const night = booked.by_night[0]
    const settled = { ...night.picks[0], ...klay, got: 18, boom: false }
    const moonshot = { ...settled, player: 1, name: 'Cam Thomas', got: 30, boom: true }
    fetchMock.mockResolvedValue(
      data({
        booms: [klay],
        boom_record: {
          ...booked,
          nights: 1,
          picks: 2,
          caught: 1,
          expected: 0.05,
          near: { nights: 1, picks: 2, caught: 2, expected: 0.59, said: 0.63, edge: null, edge_low: null, edge_high: null, leading: false },
          by_night: [{ ...night, caught: 1, near_caught: 2, picks: [settled, moonshot] }],
        },
      }),
    )
    show()
    const card = await screen.findByRole('complementary', { name: 'Moonshot: Klay Thompson' })
    expect(card.textContent).toContain('Goes off 17+')
    expect(card.textContent).toContain('Moon 28+')
    expect(card.textContent).toContain('Told you · 18 PTS')
    expect(within(card).getByText('31%')).toBeTruthy()
    expect(screen.getByText('1 of my 1 calls went off.')).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Klay Thompson, PTS 17\+.*moon 28\+, told you$/ })).toBeTruthy()
    // the record counts the big nights, and the moon on its own
    const tally = document.querySelector('.cz-tally')!
    expect(tally.textContent).toBe('2went off2shots1to the moon')
    fireEvent.click(screen.getByRole('button', { name: 'Cam Thomas PTS: to the moon' }))
    const read = screen.getByRole('dialog', { name: 'Cam Thomas, PTS: to the moon' })
    expect(within(read).getByRole('img', { name: 'PTS: Our line 13.3, goes off 17+, moon 28+, he got 30' })).toBeTruthy()
    expect(within(read).getByText('To the moon')).toBeTruthy()
  })

  it('counts moonshots that went off, filters the marks and reads one, and says it is too early', async () => {
    fetchMock.mockResolvedValue(data())
    show()
    const marks = await screen.findAllByRole('button', { name: /: (told you|he behaved)$/ })
    expect(marks).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: 'Behaved' }))
    expect(screen.getAllByRole('button', { name: /: (told you|he behaved)$/ })).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'All', pressed: false }))
    // nothing is open until a mark is tapped: its card opens at the mark (the dot card), drawn on one scale with
    // both chances; another tap moves it, the same mark or × closes it
    expect(screen.queryByRole('dialog')).toBeNull()
    const coby = screen.getByRole('button', { name: 'Coby White PTS: told you' })
    fireEvent.click(coby)
    expect(coby.getAttribute('aria-pressed')).toBe('true')
    const first = screen.getByRole('dialog', { name: 'Coby White, PTS: told you' })
    expect(within(first).getByRole('img', { name: 'PTS: Our line 19.4, goes off 30+, he got 33' })).toBeTruthy()
    expect(within(first).getByText('Told you')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Jalen Duren REB: he behaved' }))
    expect(screen.queryByRole('dialog', { name: 'Coby White, PTS: told you' })).toBeNull()
    const read = screen.getByRole('dialog', { name: 'Jalen Duren, REB: he behaved' })
    expect(within(read).getByRole('img', { name: 'REB: Our line 11.2, goes off 18+, he got 12' })).toBeTruthy()
    expect(within(read).getByText('He behaved')).toBeTruthy()
    expect(within(read).getByText('DET @ IND · Night')).toBeTruthy()
    expect(within(read).getByText('8%')).toBeTruthy()
    expect(within(read).getByText('9%')).toBeTruthy()
    fireEvent.click(within(read).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText(/Too early: the range still crosses zero, so what went off/)).toBeTruthy()
  })

  it('on phones a tapped star opens its card at the star, and the page stays put', async () => {
    const mm = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: q.includes('max-width: 1023px'), media: q })) as typeof window.matchMedia
    const scroll = vi.fn()
    const was = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = scroll
    try {
      fetchMock.mockResolvedValue(data())
      show()
      const sky = await screen.findByRole('region', { name: 'Tonight’s sky of moonshots' })
      fireEvent.click(within(sky).getByRole('button', { name: /^Rudy Gobert, REB 18\+/ }))
      const pop = screen.getByRole('dialog', { name: 'Moonshot: Rudy Gobert, REB 18+' })
      expect(pop.textContent).toContain('Goes off 18+')
      expect(pop.textContent).toContain('NYK vs BOS')
      expect(scroll).not.toHaveBeenCalled()
      fireEvent.keyDown(document, { key: 'Escape' })
      expect(screen.queryByRole('dialog')).toBeNull()
    } finally {
      window.matchMedia = mm
      Element.prototype.scrollIntoView = was
    }
  })

  it('waits on his own court instead of grey boxes, then gives way to the World', async () => {
    let land: (d: CrazyData) => void = () => {}
    fetchMock.mockReturnValue(new Promise<CrazyData>((r) => (land = r)))
    const { container } = render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <CrazyOne onBack={vi.fn()} />
      </QueryClientProvider>,
    )
    const scene = container.querySelector('.cz-ld')
    expect(scene?.getAttribute('aria-busy')).toBe('true')
    expect(screen.getByText('Loading Crazy 1’s calls')).toBeTruthy()
    expect(container.querySelector('.cz-ld-court')).toBeTruthy()
    expect(container.querySelector('.cz-sk')).toBeNull()
    await act(async () => land(data()))
    // the scene lingers a moment over the World, no longer busy, then leaves
    await waitFor(() => expect(container.querySelector('.cz-ld')?.getAttribute('aria-busy')).toBe('false'))
    await waitFor(() => expect(container.querySelector('.cz-ld')).toBeNull())
  })

  it('shows an empty night', async () => {
    fetchMock.mockResolvedValue(
      data({ games: [], days: [], day: null, booms: [], boom_record: null, record: { ...data().record, games: 0 } }),
    )
    show()
    expect(await screen.findByText('No moonshots for this night.')).toBeTruthy()
    expect(screen.getByText(/No settled calls yet/)).toBeTruthy()
    // the way back to Our Estimates is the site's Doorlight, not a button of the World's own
    expect(screen.queryByRole('button', { name: /Our Estimates/ })).toBeNull()
  })

  it('opens on tonight before his first call: silent, eyes shut, no empty chart', async () => {
    const slate = [
      { game_id: 7, away: 'MIA', home: 'NY', tip: '2026-11-29T00:00:00Z' },
      { game_id: 8, away: 'NO', home: 'LAC', tip: '2026-11-29T02:30:00Z' },
    ]
    fetchMock.mockResolvedValue(
      data({
        day: 38,
        days: [37, 38],
        date: '2026-11-28',
        games: [],
        booms: [],
        slate,
        calls_from: '2026-11-28T22:30:00Z',
      }),
    )
    show()
    const tenThirty = new Date('2026-11-28T22:30:00Z').toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
    expect(await screen.findByText(`Not yet. My eye opens at ${tenThirty}.`)).toBeTruthy()
    expect(document.querySelector('.cz-face.is-asleep .lid')).toBeTruthy()
    expect(screen.getByText('Sat 28 Nov')).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Tonight’s sky of moonshots' })).toBeNull() // never an empty chart
    // no empty sky: his moon rises toward the minute his calls land, the games wait under it by tip
    expect(screen.getByRole('region', { name: `My calls land at ${tenThirty}` })).toBeTruthy()
    const slateList = screen.getByRole('list', { name: 'Tonight’s games by tip' })
    expect(
      within(slateList)
        .getAllByRole('listitem')
        .map((li) => li.getAttribute('aria-label')),
    ).toEqual([expect.stringContaining(' at '), expect.stringContaining(' at ')])
    expect(screen.queryByText('moonshots')).toBeNull() // no row of zeros
    expect(document.getElementById('cz-card')).toBeNull()
  })

  it('says so on a night without games', async () => {
    fetchMock.mockResolvedValue(data({ day: 38, days: [37, 38], date: '2026-11-26', games: [], booms: [], slate: [] }))
    show()
    expect(await screen.findByText('Not today. No games, so I’m dark.')).toBeTruthy()
    expect(screen.getByText('Thu 26 Nov')).toBeTruthy()
    expect(document.getElementById('cz-sky')).toBeNull()
    // his moon turns its dark side, and the way back to the last night he called
    expect(screen.getByRole('region', { name: 'No games tonight' })).toBeTruthy()
    expect(document.querySelector('.cz-face.is-new .shade')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'My last night' }))
    await waitFor(() => expect(fetchMock).toHaveBeenLastCalledWith(37))
  })

  it('moves between nights', async () => {
    fetchMock.mockResolvedValue(data())
    show()
    const before = await screen.findByRole('button', { name: 'Night before' })
    expect(screen.getByRole('button', { name: 'Night after' })).toHaveProperty('disabled', true)
    fireEvent.click(before)
    await waitFor(() => expect(fetchMock).toHaveBeenLastCalledWith(36))
  })
  it('switches between his First Hunch and his Last Word, each with its own calls and record', async () => {
    const hunch = { ...booked, picks: 18, caught: 1, expected: 0.8 }
    const word = { ...booked, picks: 20, caught: 3, expected: 0.9 }
    fetchMock.mockResolvedValue(
      data({
        session: 'actual',
        sessions: [
          { name: 'early', opens: '2026-11-25T19:30:00Z', taken: '2026-11-25T19:31:00Z', booms: [rudy], boom_record: hunch },
          { name: 'actual', opens: '2026-11-26T00:00:00Z', taken: '2026-11-26T00:02:00Z', booms: [rudy, ant], boom_record: word },
        ],
      }),
    )
    show()
    expect(await screen.findByText(/^Two long shots I’m taking tonight\./)).toBeTruthy()
    const looks = screen.getByRole('group', { name: 'Which of my picks' })
    const last = within(looks).getByRole('button', { name: /^Last Word/ })
    expect(last.getAttribute('aria-pressed')).toBe('true')
    const duel = screen.getByRole('group', { name: 'My record by look' })
    expect(within(duel).getByRole('button', { name: /^First Hunch: 1 of 18 went off, Our chance expected 0.8/ })).toBeTruthy()
    fireEvent.click(within(looks).getByRole('button', { name: /^First Hunch/ }))
    expect(await screen.findByText(/^One long shot I’m taking tonight\./)).toBeTruthy()
    expect(within(duel).getByRole('button', { name: /^First Hunch/ }).getAttribute('aria-pressed')).toBe('true')
  })

  it('shows when the Last Word lands while only the First Hunch is in', async () => {
    const none = { ...booked, nights: 0, picks: 0, caught: 0, expected: 0, by_night: [] }
    fetchMock.mockResolvedValue(
      data({
        session: 'early',
        sessions: [
          { name: 'early', opens: '2026-11-25T19:30:00Z', taken: '2026-11-25T19:31:00Z', booms: [rudy], boom_record: none },
          { name: 'actual', opens: '2099-11-26T00:00:00Z', calls_from: '2099-11-26T00:00:00Z', booms: [], boom_record: none },
        ],
      }),
    )
    show()
    const last = await screen.findByRole('button', { name: /^Last Word: .*, lands at / })
    expect(last.className).toContain('is-soon')
    fireEvent.click(last)
    expect(await screen.findByText(/^Not yet\. My eye opens at /)).toBeTruthy()
  })

  it('an older night without sessions shows no switch', async () => {
    fetchMock.mockResolvedValue(data())
    show()
    await screen.findByText(/^Three long shots I’m taking tonight\./)
    expect(screen.queryByRole('group', { name: 'Which of my picks' })).toBeNull()
  })
})
