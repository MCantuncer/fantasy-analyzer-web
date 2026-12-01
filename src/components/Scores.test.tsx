import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ScoreDay } from '../api/client'
import { game, line } from '../test/fixtures'
import { setPlayerCardHost } from '../lib/playerCard'
import { PlayerCardHost } from './PlayerCard'
import { Scores, type TonightMatchup } from './Scores'
import pregame from '../test/pregame-orl-bkn.json'

const TEAMS = [
  { id: 3, abbrev: 'KEA', name: 'Kucukesat Aspavas' },
  { id: 5, abbrev: 'AVK', name: 'Los Avokados' },
]

const DAY: ScoreDay = {
  league_id: 1,
  season: 2027,
  day: 4,
  date: '2026-10-23',
  live: false,
  updated_at: '2026-10-24T08:00:00Z',
  complete: true,
  days: [
    { day: 3, date: '2026-10-22', games: 2 },
    { day: 4, date: '2026-10-23', games: 2 },
    { day: 5, date: '2026-10-24', games: 8 },
  ],
  week: [
    {
      day: 5,
      date: '2026-10-24',
      sits: [13],
      games: [
        {
          id: 9,
          start: '2026-10-24T22:00:00Z',
          away: { pro_team_id: 14, abbrev: 'MIA', name: 'Miami Heat', score: null },
          home: { pro_team_id: 30, abbrev: 'CHA', name: 'Charlotte Hornets', score: null },
          my_players: [
            { player_id: 11, name: 'Giannis Antetokounmpo', injury_status: 'ACTIVE', pro_team_id: 14 },
            { player_id: 12, name: 'Davion Mitchell', injury_status: 'OUT', pro_team_id: 30 },
            { player_id: 13, name: 'Kris Dunn', injury_status: 'ACTIVE', pro_team_id: 30 },
          ],
        },
        {
          id: 10,
          start: '2026-10-24T23:30:00Z',
          away: { pro_team_id: 3, abbrev: 'NO', name: 'New Orleans Pelicans', score: null },
          home: { pro_team_id: 7, abbrev: 'DEN', name: 'Denver Nuggets', score: null },
          my_players: [],
        },
      ],
    },
  ],
  games: [
    game({
      id: 7,
      lines: [
        line({ player_id: 1, name: 'Alperen Sengun', owner_team_id: 5, pts: 29, reb: 7, ast: 7 }),
        line({ player_id: 2, name: 'Amen Thompson', owner_team_id: 3, pts: 20, reb: 10 }),
        line({ player_id: 3, name: 'Tari Eason', pro_team_id: 10, pts: 12, stl: 3 }),
        line({ player_id: 4, name: 'Victor Wembanyama', pro_team_id: 24, owner_team_id: 5, pts: 25, reb: 13 }),
      ],
    }),
    game({
      id: 8,
      status: 'scheduled',
      start: '2026-10-25T00:30:00Z',
      away: { pro_team_id: 1, abbrev: 'ATL', name: 'Atlanta Hawks', score: null },
      home: { pro_team_id: 2, abbrev: 'BOS', name: 'Boston Celtics', score: null },
    }),
  ],
}

/** Every Scores request answers with DAY, unless a route is given its own answer (a promise holds it back). */
function mockApi(routes: Record<string, () => Promise<unknown> | unknown> = {}) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const path = new URL(String(input), 'http://x').pathname
    const route = routes[path]
    const body = route ? await route() : path === '/api/scores/sits' ? { days: [] } : DAY
    return new Response(JSON.stringify(body))
  })
}

/** The request bodies sent to one endpoint, in order. */
function bodies(fetchMock: ReturnType<typeof mockApi>, path: string) {
  return fetchMock.mock.calls
    .filter(([input]) => new URL(String(input), 'http://x').pathname === path)
    .map(([, init]) => JSON.parse(String(init?.body)))
}

function renderScores(matchup: TonightMatchup | null = null) {
  const client = new QueryClient()
  return render(
    <QueryClientProvider client={client}>
      <Scores leagueId={1} season={2027} teamId={3} teams={TEAMS} creds={null} matchup={matchup} />
    </QueryClientProvider>,
  )
}

/** A club's sheet in the open box score. */
const sheet = (club: string) => screen.getByRole('table', { name: `${club} box score` })
/** The players of a sheet (or one of its row groups), in order, by their short names. */
const players = (el: Element) => [...el.querySelectorAll('.bx-name')].map((n) => n.textContent)

/** A phone: the box score shows one club at a time, with the team switch. */
function onPhone() {
  const real = window.matchMedia
  window.matchMedia = ((q: string) => ({
    matches: /max-width/.test(q),
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
  return () => {
    window.matchMedia = real
  }
}

describe('Scores', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('shows the day, my night and the box score of my game', async () => {
    mockApi()
    renderScores()
    expect(await screen.findByText(/Amen Thompson led with 20 pts, 10 reb/)).toBeInTheDocument()
    expect(screen.getByText('Your night')).toBeInTheDocument()
    // No rival tonight: your column alone, one line per category.
    expect(within(screen.getByRole('table', { name: 'Your categories' })).getAllByRole('row')).toHaveLength(9)
    // Nothing is open until you pick a game.
    expect(screen.queryByRole('table', { name: /box score$/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /HOU/ }))
    expect(screen.getByRole('button', { expanded: true, name: /HOU/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Box score: Houston Rockets/ })).toBeInTheDocument()

    // A club is a stat sheet: its name, the owner, then the site's ten columns.
    const hou = sheet('Houston Rockets')
    const heads = within(hou).getAllByRole('columnheader').map((h) => h.textContent)
    expect(heads).toEqual(['Houston Rockets', 'Owner', 'MIN', 'FG', 'FT', '3PM', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PTS'])
    const amen = within(hou).getByRole('row', { name: /A\. Thompson/ })
    expect(amen).toHaveClass('bx-you')
    expect(amen).toHaveTextContent('KEA (you)')
    expect(within(hou).getByRole('row', { name: /T\. Eason/ })).toHaveTextContent('FA')
    // The club's totals close its sheet.
    expect(within(hou).getByRole('row', { name: /^Team/ }).querySelector('.ss-pts')).toHaveTextContent('61')
    // A wide screen shows one club at a time too, with the team switch right over the sheet, not in the title.
    expect(screen.queryByRole('table', { name: 'San Antonio Spurs box score' })).toBeNull()
    const teamSwitch = screen.getByRole('group', { name: 'Team' })
    expect(teamSwitch.closest('.sc-bp-title')).toBeNull()
    expect(teamSwitch.compareDocumentPosition(hou) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(within(screen.getByRole('group', { name: 'Team' })).getByRole('button', { name: 'Spurs' }))
    expect(within(sheet('San Antonio Spurs')).getByRole('row', { name: /V\. Wembanyama/ })).toHaveTextContent('AVK')
    expect(screen.getByText(/Best free agent in this game/)).toHaveTextContent('Tari Eason')
  })

  it('shows one club at a time on a phone, opening on the club with my players', async () => {
    const restore = onPhone()
    try {
      mockApi()
      renderScores()
      fireEvent.click(await screen.findByRole('button', { name: /HOU/ }))
      expect(within(screen.getByRole('group', { name: 'Team' })).getByRole('button', { name: 'Rockets' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      expect(players(sheet('Houston Rockets'))).toContain('A. Thompson')
      expect(screen.queryByRole('table', { name: 'San Antonio Spurs box score' })).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Spurs' }))
      expect(players(sheet('San Antonio Spurs'))).toEqual(['V. Wembanyama'])
      expect(screen.queryByRole('table', { name: 'Houston Rockets box score' })).toBeNull()
    } finally {
      restore()
    }
  })

  it('sorts the team by a category, then back to the game order', async () => {
    mockApi()
    renderScores()
    await screen.findByText(/Amen Thompson led with 20 pts, 10 reb/)
    fireEvent.click(screen.getByRole('button', { name: /HOU/ }))
    const box = sheet('Houston Rockets')
    const order = () => players(box)
    expect(order()).toEqual(['A. Sengun', 'A. Thompson', 'T. Eason'])

    const reb = within(box).getByRole('button', { name: 'REB' })
    const head = reb.closest('[role="columnheader"]')
    fireEvent.click(reb)
    // Most rebounds first among Houston's players; the column stands in full ink.
    expect(order()).toEqual(['A. Thompson', 'A. Sengun', 'T. Eason'])
    expect(head).toHaveAttribute('aria-sort', 'descending')
    expect(box.querySelectorAll('.ss-r .ss-lit').length).toBeGreaterThan(0)

    fireEvent.click(reb)
    expect(order()).toEqual(['T. Eason', 'A. Sengun', 'A. Thompson'])
    expect(head).toHaveAttribute('aria-sort', 'ascending')

    fireEvent.click(reb)
    expect(order()).toEqual(['A. Sengun', 'A. Thompson', 'T. Eason'])
    expect(head).not.toHaveAttribute('aria-sort')
    expect(box.querySelector('.ss-lit')).toBeNull()

    // The sort holds across the team switch: the other club comes sorted the same way.
    fireEvent.click(reb)
    fireEvent.click(within(screen.getByRole('group', { name: 'Team' })).getByRole('button', { name: 'Spurs' }))
    expect(within(sheet('San Antonio Spurs')).getByRole('columnheader', { name: 'REB' })).toHaveAttribute('aria-sort', 'descending')
  })

  it('puts tonight in your matchup against your opponent', async () => {
    mockApi()
    renderScores({ opponentId: 5, opponentName: 'Los Avokados' })
    expect((await screen.findByRole('heading', { name: /in your matchup/ })).textContent).toBe(
      'Friday in your matchup, against Los Avokados',
    )
    expect(screen.queryByText(/Flip /)).not.toBeInTheDocument()
    // One ledger: a line per category with yours, the margin signed for you, and theirs.
    const ledger = screen.getByRole('table', { name: 'The night by category' })
    const rows = within(ledger).getAllByRole('row').slice(1)
    expect(rows.map((r) => within(r).getByRole('rowheader').textContent)).toEqual(['FG%', 'FT%', '3PM', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PTS'])
    const w = rows.filter((r) => r.getAttribute('data-lead') === 'you').length
    const l = rows.filter((r) => r.getAttribute('data-lead') === 'them').length
    expect(document.querySelector('.sm-big')).toHaveAttribute('aria-label', expect.stringMatching(new RegExp(`^${w} won, ${l} lost`)))
    expect(screen.getByText(/the night|so far/)).toBeInTheDocument()
    // A line you lead carries a plus, one you trail a minus, a level one an equals sign.
    for (const r of rows) {
      const d = within(r).getAllByRole('cell')[1].textContent!
      expect(d).toMatch({ you: /^\+/, them: /^\u2212/, level: /^=$/ }[r.getAttribute('data-lead') as 'you' | 'them' | 'level'])
    }
    // Each line is tied to its category everywhere on the page.
    expect(rows[3]).toHaveAttribute('data-h', 'cat:REB')
    // The old lines and tiles are gone.
    expect(screen.queryByText(/of your players combined/)).not.toBeInTheDocument()
    expect(document.querySelector('.night-res')).toBeNull()
  })

  it("names your and your rival's players beside a game's lane, yours first, each with its points", async () => {
    mockApi()
    renderScores({ opponentId: 5, opponentName: 'Los Avokados' })
    await screen.findByRole('heading', { name: /in your matchup/ })
    const lane = document.querySelector('.nc-lane.has-stake')!
    expect(lane).not.toBeNull()
    const players = [...lane.querySelectorAll('.nc-player')].map((p) => p.textContent)
    expect(players).toEqual(['KAA. Thompson20', 'LAA. Sengun29', 'LAV. Wembanyama25'])
    // On phones the names give way to each crest with its count; a screen reader hears the names either way.
    const counts = [...lane.querySelectorAll('.nc-own > span')].map((x) => x.textContent)
    expect(counts).toEqual(['KA1', 'LA2'])
    const label = ". 1 of your players: Amen Thompson. 2 of your opponent's: Alperen Sengun, Victor Wembanyama"
    expect(within(lane as HTMLElement).getByText(label)).toHaveClass('sr-only')
    expect(screen.getByText('In your matchup')).toBeInTheDocument()
  })

  it("opens a game under its lane and marks your rival's rows in the box score", async () => {
    mockApi()
    renderScores({ opponentId: 5, opponentName: 'Los Avokados' })
    await screen.findByRole('heading', { name: /in your matchup/ })
    fireEvent.click(screen.getByRole('button', { name: /HOU/ }))
    const open = screen.getByRole('button', { expanded: true, name: /HOU/ })
    expect(open.closest('.nc-lane')).toHaveClass('is-open')

    const box = sheet('Houston Rockets')
    const amen = within(box).getByRole('row', { name: /A\. Thompson/ })
    expect(amen).toHaveClass('bx-you')
    const sengun = within(box).getByRole('row', { name: /A\. Sengun/ })
    expect(sengun).toHaveClass('bx-rival')
    expect(sengun).toHaveTextContent('(your opponent)')
    expect(within(box).getByRole('row', { name: /T\. Eason/ })).not.toHaveClass('bx-rival')
    // A matchup player's row is tied to his name beside the lane; a free agent's is not.
    expect(amen).toHaveAttribute('data-h', 'p:2')
    expect(within(box).getByRole('row', { name: /T\. Eason/ })).not.toHaveAttribute('data-h')
    expect((box.closest('.bx-team') as HTMLElement).style.getPropertyValue('--tl')).not.toBe('')
  })

  it('rings the five on the floor, lists them first as a lineup, and lets you turn that off', async () => {
    const at: Record<number, [boolean, string]> = {
      1: [true, 'C'],
      2: [true, 'SF'],
      3: [false, 'PF'],
      31: [true, 'PG'],
      32: [true, 'SG'],
      33: [true, 'PF'],
    }
    const extra = [
      line({ player_id: 31, name: 'Fred VanVleet', minutes: 14 }),
      line({ player_id: 32, name: 'Reed Sheppard', minutes: 12 }),
      line({ player_id: 33, name: 'Jabari Smith Jr.', minutes: 16 }),
    ]
    const live = {
      ...DAY,
      live: true,
      games: [
        {
          ...DAY.games[0],
          status: 'live',
          clock: 'Q2 3:41',
          lines: [...DAY.games[0].lines, ...extra].map((l) => ({
            ...l,
            minutes: l.player_id === 3 ? 0 : l.minutes,
            on_court: at[l.player_id]?.[0] ?? null,
            position: at[l.player_id]?.[1] ?? 'C',
          })),
        },
      ],
    }
    mockApi({ '/api/scores': () => live })
    renderScores()
    fireEvent.click(await screen.findByRole('button', { name: /HOU/ }))
    const box = sheet('Houston Rockets')
    const key = screen.getByRole('button', { name: 'On court' })
    expect(key).toHaveAttribute('aria-pressed', 'true')

    // Five first, on by default while the game is on: the five PG to C, then the Bench cut and the rest.
    const [five, rest] = box.querySelectorAll('[role="rowgroup"]')
    expect(players(five)).toEqual(['F. VanVleet', 'R. Sheppard', 'A. Thompson', 'J. Smith Jr.', 'A. Sengun'])
    expect(rest).toHaveTextContent('Bench1')
    expect(players(rest)).toEqual(['T. Eason'])

    const sengun = within(box).getByRole('row', { name: /A\. Sengun/ })
    expect(sengun).toHaveClass('sc-on')
    expect(sengun).not.toHaveClass('sc-on-in') // already on the floor when the box opened: no draw-in
    expect(sengun.querySelector('.sc-ring')).not.toBeNull()
    expect(sengun.querySelector('.bx-pos')).toHaveTextContent('C')
    expect(sengun).toHaveTextContent('On the court, C')
    const tari = within(box).getByRole('row', { name: /T\. Eason/ })
    expect(tari).toHaveClass('sc-off', 'sc-dnp')
    expect(tari.querySelector('.sc-ring')).toBeNull()

    // Off: the game's own order comes back, the rings stay, and the choice is remembered.
    fireEvent.click(key)
    expect(key).toHaveAttribute('aria-pressed', 'false')
    expect(localStorage.getItem('sc-floor')).toBe('off')
    expect(box.querySelectorAll('[role="rowgroup"]')).toHaveLength(1)
    expect(within(box).getByRole('row', { name: /A\. Sengun/ }).querySelector('.sc-ring')).not.toBeNull()
    fireEvent.click(key)
    expect(localStorage.getItem('sc-floor')).toBeNull()
  })

  it('rings the players on the floor on both teams, also when some of the five have no line', async () => {
    // ESPN named five a side, but only some of them are in the fantasy box score (two-way players have
    // no line): Sengun and Thompson for Houston, Wembanyama for San Antonio.
    const on = (id: number) => id === 1 || id === 2 || id === 4
    const live = {
      ...DAY,
      live: true,
      games: [
        {
          ...DAY.games[0],
          status: 'live',
          clock: 'Q4 3:41',
          lines: DAY.games[0].lines.map((l) => ({ ...l, on_court: on(l.player_id) })),
        },
      ],
    }
    mockApi({ '/api/scores': () => live })
    renderScores()
    fireEvent.click(await screen.findByRole('button', { name: /HOU/ }))
    const box = sheet('Houston Rockets')
    expect(screen.getByRole('button', { name: 'On court' })).toHaveAttribute('aria-pressed', 'true')
    expect(box.querySelectorAll('.sc-ring')).toHaveLength(2)
    expect(within(box).getByRole('row', { name: /T\. Eason/ })).toHaveClass('sc-off')
    expect(box.querySelectorAll('[role="rowgroup"]')[1]).toHaveTextContent('Bench1')

    fireEvent.click(within(screen.getByRole('group', { name: 'Team' })).getByRole('button', { name: 'Spurs' }))
    const spurs = sheet('San Antonio Spurs')
    expect(within(spurs).getByRole('row', { name: /V\. Wembanyama/ }).querySelector('.sc-ring')).not.toBeNull()
  })

  it('shows nothing about the floor when ESPN has no say', async () => {
    const live = {
      ...DAY,
      live: true,
      games: [
        {
          ...DAY.games[0],
          status: 'live',
          clock: 'Q2 3:41',
          lines: DAY.games[0].lines.map((l) => ({ ...l, on_court: null })),
        },
      ],
    }
    mockApi({ '/api/scores': () => live })
    renderScores()
    fireEvent.click(await screen.findByRole('button', { name: /HOU/ }))
    const box = document.getElementById('box') as HTMLElement
    expect(players(sheet('Houston Rockets'))).toHaveLength(3)
    expect(box.querySelector('.sc-oc-key')).toBeNull()
    expect(box.querySelector('.sc-ring, .sc-on, .sc-off')).toBeNull()
    expect(box).not.toHaveTextContent('On the court')
  })

  it('shows no on-court key when no player of the team carries the flag', async () => {
    mockApi()
    renderScores()
    fireEvent.click(await screen.findByRole('button', { name: /HOU/ }))
    const box = document.getElementById('box') as HTMLElement
    expect(players(sheet('Houston Rockets'))).toHaveLength(3)
    expect(box.querySelector('.sc-oc-key')).toBeNull()
    expect(box.querySelector('.sc-on')).toBeNull()
  })

  it('shows the quarter and clock of a live game', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({ ...DAY, live: true, games: [{ ...DAY.games[0], status: 'live', clock: 'Q4 2:31' }] }),
        ),
      ),
    )
    renderScores()
    // The lane's status line carries the clock; screen readers hear it as a sentence.
    await screen.findAllByText('Q4 2:31')
    expect(document.querySelector('.nc-status span[aria-hidden="true"]')).toHaveTextContent('Q4 2:31')
    expect(screen.getAllByText(/Live, 2:31 left in the 4th quarter/).length).toBeGreaterThan(0)
    expect(document.querySelector('.nc-lane[data-status="live"] .nc-status[data-live] .nc-dot')).not.toBeNull()
    expect(screen.queryByText(/no quarter or game clock/)).toBeNull()
  })

  it('shows where each player of both clubs ends tonight under a live box score', async () => {
    const live = { ...DAY, live: true, games: [{ ...DAY.games[0], status: 'live', clock: 'Half' }] }
    const lines = {
      league_id: 1,
      season: 2027,
      day: 4,
      game_id: 7,
      status: 'live',
      clock: 'Half',
      elapsed: 24,
      half_within: 3.1,
      most_within: 5.5,
      lines: [
        { player_id: 2, name: 'Amen Thompson', pro_team_id: 10, pts: 20, minutes: 18, line_pts: 16, line_minutes: 34, final: 31.2, rest: 11.2, minutes_left: 15.6 },
        { player_id: 3, name: 'Tari Eason', pro_team_id: 10, pts: 2, minutes: 10, line_pts: 11, line_minutes: 24, final: 8.1, rest: 6.1, minutes_left: 12, fouls: 5 },
        { player_id: 4, name: 'Victor Wembanyama', pro_team_id: 24, pts: 25, minutes: 17, line_pts: 24, line_minutes: 33, final: 40.5, rest: 15.5, minutes_left: 16 },
      ],
      quarters: {
        period: 2,
        away: { pro_team_id: 10, pregame: [29, 28, 29, 27], real: [33, 28], live: [33, 28, 28.6, 26.3], fouls: 1, bonus: true },
        home: { pro_team_id: 24, pregame: [28, 28, 28, 27], real: [25, 24], live: [25, 24, 28.4, 27.3] },
      },
    }
    const fetchMock = mockApi({ '/api/scores/games': () => live, '/api/scores': () => live, '/api/scores/live-lines': () => lines })
    renderScores()
    await screen.findAllByText('Half')
    fireEvent.click(screen.getAllByRole('button', { name: /HOU/ })[0])
    const panel = await screen.findByRole('region', { name: 'Live line' })
    // It starts folded to where each club ends; a tap opens the quarters and the players.
    const fold = within(panel).getByRole('button', { name: 'Live line' })
    expect(fold).toHaveAttribute('aria-expanded', 'false')
    expect(within(panel).queryAllByRole('listitem')).toHaveLength(0)
    expect(panel).toHaveTextContent(/Ends about.*116/)
    fireEvent.click(fold)
    expect(fold).toHaveAttribute('aria-expanded', 'true')
    expect(within(panel).getByText(/as of Half/)).toBeInTheDocument()
    const rows = within(panel).getAllByRole('listitem')
    // The club on show is listed.
    expect(rows.map((r) => r.querySelector('.lvl-who')?.textContent)).toEqual(['Amen Thompson', 'Tari Eason'])
    // Each row leads with a small face.
    expect(rows.every((r) => r.querySelector('.lvl-name .head'))).toBe(true)
    expect(rows[0]).toHaveTextContent('20 now, ends about 31, +15 against his line of 16.')
    expect(rows[1]).toHaveTextContent('−3')
    expect(within(panel).getByText(/half of finals land within 3.1 points/)).toBeInTheDocument()
    expect(bodies(fetchMock, '/api/scores/live-lines')).toContainEqual(expect.objectContaining({ game_id: 7 }))
    // Both teams' quarters: real when played, our number for the rest, moved by the score.
    const table = within(panel).getByRole('table')
    expect(table).toHaveAccessibleName(/Houston Rockets: 1st 33; 2nd 28 so far, about 28 by its end; 3rd about 29; 4th about 26/)
    expect(within(table).getByText('was 27')).toBeInTheDocument()
    expect(within(table).getByText('Bonus')).toBeInTheDocument()
    expect(rows[1]).toHaveTextContent('5 fouls')
    // The team switch lists the other club's players.
    fireEvent.click(within(screen.getByRole('group', { name: 'Team' })).getByRole('button', { name: 'Spurs' }))
    expect(within(await screen.findByRole('region', { name: 'Live line' })).getByRole('list', { name: 'San Antonio Spurs' })).toHaveTextContent(
      'Victor Wembanyama',
    )
  })

  it('shows a break as a paused word with no clock', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ ...DAY, live: true, games: [{ ...DAY.games[0], status: 'live', clock: 'Half' }] })),
      ),
    )
    renderScores()
    expect((await screen.findAllByText('Half')).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Live, halftime/).length).toBeGreaterThan(0)
    expect(document.querySelector('.nc-lane[data-status="live"] .nc-status')).toHaveTextContent(/^Half/)
  })

  it("doesn't offer a box score for a game that hasn't started", async () => {
    mockApi()
    renderScores()
    await screen.findByText(/led with/)
    expect(screen.queryByRole('button', { name: /ATL/ })).toBeNull()
    expect(screen.getByText(/ATL/)).toBeInTheDocument()
  })

  it('filters to games with my players from the All | Mine lens', async () => {
    mockApi()
    renderScores()
    const lens = await screen.findByRole('radiogroup', { name: 'Games shown' })
    const all = within(lens).getByRole('radio', { name: 'All 2 games' })
    const mine = within(lens).getByRole('radio', { name: 'Mine 1 game' })
    expect(all).toBeChecked()
    // Your players in action stand among the night's figures.
    expect(screen.getByRole('list', { name: 'The night in figures' })).toHaveTextContent('1your player')

    fireEvent.click(mine)
    expect(mine).toBeChecked()
    expect(screen.queryByText(/ATL/)).toBeNull()

    fireEvent.keyDown(mine, { key: 'ArrowLeft' })
    expect(all).toBeChecked()
    expect(all).toHaveFocus()
    expect(screen.getByText(/ATL/)).toBeInTheDocument()
  })

  it('counts a game that has not started as mine from the week fixtures', async () => {
    const tonight = { ...DAY.games[1], id: 9 }
    vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      Promise.resolve(new Response(JSON.stringify({ ...DAY, games: [tonight] }))),
    )
    renderScores()
    expect(await screen.findByRole('radio', { name: 'Mine 1 game' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'The night in figures' })).toHaveTextContent('3your players')
  })

  it("opens a player's card from the names beside a game's lane", async () => {
    const open = vi.fn()
    act(() => setPlayerCardHost({ open, prefetch: () => {} }))
    try {
      const tonight = { ...DAY.games[1], id: 9 }
      vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
        Promise.resolve(new Response(JSON.stringify({ ...DAY, games: [tonight] }))),
      )
      const { container } = renderScores()
      await screen.findByRole('radio', { name: 'Mine 1 game' })
      // Nothing to open before our call is in: the game is no button, its names still are.
      expect(container.querySelector<HTMLElement>('.nc [data-game="9"]')!.tagName).toBe('DIV')
      const lane = container.querySelector<HTMLElement>('.nc-lane')!
      expect([...lane.querySelectorAll('.nc-player')].map((p) => p.textContent)).toEqual([
        'KAG. Antetokounmpo',
        'KAD. MitchellOUT',
        'KAK. Dunn',
      ])
      fireEvent.click(within(lane).getByRole('button', { name: 'K. Dunn' }))
      expect(open).toHaveBeenCalledWith({ id: 13, name: 'Kris Dunn' })
    } finally {
      act(() => setPlayerCardHost(null))
    }
  })

  it('offers all games when none of mine play that day', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      Promise.resolve(new Response(JSON.stringify({ ...DAY, games: [DAY.games[1]] }))),
    )
    renderScores()
    fireEvent.click(await screen.findByRole('radio', { name: 'Mine 0 games' }))
    expect(screen.getByRole('heading', { name: 'None of your players play on Fri, Oct 23' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show all games' }))
    expect(screen.getByRole('radio', { name: 'All 1 game' })).toBeChecked()
    expect(screen.getByText(/ATL/)).toBeInTheDocument()
  })

  it('asks the API for the day picked in the strip', async () => {
    const fetchMock = mockApi()
    renderScores()
    ;(await screen.findByRole('button', { name: 'Later day' })).click()
    await vi.waitFor(() =>
      expect(bodies(fetchMock, '/api/scores/games')).toContainEqual(expect.objectContaining({ league_id: 1, day: 5 })),
    )
    expect(bodies(fetchMock, '/api/scores')).toContainEqual(expect.objectContaining({ day: 5, with_sits: false }))
  })

  it("lists the week's last day beside the night: the day and the opponent, who is out and who sits", async () => {
    mockApi({ '/api/scores/sits': () => ({ days: [{ day: 5, date: '2026-10-24', sits: [13] }] }) })
    renderScores()
    const week = await screen.findByRole('region', { name: 'Still to play this week' })
    expect(week).toHaveTextContent('1 start left · 1 player sits on full days')
    // One day left is a list, not a grid: no day heads, no starts column.
    expect(within(week).queryAllByRole('columnheader')).toHaveLength(0)
    expect(week.closest('.sc-under')).toHaveAttribute('data-beside')
    // No legend in words: the badge and the summary line carry it.
    expect(week).not.toHaveTextContent('sits: more games that day than your lineup spots')
    const row = (name: string) => within(week).getByRole('rowheader', { name }).parentElement as HTMLElement
    expect(within(row('G. Antetokounmpo')).getByText('Plays CHA')).toBeInTheDocument()
    // The opponent in words: "@CHA" away, "vs MIA" at home.
    expect(row('G. Antetokounmpo').querySelector('.sw-op')).toHaveTextContent('Sat@CHA')
    expect(row('K. Dunn').querySelector('.sw-op')).toHaveTextContent(/^Satvs\sMIA$/)
    expect(within(row('D. Mitchell')).getByText('Out, vs MIA')).toBeInTheDocument()
    expect(within(row('K. Dunn')).getByText('Sits (no lineup spot), vs MIA')).toBeInTheDocument()
    // The full list of NBA games is one tap away, in a row of its own at the foot of the page.
    const nba = screen.getByRole('region', { name: 'NBA games left this week' })
    fireEvent.click(within(nba).getByRole('button', { name: 'All 2 NBA games Sat 24' }))
    expect(nba).toHaveTextContent('NO@DEN')
  })

  it("gives each week row a small face, and the name opens the player's card", async () => {
    const open = vi.fn()
    act(() => setPlayerCardHost({ open, prefetch: () => {} }))
    try {
      mockApi({ '/api/scores/sits': () => ({ days: [{ day: 5, date: '2026-10-24', sits: [13] }] }) })
      renderScores()
      const week = await screen.findByRole('region', { name: 'Still to play this week' })
      const row = within(week).getByRole('rowheader', { name: 'G. Antetokounmpo' })
      // The face is lit by his own club (MIA), not the opponent's.
      const face = row.querySelector('.head')
      expect(face).not.toBeNull()
      expect(face).toHaveClass('head-team')
      fireEvent.click(within(row).getByRole('button', { name: 'G. Antetokounmpo' }))
      expect(open).toHaveBeenCalledWith({ id: 11, name: 'Giannis Antetokounmpo' })
    } finally {
      act(() => setPlayerCardHost(null))
    }
  })

  it('jumps to any day of the season from the picker', async () => {
    const fetchMock = mockApi()
    renderScores()
    const picker = await screen.findByLabelText('Jump to a day')
    fireEvent.change(picker, { target: { value: '3' } })
    await vi.waitFor(() =>
      expect(bodies(fetchMock, '/api/scores/games')).toContainEqual(expect.objectContaining({ day: 3, team_id: 3 })),
    )
  })

  it('shows the games first, then fills in the scores, with a spinner in the box score meanwhile', async () => {
    let release!: (v: unknown) => void
    const held = new Promise((r) => (release = r))
    const quick: ScoreDay = {
      ...DAY,
      complete: false,
      games: DAY.games.map((g) =>
        g.status === 'scheduled'
          ? g
          : { ...g, lines: [], away: { ...g.away, score: null }, home: { ...g.home, score: null } },
      ),
    }
    mockApi({ '/api/scores/games': () => quick, '/api/scores': () => held })
    renderScores()
    // The lanes are up before the scores; one opened early waits for its numbers.
    const hou = await screen.findByRole('button', { name: /HOU/ })
    expect(hou.querySelectorAll('.nc-wait')).toHaveLength(2)
    fireEvent.click(hou)
    expect(await screen.findByText('Fetching box score')).toBeInTheDocument()
    expect(screen.getByText('Fetching the scores')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Mine, still counting' })).toBeInTheDocument()
    expect(screen.queryByText('Your night')).not.toBeInTheDocument()

    release(DAY)
    expect(await screen.findByText(/Amen Thompson led with 20 pts, 10 reb/)).toBeInTheDocument()
    expect(screen.queryByText('Fetching box score')).not.toBeInTheDocument()
    expect(sheet('Houston Rockets')).toBeInTheDocument()
  })
  it('opens a box score in place and closes it with Close, Esc or the game itself', async () => {
    mockApi()
    renderScores()
    await screen.findByText(/Amen Thompson led with 20 pts, 10 reb/)
    const hou = screen.getByRole('button', { name: /HOU/ })
    const hasBox = () => !!document.getElementById('box')

    fireEvent.click(hou)
    // The box comes right under its game's lane.
    const box = document.getElementById('box')!
    expect(hou.closest('.nc-lane')!.nextElementSibling).toBe(box)
    expect(hou).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Close box score' }))
    expect(hasBox()).toBe(false)
    expect(hou).toHaveAttribute('aria-expanded', 'false')
    expect(hou).toHaveFocus()

    fireEvent.click(hou)
    expect(hasBox()).toBe(true)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(hasBox()).toBe(false)

    fireEvent.click(hou)
    fireEvent.click(hou)
    expect(hasBox()).toBe(false)
  })

  it('groups the night as Live, Up next and Final, and walks the box across the groups', async () => {
    const liveGame = game({
      id: 11,
      status: 'live',
      clock: 'Q2 3:41',
      away: { pro_team_id: 5, abbrev: 'CLE', name: 'Cleveland Cavaliers', score: 50 },
      home: { pro_team_id: 18, abbrev: 'NY', name: 'New York Knicks', score: 47 },
      lines: [line({ player_id: 21, name: 'Donovan Mitchell', pro_team_id: 5, pts: 14 })],
    })
    // The server's order (tip time): the final first, then the one to come, then the live game.
    mockApi({ '/api/scores': () => ({ ...DAY, live: true, games: [...DAY.games, liveGame] }) })
    renderScores()
    await screen.findByText(/Amen Thompson led with 20 pts, 10 reb/)
    const heads = screen.getAllByRole('heading', { level: 3 }).filter((h) => h.classList.contains('nc-group-head'))
    expect(heads.map((h) => h.textContent)).toEqual(['Live1, 1 game', 'Up next1, 1 game', 'Final1, 1 game'])
    const groups = screen.getAllByRole('group').filter((g) => g.classList.contains('nc-group'))
    expect(groups.map((g) => g.getAttribute('data-group'))).toEqual(['live', 'next', 'final'])
    expect(within(groups[0]).getByRole('button', { name: /CLE/ })).toBeInTheDocument()
    expect(within(groups[2]).getByRole('button', { name: /HOU/ })).toBeInTheDocument()

    // Open the live game: its box comes right after it; the next arrow skips the game still to tip
    // (nothing to open yet) and moves the box to the final, in the next group.
    fireEvent.click(within(groups[0]).getByRole('button', { name: /CLE/ }))
    const cle = within(groups[0]).getByRole('button', { name: /CLE/ })
    expect(cle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.queryByRole('button', { name: /^Previous game:/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Next game: HOU/ }))
    const hou = within(groups[2]).getByRole('button', { name: /HOU/ })
    expect(hou).toHaveAttribute('aria-expanded', 'true')
    expect(hou.closest('.nc-lane')!.nextElementSibling).toBe(document.getElementById('box'))
    expect(cle).toHaveAttribute('aria-expanded', 'false')
  })

  it('shows no group heads on a night with one state', async () => {
    mockApi({ '/api/scores': () => ({ ...DAY, games: [DAY.games[0], { ...DAY.games[0], id: 12 }] }) })
    renderScores()
    await screen.findAllByText(/Amen Thompson led with 20 pts, 10 reb/)
    expect(document.querySelector('.nc-group-head')).toBeNull()
    expect(screen.getByRole('group', { name: 'Final games' })).toHaveAttribute('data-group', 'final')
  })

  it('closes a player card opened from the box score first, and the box score on the next Esc', async () => {
    const never = () => new Promise(() => {})
    mockApi({ '/api/player-card': never, '/api/player-card/extras': never })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Scores leagueId={1} season={2027} teamId={3} teams={TEAMS} creds={null} matchup={null} />
        <PlayerCardHost leagueRef={{ leagueId: 1, season: 2027 }} creds={null} teams={[]} myTeamId={3} />
      </QueryClientProvider>,
    )
    // With cards on, the players under the night are buttons too: the game is the one that opens a box.
    fireEvent.click(await screen.findByRole('button', { name: /HOU/, expanded: false }))
    const box = document.getElementById('box')!
    fireEvent.click(within(box).getByRole('button', { name: 'A. Sengun' }))
    expect(await screen.findByRole('dialog', { name: 'Alperen Sengun' })).toBeInTheDocument()

    fireEvent.keyDown(document.activeElement ?? document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.getElementById('box')).not.toBeNull()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(document.getElementById('box')).toBeNull()
  })

  it("adds our call's total under the two teams, and the real total once the game is on", async () => {
    const called: ScoreDay = {
      ...DAY,
      games: DAY.games.map((g) => ({ ...g, call: { away: 101, home: 112, chance: 0.82 } })),
    }
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const path = new URL(String(input), 'http://x').pathname
      if (path === '/api/scores/sits') return new Response(JSON.stringify({ days: [] }))
      return new Response(JSON.stringify(called))
    })
    const { container } = renderScores()
    await screen.findByText(/Amen Thompson led with/)
    const played = container.querySelector('.nc [data-game="7"]')!
    const g = DAY.games[0]
    expect(played.querySelector('.nc-sum-call')!.textContent).toBe('213')
    expect(played.querySelector('.nc-sum-real')!.textContent).toBe(String(g.away.score! + g.home.score!))
    const later = container.querySelector('.nc [data-game="8"]')!
    expect(later.querySelector('.nc-sum-call')!.textContent).toBe('213')
    expect(later.querySelector('.nc-sum-real')!.textContent).toBe('')
    expect(later.textContent).toMatch(/213 in all/)
  })

  it('shows one line of our calls for the day on screen, also after switching days', async () => {
    const called = (day: number, date: string): ScoreDay => ({
      ...DAY,
      day,
      date,
      games: DAY.games.map((g) => ({ ...g, call: { away: 101, home: 112, chance: 0.82 } })),
    })
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const path = new URL(String(input), 'http://x').pathname
      if (path === '/api/scores/sits') return new Response(JSON.stringify({ days: [] }))
      const day = JSON.parse(String(init?.body)).day
      return new Response(JSON.stringify(day === 3 ? called(3, '2026-10-22') : called(4, '2026-10-23')))
    })
    const { container } = renderScores()
    await screen.findByText(/Amen Thompson led with/)
    expect(container.querySelectorAll('.sh-called')).toHaveLength(1)
    // The tally stands in the head, with how far off a team we were beside it.
    expect(container.querySelector('.sh-called')!.textContent).toMatch(/^\d+ of \d+our calls right$/)
    expect(container.querySelector('.sh-figs')!.textContent).toMatch(/\d+pts off a team$/)
    fireEvent.click(screen.getByRole('button', { name: /^Thu 22/ }))
    await vi.waitFor(() => expect(screen.getAllByRole('button', { name: /^Thu 22/ })[0]).toHaveAttribute('aria-pressed', 'true'))
    await vi.waitFor(() => expect(container.querySelectorAll('.sh-called')).toHaveLength(1))
    expect(container.querySelectorAll('.nc-calls .nc-mark').length).toBeGreaterThan(0)
  })

  it('opens a game that has not started into its pre-game box once Our call is in', async () => {
    const tonight: ScoreDay = {
      ...DAY,
      games: [
        ...DAY.games,
        game({
          id: 401909306,
          status: 'scheduled',
          start: '2099-11-21T00:30:00Z',
          away: { pro_team_id: 19, abbrev: 'ORL', name: 'Orlando Magic', score: null },
          home: { pro_team_id: 17, abbrev: 'BKN', name: 'Brooklyn Nets', score: null },
          call: { away: 114, home: 109, chance: 0.636 },
        }),
      ],
    }
    const fetchMock = mockApi({ '/api/scores/games': () => tonight, '/api/scores': () => tonight, '/api/scores/pregame': () => pregame })
    const { container } = renderScores({ opponentId: 8, opponentName: 'Rival' })
    await screen.findByText(/Amen Thompson led with/)
    // Without a call there is nothing to open yet.
    expect(container.querySelector('.nc [data-game="8"]')!.tagName).toBe('DIV')
    const card = container.querySelector<HTMLButtonElement>('.nc [data-game="401909306"]')!
    expect(card.tagName).toBe('BUTTON')
    fireEvent.click(card)
    expect(await screen.findByText(/Brooklyn's defense is soft, and that outweighs Orlando playing on the road/)).toBeInTheDocument()
    expect(bodies(fetchMock, '/api/scores/pregame')).toContainEqual(expect.objectContaining({ game_id: 401909306, day: 4 }))
    const box = container.querySelector('#box')!
    expect(within(box as HTMLElement).getByRole('heading', { level: 2 }).textContent).toMatch(/Pre-game box/)
    expect(within(box as HTMLElement).getByText('How it could go')).toBeInTheDocument()
    expect(within(box as HTMLElement).getByText('Orlando by 15+')).toBeInTheDocument()
    // Can owns Banchero (out tonight); the rival owns Wagner and Carter Jr.
    expect(within(box as HTMLElement).getByText('Yours tonight')).toBeInTheDocument()
    expect(within(box as HTMLElement).getAllByText('Out tonight').length).toBeGreaterThan(0)
    // Out tonight and where his share went: each name opens the player card.
    const open = vi.fn()
    act(() => setPlayerCardHost({ open, prefetch: () => {} }))
    try {
      const outline = box.querySelector<HTMLElement>('.pg-outline')!
      fireEvent.click(within(outline).getByRole('button', { name: 'P. Banchero' }))
      expect(open).toHaveBeenLastCalledWith({ id: expect.any(Number), name: 'Paolo Banchero' })
      fireEvent.click(within(outline).getByRole('button', { name: 'Wagner' }))
      expect(open).toHaveBeenLastCalledWith({ id: 4566434, name: 'Franz Wagner' })
    } finally {
      act(() => setPlayerCardHost(null))
    }
    // A row opens to his line built step by step.
    fireEvent.click(within(box as HTMLElement).getByRole('button', { name: "Why Franz Wagner's line" }))
    expect(within(box as HTMLElement).getByText('His usual line')).toBeInTheDocument()
    expect(within(box as HTMLElement).getByText('Tonight, our estimate')).toBeInTheDocument()
    fireEvent.click(within(box as HTMLElement).getByRole('button', { name: /Why the gap/ }))
    expect(within(box as HTMLElement).getByText(/more than the 240 a game has/)).toBeVisible()
  })
})
