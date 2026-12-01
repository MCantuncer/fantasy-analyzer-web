import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Game } from '../api/client'
import { intoBonus, plateOf, type Plate, type PlateRow } from '../lib/whistle'
import './ScoresPlate.css'

/* A live game's scoreboard plate (Can 2026-12-01, the design round's "Now Plate"): a square plate hung on
   the gold Now line, one strip beside each club. BONUS is a band of light on the club that shoots on every
   foul from here, with the fouling club's count for the period right under it; timeouts left are TV bars.
   In the last two minutes a pen stroke marks the one foul a club still has to give. At a break only the
   timeouts stay, quieter. Gold stays on the Now line. Classes are prefixed fz-. */

const samePlate = (a: Plate | null, b: Plate | null) => JSON.stringify(a) === JSON.stringify(b)

/** What changed since the last poll: the sides that just went into the bonus, and timeouts just called. */
function useTurns(plate: Plate | null) {
  const [seen, setSeen] = useState(plate)
  const [turns, setTurns] = useState<{
    bonus: string[]
    spent: Record<string, number>
  }>({ bonus: [], spent: {} })
  if (!samePlate(seen, plate)) {
    setSeen(plate)
    const spent: Record<string, number> = {}
    if (seen && plate)
      for (const s of ['away', 'home'] as const) {
        const d = seen[s].timeouts - plate[s].timeouts
        if (d > 0 && d <= 2) spent[s] = d
      }
    setTurns({ bonus: intoBonus(seen, plate), spent })
  }
  return turns
}

function Strip({ row, wipe, going }: { row: PlateRow; wipe: boolean; going: number }) {
  return (
    <span className="fz-row" data-bonus={row.bonus ? '' : undefined} data-wipe={wipe ? '' : undefined}>
      <span className="fz-l1">
        {row.bonus ? (
          <>
            <b className="fz-b">BONUS</b>
            {row.oneToGive && (
              <svg className="fz-tick" viewBox="0 0 9 4">
                <path d="M0.6 2.8 C2.6 1.6 5 3.1 8.4 1.4" />
              </svg>
            )}
          </>
        ) : (
          row.fouls != null && (
            <b className="fz-n num">
              {row.fouls}
              {row.oneToGive && (
                <svg className="fz-pen" viewBox="0 0 12 4" preserveAspectRatio="none">
                  <path d="M0.5 2.6 C3 1.4 6 3.2 11.5 1.6" />
                </svg>
              )}
            </b>
          )
        )}
      </span>
      <span className="fz-to">
        {Array.from({ length: row.timeouts }, (_, i) => (
          <i key={i} />
        ))}
        {Array.from({ length: going }, (_, i) => (
          <i key={`g${i}`} className="going" />
        ))}
      </span>
    </span>
  )
}

/** The plate itself, inside the lane's track, its left edge on Now. */
export function ScorePlate({ game, now }: { game: Game; now: string }) {
  const plate = plateOf(game)
  const turns = useTurns(plate)
  const ref = useRef<HTMLElement>(null)

  // On a phone the night slides under a fade at its right edge: on a live lane the fade starts just past
  // the plate, so it never dims BONUS.
  useLayoutEffect(() => {
    const el = ref.current
    const axis = el?.closest<HTMLElement>('.nc-axis')
    if (!el || !axis) return
    const place = () => {
      const edge = el.getBoundingClientRect().right - axis.getBoundingClientRect().left + 2
      axis.style.setProperty('--fz-solid', `${Math.ceil(Math.max(20, Math.min(edge, axis.clientWidth)))}px`)
    }
    place()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place)
    ro?.observe(axis)
    axis.addEventListener('scroll', place, { passive: true })
    return () => {
      ro?.disconnect()
      axis.removeEventListener('scroll', place)
      axis.style.removeProperty('--fz-solid')
    }
  }, [])

  if (!plate) return null
  return (
    <i
      ref={ref}
      className="fz-plate"
      data-break={plate.running ? undefined : ''}
      style={{ left: `calc(${now} + 1px)` } as CSSProperties}
    >
      <Strip row={plate.away} wipe={turns.bonus.includes('away')} going={turns.spent.away ?? 0} />
      <Strip row={plate.home} wipe={turns.bonus.includes('home')} going={turns.spent.home ?? 0} />
    </i>
  )
}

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
