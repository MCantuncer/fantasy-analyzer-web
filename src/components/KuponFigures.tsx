import type { KuponTally } from '../lib/kuponTally'
import { linked } from '../lib/linked'
import './KuponFigures.css'

const PARTS = [
  ['landed', 'landed'],
  ['alive', 'alive'],
  ['lost', 'lost'],
] as const

/** The head figures of Our Estimates: how the night's Kupons stand. A count of none is not drawn, and the
 *  first figure carries the word, so the line reads "1 Kupon landed, 1 alive, 2 lost". Pointing at a figure
 *  lights the Kupons it counts, on the wires and among the slips. */
export function KuponFigures({ tally }: { tally: KuponTally }) {
  const shown = PARTS.filter(([key]) => tally[key] > 0)
  return (
    <ul className="kf" aria-label="Kupons">
      {shown.map(([key, word], i) => (
        <li key={key} className="kf-f" data-is={key} {...linked(...tally.kinds[key].map((k) => `kupon:${k}`))}>
          <b className="num">{tally[key]}</b>{' '}
          <span className="kf-l">
            {i === 0 && (
              <>
                <i>{tally[key] === 1 ? 'Kupon' : 'Kupons'}</i>{' '}
              </>
            )}
            {word}
          </span>
        </li>
      ))}
    </ul>
  )
}
