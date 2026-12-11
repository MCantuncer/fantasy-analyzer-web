import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PlayerCard, PlayerGame, PlayerMove } from '../api/client'
import {
  average,
  finalScore,
  dealGroups,
  dealPlayers,
  decidedWhy,
  formTiles,
  garbageTally,
  garbageTime,
  minutesText,
  scoreWords,
  shareLabel,
  tallyText,
  moveOthers,
  spotlight,
  withExtras,
  gameDate,
  healthStatus,
  moveText,
  opponent,
  ownerText,
  usePlayerCard,
} from '../lib/playerCard'
import type { CardBet } from '../lib/playerCard'
import { closeTeamCard, setTeamCardHost, teamStack } from '../lib/teamCard'
import { DealChips, PlayerCardHost, PlayerChips, PlayerLink } from './PlayerCard'
import weeks from '../lib/cardWeek.fixture.json'

const teams = new Map([
  [3, 'Kucukesat Aspavas'],
  [8, 'Bench Mob'],
])

function move(m: Partial<PlayerMove>): PlayerMove {
  return { id: 'x', kind: 'add', via: 'free_agent', at: '2026-10-24T14:00:00Z', from_team_id: 0, to_team_id: 8, ...m }
}

function game(pts: number, extra: Partial<PlayerGame> = {}): PlayerGame {
  return {
    game_id: pts,
    season: 2027,
    day: 1,
    date: '2026-10-31T23:30:00Z',
    opponent: 'BOS',
    home: false,
    played: true,
    stats: { minutes: 30, pts, reb: 5, ast: 3, stl: 1, blk: 0, tpm: 2, to: 2, fgm: 6, fga: 12, ftm: 2, fta: 2 },
    ...extra,
  }
}

describe('player card text', () => {
  it('describes each kind of move', () => {
    expect(moveText(move({ kind: 'draft', via: 'draft', bid: 14, to_team_id: 3 }), teams, null)).toBe(
      'Drafted by Kucukesat Aspavas',
    )
    expect(moveText(move({ kind: 'draft', via: 'draft', pick: 30 }), teams, null)).toBe('Drafted by Bench Mob, pick 30')
    expect(moveText(move({ via: 'waiver', bid: 5 }), teams, null)).toBe('Claimed off waivers by Bench Mob')
    expect(moveText(move({ via: 'waiver' }), teams, null)).toBe('Claimed off waivers by Bench Mob')
    expect(moveText(move({}), teams, 8)).toBe('Picked up by you')
    expect(moveText(move({ kind: 'drop', from_team_id: 8, to_team_id: 0 }), teams, null)).toBe('Dropped by Bench Mob')
    expect(moveText(move({ kind: 'trade', via: 'trade', from_team_id: 8, to_team_id: 3 }), teams, 3)).toBe(
      'Traded from Bench Mob to you',
    )
  })

  it('says who has him', () => {
    expect(ownerText({ owner_team_id: null, on_waivers: false }, teams, 3)).toBe('Free agent')
    expect(ownerText({ owner_team_id: null, on_waivers: true }, teams, 3)).toBe('On waivers')
    expect(ownerText({ owner_team_id: 3, on_waivers: false }, teams, 3)).toBe('On your team')
    expect(ownerText({ owner_team_id: 8, on_waivers: false }, teams, 3)).toBe('On Bench Mob')
  })

  it('labels health in plain words', () => {
    expect(healthStatus('ACTIVE')).toEqual({ label: 'Healthy', tone: 'good' })
    expect(healthStatus('DAY_TO_DAY').label).toBe('Day-to-day')
    expect(healthStatus('OUT').tone).toBe('bad')
  })

  it('uses the US date and box-score opponent', () => {
    // 23:30 UTC on Oct 31 is still Oct 31 in New York; 00:30 UTC Nov 1 is too.
    expect(gameDate('2026-11-01T00:30:00Z')).toBe('Oct 31')
    expect(opponent({ opponent: 'BOS', home: false })).toBe('@BOS')
    expect(opponent({ opponent: 'BOS', home: true })).toBe('BOS')
    expect(opponent({ opponent: '', home: null })).toBe('–')
  })

  it('averages games', () => {
    expect(average([game(10), game(20)])?.pts).toBe(15)
    expect(average([])).toBeNull()
  })

  it('spotlights big nights and fades quiet ones, turnovers the other way', () => {
    expect(spotlight('pts', 23, 14.8)).toBeGreaterThan(0)
    expect(spotlight('pts', 15, 14.8)).toBe(0)
    expect(spotlight('pts', 5, 14.8)).toBe(-1)
    expect(spotlight('to', 0, 2)).toBeGreaterThan(0)
    expect(spotlight('to', 4, 2)).toBe(-1)
  })

  it('builds nine form tiles against the season', () => {
    const last5 = { ...game(15).stats, to: 1 }
    const season = { ...game(14).stats, to: 2 }
    const tiles = formTiles(last5, season, 0.5, null)
    expect(tiles.map((t) => t.label)).toEqual(['PTS', 'REB', 'AST', 'STL', 'BLK', '3PM', 'TO', 'FG%', 'FT%'])
    expect(tiles[0]).toMatchObject({ value: '15.0', better: true })
    expect(tiles[6]).toMatchObject({ better: true }) // fewer turnovers
    expect(tiles[7].delta).toBeCloseTo(0)
  })

  it('names who moved with him', () => {
    const others = [{ player_id: 5, name: 'Kyle Kuzma', kind: 'drop' as const, to_team_id: 0 }]
    expect(moveOthers({ kind: 'add', from_team_id: 0, others })).toBe('Kyle Kuzma dropped')
    const trade = [
      { player_id: 6, name: 'A', kind: 'trade' as const, to_team_id: 8 },
      { player_id: 7, name: 'B', kind: 'trade' as const, to_team_id: 3 },
    ]
    expect(moveOthers({ kind: 'trade', from_team_id: 8, others: trade })).toBe('for A · with B')
  })

  it('fills news and move names in once the extras land', () => {
    const base: PlayerCard = {
      player_id: 1,
      on_waivers: false,
      name: 'A',
      position: 'C',
      pro_team: 'NY',
      injury_status: 'ACTIVE',
      percent_owned: 1,
      games: [],
      news: [],
      moves: [move({ others: [{ player_id: 5, name: '', kind: 'drop', to_team_id: 0 }] })],
    }
    expect(withExtras(base, undefined)).toBe(base)
    const full = withExtras(base, { news: [], names: { '5': 'Kyle Kuzma' } })
    expect(full.moves[0].others?.[0].name).toBe('Kyle Kuzma')

    const withGames = withExtras(
      { ...base, games: [game(12, { game_id: 7 }), game(8, { game_id: 8 })] },
      { news: [], names: {}, games: { '7': { score: { team: 137, opp: 97 }, garbage: null } } },
    )
    expect(finalScore(withGames.games[0])).toEqual({ team: 137, opp: 97 })
    expect(finalScore(withGames.games[1])).toBeNull()
  })

  it('lists everyone a deal moves once', () => {
    const a = { id: 1, name: 'A' }
    const b = { id: 2, name: 'B' }
    const c = { id: 3, name: 'C' }
    expect(dealPlayers({ give: [a], get: [b], my_drop: c, my_add: null }).map((p) => p.id)).toEqual([1, 2, 3])
  })

  it('groups a deal by role and leaves out empty roles', () => {
    const a = { id: 1, name: 'A' }
    const b = { id: 2, name: 'B' }
    const c = { id: 3, name: 'C' }
    const d = { id: 4, name: 'D' }
    expect(
      dealGroups({ give: [a], get: [b, c], my_drop: null, my_add: null, their_drop: d }).map((g) => [
        g.label,
        g.players.map((p) => p.id),
      ]),
    ).toEqual([
      ['Give', [1]],
      ['Get', [2, 3]],
      ['They drop', [4]],
    ])
  })
})

const card: PlayerCard = {
  player_id: 7,
  name: 'Jaden McDaniels',
  position: 'SF',
  pro_team: 'ORL',
  injury_status: 'DAY_TO_DAY',
  owner_team_id: 8,
  on_waivers: false,
  percent_owned: 87.9,
  season_line: {
    season: 2027,
    games: 7,
    per_game: { ...game(17).stats, pts: 17.3 },
    fg_pct: 0.553,
    ft_pct: 0.778,
  },
  games: [
    game(19),
    game(23, { game_id: 2, home: true, opponent: 'LAC', won: true }),
    game(11, { game_id: 3, won: false }),
  ],
  news: [
    {
      id: 'n1',
      kind: 'injury',
      status: 'confirmed',
      headline: 'McDaniels (ankle) questionable Friday',
      published_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      source: 'RotoWire',
      url: 'https://example.com/n1',
      summary: '',
      severity: 1,
    },
  ],
  moves: [move({ kind: 'draft', via: 'draft', pick: 102, to_team_id: 8 })],
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function renderHost(
  ui: React.ReactNode,
  leagueRef: { leagueId: number; season: number } | null = { leagueId: 1, season: 2027 },
) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      {ui}
      <PlayerCardHost leagueRef={leagueRef} creds={null} teams={[{ id: 8, name: 'Bench Mob' }]} myTeamId={3} />
    </QueryClientProvider>,
  )
}

describe('PlayerCard hot run', () => {
  it('explains a hot run above Form, over the same games', async () => {
    const hot_run = {
      verdict: 'bigger_role',
      games: 3,
      gap: 3.5,
      minutes_part: 2.4,
      production_part: 0.5,
      shooting_part: 0.6,
      likely_kept: 0.41,
      minutes_usual: 31,
      minutes_recent: 37,
      pts_usual: 11.8,
      pts_recent: 15.4,
    }
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      String(url).endsWith('/extras')
        ? new Response(JSON.stringify({ news: [], names: {} }), { status: 200 })
        : new Response(JSON.stringify({ ...card, news: [], hot_run }), { status: 200 }),
    )
    renderHost(<PlayerLink player={{ id: 7, name: 'Jaden McDaniels' }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Jaden McDaniels' }))
    const dialog = await screen.findByRole('dialog', { name: 'Jaden McDaniels' })
    const hot = await within(dialog).findByText('Hot run · last 3 games')
    const form = within(dialog).getByText('Form · last 3 games')
    expect(hot.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(dialog).getByText('About two fifths of it should last')).toBeInTheDocument()
    expect(within(dialog).getByText('Our odds and trade numbers already count this.')).toBeInTheDocument()
  })
})

describe('PlayerCard next game', () => {
  // Can, 2026-11-15: "How will I check the big players' calculated stats?" Every card shows the line.
  const next_game = {
    minutes: 33.4, pts: 31.7, reb: 7.0, ast: 7.4, stl: 1.5, blk: 0.4, three_pm: 3.6, to: 3.6,
    fgm: 10.6, fga: 22.5, ftm: 6.9, fta: 8.6, fg_pct: 0.471, ft_pct: 0.802,
  }
  const serve = (extras: object) =>
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      String(url).endsWith('/extras')
        ? new Response(JSON.stringify({ news: card.news, names: {}, ...extras }), { status: 200 })
        : new Response(JSON.stringify({ ...card, news: [] }), { status: 200 }),
    )

  it('shows his next-game line first, one number per stat, once the extras land', async () => {
    serve({ next_game })
    renderHost(<PlayerLink player={{ id: 7, name: 'Jaden McDaniels' }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Jaden McDaniels' }))
    const dialog = await screen.findByRole('dialog', { name: 'Jaden McDaniels' })
    const head = await within(dialog).findByText('Next game')
    const form = within(dialog).getByText('Form · last 3 games')
    expect(head.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const nums = [...dialog.querySelectorAll('.ng-single .ng-nums td')].map((td) => td.textContent)
    expect(nums).toEqual(['33', '.471', '.802', '4', '7', '7', '2', '0', '4', '32'])
    expect(dialog.querySelector('.ng-single [data-win]')).toBeNull()
    expect(within(dialog).queryByText('A usual night, not a promise')).toBeNull()
  })

  it('keys the form arrows in their own titles and screen-reader text, not a line under the head', async () => {
    serve({ next_game })
    renderHost(<PlayerLink player={{ id: 7, name: 'Jaden McDaniels' }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Jaden McDaniels' }))
    const dialog = await screen.findByRole('dialog', { name: 'Jaden McDaniels' })
    await within(dialog).findByText('Form · last 3 games')
    expect(within(dialog).queryByText(/▲▼/)).toBeNull()
    const deltas = [...dialog.querySelectorAll<HTMLElement>('.pc-tile-delta[title]')]
    expect(deltas.length).toBeGreaterThan(0)
    for (const d of deltas) {
      expect(d.title).toMatch(/(^(Up|Down) \d+\.\d vs|^Same as) his season average$/)
      expect(d.textContent).toMatch(/his season average$/)
    }
  })

  it('writes Steady / Swingy after % owned, hangs his nights from PTS, and the word leads to them', async () => {
    const nights = Array.from({ length: 12 }, (_, i) => ({ season: 2027, did: 30 + (i % 2 ? 9 : -9), line: 30, z: i % 2 ? 1 : -1 }))
    serve({ next_game, pts_tag: 'swingy', pts_spread: { j: 1.18, width: 8.9, low: 21.2, high: 42.2, nights } })
    renderHost(<PlayerLink player={{ id: 7, name: 'Jaden McDaniels' }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Jaden McDaniels' }))
    const dialog = await screen.findByRole('dialog', { name: 'Jaden McDaniels' })
    const word = await within(dialog).findByRole('button', { name: 'Swingy, see his nights against our line' })
    expect(word.querySelector('.hand')).toHaveAttribute('data-k', 'swingy')
    expect(dialog.querySelector('.ng-single.ng-has-spread')).not.toBeNull()
    expect(dialog.querySelectorAll('.spread .sp-dt')).toHaveLength(12)
    expect(within(dialog).getByRole('img', { name: /^Swingy\. His last 12 nights against our points line: 0 were 10/ })).toBeInTheDocument()
    expect(dialog.querySelector('.ng-single thead th[data-key="3PM"]')?.textContent).toBe('3sthrees made')
    fireEvent.click(word) // scrolls to Next game: nothing to see in jsdom, but nothing breaks
  })

  it('opens at Next game from the margin, and has no word or nights for a player between the two', async () => {
    serve({ next_game, pts_tag: null, pts_spread: null })
    renderHost(<PlayerLink player={{ id: 7, name: 'Jaden McDaniels' }} decorative at="next" />)
    fireEvent.click(document.querySelector('button.pc-link') as HTMLElement)
    const dialog = await screen.findByRole('dialog', { name: 'Jaden McDaniels' })
    await within(dialog).findByText('Next game')
    expect(dialog.querySelector('.pc-handbtn')).toBeNull()
    expect(dialog.querySelector('.spread')).toBeNull()
  })

  it('has no next-game section while he has no line', async () => {
    serve({ next_game: null })
    renderHost(<PlayerLink player={{ id: 7, name: 'Jaden McDaniels' }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Jaden McDaniels' }))
    const dialog = await screen.findByRole('dialog', { name: 'Jaden McDaniels' })
    await within(dialog).findByRole('tab', { name: /News, \d+ stor/ }) // the extras have landed
    expect(within(dialog).queryByText('Next game')).toBeNull()
  })
})

describe('PlayerCard schedule this week', () => {
  // Can, 2026-11-30: a well-designed "Schedule this week" on the card. Memphis, Nov 30 - Dec 6.
  const next_game = {
    minutes: 24, pts: 11, reb: 3, ast: 6, stl: 1, blk: 0, three_pm: 2, to: 1,
    fgm: 4, fga: 8, ftm: 2, fta: 2, fg_pct: 0.474, ft_pct: 0.943,
  }
  const serve = (week: object | null) =>
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      String(url).endsWith('/extras')
        ? new Response(JSON.stringify({ news: [], names: {}, next_game }), { status: 200 })
        : new Response(JSON.stringify({ ...card, news: [], week }), { status: 200 }),
    )

  it("his team's name and his next opponent open their team cards in place of his, with a way back to him", async () => {
    serve(weeks.monday)
    setTeamCardHost({ prefetch: vi.fn() })
    try {
      renderHost(<PlayerLink player={{ id: 7, name: 'Jaden McDaniels' }} />)
      fireEvent.click(screen.getByRole('button', { name: 'Jaden McDaniels' }))
      const dialog = await screen.findByRole('dialog', { name: 'Jaden McDaniels' })
      const next = await within(dialog).findByRole('region', { name: 'Next game' })
      fireEvent.click(within(next).getByRole('button', { name: 'Philadelphia 76ers, team card' }))
      expect(screen.queryByRole('dialog', { name: 'Jaden McDaniels' })).toBeNull()
      expect(teamStack().map(({ abbrev, from }) => ({ abbrev, from }))).toEqual([
        { abbrev: 'PHI', from: { id: 7, name: 'Jaden McDaniels' } },
      ])
    } finally {
      closeTeamCard()
      setTeamCardHost(null)
    }
  })

  it('stands his games on the week above Next game, which now says who and when, and opens one on a tap', async () => {
    serve(weeks.monday)
    renderHost(<PlayerLink player={{ id: 7, name: 'Jaden McDaniels' }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Jaden McDaniels' }))
    const dialog = await screen.findByRole('dialog', { name: 'Jaden McDaniels' })
    const week = await within(dialog).findByRole('region', { name: 'Schedule this week' })
    const next = await within(dialog).findByRole('region', { name: 'Next game' })
    expect(week.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(next.querySelector('.pc-aside')?.textContent).toBe('Tue @ PHI')
    const games = within(week).getAllByRole('button')
    expect(games).toHaveLength(3)
    expect(games[1]).toHaveAccessibleName(/back-to-back/)
    expect(within(week).getByText('back-to-back')).toBeInTheDocument()
    expect(week.textContent).toMatch(/3 to come/)
    fireEvent.click(games[0])
    expect(games[0]).toHaveAttribute('aria-expanded', 'true')
    expect(within(week).getByText('Tue Dec 1 · 19:00 ET')).toBeInTheDocument()
    fireEvent.click(games[0])
    expect(games[0]).toHaveAttribute('aria-expanded', 'false')
  })

  it('has no schedule without a week', async () => {
    serve(null)
    renderHost(<PlayerLink player={{ id: 7, name: 'Jaden McDaniels' }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Jaden McDaniels' }))
    const dialog = await screen.findByRole('dialog', { name: 'Jaden McDaniels' })
    await within(dialog).findByText('Form · last 3 games')
    expect(within(dialog).queryByText('Schedule this week')).toBeNull()
  })
})

describe('PlayerCard', () => {
  it('opens from a name with games, health, news and moves, and closes on Escape', async () => {
    let releaseNews = () => {}
    const newsGate = new Promise<void>((r) => (releaseNews = r))
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      if (String(url).endsWith('/extras')) {
        await newsGate // the core shows before the news lands
        return new Response(JSON.stringify({ news: card.news, names: {} }), { status: 200 })
      }
      return new Response(JSON.stringify({ ...card, news: [] }), { status: 200 })
    })
    renderHost(<PlayerLink player={{ id: 7, name: 'Jaden McDaniels' }} />)
    const link = screen.getByRole('button', { name: 'Jaden McDaniels' })
    link.focus()
    fireEvent.click(link)

    const dialog = await screen.findByRole('dialog', { name: 'Jaden McDaniels' })
    expect(await within(dialog).findByText('Day-to-day')).toBeInTheDocument()
    expect(within(dialog).getByText('On Bench Mob')).toBeInTheDocument()
    expect(within(dialog).getByText('Form · last 3 games')).toBeInTheDocument()
    expect(within(dialog).getByText('season 7 G')).toBeInTheDocument()
    expect(within(dialog).getByText('Orlando Magic', { exact: false })).toBeInTheDocument()
    expect(within(dialog).getByRole('img', { name: /Minutes by game/ })).toBeInTheDocument()
    expect(within(dialog).getAllByText('@BOS').length).toBeGreaterThanOrEqual(2)
    expect(within(dialog).getByText('Drafted by Bench Mob, pick 102')).toBeInTheDocument()
    expect(within(dialog).getByText('Loading his news…')).toBeInTheDocument()
    releaseNews()
    expect((await within(dialog).findAllByText('McDaniels (ankle) questionable Friday')).length).toBeGreaterThan(0)

    // Opponents show as logos, and fall back to the letters when ESPN has no logo.
    const logos = dialog.querySelectorAll<HTMLImageElement>('.pc-opp-logo img[src$="/lac.png"]')
    expect(logos.length).toBe(2) // minutes chart and game log
    fireEvent.error(logos[0])
    expect(dialog.querySelectorAll('.pc-opp-logo img[src$="/lac.png"]').length).toBe(1)

    // Each finished game leads with his team's result, read before the date; a game in play has none.
    const rows = [...dialog.querySelectorAll('.pc-table tbody tr:not(.pc-avg) th')]
    expect(rows.map((r) => r.querySelector('.pc-result .sr-only')?.textContent ?? null)).toEqual([null, 'Won', 'Lost'])
    expect(rows[1].textContent).toMatch(/^Won/)
    expect(rows[0].querySelector('.pc-result')).toHaveAttribute('aria-hidden', 'true')

    // Game log columns: points right after minutes, then the shooting splits and threes.
    const heads = [...dialog.querySelectorAll('.pc-table thead th')].map((h) => h.textContent)
    expect(heads).toEqual(['Game', 'MIN', 'FG', 'FT', '3PM', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PTS'])

    const calls = vi.mocked(fetch).mock.calls.map(([url, init]) => [String(url), JSON.parse(String(init?.body))])
    expect(calls).toContainEqual([
      expect.stringMatching(/\/api\/player-card$/),
      { league_id: 1, season: 2027, player_id: 7, core: true },
    ])
    expect(calls).toContainEqual([expect.stringMatching(/\/extras$/), { league_id: 1, season: 2027, player_id: 7 }])

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(link)
  })

  it('splits the card into Game Log and News tabs, and the Latest line opens his news', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      String(url).endsWith('/extras')
        ? new Response(JSON.stringify({ news: card.news, names: {} }), { status: 200 })
        : new Response(JSON.stringify({ ...card, news: [] }), { status: 200 }),
    )
    renderHost(<PlayerLink player={{ id: 7, name: 'Jaden McDaniels' }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Jaden McDaniels' }))
    const dialog = await screen.findByRole('dialog', { name: 'Jaden McDaniels' })

    const log = await within(dialog).findByRole('tab', { name: 'Game Log' })
    expect(log).toHaveAttribute('aria-selected', 'true')
    expect(within(dialog).getByRole('tabpanel', { name: 'Game Log' })).toBeVisible()
    const latest = await within(dialog).findByRole('button', { name: /Open his news/ })
    expect(within(dialog).getByRole('tab', { name: 'News, 1 story' })).toBeInTheDocument()

    fireEvent.click(latest)
    const news = within(dialog).getByRole('tab', { name: 'News, 1 story' })
    expect(news).toHaveAttribute('aria-selected', 'true')
    const panel = within(dialog).getByRole('tabpanel', { name: 'News, 1 story' })
    expect(within(panel).getByRole('heading', { name: 'McDaniels (ankle) questionable Friday' })).toBeVisible()
    expect(within(panel).getByText('Injury')).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: /RotoWire/ })).toHaveAttribute('href', 'https://example.com/n1')
    expect(document.getElementById(log.getAttribute('aria-controls') ?? '')).not.toBeVisible()

    // Arrow keys move between the tabs.
    fireEvent.keyDown(news, { key: 'ArrowLeft' })
    expect(log).toHaveAttribute('aria-selected', 'true')
    expect(document.activeElement).toBe(log)
  })

  it('opens a Kupon bet on its Why, with the leg in the header and his name leading to the game log', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      String(url).endsWith('/extras')
        ? new Response(JSON.stringify({ news: card.news, names: {} }), { status: 200 })
        : new Response(JSON.stringify(card), { status: 200 }),
    )
    const bet: CardBet = {
      meta: 'Assists · MIL @ DET · 23:27',
      kupon: <p>Highest Confidence · 4.20</p>,
      stub: <span>8+ assists</span>,
      tabs: [{ id: 'why', label: 'Why', panel: <p>The answer chart</p> }],
    }
    function Leg() {
      const host = usePlayerCard()
      return (
        <button type="button" onClick={() => host?.open({ id: 7, name: 'Jaden McDaniels' }, { bet })}>
          Leg
        </button>
      )
    }
    renderHost(<Leg />)
    fireEvent.click(screen.getByRole('button', { name: 'Leg' }))
    const dialog = await screen.findByRole('dialog', { name: 'Jaden McDaniels' })
    expect(within(dialog).getByText('Assists · MIL @ DET · 23:27')).toBeInTheDocument()
    expect(within(dialog).getByText('8+ assists')).toBeInTheDocument()

    const tabs = within(dialog).getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(['Why', 'Game Log', expect.stringMatching(/^News/)])
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    expect(within(dialog).getByRole('tabpanel', { name: 'Why' })).toHaveTextContent('The answer chart')

    // Three tabs: the arrows wrap around them.
    fireEvent.keyDown(tabs[0], { key: 'ArrowLeft' })
    expect(within(dialog).getAllByRole('tab')[2]).toHaveAttribute('aria-selected', 'true')
    fireEvent.keyDown(within(dialog).getAllByRole('tab')[2], { key: 'Home' })
    expect(within(dialog).getAllByRole('tab')[0]).toHaveAttribute('aria-selected', 'true')

    // His name opens his game log.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Jaden McDaniels' }))
    expect(within(dialog).getByRole('tab', { name: 'Game Log' })).toHaveAttribute('aria-selected', 'true')
    expect(await within(dialog).findByRole('tabpanel', { name: 'Game Log' })).toBeVisible()
    expect(within(dialog).queryByRole('tabpanel', { name: 'Why' })).toBeNull()
  })

  it('starts loading a card when a name is pressed, before the tap opens it', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(card), { status: 200 }))
    renderHost(<PlayerLink player={{ id: 7, name: 'Jaden McDaniels' }} />)
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Jaden McDaniels' }))
    expect(fetch).toHaveBeenCalledTimes(2) // core and extras
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('keeps names as plain text outside a league', () => {
    renderHost(
      <>
        <PlayerLink player={{ id: 7, name: 'Jaden McDaniels' }} />
        <PlayerChips players={[{ id: 7, name: 'Jaden McDaniels' }]} />
      </>,
      null,
    )
    expect(screen.getByText('Jaden McDaniels')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('shows the players of a deal under their roles, each opening his card', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(card), { status: 200 }))
    renderHost(
      <DealChips
        deal={{ give: [{ id: 5, name: 'Amen Thompson' }], get: [{ id: 7, name: 'Jaden McDaniels' }], my_drop: null }}
      />,
    )
    const deal = screen.getByRole('region', { name: 'Players in this deal' })
    expect(deal).toHaveTextContent(/Give.*Amen Thompson.*Get.*Jaden McDaniels/)
    expect(deal).not.toHaveTextContent('You drop')
    fireEvent.click(screen.getByRole('button', { name: 'Jaden McDaniels' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('lists the games he sat out, with the reason when ESPN has one, and leaves them out of form and minutes', async () => {
    const out = { ...game(0).stats, minutes: 0, reb: 0, ast: 0, stl: 0, tpm: 0, to: 0, fgm: 0, fga: 0, ftm: 0, fta: 0 }
    const sat = (id: number, opp: string, reason: string | null) =>
      game(id, { opponent: opp, played: false, missed_reason: reason, stats: out })
    const games = [sat(101, 'PHX', 'Ankle'), sat(102, 'MIA', 'Ankle'), ...card.games, sat(103, 'NYK', null)]
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      String(url).endsWith('/extras')
        ? new Response(JSON.stringify({ news: [], names: {} }), { status: 200 })
        : new Response(JSON.stringify({ ...card, games, news: [] }), { status: 200 }),
    )
    renderHost(<PlayerLink player={{ id: 7, name: 'Jaden McDaniels' }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Jaden McDaniels' }))
    const dialog = await screen.findByRole('dialog', { name: 'Jaden McDaniels' })
    await within(dialog).findByText('Form · last 3 games')

    const missed = [...dialog.querySelectorAll('.pc-table tr.pc-missed')]
    expect(missed.map((r) => r.querySelector('td')?.textContent)).toEqual(['OutAnkle', 'OutAnkle', 'Did not play'])
    expect(missed[0].querySelector('td')).toHaveAttribute('colspan', '10')
    expect(missed[0].querySelector('th')?.textContent).toContain('@PHX')
    expect(dialog.querySelectorAll('.pc-table tbody tr').length).toBe(1 + games.length) // season avg + every game
    const minutes = within(dialog).getByRole('img', { name: /Minutes by game/ })
    expect(minutes.getAttribute('aria-label')).not.toMatch(/PHX|MIA|NYK/)
  })

  it('opens from a chip and shows an error with a retry', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ detail: { code: 'no_player', message: 'No such NBA player.' } }), { status: 404 }),
    )
    renderHost(<PlayerChips players={[{ id: 9, name: 'Nobody' }]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Nobody' }))
    expect(await screen.findByText('No such NBA player.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

/** A game with the final score and his garbage-time line the server sends (not typed yet). */
function decided(pts: number, minutes: number, gt: Partial<PlayerGame['stats']>, extra: Partial<PlayerGame> = {}) {
  const g = game(pts, { won: true, ...extra })
  const zero = { minutes: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, tpm: 0, to: 0, fgm: 0, fga: 0, ftm: 0, fta: 0 }
  return {
    ...g,
    stats: { ...g.stats, minutes },
    score: { team: 137, opp: 97 },
    garbage: { ...zero, ...gt },
  } as PlayerGame
}

describe('garbage time', () => {
  it('marks a night only when garbage time had a stat, a shot or two-plus minutes', () => {
    expect(garbageTime(game(10))).toBeNull() // no line from the server
    expect(garbageTime(decided(3, 10, { minutes: 1 }))).toBeNull() // a minute of mop-up, nothing in it
    expect(garbageTime(decided(4, 16, { minutes: 1.4 }))).toBeNull()
    expect(garbageTime(decided(0, 3, { minutes: 3.3, ast: 2 }))).toEqual(
      expect.objectContaining({ minutes: 3, share: 1 }), // never more than his line
    )
    expect(garbageTime(decided(0, 5, { minutes: 3 }))?.share).toBeCloseTo(0.6)
    expect(garbageTime(decided(9, 16, { minutes: 0.5, fga: 1 }))).not.toBeNull()
  })

  it('says the share, the minutes, the score and why in plain words', () => {
    expect(shareLabel(0.967)).toBe('all')
    expect(shareLabel(0.93)).toBe('93%')
    expect(shareLabel(0.2)).toBe('20%')
    expect(minutesText(7.8)).toBe('7.8')
    expect(minutesText(3)).toBe('3')
    const g = decided(12, 9, { minutes: 8.7, pts: 12 })
    expect(scoreWords(g)).toBe('Won 137 to 97')
    expect(decidedWhy(g)).toBe('Won by 40, so the starters sat.')
    expect(scoreWords({ ...g, won: false, score: { team: 114, opp: 137 } } as PlayerGame)).toBe('Lost 114 to 137')
    expect(decidedWhy({ ...g, score: { team: 114, opp: 137 } } as PlayerGame)).toBe('Lost by 23, so the starters sat.')
    expect(scoreWords(game(3))).toBeNull()
  })

  it('tallies the points that came after the game was decided', () => {
    const games = [
      decided(12, 9, { minutes: 8.7, pts: 12 }),
      decided(9, 16, { minutes: 3.2, pts: 2 }),
      decided(3, 10, { minutes: 1, pts: 0 }), // not marked, not counted
      game(24),
    ]
    const t = garbageTally(games)
    expect(t).toEqual({ games: 2, played: 4, pts: 14, allPts: 48 })
    expect(tallyText(t)).toBe('14 of his 48 pts in these 4 games came after the game was decided')
  })

  it('puts a band under a decided game, with the rule one tap away', async () => {
    const games = [
      decided(12, 9, { minutes: 8.7, pts: 12, ast: 3, fgm: 4, fga: 4 }, { game_id: 11, date: '2025-11-08T00:30:00Z' }),
      decided(3, 10, { minutes: 1 }, { game_id: 12 }),
      game(19, { game_id: 13 }),
    ]
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      String(url).endsWith('/extras')
        ? new Response(JSON.stringify({ news: [], names: {} }), { status: 200 })
        : new Response(JSON.stringify({ ...card, games, news: [] }), { status: 200 }),
    )
    renderHost(<PlayerLink player={{ id: 7, name: 'Jaden McDaniels' }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Jaden McDaniels' }))
    const dialog = await screen.findByRole('dialog', { name: 'Jaden McDaniels' })
    await within(dialog).findByText('Form · last 3 games')

    // The score reads as words; only the night with something in garbage time gets a band.
    expect(within(dialog).getAllByText(', Won 137 to 97').length).toBe(2)
    const bands = [...dialog.querySelectorAll('.pc-table tr.pc-gt')]
    expect(bands.length).toBe(1)
    const label = within(bands[0] as HTMLElement).getByRole('button', {
      name: 'Nov 7, garbage time: 8.7 of 9 minutes',
    })
    expect(label).toHaveAttribute('title', 'Won by 40, so the starters sat. Tap for the rule.')
    const cells = [...bands[0].querySelectorAll('td')].map((td) => td.textContent)
    expect(cells).toEqual(['8.7', '4/4', 'none', 'none', 'none', '3', 'none', 'none', 'none', '12'])

    // The band's label opens the rule right under it; the key by the heading opens it at the top.
    fireEvent.click(label)
    expect(label).toHaveAttribute('aria-expanded', 'true')
    expect(within(dialog).getByRole('note')).toHaveTextContent('already decided')
    const key = within(dialog).getByRole('button', { name: 'Garbage time: what it means' })
    fireEvent.click(key)
    expect(label).toHaveAttribute('aria-expanded', 'false')
    expect(within(dialog).getByRole('note')).toHaveTextContent(
      '12 of his 34 pts in these 3 games came after the game was decided, in 1 of them.',
    )
    expect(within(dialog).getByRole('button', { name: /What's this\?/ })).toBeInTheDocument()
  })
})
