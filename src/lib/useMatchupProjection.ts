import { useQuery } from '@tanstack/react-query'
import { fetchMatchupProjection, retryDropped, retryDroppedDelay, type LeagueRef } from '../api/client'
import type { Credentials } from './credentials'

/**
 * Your matchup projected to its last day, shared by everything that reads it (the Projected final and
 * the Game plan): one request however many ask. ``enabled`` false asks for nothing.
 */
export function useMatchupProjection(
  leagueRef: LeagueRef | undefined,
  creds: Credentials | null,
  teamId: number | null = null,
  enabled = true,
) {
  return useQuery({
    queryKey: ['matchup-projection', leagueRef?.leagueId, leagueRef?.season, teamId, creds?.swid ?? null],
    queryFn: () => fetchMatchupProjection(leagueRef!, creds, teamId),
    enabled: enabled && !!leagueRef,
    retry: retryDropped,
    retryDelay: retryDroppedDelay,
    staleTime: 10 * 60_000,
  })
}
