import { useId, useMemo, useState, type CSSProperties } from 'react'
import { CalendarDots, CaretDown } from '@phosphor-icons/react'
import type { FixtureDay } from '../api/client'
import { dayLabel, isOut, usToday } from '../lib/scores'
import { PlayerLink } from './PlayerCard'
import { PlayerHead, TeamLogo } from './PlayerHead'
import { NbaTeamLink } from './NbaTeamLink'
import './HowItWorks.css'
import './ScoresWeek.css'

type Side = FixtureDay['games'][number]['home']

interface Cell {
  kind: 'play' | 'sit' | 'out' | 'none'
  opp?: Side
  /** He plays at home ("vs IND"); otherwise away ("@GS"). */
  home?: boolean
}

interface Row {
  id: number
  name: string
  /** His own NBA team, for the face's team light. */
  team: string | null
  cells: Cell[]
  starts: number
}

/** Your week as a grid: a row per player, a column per day left, the opponent in each cell. */
function buildRows(week: FixtureDay[]): Row[] {
  const rows = new Map<number, Row>()
  week.forEach((d, i) => {
    const sits = new Set(d.sits ?? [])
    for (const g of d.games) {
      for (const p of g.my_players) {
        let row = rows.get(p.player_id)
        const own = p.pro_team_id === g.home.pro_team_id ? g.home : p.pro_team_id === g.away.pro_team_id ? g.away : null
        if (!row) {
          row = {
            id: p.player_id,
            name: p.name,
            team: own?.abbrev ?? null,
            cells: week.map(() => ({ kind: 'none' })),
            starts: 0,
          }
          rows.set(p.player_id, row)
        }
        const opp = p.pro_team_id === g.home.pro_team_id ? g.away : g.home
        const kind = isOut(p.injury_status) ? 'out' : sits.has(p.player_id) ? 'sit' : 'play'
        row.cells[i] = { kind, opp, home: p.pro_team_id === g.home.pro_team_id }
        if (kind === 'play') row.starts += 1
      }
    }
  })
  return [...rows.values()].sort((a, b) => b.starts - a.starts || a.name.localeCompare(b.name))
}

/**
 * Your players' games left this week. With one day left it is a list: the player, and his game that day.
 * With more, a grid: a column per day, picked from its head, and the starts each player has left.
 */
export function ScoresWeek({ week, onPick }: { week: FixtureDay[]; onPick: (day: number) => void }) {
  const rows = useMemo(() => buildRows(week), [week])
  const single = week.length === 1
  const starts = rows.reduce((n, r) => n + r.starts, 0)
  // Counted from the cells: a sitter whose game already tipped off today isn't in the fixtures.
  const sitsByDay = week.map((_, i) => rows.filter((r) => r.cells[i].kind === 'sit').length)
  const sitTotal = sitsByDay.reduce((n, x) => n + x, 0)
  const today = usToday()
  // Sized to its content: the name, one 76px column per day left and the starts (ScoresWeek.css).
  const cols = { '--sw-days': week.length } as CSSProperties
  // Phones squeeze the day columns: fewer days keep the logo, more days keep only the letters.
  const fit = week.length <= 3 ? 'roomy' : week.length <= 5 ? 'snug' : 'tight'
  return (
    <section className="sw" aria-labelledby="week-title" data-fit={fit} data-days={single ? 'one' : 'many'}>
      <div className="sw-head">
        <h2 id="week-title">
          Still to play <span className="sr-only">this week</span>
        </h2>
        <p className="sw-sum">
          <b className="num">{starts}</b> {starts === 1 ? 'start' : 'starts'} left
          {sitTotal > 0 && (
            <>
              {' · '}
              <b className="num sw-warn">{sitTotal}</b> {sitTotal === 1 ? 'player sits' : 'players sit'} on full days
            </>
          )}
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="sw-empty">None of your players has a game left this week.</p>
      ) : (
        <div className="sw-grid" role="table" aria-label="Your players' games left this week" style={cols}>
          {!single && (
            <div className="sw-row" role="row">
              <span role="columnheader" className="sw-h">
                <span className="sr-only">Player</span>
              </span>
              {week.map((d, i) => {
                const n = sitsByDay[i]
                const isToday = d.date === today
                return (
                  <span key={d.day} role="columnheader" className="sw-h sw-h-day">
                    <button
                      type="button"
                      className="sw-day"
                      onClick={() => onPick(d.day)}
                      title={`Games on ${dayLabel(d.date)}${n > 0 ? ` · ${n} ${n === 1 ? 'player sits' : 'players sit'}: more games than lineup spots` : ''}`}
                      aria-label={`${dayLabel(d.date)}${isToday ? ', today' : ''}${n > 0 ? `, ${n} sit` : ''}`}
                    >
                      {isToday && <i className="sw-today" aria-hidden="true" />}
                      <span className="sw-day-name">
                        {dayLabel(d.date)
                          .split(' ')
                          .map((part) => (
                            <span key={part}>{part}</span>
                          ))}
                      </span>
                      {n > 0 && (
                        <span className="sw-day-sit" aria-hidden="true">
                          <BenchBadge />
                          {n}
                        </span>
                      )}
                    </button>
                  </span>
                )
              })}
              <span role="columnheader" className="sw-h sw-h-starts">
                Starts
              </span>
            </div>
          )}
          {rows.map((r) => (
            <div key={r.id} className="sw-row" role="row">
              <span role="rowheader" className="sw-name">
                <PlayerLink player={{ id: r.id, name: r.name }} decorative>
                  <PlayerHead player={{ id: r.id, name: r.name }} size={single ? 32 : 22} team={r.team} />
                </PlayerLink>
                <span className="sw-name-text">
                  <PlayerLink player={{ id: r.id, name: r.name }}>
                    <ShortName name={r.name} />
                  </PlayerLink>
                </span>
              </span>
              {r.cells.map((c, i) => (
                <span key={i} role="cell" className={`sw-cell sw-${c.kind}`} title={cellTitle(c)}>
                  {c.kind === 'out' ? (
                    <span className="sw-op" aria-hidden="true">
                      OUT
                    </span>
                  ) : c.opp ? (
                    <span className="sw-op" aria-hidden="true">
                      <span className="sw-logo">
                        <TeamLogo abbrev={c.opp.abbrev} size={16} />
                      </span>
                      {single && <span className="sw-on">{weekday(week[i].date)}</span>}
                      <span className="sw-at">{c.home ? 'vs\u00a0' : '@'}</span>
                      {c.opp.abbrev}
                      {c.kind === 'sit' && <BenchBadge />}
                    </span>
                  ) : null}
                  <span className="sr-only">{cellTitle(c)}</span>
                </span>
              ))}
              {!single && (
                <span role="cell" className="num sw-starts">
                  {r.starts}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

/** "Sun" from "Sun 29". */
function weekday(date: string | null | undefined): string {
  return dayLabel(date).split(' ')[0]
}

/** Every NBA game left this week, a row at the foot of the page: for a matchup your players are not in. */
export function AllNbaGames({ week, onPick }: { week: FixtureDay[]; onPick: (day: number) => void }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const games = week.reduce((n, d) => n + d.games.length, 0)
  const first = dayLabel(week[0]?.date)
  const last = dayLabel(week[week.length - 1]?.date)
  return (
    <section className="hiw-sec sw-nba" aria-label="NBA games left this week">
      <button type="button" className="hiw-row" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <CalendarDots className="hiw-ic" aria-hidden="true" />
        <b>
          All {games} NBA {games === 1 ? 'game' : 'games'}{' '}
          <span className="sw-nba-days">{first === last ? first : `${first} to ${last}`}</span>
        </b>
        <CaretDown className="hiw-caret" aria-hidden="true" />
      </button>
      <div id={id} className="sw-nba-body" hidden={!open}>
        {open && <AllGames week={week} onPick={onPick} />}
      </div>
    </section>
  )
}

function cellTitle(c: Cell): string {
  if (c.kind === 'none' || !c.opp) return c.kind === 'out' ? 'Out' : 'No game'
  if (c.kind === 'out') return `Out, vs ${c.opp.abbrev}`
  return c.kind === 'sit' ? `Sits (no lineup spot), vs ${c.opp.abbrev}` : `Plays ${c.opp.abbrev}`
}

function BenchBadge() {
  return (
    <span className="sw-bench" aria-hidden="true">
      <svg
        width="7"
        height="7"
        viewBox="0 0 8 8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      >
        <path d="M4 1v5M1.8 4.2 4 6.4l2.2-2.2" />
      </svg>
    </span>
  )
}

function AllGames({ week, onPick }: { week: FixtureDay[]; onPick: (day: number) => void }) {
  return (
    <ol className="sw-all">
      {week.map((d) => (
        <li key={d.day}>
          <button type="button" className="link sw-all-day" onClick={() => onPick(d.day)}>
            {dayLabel(d.date)} · {d.games.length} {d.games.length === 1 ? 'game' : 'games'}
          </button>
          <ul className="sw-all-games">
            {d.games.map((g) => (
              <li key={g.id}>
                <NbaTeamLink abbrev={g.away.abbrev} logo={18} className="num">
                  {g.away.abbrev}
                </NbaTeamLink>
                <span className="muted">@</span>
                <NbaTeamLink abbrev={g.home.abbrev} logo={18} className="num">
                  {g.home.abbrev}
                </NbaTeamLink>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}

/** "C. Spencer"; a crowded phone week drops the initial ("Spencer"). */
function ShortName({ name }: { name: string }) {
  const parts = name.split(' ')
  if (parts.length < 2) return <>{name}</>
  return (
    <>
      <span className="sw-initial">{parts[0][0]}.</span> {parts.slice(1).join(' ')}
    </>
  )
}
