import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DayLineup, LineupSpot, ScoreDay } from '../api/client'
import { setPlayerCardHost } from '../lib/playerCard'
import { game, line } from '../test/fixtures'
import { MyPlayers } from './MyPlayers'

const LIVE: ScoreDay = {
  league_id: 1,
  season: 2027,
  day: 22,
  date: '2026-11-10',
  live: true,
  updated_at: '2026-11-11T03:00:00Z',
  complete: true,
  days: [
    { day: 21, date: '2026-11-09', games: 8 },
    { day: 22, date: '2026-11-10', games: 6 },
    { day: 23, date: '2026-11-11', games: 10 },
  ],
  week: [],
  games: [
    game({
      id: 1,
      status: 'live',
      clock: 'Q4 4:12',
      away: { pro_team_id: 2, abbrev: 'BOS', name: 'Boston Celtics', score: 98 },
      home: { pro_team_id: 20, abbrev: 'PHI', name: 'Philadelphia 76ers', score: 94 },
      lines: [line({ player_id: 10, name: 'Jayson Tatum', pro_team_id: 2, owner_team_id: 3, pts: 27, fgm: 9, fga: 19 })],
    }),
    game({
      id: 2,
      status: 'scheduled',
      start: '2026-11-11T04:00:00Z',
      away: { pro_team_id: 25, abbrev: 'OKC', name: 'Oklahoma City Thunder', score: null },
      home: { pro_team_id: 22, abbrev: 'POR', name: 'Portland Trail Blazers', score: null },
      lines: [],
    }),
  ],
}

const spot = (player_id: number, name: string, slot: string, game_id: number | null, eligible = ['UTIL']): LineupSpot => ({
  player_id,
  name,
  pro_team_id: 2,
  slot,
  slot_id: 0,
  starting: slot !== 'BE' && slot !== 'IR',
  injury_status: 'ACTIVE',
  game_id,
  eligible,
})

const LINEUP: DayLineup = {
  league_id: 1,
  season: 2027,
  team_id: 3,
  day: 22,
  date: '2026-11-10',
  spots: [
    spot(10, 'Jayson Tatum', 'SF', 1),
    spot(11, 'Aday Mara', 'C', 2),
    spot(12, 'Saddiq Bey', 'UTIL', null),
    spot(13, 'Christian Braun', 'BE', 2, ['SG', 'UTIL']),
  ],
  open_slots: [],
  fetched_at: new Date().toISOString(),
}

function mockApi(lineup: DayLineup = LINEUP) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const path = new URL(String(input), 'http://x').pathname
    return new Response(JSON.stringify(path === '/api/scores/lineup' ? lineup : LIVE))
  })
}

function renderIt() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MyPlayers leagueId={1} season={2027} teamId={3} creds={null} />
    </QueryClientProvider>,
  )
}

/** His row, found by the last name his initial name ends with ("J. Tatum"). */
const rowOf = async (name: string) =>
  (await screen.findAllByText(new RegExp(`^[A-Z]\\. ${name}$`))).map((e) => e.closest('.tm-row')).find(Boolean) as HTMLElement

describe('MyPlayers', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it("follows ESPN's lineup order on Quiet Field rows and accounts for every starting slot", async () => {
    mockApi()
    renderIt()
    const tatum = await rowOf('Tatum')
    const starters = [...document.querySelectorAll('[role="rowgroup"][aria-label="Starters"] .tm-row')]
    expect(starters.map((r) => r.querySelector('.tm-slot')?.textContent)).toEqual(['SF', 'C', 'UTIL'])
    expect(starters.map((r) => r.querySelector('.tm-nm')?.textContent)).toEqual(['J. Tatum', 'A. Mara', 'S. Bey'])
    expect(tatum).toHaveClass('tm-livex', 'tm-card')
    expect(within(tatum).getByText('Q4 4:12')).toBeInTheDocument()
    expect(within(tatum).getByText('27')).toBeInTheDocument()
    expect(await rowOf('Bey')).toHaveTextContent(/No game/)
    // Mara tips later: the tip-off and where, then what he usually brings.
    const mara = await rowOf('Mara')
    expect(mara).toHaveTextContent(/@ POR/)
    // The bench is a sheet of its own, with no slot.
    const braun = await rowOf('Braun')
    expect(braun.closest('[aria-label="Starters"]')).toBeNull()
    expect(braun.closest('[role="table"]')).toHaveAttribute('aria-label', expect.stringMatching(/^Bench/))
    expect(braun.querySelector('.tm-slot')).toBeNull()
    const status = document.querySelector('.mp-status-line')!
    expect(status).toHaveTextContent(/^1 live · 1 to come · 1 idle · next tip .+, /)
    expect(screen.getByText('Starters so far')).toBeInTheDocument()
  })

  it('lights a live player only while he is on the floor; the clock stays', async () => {
    const sitting: ScoreDay = {
      ...LIVE,
      games: LIVE.games.map((g) => (g.id === 1 ? { ...g, lines: g.lines.map((l) => ({ ...l, on_court: false })) } : g)),
    }
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const path = new URL(String(input), 'http://x').pathname
      return new Response(JSON.stringify(path === '/api/scores/lineup' ? LINEUP : sitting))
    })
    renderIt()
    const tatum = await rowOf('Tatum')
    expect(tatum.querySelector('.tm-mk.sitting')).toHaveTextContent('On the bench now')
    expect(within(tatum).getByText('Q4 4:12')).toBeInTheDocument()
  })

  it('keeps a player on the floor lit', async () => {
    const onFloor: ScoreDay = {
      ...LIVE,
      games: LIVE.games.map((g) => (g.id === 1 ? { ...g, lines: g.lines.map((l) => ({ ...l, on_court: true })) } : g)),
    }
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const path = new URL(String(input), 'http://x').pathname
      return new Response(JSON.stringify(path === '/api/scores/lineup' ? LINEUP : onFloor))
    })
    renderIt()
    const tatum = await rowOf('Tatum')
    expect(tatum.querySelector('.tm-mk.oncourt')).not.toBeNull()
    expect(tatum.querySelector('.tm-mk.sitting')).toBeNull()
  })

  it('grades a finished line beside the name, marks what moved it, and shows minutes against his average', async () => {
    const final: ScoreDay = {
      ...LIVE,
      live: false,
      games: LIVE.games.map((g) =>
        g.id === 1
          ? {
              ...g,
              status: 'final',
              clock: null,
              // 37 on 15/20, but 6/11 FT: the real Nov 13 Giannis line
              lines: g.lines.map((l) => ({
                ...l,
                minutes: 41,
                pts: 37,
                reb: 9,
                ast: 2,
                stl: 0,
                blk: 1,
                tpm: 1,
                to: 4,
                fgm: 15,
                fga: 20,
                ftm: 6,
                fta: 11,
              })),
            }
          : g,
      ),
    }
    const lineup: DayLineup = {
      ...LINEUP,
      spots: LINEUP.spots.map((s) =>
        s.player_id === 10
          ? { ...s, season_avg: { gp: 10, min: 33.6, fgm: 9, fga: 19, ftm: 6, fta: 7, tpm: 3, reb: 8, ast: 5, stl: 1, blk: 0.6, to: 3, pts: 27 } }
          : s,
      ),
    }
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const path = new URL(String(input), 'http://x').pathname
      return new Response(JSON.stringify(path === '/api/scores/lineup' ? lineup : final))
    })
    renderIt()
    const tatum = await rowOf('Tatum')
    expect(tatum).toHaveClass('tm-final', 'tm-g-mid', 'tm-card')
    expect(tatum.querySelector('.tm-who > .tm-grade')).toHaveAttribute('aria-label', 'grade B−')
    // The carets carry their meaning for screen readers.
    const up = tatum.querySelector('.ss-drv-up')!
    expect(up).toHaveTextContent(/^15\/20\s*\.750, helped most$/)
    expect(tatum.querySelector('.ss-drv-down')).toHaveTextContent(/^6\/11\s*\.545, hurt most$/)
    // 41 minutes against a 33.6 average: +7 under MIN.
    expect(tatum.querySelector('.ss-md')).toHaveTextContent('+7 minutes against his average')
  })

  it('gives a live line no letter, no carets and no minutes delta', async () => {
    mockApi()
    renderIt()
    const tatum = await rowOf('Tatum')
    expect(tatum.querySelector('.tm-grade')).toBeNull()
    expect(tatum.querySelector('.ss-drv')).toBeNull()
    expect(tatum.querySelector('.ss-md')).toBeNull()
  })

  it("names each player's own side: Mara with OKC, Gafford with DAL", async () => {
    const day: ScoreDay = {
      ...LIVE,
      games: [
        game({
          id: 5,
          status: 'live',
          clock: 'Q3 2:00',
          away: { pro_team_id: 14, abbrev: 'MIA', name: 'Miami Heat', score: 76 },
          home: { pro_team_id: 25, abbrev: 'OKC', name: 'Oklahoma City Thunder', score: 55 },
          lines: [],
        }),
        game({
          id: 6,
          status: 'live',
          clock: 'Q1 5:00',
          away: { pro_team_id: 6, abbrev: 'DAL', name: 'Dallas Mavericks', score: 23 },
          home: { pro_team_id: 21, abbrev: 'PHX', name: 'Phoenix Suns', score: 24 },
          lines: [line({ player_id: 21, name: 'Daniel Gafford', pro_team_id: 6, owner_team_id: 3, minutes: 6 })],
        }),
      ],
    }
    const lineup: DayLineup = {
      ...LINEUP,
      spots: [
        { ...spot(20, 'Aday Mara', 'C', 5), pro_team_id: 25, injury_status: 'OUT' },
        { ...spot(21, 'Daniel Gafford', 'UTIL', 6), pro_team_id: 6 },
      ],
    }
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const path = new URL(String(input), 'http://x').pathname
      return new Response(JSON.stringify(path === '/api/scores/lineup' ? lineup : day))
    })
    renderIt()
    const mara = await rowOf('Mara')
    expect(mara.querySelector('.tm-l1 .tm-tag')).toHaveTextContent('OUT')
    expect(mara.querySelector('.tm-st')).toHaveTextContent('Not playing · OKC 55–76')
    expect(within(mara).queryAllByRole('cell').every((c) => c.classList.contains('ss-note'))).toBe(true)
    expect((await rowOf('Gafford')).querySelector('.tm-st')).toHaveTextContent('DAL 23–24')
    expect(document.querySelector('.mp-status-line')).toHaveTextContent(/^1 live · 1 out$/)
  })

  it('shows no zeros and no column head before the first tip', async () => {
    const before: ScoreDay = { ...LIVE, live: false, games: LIVE.games.map((g) => ({ ...g, status: 'scheduled', clock: null, lines: [] })) }
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const path = new URL(String(input), 'http://x').pathname
      return new Response(JSON.stringify(path === '/api/scores/lineup' ? LINEUP : before))
    })
    renderIt()
    await rowOf('Tatum')
    expect(document.querySelector('.ss-c')).toBeNull()
    expect(screen.queryByRole('columnheader')).toBeNull()
    expect(document.querySelector('.tm-tot-note')).toHaveTextContent(/^Nothing yet · first tip /)
    expect(document.querySelector('.mp-status-line')).toHaveTextContent(/^2 to come · 1 idle · first tip /)
  })

  it('keeps a probable player quiet: no tag, the number alone', async () => {
    const lineup: DayLineup = {
      ...LINEUP,
      spots: LINEUP.spots.map((s) =>
        s.player_id === 11
          ? {
              ...s,
              play: {
                chance: 0.94,
                tag: 'Probable',
                basis: '94% of probable players played.',
                news: null,
                news_at: null,
                return_date: null,
                upgraded: false,
                missed_in_a_row: null,
              },
            }
          : s,
      ),
    }
    mockApi(lineup)
    renderIt()
    const mara = await rowOf('Mara')
    expect(mara.querySelector('.tm-tag')).toBeNull()
    expect(mara.querySelector('.tm-note')).toHaveTextContent(/94% to play/)
    // A tap off the name opens the why under the row.
    const hit = within(mara).getByRole('button', { name: 'What 94% means for Mara' })
    expect(hit).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(hit)
    expect(document.getElementById('mp-why-11')).not.toHaveAttribute('hidden')
    expect(document.getElementById('mp-why-11')).toHaveTextContent('94% of probable players played.')
  })

  describe('a starter ruled out tonight', () => {
    const AVG = { gp: 14, min: 21.6, fgm: 4, fga: 6.4, ftm: 0.9, fta: 1.6, tpm: 0.1, reb: 6.5, ast: 1.43, stl: 0.1, blk: 1.7, to: 1.8, pts: 9.14 }
    const ruledOut = (news: string, braun: string[] = ['SG', 'UTIL']): DayLineup => ({
      ...LINEUP,
      spots: LINEUP.spots.map((s) =>
        s.player_id === 11
          ? {
              ...s,
              pro_team_id: 25,
              injury_status: 'OUT',
              season_avg: AVG,
              play: {
                chance: 0,
                tag: 'Out',
                basis: 'Ruled out for this game.',
                news,
                news_at: new Date(Date.now() - 5 * 3_600_000).toISOString(),
                return_date: null,
                upgraded: false,
                missed_in_a_row: null,
              },
            }
          : s.player_id === 13
            ? { ...s, eligible: braun }
            : s,
      ),
    })
    const NEWS = "Mara (leg) is out for Saturday's game versus the Bucks, per Clemente Almanza of USA Today."

    it('says "out" once, strikes what the slot loses, and leads with the decision', async () => {
      mockApi(ruledOut(NEWS))
      renderIt()
      const mara = await rowOf('Mara')
      expect(mara).toHaveClass('tm-dim')
      // One fact, said once: the tag. No sentence repeats it.
      expect(mara.querySelectorAll('.tm-tag')).toHaveLength(1)
      expect(mara.querySelector('.tm-l1 .tm-tag')).toHaveTextContent('OUT')
      expect(mara).not.toHaveTextContent(/not playing|ruled out/i)
      // His usual line, struck by one pen stroke: on line 1 (phones) and in the usual column (wide).
      const lost = mara.querySelectorAll('.mp-lost-n')
      expect(lost).toHaveLength(2)
      for (const l of lost) {
        expect(l).toHaveTextContent('lost tonight: 9 PTS · 7 REB · 1 AST')
        expect(l.querySelector('svg.mp-strike')).toHaveAttribute('aria-hidden', 'true')
      }
      // The decision, then his team's tip; under the name (wide) his team's game.
      expect(mara.querySelector('.tm-note .mp-out-act')).toHaveTextContent(/^No sub plays·OKC \d/)
      expect(mara.querySelector('.tm-st')).toHaveTextContent(/^OKC \d.+ @ POR$/)
      expect(within(mara).queryByRole('link')).toBeNull()
    })

    it("opens ESPN's word as a quote, verbatim, with the injury in ink and its credit", async () => {
      mockApi(ruledOut(NEWS))
      renderIt()
      const mara = await rowOf('Mara')
      fireEvent.click(within(mara).getByRole('button', { name: 'Why Mara is out' }))
      const why = document.getElementById('mp-why-11')!
      expect(why).not.toHaveAttribute('hidden')
      // The basis ("Ruled out for this game.") only repeats the tag: it goes.
      expect(why).not.toHaveTextContent('Ruled out for this game.')
      // ESPN's words, the reporter's credit on its own line (the comma that led into it left out).
      expect(why.querySelector('blockquote')).toHaveTextContent(
        "Mara (leg) is out for Saturday's game versus the Bucksper Clemente Almanza of USA Today.",
      )
      expect(why.querySelector('blockquote b')).toHaveTextContent(/^leg$/)
      expect(why.querySelector('.mp-quote-per b')).toHaveTextContent(/^Clemente Almanza$/)
      // The source by its mark, then the news's age.
      expect(within(why.querySelector('figcaption') as HTMLElement).getByRole('img', { name: 'ESPN' })).toBeInTheDocument()
      expect(why.querySelector('figcaption')).toHaveTextContent('5h ago')
    })

    it('bolds a bracket only when it follows his name', async () => {
      mockApi(ruledOut('The Thunder ruled Mara out (leg) for Saturday.'))
      renderIt()
      fireEvent.click(within(await rowOf('Mara')).getByRole('button', { name: 'Why Mara is out' }))
      const quote = document.querySelector('#mp-why-11 blockquote')!
      expect(quote).toHaveTextContent('The Thunder ruled Mara out (leg) for Saturday.')
      expect(quote.querySelector('b')).toBeNull()
    })

    it('makes Swap now a link to your team on ESPN when a bench player can take the slot', async () => {
      mockApi(ruledOut(NEWS, ['C', 'UTIL']))
      renderIt()
      const mara = await rowOf('Mara')
      const swap = within(mara).getByRole('link', { name: 'Swap now on ESPN (opens in a new tab)' })
      expect(swap).toHaveAttribute('href', 'https://fantasy.espn.com/basketball/team?leagueId=1&teamId=3&seasonId=2027')
      expect(swap).toHaveAttribute('target', '_blank')
      expect(mara).not.toHaveTextContent(/no sub plays|ruled out/i)
    })
  })

  it('drops the injury tag once he has played', async () => {
    const lineup: DayLineup = {
      ...LINEUP,
      spots: LINEUP.spots.map((s) => (s.player_id === 10 ? { ...s, injury_status: 'DAY_TO_DAY' } : s)),
    }
    mockApi(lineup)
    renderIt()
    expect((await rowOf('Tatum')).querySelector('.tm-tag')).toBeNull()
  })

  it('makes face and name one button that opens the card', async () => {
    const open = vi.fn()
    act(() => setPlayerCardHost({ open, prefetch: () => {} }))
    try {
      mockApi()
      renderIt()
      const tatum = await rowOf('Tatum')
      const pick = tatum.querySelector('.tm-pick') as HTMLElement
      expect(pick.querySelector('.head')).not.toBeNull()
      fireEvent.click(pick)
      expect(open).toHaveBeenLastCalledWith({ id: 10, name: 'Jayson Tatum' })
    } finally {
      act(() => setPlayerCardHost(null))
    }
  })

  it('asks for a swap when a bench player plays and fits an idle slot', async () => {
    mockApi()
    renderIt()
    const note = await screen.findByRole('note')
    expect(note).toHaveTextContent(/^Swap before .+\. Braun plays from your bench and Bey has no game in UTIL\./)
    expect(within(note).getByRole('link', { name: /Open team in ESPN/ })).toHaveAttribute(
      'href',
      'https://fantasy.espn.com/basketball/team?leagueId=1&teamId=3&seasonId=2027',
    )
  })

  it('opens the player card from the names in the swap note', async () => {
    const open = vi.fn()
    act(() => setPlayerCardHost({ open, prefetch: () => {} }))
    try {
      mockApi()
      renderIt()
      const note = await screen.findByRole('note')
      fireEvent.click(within(note).getByRole('button', { name: 'Braun' }))
      expect(open).toHaveBeenLastCalledWith({ id: 13, name: 'Christian Braun' })
      fireEvent.click(within(note).getByRole('button', { name: 'Bey' }))
      expect(open).toHaveBeenLastCalledWith({ id: 12, name: 'Saddiq Bey' })
    } finally {
      act(() => setPlayerCardHost(null))
    }
  })

  it('says nothing when there is nothing to swap', async () => {
    mockApi({ ...LINEUP, spots: LINEUP.spots.filter((s) => s.slot !== 'BE') })
    renderIt()
    await rowOf('Tatum')
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
  })

  describe('the game-time call', () => {
    const H = 3_600_000
    // Mara (C) is a toss-up tonight; Braun on the bench can take C. When Braun tips decides the call.
    function callNight(subTipIn: number) {
      const t = (h: number) => new Date(Date.now() + h * H).toISOString()
      const day: ScoreDay = {
        ...LIVE,
        games: [
          LIVE.games[0],
          game({
            id: 3,
            status: 'scheduled',
            start: t(3),
            away: { pro_team_id: 25, abbrev: 'OKC', name: 'Oklahoma City Thunder', score: null },
            home: { pro_team_id: 22, abbrev: 'POR', name: 'Portland Trail Blazers', score: null },
            lines: [],
          }),
          game({
            id: 4,
            status: 'scheduled',
            start: t(subTipIn),
            away: { pro_team_id: 7, abbrev: 'DEN', name: 'Denver Nuggets', score: null },
            home: { pro_team_id: 9, abbrev: 'GSW', name: 'Golden State Warriors', score: null },
            lines: [],
          }),
        ],
      }
      const lineup: DayLineup = {
        ...LINEUP,
        spots: [
          spot(10, 'Jayson Tatum', 'SF', 1),
          {
            ...spot(11, 'Aday Mara', 'C', 3),
            injury_status: 'QUESTIONABLE',
            play: {
              chance: 0.55,
              tag: 'Questionable',
              basis: '55% of questionable players like him played.',
              news: 'Mara (ankle) is questionable for Tuesday.',
              news_at: t(-3),
              return_date: null,
              upgraded: false,
              missed_in_a_row: null,
            },
          },
          { ...spot(13, 'Christian Braun', 'BE', 4, ['C', 'UTIL']), pro_team_id: 7 },
        ],
      }
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const path = new URL(String(input), 'http://x').pathname
        return new Response(JSON.stringify(path === '/api/scores/lineup' ? lineup : day))
      })
    }

    it('waits: a bare note, its strip collapsed until tapped', async () => {
      callNight(5)
      renderIt()
      const call = await screen.findByRole('group', { name: 'Game-time call: Mara' })
      expect(call.querySelector('.mpn-call-head')).toHaveTextContent(
        'Leave Mara in. Wait for the word. 55% of questionable players like him played.',
      )
      const strip = within(call).getByRole('button', { name: /Leave Mara in · free till/ })
      expect(strip).toHaveAttribute('aria-expanded', 'false')
      expect(strip).toHaveAttribute('aria-controls', 'mp-call')
      expect(call).not.toHaveClass('open')
      fireEvent.click(strip)
      expect(strip).toHaveAttribute('aria-expanded', 'true')
      expect(call).toHaveClass('open')
      // The ifs, the reason to wait, and ESPN's word; one ESPN action on the page's notes at most.
      expect(call).toHaveTextContent(/Ruled out\s*SitsBraun in at C/)
      expect(call).toHaveTextContent(/Braun tips 2 hours after Mara: waiting is free until/)
      expect(call).toHaveTextContent('“Mara (ankle) is questionable for Tuesday.” ESPN · 3h ago')
      expect(within(call).queryByRole('link', { name: /ESPN/ })).toBeNull()
    })

    it('decides now: the strip opens itself when Braun locks before the word', async () => {
      callNight(1)
      renderIt()
      const call = await screen.findByRole('group', { name: 'Game-time call: Mara' })
      const strip = within(call).getByRole('button', { name: /Decide on Mara · Braun locks/ })
      expect(strip).toHaveAttribute('aria-expanded', 'true')
      expect(call).toHaveClass('open')
      expect(call.querySelector('.mpn-call-head')).toHaveTextContent('Decide now. Braun locks first.')
    })
  })
})
