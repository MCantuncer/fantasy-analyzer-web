import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import {
  HISTORY_LABEL,
  WALL_MAX,
  catRows,
  coachRuns,
  firstOpen,
  lastName,
  rulerScale,
  shortCause,
  shortDate,
  signedMin,
  tally,
  tipTime,
  type CauseKind,
  type Riser,
  type RiserMate,
} from '../lib/aheadOfWire'
import { teamLogoUrl } from '../lib/league'
import { PenRing, PenUnderline } from './Pen'
import { PlayerHead } from './PlayerHead'
import { PlayerLink } from './PlayerCard'
import './AheadOfWire.css'

/**
 * Ahead of the wire (design "First Light", Can 2026-12-01): free agents whose minutes just jumped, in the
 * moment after the first big game and before the second. One riser is open, the rest are short rows.
 * The open card answers, in order: what changed (the minutes wall), why (teammates out, back or
 * day-to-day, coach's-decision games, the team's record), will it last (what rises like his played
 * next) and what he does for your team (his line at the rise's minutes against your drop's).
 */

const ARRIVED = 'aw-arrived'

/** The arrival plays once a session; after that, and with reduced motion, the card is at rest. */
function useArrival(): boolean {
  const [play] = useState(() => {
    try {
      if (sessionStorage.getItem(ARRIVED)) return false
      sessionStorage.setItem(ARRIVED, '1')
      return true
    } catch {
      return false
    }
  })
  return play
}

function Glyph({ kind, size = 16 }: { kind: CauseKind | 'try' | 'watch' | 'clock' | 'record' | 'chev' | 'door'; size?: number }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  const body: Record<string, ReactNode> = {
    out: <path d="M4 4l8 8M12 4l-8 8" {...p} />,
    back: <path d="M8 13V3M4 7l4-4 4 4" {...p} />,
    day_to_day: (
      <>
        <circle cx="8" cy="8" r="5.5" {...p} strokeWidth={1.6} />
        <path d="M8 2.5a5.5 5.5 0 0 1 0 11z" fill="currentColor" />
      </>
    ),
    coach: (
      <>
        <rect x="2.5" y="3" width="11" height="10" rx="1.5" {...p} strokeWidth={1.6} />
        <path d="M2.5 6.5h11M2.5 9.5h11" {...p} strokeWidth={1.4} />
      </>
    ),
    none: <circle cx="8" cy="8" r="6" {...p} strokeWidth={1.6} strokeDasharray="2.4 2.2" />,
    try: <path d="M3.5 8.5l3 3 6-7" {...p} strokeWidth={2.2} />,
    watch: (
      <>
        <path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" {...p} strokeWidth={1.6} />
        <circle cx="8" cy="8" r="2" fill="currentColor" />
      </>
    ),
    clock: (
      <>
        <circle cx="8" cy="8" r="6" {...p} strokeWidth={1.5} />
        <path d="M8 4.8V8l2.2 1.6" {...p} strokeWidth={1.5} />
      </>
    ),
    record: <path d="M2 4.5l4 3.5 3-2 5 5.5M10.5 11.5H14V8" {...p} />,
    chev: <path d="M4 6l4 4 4-4" {...p} strokeWidth={1.8} />,
    door: (
      <>
        <path d="M3.2 13.6V2.8h7.2v10.8M2 13.6h12" {...p} strokeWidth={1.4} />
        <path d="M10.4 2.8l2.8 1.3v9.5" {...p} strokeWidth={1.4} />
        <path d="M4.4 4h4.8v8.4H4.4z" fill="currentColor" opacity=".28" />
      </>
    ),
  }
  return (
    <svg className="aw-gl" width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      {body[kind]}
    </svg>
  )
}

const VERDICT = { try: 'Try', watch: 'Watch' } as const

function Verdict({ v, big = false }: { v: Riser['verdict']; big?: boolean }) {
  const word = (
    <span className={`aw-vd aw-vd-${v}`}>
      <Glyph kind={v} size={big ? 20 : 15} />
      {VERDICT[v]}
    </span>
  )
  if (!big) return word
  // The pen writes on the judgement only: a ring round a Try, a line under a Watch.
  return v === 'try' ? (
    <PenRing seed={3} delay={1300}>
      {word}
    </PenRing>
  ) : (
    <PenUnderline seed={5} delay={1300}>
      {word}
    </PenUnderline>
  )
}

/** The last games as a few small bars: the jump at a glance on a closed row. */
function MiniWall({ r }: { r: Riser }) {
  return (
    <span className="aw-mini" aria-hidden="true">
      {r.games.map((g, i) => (
        <i
          key={i}
          className={g.minutes == null ? 'aw-mini-dnp' : undefined}
          style={g.minutes == null ? undefined : ({ '--h': `${(Math.min(g.minutes, WALL_MAX) / WALL_MAX) * 100}%` } as CSSProperties)}
        />
      ))}
    </span>
  )
}

function availability(r: Riser): string {
  if (r.availability !== 'WAIVERS') return 'Free agent'
  return r.waiver_ms ? `Waivers · clears ${tipTime(r.waiver_ms)}` : 'Waivers'
}

/** Q1: what changed. One slot per team game; a game he didn't play is a shut slot. */
function MinutesWall({ r }: { r: Riser }) {
  const n = r.games.length
  const runs = coachRuns(r.games)
  const back = r.mates.filter((m) => m.status === 'out' && m.back_date).sort((a, b) => (a.back_date! < b.back_date! ? 1 : -1))[0]
  const h = (m: number) => `${(Math.min(m, WALL_MAX) / WALL_MAX) * 100}%`
  const lines = [{ v: r.usual_minutes, k: 'usual' }]
  if (Math.abs(r.season_minutes - r.usual_minutes) >= 0.5) lines.push({ v: r.season_minutes, k: 'season' })
  const said = r.games.map((g) => `${shortDate(g.date)} ${g.minutes == null ? (g.sat === 'coach' ? 'sat, coach' : 'no game played') : `${g.minutes} min`}`)
  return (
    <figure className="aw-wall" style={{ '--n': n } as CSSProperties}>
      <div
        className="aw-wall-g"
        role="img"
        aria-label={`Minutes, his team's last ${n} games: ${said.join('; ')}. Usual ${r.usual_minutes}.`}
      >
        {r.games.map((g, i) => {
          const rise = i >= n - 2
          return (
            <div key={g.date} className={`aw-slot${i ? ' aw-sep' : ''}${i === n - 1 ? ' aw-now' : ''}`} style={{ '--i': i } as CSSProperties}>
              {g.minutes == null ? (
                <span className="aw-shut" />
              ) : (
                <>
                  <span className={`aw-bar${rise ? ' aw-lit' : ''}`} style={{ '--h': h(g.minutes) } as CSSProperties} />
                  <span className={`aw-bnum${rise ? '' : ' aw-dim'}`} style={{ '--h': h(g.minutes) } as CSSProperties}>
                    {Math.round(g.minutes)}
                  </span>
                </>
              )}
              {i === n - 1 && <span className="aw-now-tag">now</span>}
            </div>
          )
        })}
        <div className="aw-guides" aria-hidden="true">
          {lines.map((l) => (
            <span key={l.k} className={`aw-guide-${l.k}`} style={{ '--h': h(l.v) } as CSSProperties} />
          ))}
        </div>
      </div>
      <div className="aw-foot" aria-hidden="true">
        {r.games.map((g, i) => (
          <span key={g.date} className="aw-dt" style={{ gridColumn: i + 1 }}>
            {i === n - 2 ? shortDate(g.date) : i === n - 1 ? shortDate(g.date).split(' ')[1] : ''}
          </span>
        ))}
        {runs.map(([at, k]) => (
          <span key={at} className="aw-br" style={{ gridColumn: `${at + 1} / span ${k}` }}>
            DNP coach ×{k}
          </span>
        ))}
      </div>
      <div className="aw-legend" aria-hidden="true">
        {lines.map((l) => (
          <span key={l.k} className={`aw-guide-${l.k}`}>
            <i />
            <b>{l.v.toFixed(1)}</b> {l.k === 'usual' ? 'usual' : 'season line'}
          </span>
        ))}
      </div>
      {back && (
        <figcaption className="aw-edge">
          <Glyph kind="out" size={14} />
          {lastName(back.name)} back about <b>{shortDate(back.back_date!)}</b>
        </figcaption>
      )}
    </figure>
  )
}

function MateHead({ m, size = 36 }: { m: RiserMate; size?: number }) {
  return <PlayerHead player={{ id: m.id, name: m.name }} size={size} />
}

interface WhyRow {
  key: string
  glyph: CauseKind | 'record'
  face: ReactNode
  l1: ReactNode
  l2: ReactNode
  fx: ReactNode
  fxk?: string
}

/** Q2: why. Facts in neutral words; the glyph is the same one the closed row shows. */
function Why({ r }: { r: Riser }) {
  const [all, setAll] = useState(false)
  const rows: WhyRow[] = []
  for (const m of r.mates.filter((x) => x.status === 'out')) {
    rows.push({
      key: `o${m.id}`,
      glyph: 'out',
      face: <MateHead m={m} />,
      l1: <PlayerLink player={{ id: m.id, name: m.name }} />,
      l2: m.report ? `Out · ${m.report}` : 'Out',
      fx: m.back_date ? shortDate(m.back_date) : m.games_out != null ? `~${Math.round(m.games_out)} g` : '',
      fxk: m.back_date ? 'back about' : m.games_out != null ? 'to miss' : undefined,
    })
  }
  const back = r.mates.filter((x) => x.status === 'back')
  if (back.length) {
    const last = r.games[r.games.length - 1]
    rows.push({
      key: 'back',
      glyph: 'back',
      face: (
        <span className="aw-faces">
          {back.slice(0, 2).map((m) => (
            <MateHead key={m.id} m={m} size={30} />
          ))}
        </span>
      ),
      l1: (
        <>
          {back.map((m, i) => (
            <span key={m.id}>
              <PlayerLink player={{ id: m.id, name: m.name }}>{lastName(m.name)}</PlayerLink>
              {i < back.length - 1 ? ', ' : ''}
            </span>
          ))}{' '}
          back
        </>
      ),
      l2: shortDate(last.date),
      fx: last.minutes != null ? Math.round(last.minutes) : '',
      fxk: 'he played',
    })
  }
  for (const m of r.mates.filter((x) => x.status === 'day_to_day')) {
    rows.push({
      key: `d${m.id}`,
      glyph: 'day_to_day',
      face: <MateHead m={m} />,
      l1: <PlayerLink player={{ id: m.id, name: m.name }} />,
      l2: 'Day-to-day',
      fx: <span className="aw-fx-word">any game</span>,
    })
  }
  if (r.coach_dnps) {
    rows.push({
      key: 'coach',
      glyph: 'coach',
      face: <span className="aw-face-blank" />,
      l1: `DNP × ${r.coach_dnps}`,
      l2: "Coach's decision",
      fx: 0,
      fxk: 'min',
    })
  }
  if (r.wins != null && r.losses != null) {
    rows.push({
      key: 'rec',
      glyph: 'record',
      face: r.player.pro_team ? <img className="aw-logo" src={teamLogoUrl(r.player.pro_team)} alt="" loading="lazy" /> : <span className="aw-face-blank" />,
      l1: 'Team record',
      l2: r.player.pro_team,
      fx: `${r.wins}–${r.losses}`,
      fxk: 'W–L',
    })
  }
  const found = r.mates.length > 0 || r.coach_dnps > 0
  const shown = all ? rows : rows.slice(0, 3)
  return (
    <div className="aw-q">
      <h4 className="aw-k">Why</h4>
      <ul className={`aw-why${all ? ' aw-all' : ''}`}>
        {!found && (
          <li className="aw-none">
            <Glyph kind="none" />
            <span className="aw-who">
              <span className="aw-l1">No cause found</span>
              <span className="aw-checked">
                <s>teammate out</s>
                <s>teammate day-to-day</s>
                <s>off coach DNPs</s>
              </span>
            </span>
          </li>
        )}
        {rows.map((x) => (
          <li key={x.key} className={shown.includes(x) ? undefined : 'aw-more'} style={{ '--i': rows.indexOf(x) } as CSSProperties}>
            <Glyph kind={x.glyph === 'record' ? 'record' : x.glyph} />
            <span className="aw-fc">{x.face}</span>
            <span className="aw-who">
              <span className="aw-l1">{x.l1}</span>
              {x.l2 && <span className="aw-l2">{x.l2}</span>}
            </span>
            <span className="aw-fx">
              <span className="aw-fx-n">{x.fx}</span>
              {x.fxk && <span>{x.fxk}</span>}
            </span>
          </li>
        ))}
      </ul>
      {rows.length > 3 && (
        <button type="button" className="aw-why-more" aria-expanded={all} onClick={() => setAll((a) => !a)}>
          {all ? 'Fewer' : `${rows.length - 3} more`}
          <Glyph kind="chev" size={14} />
        </button>
      )}
    </div>
  )
}

/** Q3: will it last. One line, the rises like his, on its own scale. */
function History({ r }: { r: Riser }) {
  const { line, played, players, bucket } = r.history
  const [lo, hi] = rulerScale(line, played)
  const at = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`
  const miss = played - line
  return (
    <div className="aw-q">
      <h4 className="aw-k">Rises like this</h4>
      <div className="aw-hrow">
        <span className="aw-h-name">
          {HISTORY_LABEL[bucket]}
          <span className="aw-h-n">
            <b>{players.toLocaleString('en-US')}</b> players
          </span>
        </span>
        <span className="aw-h-miss">
          <b>{signedMin(miss)}</b>
          <span>min over our line</span>
        </span>
        <div
          className="aw-ruler"
          role="img"
          aria-label={`Rises like this: our season line said ${line} minutes, they played ${played} over their next 10 games.`}
        >
          <span className="aw-tr" />
          <span className="aw-ax" style={{ left: 0 }}>
            {lo}
          </span>
          <span className="aw-ax aw-ax-r">{hi}</span>
          <span className="aw-seg" style={{ left: at(Math.min(line, played)), width: `calc(${at(Math.max(line, played))} - ${at(Math.min(line, played))})` }} />
          <span className="aw-rg" style={{ left: at(line) }} />
          <span className="aw-dt" style={{ left: at(played) }} />
          <span className={`aw-v${line <= played ? ' aw-v-l' : ' aw-v-r'}`} style={{ left: at(line) }}>
            <b>{line.toFixed(1)}</b> said
          </span>
          <span className={`aw-v aw-v-h${line <= played ? ' aw-v-r' : ' aw-v-l'}`} style={{ left: at(played) }}>
            <b>{played.toFixed(1)}</b> played
          </span>
        </div>
      </div>
    </div>
  )
}

/** Q4: for your team. Nine rows on a phone, a strip where there is room. */
function ForYourTeam({ r }: { r: Riser }) {
  if (!r.drop || !r.cats.length) return null
  const rows = catRows(r.cats)
  const t = tally(rows)
  return (
    <div className="aw-q aw-q4">
      <h4 className="aw-k">
        For your team
        <span className="aw-k-r">
          {t.won}–{t.lost}
          {t.even ? ` · ${t.even} even` : ''}
        </span>
      </h4>
      <div className="aw-vs">
        <PlayerHead player={r.player} team={r.player.pro_team} size={28} />
        <span className="aw-nm">
          {lastName(r.player.name)}
          <small>at {r.last_two.toFixed(1)} min</small>
        </span>
        <span className="aw-vs-sw" aria-hidden="true">
          ⇄
        </span>
        <span className="aw-nm aw-nm-r">
          {lastName(r.drop.name)}
          <small>your drop</small>
        </span>
        <PlayerHead player={r.drop} team={r.drop.pro_team} size={28} />
      </div>
      <ul className="aw-cats">
        {rows.map((c, i) => (
          <li key={c.name} style={{ '--i': i } as CSSProperties}>
            <span className="aw-c">{c.name}</span>
            <span className={`aw-a${c.good > 0 ? ' aw-w' : ''}`}>{c.his}</span>
            <span className="aw-lane" aria-hidden="true">
              {c.good !== 0 && <i className={c.good > 0 ? 'aw-p' : 'aw-q'} style={{ '--w': `${c.size * 50}%` } as CSSProperties} />}
            </span>
            <span className={`aw-b${c.good < 0 ? ' aw-w' : ''}`}>{c.drop}</span>
            <span className={`aw-dl aw-dl-${c.good > 0 ? 'up' : c.good < 0 ? 'dn' : 'eq'}`}>{c.delta}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Card({ r, onClose, espn }: { r: Riser; onClose: () => void; espn: string | null }) {
  const t = r.drop && r.cats.length ? tally(catRows(r.cats)) : null
  return (
    <article className="aw-card" id={`aw-card-${r.player.id}`} aria-label={r.player.name}>
      <button type="button" className="aw-collapse" aria-label={`Close ${r.player.name}`} onClick={onClose}>
        <Glyph kind="chev" size={18} />
      </button>
      <div className="aw-head">
        <div className="aw-id">
          <PlayerHead player={r.player} team={r.player.pro_team} size={48} />
          <div>
            <PlayerLink player={r.player} className="aw-name" />
            <div className="aw-meta">
              {r.player.pro_team && <span>{r.player.pro_team}</span>}
              <span>{Math.round(r.player.percent_owned)}% owned</span>
            </div>
            <div className="aw-st">{availability(r)}</div>
          </div>
        </div>
        <div className="aw-call">
          <div className="aw-jump">
            <span className="aw-from">{r.usual_minutes.toFixed(1)}</span>
            <span className="aw-arr" aria-hidden="true">
              →
            </span>
            <span className="aw-to">{r.last_two.toFixed(1)}</span>
            <span className="aw-d">
              {signedMin(r.jump)}
              <small>min</small>
            </span>
            <span className="aw-lab">usual</span>
            <span />
            <span className="aw-lab">last 2</span>
          </div>
          <div className="aw-verdict">
            <Verdict v={r.verdict} big />
            {t && r.drop && (
              <span className="aw-vs-line">
                <b>
                  {t.won}–{t.lost}
                </b>{' '}
                vs {lastName(r.drop.name)}
              </span>
            )}
          </div>
        </div>
        <div className="aw-when">
          {r.next_tip && (
            <span className="aw-fact">
              <Glyph kind="clock" />
              Next <b>{tipTime(r.next_tip)}</b> {r.next_home ? 'vs' : '@'} {r.next_opponent}
            </span>
          )}
          {r.verdict === 'try' && espn && (
            <a className="aw-btn" href={espn} target="_blank" rel="noreferrer">
              Add on ESPN
              {r.drop && <small>drop {lastName(r.drop.name)}</small>}
            </a>
          )}
        </div>
      </div>
      <div className="aw-body">
        <div className="aw-col">
          <div className="aw-q">
            <h4 className="aw-k">Minutes</h4>
            <MinutesWall r={r} />
          </div>
          <Why r={r} />
        </div>
        <div className="aw-col">
          <History r={r} />
          <ForYourTeam r={r} />
        </div>
      </div>
    </article>
  )
}

function Row({ r, onOpen }: { r: Riser; onOpen: () => void }) {
  const c = shortCause(r)
  return (
    <button type="button" className="aw-row" aria-expanded={false} aria-controls={`aw-card-${r.player.id}`} onClick={onOpen}>
      <PlayerHead player={r.player} team={r.player.pro_team} size={36} />
      <span className="aw-row-who">
        <b>{r.player.name}</b>
        <span className="aw-why1">
          <Glyph kind={c.kind} size={14} />
          {c.text}
        </span>
      </span>
      <MiniWall r={r} />
      <span className="aw-jv">
        <span className="aw-row-jump">
          {signedMin(r.jump)}
          <small>min</small>
        </span>
        <Verdict v={r.verdict} />
      </span>
      <Glyph kind="chev" size={14} />
    </button>
  )
}

export function AheadOfWire({ risers, leagueId }: { risers: Riser[]; leagueId?: number }) {
  const [open, setOpen] = useState<number | null>(() => firstOpen(risers))
  const play = useArrival()
  // A new report can list other players: open its first again.
  const ids = risers.map((r) => r.player.id).join(',')
  useEffect(() => setOpen(firstOpen(risers)), [ids]) // eslint-disable-line react-hooks/exhaustive-deps
  const espn = leagueId ? `https://fantasy.espn.com/basketball/players/add?leagueId=${leagueId}` : null
  return (
    <section className={`aw${play ? ' aw-play' : ''}`} aria-labelledby="aw-title">
      <div className="aw-h">
        <Glyph kind="door" size={22} />
        <h2 id="aw-title">Ahead of the wire</h2>
        {risers.length > 0 && <span className="aw-count">{risers.length}</span>}
      </div>
      {risers.length === 0 ? (
        <div className="aw-empty">
          <div className="aw-ewall" aria-hidden="true">
            {Array.from({ length: 8 }, (_, i) => (
              <span key={i} />
            ))}
          </div>
          <b>No free agent jumped 8+ minutes</b>
        </div>
      ) : (
        <div className="aw-list">
          {[...risers.filter((r) => r.player.id === open), ...risers.filter((r) => r.player.id !== open)].map((r) =>
            r.player.id === open ? (
              <div key={r.player.id} className="aw-item aw-open">
                <Card r={r} espn={espn} onClose={() => setOpen(null)} />
              </div>
            ) : (
              <div key={r.player.id} className="aw-item">
                <Row r={r} onOpen={() => setOpen(r.player.id)} />
              </div>
            ),
          )}
        </div>
      )}
    </section>
  )
}
