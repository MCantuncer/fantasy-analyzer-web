// "Schedule this week" on the player card (Hard Light, "Lights on the floor"): seven US days on one floor.
// A game he played is solid light with his minutes under it, a game to come is a hollow frame round the
// opponent's logo with its tip-off in the viewer's clock, and Now is one gold line between them. Above the
// floor, his game count beside how many NBA teams play 1, 2, 3 or 4 games; the pen rings his count when it
// beats most teams. A tap on a game opens it in place: the US date and ET tip against the viewer's own,
// and his line once played. Pure layout from lib/cardWeek.
import { useId, useState } from 'react'
import type { CSSProperties } from 'react'
import type { GameStats } from '../api/client'
import { STAT_COLUMNS } from '../lib/statOrder'
import { teamName } from '../lib/nbaTeams'
import { zoneCity, type WeekGame, type WeekView } from '../lib/cardWeek'
import { TeamLogo } from './PlayerHead'
import { PenRing } from './Pen'
import './NextGameSwap.css'
import './CardWeek.css'

const WORDS: Record<string, string> = {
  MIN: 'minutes',
  FG: 'field goals',
  FT: 'free throws',
  '3PM': 'threes made',
  REB: 'rebounds',
  AST: 'assists',
  STL: 'steals',
  BLK: 'blocks',
  TO: 'turnovers',
  PTS: 'points',
}

function figure(s: GameStats, k: (typeof STAT_COLUMNS)[number]): string {
  switch (k) {
    case 'MIN':
      return String(Math.round(s.minutes))
    case 'FG':
      return `${s.fgm}/${s.fga}`
    case 'FT':
      return `${s.ftm}/${s.fta}`
    case '3PM':
      return String(s.tpm)
    default:
      return String(s[k.toLowerCase() as 'reb' | 'ast' | 'stl' | 'blk' | 'to' | 'pts'])
  }
}

/** His line in one game, the same well as Next game. */
function GameLine({ stats }: { stats: GameStats }) {
  return (
    <div className="ng-well ng-single wk-line">
      <table className="ng-table">
        <thead>
          <tr>
            {STAT_COLUMNS.map((k) => (
              <th key={k} scope="col">
                <span aria-hidden="true">{k}</span>
                <span className="sr-only">{WORDS[k]}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="ng-nums">
            {STAT_COLUMNS.map((k) => (
              <td key={k} className="num">
                {figure(stats, k)}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  )
}

function Mark({ g }: { g: WeekGame }) {
  if (g.miss || g.satOut)
    return (
      <svg viewBox="0 0 10 10" className="wk-mk wk-mk-x" aria-hidden="true">
        <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" />
      </svg>
    )
  const kind = g.played ? 'dot' : g.status === 'live' ? 'live' : 'ring'
  return (
    <svg viewBox="0 0 10 10" className={`wk-mk wk-mk-${kind}`} aria-hidden="true">
      <circle cx="5" cy="5" r={kind === 'ring' ? 4.1 : 5} />
    </svg>
  )
}

function label(g: WeekGame, city: string): string {
  const where = `${g.home ? 'vs' : 'at'} ${teamName(g.opponent) || g.opponent}`
  const what = g.played
    ? g.line
      ? `final, he played ${Math.round(g.line.minutes)} minutes, ${g.line.pts} points`
      : 'final'
    : g.satOut
      ? 'final, he sat it out'
      : g.status === 'live'
        ? 'live now'
        : `tips ${g.localWhen} ${city} time${g.miss ? ', he is listed out' : ''}`
  return [g.usWhen.split(' · ')[0], where, what, g.backToBack ? 'back-to-back' : ''].filter(Boolean).join(', ')
}

/** Under a frame: minutes once played, Live, Out, or the tip in the viewer's clock (and their day when it differs). */
function Foot({ g }: { g: WeekGame }) {
  if (g.played)
    return g.line ? (
      <span className="wk-min num">
        {Math.round(g.line.minutes)}
        <em>min</em>
      </span>
    ) : (
      <span className="wk-min">Final</span>
    )
  if (g.satOut) return <span className="wk-out">Out</span>
  if (g.status === 'live')
    return (
      <span className="wk-live">
        <i aria-hidden="true" />
        Live
      </span>
    )
  return (
    <>
      <span className="wk-t num">{g.time}</span>
      {g.localDay && <span className="wk-lw">{g.localDay}</span>}
    </>
  )
}

/** Where Now stands inside today's column: before a game still to tip, after a live one, else by the hour. */
function nowLeft(view: WeekView, i: number): string | null {
  if (!view.now || view.now.index !== i) return null
  const g = view.days[i].game
  if (g?.status === 'scheduled') return 'calc(50% - var(--wk-fw) / 2 - 4px)'
  if (g?.status === 'live') return 'calc(50% + var(--wk-fw) / 2 + 4px)'
  return `${(view.now.at * 100).toFixed(1)}%`
}

export function CardWeek({ view, zone }: { view: WeekView; zone: string }) {
  const [open, setOpen] = useState<number | null>(null)
  const id = useId()
  const city = zoneCity(zone)
  const picked = view.games.find((g) => g.gameId === open) ?? null
  const b2b = view.days.some((d, i) => i > 0 && d.game?.backToBack)
  const nowIndex = view.now?.index ?? -1
  const tallest = Math.max(...view.buckets.map((b) => b.teams), 1)

  return (
    <div className="wk" data-b2b={b2b || undefined} style={{ '--wk-n': view.days.length } as CSSProperties}>
      <p className="sr-only">{view.summary}</p>
      <div className="wk-top" aria-hidden="true">
        <div className="wk-count">
          <span className="wk-count-1">
            <b className="wk-big num">{view.total}</b>
            <span className="wk-word">{view.total === 1 ? 'game' : 'games'}</span>
          </span>
          <span className="wk-marks">
            {view.games.map((g, i) => (
              <span key={g.gameId} className="wk-mk-w" style={{ '--i': i } as CSSProperties}>
                <Mark g={g} />
              </span>
            ))}
            <span className="wk-ahead">
              <span className="num">{view.ahead}</span> to come
            </span>
          </span>
        </div>
        <div className="wk-nba" style={{ '--wk-k': view.buckets.length } as CSSProperties}>
          <span className="wk-nba-lbl">
            NBA
            <br />
            teams
          </span>
          {view.buckets.map((b, i) => {
            const h = b.teams ? Math.max(3, Math.round((30 * b.teams) / tallest)) : 0
            const bucket = (
              <span className={`wk-bk${b.his ? ' wk-his' : ''}`} style={{ '--h': `${h}px`, '--i': i } as CSSProperties}>
                <b className="num">{b.teams || '–'}</b>
                <i />
                <span className="wk-x num">{b.games}</span>
              </span>
            )
            return b.his && view.ring ? (
              <PenRing key={b.games} className="wk-ring" seed={view.total} delay={1120}>
                {bucket}
              </PenRing>
            ) : (
              <span key={b.games} className="wk-slot">
                {bucket}
              </span>
            )
          })}
        </div>
      </div>

      <div className="wk-floor">
        {view.days.map((d, i) => {
          const g = d.game
          const left = nowLeft(view, i)
          const cls = [
            'wk-col',
            g ? 'wk-game' : '',
            g?.played ? 'wk-played' : '',
            g?.status === 'live' ? 'wk-live-col' : '',
            g?.miss || g?.satOut ? 'wk-miss' : '',
            g?.next ? 'wk-next' : '',
            d.today ? 'wk-today' : '',
            i < nowIndex ? 'wk-behind' : i > nowIndex ? 'wk-ahead-day' : '',
            g?.backToBack && i > 0 ? 'wk-b2b' : '',
          ]
            .filter(Boolean)
            .join(' ')
          const head = (
            <span className="wk-dh">
              {d.weekday} <span className="num">{d.dayNum}</span>
            </span>
          )
          const rail = (
            <span className="wk-rail" aria-hidden="true" style={left ? ({ '--wk-nx': left } as CSSProperties) : undefined} />
          )
          const now = left && <span className="wk-now" aria-hidden="true" style={{ left }} />
          if (!g)
            return (
              <div key={d.date} className={cls} style={{ '--i': i } as CSSProperties} aria-hidden="true">
                {head}
                <span className="wk-over" />
                <span className="wk-tile" />
                {rail}
                <span className="wk-tm" />
                {now}
              </div>
            )
          return (
            <button
              key={d.date}
              type="button"
              className={cls}
              style={{ '--i': i } as CSSProperties}
              aria-expanded={open === g.gameId}
              aria-controls={id}
              aria-label={label(g, city)}
              onClick={() => setOpen((o) => (o === g.gameId ? null : g.gameId))}
            >
              {head}
              <span className="wk-over">
                {g.backToBack && i > 0 && (
                  <span className="wk-span" aria-hidden="true">
                    <span>back-to-back</span>
                  </span>
                )}
              </span>
              <span className="wk-tile">
                {g.played || g.status === 'live' ? <i className="wk-lit" /> : null}
                <i className="wk-fr" />
                <span className="wk-ha">{g.home ? 'vs' : '@'}</span>
                <span className="wk-logo">
                  <TeamLogo abbrev={g.opponent} size={30} fallback />
                </span>
                {g.miss && (
                  <svg className="wk-strike" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M-8 22 C 20 36, 60 62, 108 88" pathLength={1} />
                  </svg>
                )}
              </span>
              {rail}
              <span className="wk-tm">
                <Foot g={g} />
              </span>
              {now}
            </button>
          )
        })}
      </div>

      <div className={`wk-open${picked ? ' is-open' : ''}`} id={id}>
        <div>
          {picked && (
            <div className="wk-open-in">
              <span className="wk-open-logo">
                <TeamLogo abbrev={picked.opponent} size={40} fallback />
              </span>
              <span className="wk-opp">
                <em>{picked.home ? 'vs' : '@'}</em>
                {teamName(picked.opponent) || picked.opponent}
              </span>
              <span className="wk-us num">{picked.usWhen}</span>
              {picked.played ? (
                <span className="wk-loc wk-loc-st">Final</span>
              ) : picked.satOut ? (
                <span className="wk-loc wk-loc-out">Sat out</span>
              ) : picked.status === 'live' ? (
                <span className="wk-loc wk-loc-live">
                  <i aria-hidden="true" />
                  Live
                </span>
              ) : (
                <>
                  <span className={`wk-loc${picked.miss ? ' wk-loc-out' : ''}`}>
                    {picked.miss ? (
                      'Out'
                    ) : (
                      <>
                        {picked.localWhen.split(' ')[0]}
                        <span className="num">{picked.time}</span>
                      </>
                    )}
                  </span>
                  <span className="wk-loc2">
                    {picked.miss && <span className="num">{picked.localWhen} </span>}
                    {city}
                  </span>
                </>
              )}
              {picked.line && <GameLine stats={picked.line} />}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
