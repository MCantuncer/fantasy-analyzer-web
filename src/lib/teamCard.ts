import { useSyncExternalStore } from 'react'
import { fetchNbaTeam, fetchNbaTeamTonight, type LeagueRef } from '../api/client'
import type { Credentials } from './credentials'
import { playerCardApi, type CardPlayer } from './playerCard'

/**
 * The NBA team card, opened from the header search or any team name or logo (NbaTeamLink). Cards
 * stack: the opponent's card opens on top of a team's card, and Back pops one. A team already in
 * the stack is popped back to, never opened twice. A team opened from a player's card replaces it,
 * and Back brings that player's card back. A module store, like the player card's.
 */
export interface TeamEntry {
  abbrev: string
  /** Where focus was when this card opened, so closing it goes back there. */
  opener: HTMLElement | null
  /** The player whose card this one replaced: Back reopens it. */
  from: CardPlayer | null
}

let stack: readonly TeamEntry[] = []
const listeners = new Set<() => void>()

function set(next: readonly TeamEntry[]) {
  stack = next
  listeners.forEach((l) => l())
}

function focus(el: HTMLElement | null) {
  if (el?.isConnected) el.focus({ preventScroll: true })
}

/** Opens a team's card on top, or pops back to it when it is already open. */
export function openTeamCard(team: string, opts: { from?: CardPlayer | null } = {}) {
  const abbrev = team.toUpperCase()
  const at = stack.findIndex((e) => e.abbrev === abbrev)
  if (at >= 0) {
    if (at < stack.length - 1) set(stack.slice(0, at + 1))
    return
  }
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  set([...stack, { abbrev, opener, from: opts.from ?? null }])
}

/** One step back: the card below, or the player's card this one replaced. */
export function backTeamCard() {
  const top = stack[stack.length - 1]
  if (!top) return
  set(stack.slice(0, -1))
  if (top.from) playerCardApi()?.open(top.from)
  else focus(top.opener)
}

/** Closes every team card. */
export function closeTeamCard() {
  const first = stack[0]
  if (!first) return
  set([])
  focus(first.opener)
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** The team cards open now, bottom first (outside React). */
export function teamStack(): readonly TeamEntry[] {
  return stack
}

/** The team cards open, bottom first. */
export function useTeamStack(): readonly TeamEntry[] {
  return useSyncExternalStore(
    subscribe,
    () => stack,
    () => stack,
  )
}

/** The top team card's abbreviation, or null. */
export function useTeamCardOpen(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => stack[stack.length - 1]?.abbrev ?? null,
    () => null,
  )
}

// The mounted TeamCardHost while a league is open: team names are links only then (elsewhere they
// stay plain text), and a hover warms the card before the tap lands.
export interface TeamCardHostApi {
  prefetch: (abbrev: string) => void
}
let host: TeamCardHostApi | null = null
const hostListeners = new Set<() => void>()

export function setTeamCardHost(next: TeamCardHostApi | null) {
  host = next
  hostListeners.forEach((l) => l())
}

/** The team card host, or null outside a league. */
export function useTeamCardHost(): TeamCardHostApi | null {
  return useSyncExternalStore(
    (l) => {
      hostListeners.add(l)
      return () => hostListeners.delete(l)
    },
    () => host,
    () => null,
  )
}

// A team's record moves once a night: two minutes keeps a second look instant without going stale.
export function teamQuery(ref: LeagueRef, team: string, creds: Credentials | null) {
  return {
    queryKey: ['nba-team', ref.leagueId, ref.season, team.toUpperCase()],
    queryFn: () => fetchNbaTeam(ref, team, creds),
    retry: false,
    staleTime: 2 * 60_000,
  }
}

// Who plays tonight moves with the injury report and nba.com's lineups: a minute keeps it close.
export function tonightQuery(ref: LeagueRef, team: string, creds: Credentials | null) {
  return {
    queryKey: ['nba-team-tonight', ref.leagueId, ref.season, team.toUpperCase()],
    queryFn: () => fetchNbaTeamTonight(ref, team, creds),
    retry: false,
    staleTime: 60_000,
  }
}
