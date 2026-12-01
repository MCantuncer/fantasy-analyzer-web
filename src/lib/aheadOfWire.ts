import type { components } from '../api/schema'

export type Riser = components['schemas']['Riser']
export type RiserCat = components['schemas']['RiserCat']
export type RiserMate = components['schemas']['RiserMate']

/** Every minutes wall shares one scale, so two risers' bars read alike. */
export const WALL_MAX = 40

/** The order the 9 categories read in, as the site's other category lists. */
const ORDER = ['FG%', 'FT%', '3PM', 'REB', 'AST', 'STL', 'BLK', 'TO', 'PTS']

/** Bar length only: about how much of each category is a lot for one player a game. */
const SPAN: Record<string, number> = {
  'FG%': 0.06,
  'FT%': 0.12,
  '3PM': 1.5,
  REB: 2,
  AST: 2,
  STL: 1,
  BLK: 0.8,
  TO: 1,
  PTS: 5,
}

export const HISTORY_LABEL: Record<Riser['history']['bucket'], string> = {
  coach: "Off coach's-decision games",
  mate_out: 'A regular teammate out',
  none: 'No teammate out, no coach DNPs',
}

const isPct = (name: string) => name.endsWith('%')

export interface CatRow {
  name: string
  his: string
  drop: string
  /** Signed difference as shown: points of a percentage, else the stat. */
  delta: string
  /** +1 his side is better for you, -1 the drop's, 0 even. */
  good: -1 | 0 | 1
  /** 0..1 of the lane, for the bar only. */
  size: number
}

const MINUS = '−'

function signedText(x: number, digits: number): string {
  const r = Number(Math.abs(x).toFixed(digits))
  if (r === 0) return '0'
  return (x > 0 ? '+' : MINUS) + r.toFixed(digits)
}

/** His line at the minutes of the rise against the drop's, in the site's category order. */
export function catRows(cats: RiserCat[]): CatRow[] {
  const by = new Map(cats.map((c) => [c.name, c]))
  const names = [...ORDER.filter((n) => by.has(n)), ...cats.map((c) => c.name).filter((n) => !ORDER.includes(n))]
  return names.map((name) => {
    const c = by.get(name) as RiserCat
    const pct = isPct(name)
    const digits = pct ? 0 : 1
    const scale = pct ? 100 : 1
    const his = c.his * scale
    const drop = c.drop * scale
    const d = Number((his - drop).toFixed(digits))
    const sign = d === 0 ? 0 : d > 0 ? 1 : -1
    const good = (c.reverse ? -sign : sign) as -1 | 0 | 1
    const span = (SPAN[name] ?? Math.max(Math.abs(c.drop), 1)) * scale
    return {
      name,
      his: his.toFixed(digits),
      drop: drop.toFixed(digits),
      delta: signedText(d, digits),
      good,
      size: Math.min(Math.abs(d) / span, 1),
    }
  })
}

/** Categories he'd win, lose and leave even against the drop. */
export function tally(rows: CatRow[]): { won: number; lost: number; even: number } {
  return {
    won: rows.filter((r) => r.good > 0).length,
    lost: rows.filter((r) => r.good < 0).length,
    even: rows.filter((r) => r.good === 0).length,
  }
}

/** The riser opened first: the first one worth a try, else the biggest jump (the API's order). */
export function firstOpen(risers: Riser[]): number | null {
  if (!risers.length) return null
  return (risers.find((r) => r.verdict === 'try') ?? risers[0]).player.id
}

export function lastName(name: string): string {
  const parts = name.split(' ').filter((p) => !/^(Jr\.?|Sr\.?|II|III|IV)$/.test(p))
  return parts[parts.length - 1] ?? name
}

export type CauseKind = 'out' | 'day_to_day' | 'back' | 'coach' | 'none'

/** The cause in three or four words, for a closed row. */
export function shortCause(r: Riser): { kind: CauseKind; text: string } {
  const out = r.mates.filter((m) => m.status === 'out')
  if (out.length) return { kind: 'out', text: `${names(out)} out` }
  if (r.coach_dnps) return { kind: 'coach', text: `Off ${r.coach_dnps} coach DNP${r.coach_dnps > 1 ? 's' : ''}` }
  const back = r.mates.filter((m) => m.status === 'back')
  if (back.length) return { kind: 'back', text: `${names(back)} back` }
  const dtd = r.mates.filter((m) => m.status === 'day_to_day')
  if (dtd.length) return { kind: 'day_to_day', text: `${names(dtd)} day-to-day` }
  return { kind: 'none', text: 'No cause found' }
}

/** "Turner", "Herro, Kuzma", "Cunningham +2": short enough for a row. */
export function names(mates: RiserMate[]): string {
  const n = mates.map((m) => lastName(m.name))
  return n.length <= 2 ? n.join(', ') : `${n[0]} +${n.length - 1}`
}

/** Runs of games he sat by the coach's decision, as [first index, count], for the bracket under the wall. */
export function coachRuns(games: Riser['games']): [number, number][] {
  const out: [number, number][] = []
  games.forEach((g, i) => {
    if (g.sat !== 'coach') return
    const last = out[out.length - 1]
    if (last && last[0] + last[1] === i) last[1] += 1
    else out.push([i, 1])
  })
  return out
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "Nov 28" from an ISO date. */
export function shortDate(iso: string): string {
  const [, m, d] = iso.split('-').map(Number)
  return `${MONTHS[m - 1]} ${d}`
}

/** "Wed 7:30 PM" in the viewer's own time zone. */
export function tipTime(ms: number, zone?: string): string {
  const at = new Date(ms)
  const day = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: zone }).format(at)
  const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: zone }).format(at)
  return `${day} ${time}`
}

/** The ruler for the history line: a scale round both numbers, in whole minutes. */
export function rulerScale(line: number, played: number): [number, number] {
  const lo = Math.floor(Math.min(line, played) / 5) * 5 - 5
  const hi = Math.ceil(Math.max(line, played) / 5) * 5 + 5
  return [Math.max(lo, 0), hi]
}

export function signedMin(x: number): string {
  return signedText(x, 1)
}
