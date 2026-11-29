/** The house's pen (Hard Light): the four marks it makes, as paths in the pixels of the thing they mark.
 *  Ring (we called it), underline (your pick), correction (one stroke; the word is the component's), arc
 *  (where a number can still land). A little off true, and the same seed always draws the same line. */
import { ringPath } from './waitingScene'

export type PenKind = 'ring' | 'underline' | 'correction' | 'arc'

/** At most this many marks on a page, and never two of a kind. */
export const PEN_LIMIT = 3

const f1 = (n: number) => n.toFixed(1)
const rnd = (seed: number, i: number) => {
  const x = Math.sin(seed * 97.13 + i * 12.9898) * 43758.5453
  return x - Math.floor(x)
}
/** A small signed wobble, at most `by` either way. */
const off = (seed: number, i: number, by: number) => (rnd(seed, i) - 0.5) * 2 * by

/** A loose loop round a box of `w` by `h`, a little wider than it, overshooting its own start. */
export function penRing(w: number, h: number, seed = 1) {
  return ringPath(w / 2, h / 2, w / 2 + 8, h / 2 + 5, seed)
}

/** One line under a box: it dips, comes back and lifts off at the end. */
export function penUnderline(w: number, h: number, seed = 1) {
  const y = h + 3
  return `M${f1(-2)} ${f1(y + off(seed, 1, 0.8))} Q${f1(w * 0.3)} ${f1(y + 1.6 + off(seed, 2, 0.8))} ${f1(w * 0.58)} ${f1(y + 0.4)} T${f1(w + 3)} ${f1(y - 1.2 + off(seed, 3, 0.6))}`
}

/** One stroke through a box, rising a little as a hand does. */
export function penStrike(w: number, h: number, seed = 1) {
  const y0 = h * 0.6 + off(seed, 1, 1)
  const y1 = h * 0.44 + off(seed, 2, 1)
  return `M${f1(-3)} ${f1(y0)} Q${f1(w * 0.45)} ${f1((y0 + y1) / 2 - 1.5)} ${f1(w + 3)} ${f1(y1)}`
}

/** An arc from one point to another that bows away from the straight line and ends in one short barb,
 *  drawn without lifting the pen. `bow` is how far it leaves the line, as a share of its length. */
export function penArc(x0: number, y0: number, x1: number, y1: number, bow = 0.18, seed = 1) {
  const dx = x1 - x0
  const dy = y1 - y0
  const len = Math.hypot(dx, dy) || 1
  // the bow goes to the left of the way travelled, so an arc drawn left to right rises
  const nx = dy / len
  const ny = -dx / len
  const b = len * bow * (1 + off(seed, 1, 0.08))
  const c1: [number, number] = [x0 + dx * 0.25 + nx * b, y0 + dy * 0.25 + ny * b]
  const c2: [number, number] = [x0 + dx * 0.72 + nx * b * 1.05, y0 + dy * 0.72 + ny * b * 1.05]
  // the barb: back along the way the pen came in, turned a little inside the bow
  const tx = x1 - c2[0]
  const ty = y1 - c2[1]
  const tl = Math.hypot(tx, ty) || 1
  const a = Math.atan2(ty, tx) + Math.PI - 0.55
  const k = Math.min(9, Math.max(5, tl * 0.12))
  return `M${f1(x0)} ${f1(y0)} C${c1.map(f1)} ${c2.map(f1)} ${f1(x1)} ${f1(y1)} l${f1(Math.cos(a) * k)} ${f1(Math.sin(a) * k)}`
}

/** A box in the pixels of the layer the pen draws on. */
export interface PenBox {
  left: number
  top: number
  width: number
  height: number
}

/**
 * One stroke that rings a seat and hooks to the one who should have sat in it. Side by side (he is to the
 * right of the seat): round the seat once, out along the gap and a short hook up to his face. Otherwise
 * (he is under it): round the seat, down, and under `mark`, the figure the seat went without. Returns the
 * path, and where its word rides: its left, top and lean, for a word of `ww` by `wh`.
 */
export function penHook(seat: PenBox, face: PenBox, mark: PenBox, ww: number, wh: number) {
  const cx = seat.left + seat.width / 2
  const cy = seat.top + seat.height / 2
  const r = seat.width / 2 + 7
  const P = (a: number, b: number) => `${f1(cx + a * r)} ${f1(cy + b * r)}`
  if (face.left > seat.left + seat.width + 40) {
    const ex = face.left - 5
    const ey = face.top + face.height / 2 + 3
    const y0 = cy + r
    return {
      d: `M${P(0.86, 0.56)} C${P(1.25, -0.35)} ${P(0.55, -1.22)} ${P(-0.22, -1.06)} C${P(-1.12, -0.86)} ${P(-1.3, 0.55)} ${P(-0.4, 1.02)} C${P(0.5, 1.4)} ${f1(ex - 34)} ${f1(y0 + 7)} ${f1(ex - 7)} ${f1(ey + 8)} S${f1(ex)} ${f1(ey + 4)} ${f1(ex)} ${f1(ey - 3)}`,
      x: (cx + r + ex) / 2 - ww / 2 + 4,
      // above the stroke where it crosses the gap, whether his face stands higher or lower than the seat
      y: (y0 + ey) / 2 + 1 - wh,
      lean: -3,
    }
  }
  // down the mark's left side, then under it from left to right
  const lx = mark.left - 9
  const uy = mark.top + mark.height + 3
  const rx = mark.left + mark.width + 3
  return {
    d: `M${P(-0.98, 0.38)} C${P(-1.2, -0.9)} ${P(0.1, -1.3)} ${P(0.9, -0.62)} C${P(1.5, 0.2)} ${P(0.8, 1.2)} ${P(-0.3, 1.02)} C${P(-1.3, 1.5)} ${f1(lx - 3)} ${f1(uy - 30)} ${f1(lx)} ${f1(uy - 9)} C${f1(lx + 2)} ${f1(uy + 3)} ${f1((lx + rx) / 2)} ${f1(uy + 4)} ${f1(rx)} ${f1(uy)}`,
    x: lx - ww - 9,
    // high on the drop, clear of the rule over his row
    y: cy + r + (uy - 9 - cy - r) * 0.3 - wh / 2,
    lean: -3,
  }
}

/** Who may draw on a page: the first mark of each kind, and three kinds at most. A mark that leaves gives
 *  its turn to the next one waiting. */
export interface PenBook {
  claim(kind: PenKind, id: string): void
  release(kind: PenKind, id: string): void
  draws(kind: PenKind, id: string): boolean
  subscribe(fn: () => void): () => void
}

export function penBook(limit = PEN_LIMIT): PenBook {
  const asked = new Map<PenKind, string[]>()
  const kinds: PenKind[] = []
  const subs = new Set<() => void>()
  const tell = () => subs.forEach((f) => f())
  return {
    claim(kind, id) {
      const q = asked.get(kind) ?? []
      if (q.includes(id)) return
      q.push(id)
      asked.set(kind, q)
      if (!kinds.includes(kind)) kinds.push(kind)
      tell()
    },
    release(kind, id) {
      const q = (asked.get(kind) ?? []).filter((x) => x !== id)
      if (q.length) asked.set(kind, q)
      else {
        asked.delete(kind)
        const i = kinds.indexOf(kind)
        if (i >= 0) kinds.splice(i, 1)
      }
      tell()
    },
    draws(kind, id) {
      const i = kinds.indexOf(kind)
      return i >= 0 && i < limit && asked.get(kind)?.[0] === id
    },
    subscribe(fn) {
      subs.add(fn)
      return () => subs.delete(fn)
    },
  }
}
