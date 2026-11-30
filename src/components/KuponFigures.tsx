import type { KuponTally } from '../lib/kuponTally'
import './KuponFigures.css'

const PARTS = [
  ['landed', 'landed'],
  ['alive', 'alive'],
  ['lost', 'lost'],
] as const

/** The head figures of Our Estimates: how the night's Kupons stand. A count of none is not drawn, and the
 *  first figure carries the word, so the line reads "1 Kupon landed, 1 alive, 2 lost". */
export function KuponFigures({ tally }: { tally: KuponTally }) {
  const shown = PARTS.filter(([key]) => tally[key] > 0)
  return (
    <ul className="kf" aria-label="Kupons">
      {shown.map(([key, word], i) => (
        <li key={key} className="kf-f" data-is={key}>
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
