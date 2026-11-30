import { HowItWorks } from './HowItWorks'
import './ScoresNight.css'

/** The foot of Scores: the shared "How this works" row with three short notes (what Our call and
    its mark mean, where the scores and clock come from, and what Owner means). */
export function ScoresHow() {
  return (
    <HowItWorks
      notes={[
        <>
          <b>Our call</b> is our score for each game, locked at tip-off, with how sure we are of the winner. Its mark is{' '}
          <i className="nc-mark" data-mark="open" aria-hidden="true" /> hollow while the game is open,{' '}
          <i className="nc-mark" data-mark="hit" aria-hidden="true" /> a green dot once we called the winner,{' '}
          <i className="nc-mark" data-mark="miss" aria-hidden="true" /> a red cross when we did not.
        </>,
        <>Scores add up ESPN's fantasy stats and refresh every minute while games are live; the clock is ESPN's.</>,
        <>
          <b>Owner</b> in a box score is the fantasy team in this league.
        </>,
      ]}
    />
  )
}
