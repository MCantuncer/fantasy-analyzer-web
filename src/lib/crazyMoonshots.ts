import type { CrazyBoomRecord, CrazyMoonshot, CrazyMoonshots, CrazyWatch, CrazyWatchTally } from '../api/client'

/** Moonshots I missed (Crazy 1's World): every number Our chance gave 3% or less, as a grid of stat rows by
 *  night and a short list of the least likely. Pure placement and words; the page draws them. */

export type MoonStat = CrazyMoonshot['stat']

/** The grid's rows, top to bottom: his two (he calls points and rebounds), then his blind side. */
export const MOON_STATS: MoonStat[] = ['pts', 'reb', 'ast', 'stl', 'blk', 'three_pm']
export const MOON_LABEL: Record<MoonStat, string> = {
  pts: 'PTS',
  reb: 'REB',
  ast: 'AST',
  stl: 'STL',
  blk: 'BLK',
  three_pm: '3PM',
}
/** The stats Crazy 1 calls: lit in his ink. The rest sit on the dark slab. */
export const HIS_STATS: ReadonlySet<MoonStat> = new Set(['pts', 'reb'])
/** Nights the grid shows at most (the latest): six weeks still leaves a 5px night on a 360px phone. */
export const MAX_NIGHTS = 42
/** Rows in the list under the grid. */
export const LIST_SIZE = 6
/** The grid's Tonight column, in nights' widths, when the watch has flagged tonight's lines. */
export const TONIGHT_COLS = 2.4
/** Rings a stat's row shows in the Tonight column at most (its likeliest), and rows the watch list shows. */
export const WATCH_RINGS = 5
export const WATCH_SIZE = 6

/** One moonshot's identity: a player's stat on a night. */
export const moonKey = (m: Pick<CrazyMoonshot, 'day' | 'player' | 'stat'>) => `${m.day}:${m.player}:${m.stat}`

export interface MoonWindow {
  days: number[]
  dates: string[]
  rows: CrazyMoonshot[]
}

/** The latest nights the grid shows and the moonshots on them, newest night first as the API sends them. */
export function moonWindow(data: Pick<CrazyMoonshots, 'days' | 'dates' | 'moonshots'>, max = MAX_NIGHTS): MoonWindow {
  const from = Math.max(0, data.days.length - max)
  const days = data.days.slice(from)
  const dates = (data.dates ?? []).slice(from, from + days.length)
  const shown = new Set(days)
  return { days, dates, rows: data.moonshots.filter((m) => shown.has(m.day)) }
}

/** Our chance as the list writes it: "<0.1%" under a thousandth, "0.13%" under 1%, "2.4%" above. */
export function chanceText(chance: number): string {
  const p = chance * 100
  if (p < 0.1) return '<0.1%'
  if (p < 1) return `${+p.toFixed(2)}%`
  return `${p.toFixed(1)}%`
}

/** A dot's radius from Our chance, on a log scale from 3% (rMin) to 0.03% and under (rMax): rarer is bigger. */
export function dotRadius(chance: number, rMax: number, rMin = Math.max(1.3, rMax * 0.2)): number {
  const top = Math.log10(3)
  const bottom = Math.log10(0.03)
  const p = Math.max(chance * 100, 0.03)
  const t = Math.min(1, Math.max(0, (top - Math.log10(p)) / (top - bottom)))
  return rMin + (rMax - rMin) * Math.pow(t, 1.5)
}

export interface MoonTally {
  count: number
  called: number
}

/** Moonshots and his catches, per stat and in all. */
export function tallies(rows: CrazyMoonshot[]): { all: MoonTally; by: Record<MoonStat, MoonTally> } {
  const by = Object.fromEntries(MOON_STATS.map((s) => [s, { count: 0, called: 0 }])) as Record<MoonStat, MoonTally>
  const all = { count: 0, called: 0 }
  for (const m of rows) {
    const t = by[m.stat]
    if (!t) continue
    t.count++
    all.count++
    if (m.called) {
      t.called++
      all.called++
    }
  }
  return { all, by }
}

const jump = (m: CrazyMoonshot) => (m.line > 0 ? m.got / m.line : m.got)

/** The least likely moonshots (a stat's own when one is picked), shown newest night first: the biggest blind
 *  spots. Ties on Our chance go to the bigger jump over the line. */
export function topMoons(rows: CrazyMoonshot[], stat: MoonStat | null = null, n = LIST_SIZE): CrazyMoonshot[] {
  return rows
    .filter((m) => stat == null || m.stat === stat)
    .sort((a, b) => a.chance - b.chance || jump(b) - jump(a))
    .slice(0, n)
    .sort((a, b) => b.day - a.day || a.chance - b.chance)
}

/** The same player's next least likely moonshot that night, if he had two. */
export function alsoOf(m: CrazyMoonshot, rows: CrazyMoonshot[]): CrazyMoonshot | null {
  return (
    rows
      .filter((o) => o.day === m.day && o.player === m.player && o.stat !== m.stat)
      .sort((a, b) => a.chance - b.chance)[0] ?? null
  )
}

/** How far past the line the night went, split in two: more minutes than the line, and more per minute.
 *  minutes × rate = got / line. The bar puts both on one log scale (up to `cap` times the line) so the hollow
 *  part (minutes) and the solid part (rate) add up to the whole jump; fewer minutes leave it all to the rate. */
export function minutesRate(m: CrazyMoonshot, cap = 14) {
  const minutesFactor = m.minutes_line > 0 ? m.minutes / m.minutes_line : 1
  const total = m.line > 0 ? m.got / m.line : cap
  const rateFactor = minutesFactor > 0 ? total / minutesFactor : total
  const L = Math.log10(cap)
  let mn = Math.max(0, Math.log10(Math.max(minutesFactor, 1)) / L)
  let rt = Math.max(0, Math.log10(total / Math.max(minutesFactor, 1)) / L)
  if (mn + rt > 1) {
    const k = 1 / (mn + rt)
    mn *= k
    rt *= k
  }
  const from = Math.round(m.minutes_line)
  const to = Math.round(m.minutes)
  return { minutesFactor, rateFactor, mn, rt, from, to, delta: to - from }
}

/** A signed whole number with a real minus: "+12", "−3". */
export const signedInt = (n: number) => `${n < 0 ? '−' : '+'}${Math.abs(n)}`

/** "Nov 22" from an ISO date. */
export function shortDate(iso: string | null | undefined): string {
  const d = iso ? new Date(`${iso}T12:00:00Z`) : null
  if (!d || Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })
}

/** "Oct 25 – Nov 25": the nights the grid covers. */
export function rangeText(dates: string[]): string {
  const a = shortDate(dates[0])
  const b = shortDate(dates[dates.length - 1])
  return a && b && a !== b ? `${a} – ${b}` : a || b
}

const isMonday = (iso: string | undefined) => !!iso && new Date(`${iso}T12:00:00Z`).getUTCDay() === 1

export interface GridSize {
  width: number
  rowH: number
  /** the gap between his lit band and the blind slab */
  gap?: number
}

export interface MoonDot {
  m: CrazyMoonshot
  key: string
  x: number
  y: number
  r: number
  row: number
  col: number
}

/** Where every moonshot sits: its night's column, its stat's row; a night's few in one cell spread down the row
 *  (likelier first, so the big dot is never hidden under small ones) and side to side when crowded. */
export function gridLayout(rows: CrazyMoonshot[], days: number[], dates: string[], size: GridSize, tonight = false) {
  const { width, rowH, gap = 6 } = size
  const n = Math.max(days.length, 1)
  const cw = width / (n + (tonight ? TONIGHT_COLS : 0))
  const rowY = (i: number) => (i < 2 ? i * rowH : 2 * rowH + gap + (i - 2) * rowH)
  const rMax = Math.min(8, cw * 0.6)
  const col = new Map(days.map((d, i) => [d, i]))
  const cells = new Map<string, CrazyMoonshot[]>()
  for (const m of rows) {
    if (!col.has(m.day) || !MOON_STATS.includes(m.stat)) continue
    const k = `${m.stat}:${m.day}`
    const list = cells.get(k)
    if (list) list.push(m)
    else cells.set(k, [m])
  }
  const dots: MoonDot[] = []
  MOON_STATS.forEach((stat, row) => {
    const y0 = rowY(row)
    days.forEach((day, c) => {
      const list = (cells.get(`${stat}:${day}`) ?? []).slice().sort((a, b) => b.chance - a.chance)
      const k = list.length
      const spread = rowH / 2 - 8
      list.forEach((m, j) => {
        const y = y0 + rowH / 2 + (k === 1 ? 0 : -spread + (2 * spread * j) / (k - 1))
        const x = (c + 0.5) * cw + (k > 2 ? (j % 2 ? 1 : -1) * cw * 0.12 : 0)
        dots.push({ m, key: moonKey(m), x, y, r: dotRadius(m.chance, rMax), row, col: c })
      })
    })
  })
  // Mondays: a week line and a date under the grid, dropped where the dates would touch
  const weeks: number[] = []
  const ticks: { x: number; text: string }[] = []
  days.forEach((_, c) => {
    if (!isMonday(dates[c])) return
    weeks.push(c * cw)
    const x = (c + 0.5) * cw
    const last = ticks[ticks.length - 1]
    if (tonight && x > width - 72) return // "Tonight" sits there
    if (!last || x - last.x >= 42) ticks.push({ x, text: shortDate(dates[c]) })
  })
  const tonightX = tonight ? (n + TONIGHT_COLS / 2) * cw : null
  return { dots, cw, rowY, height: rowY(6), weeks, ticks, tonightX, rMax }
}

export type MoonGrid = ReturnType<typeof gridLayout>

/** A tap in the grid picks the nearest dot in the tapped row, so a 5px night on a phone still has a full-row
 *  target. Null when the tap is outside the rows or far from any dot. */
export function nearestDot(grid: MoonGrid, px: number, py: number, rowH: number): MoonDot | null {
  let row = -1
  for (let i = 0; i < 6; i++) {
    const y0 = grid.rowY(i)
    if (py >= y0 - 3 && py <= y0 + rowH + 3) row = i
  }
  if (row < 0) return null
  let best: MoonDot | null = null
  let bd = Infinity
  for (const d of grid.dots) {
    if (d.row !== row) continue
    const dist = Math.hypot(d.x - px, (d.y - py) * 0.6) - d.r
    if (dist < bd) {
      bd = dist
      best = d
    }
  }
  return best && bd < grid.cw * 2 + 10 ? best : null
}

export type WatchStat = CrazyWatch['stat']

/** The watch's flags in the Tonight column: a stat's likeliest, side by side across its row's middle, as many
 *  as the column holds (one on a phone). */
export function watchRings(watch: CrazyWatch[], grid: MoonGrid, rowH: number, n = WATCH_RINGS) {
  if (grid.tonightX == null) return []
  const out: { w: CrazyWatch; x: number; y: number; r: number }[] = []
  const r = Math.max(3.2, Math.min(5, grid.rMax * 0.6))
  const step = 2 * r + 3
  const fits = Math.max(1, Math.min(n, Math.floor((TONIGHT_COLS * grid.cw - 8) / step)))
  ;(['pts', 'reb'] as WatchStat[]).forEach((stat) => {
    const row = MOON_STATS.indexOf(stat)
    const list = watch
      .filter((w) => w.stat === stat)
      .sort((a, b) => b.chance - a.chance)
      .slice(0, fits)
    const y = grid.rowY(row) + rowH / 2
    list.forEach((w, j) => out.push({ w, x: grid.tonightX! + (j - (list.length - 1) / 2) * step, y, r }))
  })
  return out
}

/** Tonight's flags the list shows: the watch's likeliest first. */
export function topWatch(watch: CrazyWatch[], n = WATCH_SIZE): CrazyWatch[] {
  return watch
    .slice()
    .sort((a, b) => b.chance - a.chance || a.player - b.player)
    .slice(0, n)
}

/** The scale a watch row draws its two chances on: 0 to the next whole percent past the list's highest, at
 *  least 6%, so Our chance and the watch's sit apart at a glance. */
export function watchScale(watch: CrazyWatch[]): number {
  const top = Math.max(0, ...watch.map((w) => w.chance))
  return Math.max(0.06, Math.ceil(top * 100 + 0.5) / 100)
}

/** The watch's settled record in plain numbers: what it said, what happened, out of how many. */
export function watchRecord(t: CrazyWatchTally) {
  return {
    said: t.said,
    happened: t.picks ? t.hits / t.picks : 0,
    ours: t.ours,
    text: `${t.hits} of ${t.picks}`,
  }
}

/** His boom calls on the grid's nights (each night he calls his top points and rebound booms), and his first
 *  such night: what he put on the page, against which the ones that landed as moonshots count. */
export function triedIn(record: Pick<CrazyBoomRecord, 'by_night'> | null | undefined, days: number[]) {
  const shown = new Set(days)
  const nights = (record?.by_night ?? []).filter((n) => shown.has(n.day))
  const count = nights.reduce((sum, n) => sum + n.picks.length, 0)
  const from = nights.length ? Math.min(...nights.map((n) => n.day)) : null
  return { count, from }
}

/** His calls that landed, counted over the same nights as "I called" (triedIn): a moonshot he called on a
 *  night before his record starts keeps its ring in the grid and stays out of this count, so the two numbers
 *  speak of the same calls (Can 2026-12-05: "30 I called since Dec 1" sat beside 2 landed since Nov 19). */
export function landedIn(rows: Pick<CrazyMoonshot, 'day' | 'called'>[], from: number | null): number {
  return rows.filter((m) => m.called && (from == null || m.day >= from)).length
}

export type PopSide = 'right' | 'left' | 'above' | 'below'
const POP_EDGE = 12
/** room the site header and the World's sticky bar can cover at the top of the screen */
const POP_TOP = 64
/** narrower than this (phones), a card beside the dot would cover the whole row: it goes above or below */
const POP_WIDE = 640

/** Where a dot's card goes. The grid is read down a night's column, so the card sits beside the dot
 *  (right, else left) and leaves that column in view. On phones, or with no room beside it, it sits
 *  above the dot, else below, centred on it and kept on screen. */
export function popPlace(
  a: { x: number; y: number; r: number },
  card: { w: number; h: number },
  view: { w: number; h: number },
): { side: PopSide; left: number; top: number; tip: number } {
  const gap = a.r + 12
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
  const beside: PopSide | null =
    view.w < POP_WIDE
      ? null
      : a.x + gap + card.w + POP_EDGE <= view.w
        ? 'right'
        : a.x - gap - card.w >= POP_EDGE
          ? 'left'
          : null
  if (beside) {
    const top = clamp(a.y - card.h / 2, Math.min(POP_TOP, view.h - card.h - POP_EDGE), view.h - card.h - POP_EDGE)
    return {
      side: beside,
      left: beside === 'right' ? a.x + gap : a.x - gap - card.w,
      top,
      tip: clamp(a.y - top, 18, card.h - 18),
    }
  }
  const left = clamp(a.x - card.w / 2, POP_EDGE, view.w - card.w - POP_EDGE)
  const side: PopSide = a.y - gap - card.h >= POP_TOP ? 'above' : 'below'
  return { side, left, top: side === 'above' ? a.y - gap - card.h : a.y + gap, tip: clamp(a.x - left, 18, card.w - 18) }
}
