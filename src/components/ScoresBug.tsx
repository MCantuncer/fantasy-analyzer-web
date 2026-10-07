import { useState } from 'react'
import type { Game } from '../api/client'
import { intoBonus, plateOf, type Plate, type PlateRow } from '../lib/whistle'
import './ScoresBug.css'

/* A live game's scoreboard marks beside each club (Can 2026-12-01, look "A3" with a smaller, vertical tag):
   this period's team fouls as a quiet number after the abbreviation, a small upright BONUS tag of light on
   the club that shoots on every foul from here, and the timeouts it can still call as dots under its name.
   At a break the count and the tag go (they reset), the dots stay. Classes are prefixed fz-. */

/** The club's marks, placed inside its .nc-team row after the abbreviation. */
export function TeamBug({ row }: { row: PlateRow | null | undefined }) {
  if (!row) return null
  return (
    <>
      {row.fouls != null && (
        <span className="fz-pf num" aria-hidden="true">
          {row.fouls}
        </span>
      )}
      {row.bonus && (
        <span className="fz-bn" aria-hidden="true">
          BONUS
        </span>
      )}
      {row.timeouts > 0 && (
        <span className="fz-to" aria-hidden="true">
          {Array.from({ length: row.timeouts }, (_, i) => (
            <i key={i} />
          ))}
        </span>
      )}
    </>
  )
}

const samePlate = (a: Plate | null, b: Plate | null) => JSON.stringify(a) === JSON.stringify(b)

/** Says it aloud once, the moment a club goes into the bonus; never on load or on a refresh. */
export function BonusNews({ game }: { game: Game }) {
  const plate = plateOf(game)
  const [seen, setSeen] = useState(plate)
  const [said, setSaid] = useState('')
  if (!samePlate(seen, plate)) {
    setSeen(plate)
    const into = intoBonus(seen, plate)
    if (into.length) setSaid(into.map((s) => `${game[s].name} in the bonus.`).join(' '))
  }
  return (
    <span className="sr-only" aria-live="polite">
      {said}
    </span>
  )
}
