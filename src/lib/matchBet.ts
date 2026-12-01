/** "MIA to win" -> MIA, "to win"; "ATL −3.5" -> ATL, "−3.5". Null team for a bet that names none ("Over 226.5"). */
export function matchBetParts(bet: string): { team: string | null; rest: string } {
  const m = /^([A-Z]{2,4})\s+(.+)$/.exec(bet.trim())
  return m ? { team: m[1], rest: m[2] } : { team: null, rest: bet }
}
