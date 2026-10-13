import type { MouseEvent, ReactNode } from 'react'
import { openTeamCard, useTeamCardHost } from '../lib/teamCard'
import { teamByAbbrev, teamName } from '../lib/teamSearch'
import { TeamLogo } from './PlayerHead'
import './NbaTeamLink.css'

/**
 * Any NBA team's name or logo, opening its team card (Can 2026-12-01: "click team name too, as we
 * do for players"). At rest it adds nothing; hover or focus brings the name to full ink and draws a
 * line of light from the logo; a press dips the logo. Outside a league (no card to open) it is
 * plain text. Never put one inside another button: the row's own detail gets the link instead.
 */
export function NbaTeamLink({
  abbrev,
  logo = 0,
  children,
  className = '',
  onOpen,
  label,
}: {
  abbrev: string | null | undefined
  /** Logo size in px; 0 for none. */
  logo?: number
  /** What the link reads; the team's full name by default. Leave empty with a logo for a bare logo. */
  children?: ReactNode
  className?: string
  /** Instead of opening the card here (the player card closes itself first). */
  onOpen?: (abbrev: string) => void
  /** The accessible name, when the visible text is short ("vs ATL"). */
  label?: string
}) {
  const host = useTeamCardHost()
  const team = teamByAbbrev(abbrev)
  const text = children === undefined ? (team ? teamName(team) : abbrev) : children
  if (!abbrev || !team || !host) {
    return (
      <span className={`ntl-plain ${className}`}>
        {logo > 0 && <TeamLogo abbrev={abbrev} size={logo} />}
        {text}
      </span>
    )
  }
  const bare = text === null || text === ''
  const open = (e: MouseEvent) => {
    e.stopPropagation()
    if (onOpen) onOpen(team.abbrev)
    else openTeamCard(team.abbrev)
  }
  return (
    <button
      type="button"
      className={`ntl${bare ? ' ntl-bare' : ''} ${className}`}
      aria-haspopup="dialog"
      aria-label={label ?? (bare ? `${teamName(team)}, team card` : undefined)}
      onClick={open}
      onPointerEnter={() => host.prefetch(team.abbrev)}
      onPointerDown={() => host.prefetch(team.abbrev)}
    >
      {logo > 0 && (
        <span className="ntl-logo">
          <TeamLogo abbrev={team.abbrev} size={logo} fallback />
        </span>
      )}
      {!bare && <span className="ntl-name">{text}</span>}
    </button>
  )
}
