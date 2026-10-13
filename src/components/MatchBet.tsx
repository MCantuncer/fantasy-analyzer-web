import { matchBetParts } from '../lib/matchBet'
import { TeamLogo } from './PlayerHead'
import './MatchBet.css'

/** A match bet (Highest Confidence's winner or handicap) where a player pick would show a face: the named
 *  team's logo and abbreviation, then the bet in the pick's quieter type ("to win", "+3.5"). Can 2026-12-01,
 *  on match legs drawn as players with an empty face: "what are these". */
export function MatchBet({
  bet,
  size = 20,
  betClass = 'bet',
  team: only = false,
}: {
  bet: string
  size?: number
  betClass?: string
  /** The logo and team only: the bet sits in a slot of its own (a pick card on a wire). */
  team?: boolean
}) {
  const { team, rest } = matchBetParts(bet)
  if (!team) return <span className={betClass}>{bet}</span>
  return (
    <span className="match-bet">
      <span className="match-bet-lg" aria-hidden="true">
        <TeamLogo abbrev={team} size={size} />
      </span>
      <span className="match-bet-tm">{team}</span>
      {!only && (
        <>
          {' '}
          <span className={betClass}>{rest}</span>
        </>
      )}
    </span>
  )
}
