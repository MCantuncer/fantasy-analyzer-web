import type { Leg } from './coupons'
import type { BetBuild, BetWorld } from './iddaaCompare'
import { answerOf } from './kuponWhy'

/** Two worlds of a bet (Can 2026-11-28: "if this lineup comes, estimation changes to this"): a teammate
 *  with a day-to-day tag may sit, and our number already holds both of his worlds, each by its chance.
 *  'ours' is that number; 'plays' and 'sits' are our number once we know. */
export type World = 'ours' | 'plays' | 'sits'

/** A reason smaller than this is left out of a world's build, as the waterfall leaves it out. */
const TINY = 0.05

const round1 = (v: number) => Math.round(v * 10) / 10

export const lastName = (name: string) => name.split(' ').slice(-1)[0]

/** The teammate a bet's two worlds are about: of those who may sit and move its stat, the one who
 *  plays the most (the API's order). Null for a game bet or a bet with one world. */
export function worldOf(leg: Leg): BetWorld | null {
  if (leg.kind !== 'player') return null
  return leg.line.build?.worlds?.[0] ?? null
}

/** Which of his two worlds happened, once the game is over; null before. */
export function happenedOf(w: BetWorld | null): 'plays' | 'sits' | null {
  if (!w || w.played == null) return null
  return w.played ? 'plays' : 'sits'
}

/** The normal distribution's share below z: only for a rung the API sent no world chances for. */
function phi(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z))
  const d = 0.3989423 * Math.exp((-z * z) / 2)
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))))
  return z > 0 ? 1 - p : p
}

/** The bet as it stands in one world: our number there, its chance at the rung (the API's, off the same
 *  table as our chance) and its build, where "may sit" becomes "out" or leaves. Everything else about
 *  the night stays as it is in our number, so the two worlds always mix back into it. */
export function legIn(leg: Leg, world: World): Leg {
  const w = worldOf(leg)
  const b = leg.line.build
  if (world === 'ours' || !w || !b) return leg
  const sits = world === 'sits'
  const line = sits ? w.if_sits : w.if_plays
  const shift = line - b.line
  const full = w.if_sits - w.if_plays // what his sitting adds
  const rung = leg.line.rungs.find((r) => r.n === leg.at)
  const a = answerOf(leg)
  const chance = rung?.worlds?.[0]?.[sits ? 1 : 0] ?? (a ? phi((line - leg.at) / a.sd) : leg.chance)
  const minutes = b.minutes == null ? null : round1(b.minutes + (sits ? 1 - w.sits : -w.sits) * w.minutes)
  return {
    ...leg,
    chance,
    line: {
      ...leg.line,
      ours: line,
      build: { ...b, ...buildIn(b, w, sits, shift, full), line, minutes },
    },
  }
}

/** The build's reasons in one world. The "may sit" block held his chance to sit times what his sitting
 *  adds: where he sits it becomes "Stewart out" at its full size, where he plays it leaves. What other
 *  teammates who may sit add stays, under their names. The pieces still add up to the world's number. */
function buildIn(
  b: BetBuild,
  w: BetWorld,
  sits: boolean,
  shift: number,
  full: number,
): Pick<BetBuild, 'reasons' | 'rest'> {
  const i = b.reasons.findIndex((r) => r.kind === 'teammate_doubt')
  if (i < 0) return { reasons: b.reasons, rest: round1(b.rest + shift) } // too small to list: it was in the rest
  const doubt = b.reasons[i]
  const others = (b.worlds ?? []).slice(1)
  const left = {
    change: doubt.change - w.sits * full,
    minutes: doubt.minutes - w.sits * w.minutes,
  }
  const out = sits
    ? [
        {
          kind: 'teammates_out',
          text: `${lastName(w.name)} out`,
          minutes: round1(w.minutes),
          change: round1(shift + w.sits * full),
        },
      ]
    : []
  const keep = others.length > 0 && (Math.abs(left.change) >= TINY || Math.abs(left.minutes) >= 0.5)
  const still = keep
    ? [
        {
          kind: 'teammate_doubt',
          text: `${others.map((o) => lastName(o.name)).join(' and ')} may sit`,
          minutes: round1(left.minutes),
          change: round1(left.change),
        },
      ]
    : []
  const reasons = [...b.reasons.slice(0, i), ...out, ...still, ...b.reasons.slice(i + 1)]
  const moved = reasons.reduce((s, r) => s + r.change, 0) - b.reasons.reduce((s, r) => s + r.change, 0)
  return { reasons, rest: round1(b.rest + shift - moved) }
}
