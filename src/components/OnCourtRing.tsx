/**
 * Ringed Five (Can, 2026-11-29): each of the five on the floor gets a pen ring round his face, in the
 * name's ink. Four takes on one loop (where it starts, how far it overshoots, an open or closed tail),
 * picked by the player's id with a tilt from it too, so a ring looks drawn and never changes when rows move.
 */
const LOOPS = [
  'M33 8.5C25 5 12 6.5 7.5 15 3 23.5 7 35 17.5 38.5 28 42 40 37 41.5 27 43 17.5 36.5 9.8 26.5 9.2 23 9 20 9.6 17 11',
  'M12 12C19 5.5 33 5.5 39 13.5c5.5 7.5 2.5 20.5-8 25-10 4-22.5 0-24.5-10.5C5 20.5 8.5 13.5 15.5 10l3.2-1.1',
  'M38.5 17C36 9 26.5 5.5 18 8 9 10.5 4.5 20 7.5 29c3 8.5 13.5 12.5 22.5 9 7-2.8 11-9.5 10-16.5',
  'M22 6.5C12.5 7.5 5.5 15.5 6.5 25c1 9.5 10 16 19.5 15 9.5-1 16-9 15-18.5C40 12.5 32 6 23 6.8c-3 .4-5.4 1.6-7.4 3.4',
]
const TILT = [-14, 22, 71, -48, 140, 8, -100]

export function OnCourtRing({ id }: { id: number }) {
  const n = Math.abs(Math.trunc(id))
  return (
    <svg
      className="sc-ring"
      viewBox="0 0 48 48"
      aria-hidden="true"
      style={{ transform: `rotate(${TILT[Math.floor(n / 4) % TILT.length]}deg)` }}
    >
      <path d={LOOPS[n % 4]} pathLength={1} />
    </svg>
  )
}

/** The same loop, small, in the "On court" key. */
export function OnCourtGlyph() {
  return (
    <svg className="sc-oc-glyph" viewBox="0 0 48 48" aria-hidden="true">
      <path d={LOOPS[0]} />
    </svg>
  )
}
