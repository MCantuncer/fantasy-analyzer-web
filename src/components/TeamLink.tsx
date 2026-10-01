import type { ReactNode } from 'react'
import { openManagerCard, useManagerCardHosted } from '../lib/managerCard'
import './TeamLink.css'

/**
 * A fantasy team's name that opens its team & manager card, the way a player's name opens the
 * player card. Outside a league (no card host) it stays plain text.
 */
export function TeamLink({
  teamId,
  children,
  className = '',
}: {
  teamId: number | null | undefined
  children: ReactNode
  className?: string
}) {
  const hosted = useManagerCardHosted()
  if (!hosted || teamId == null) return <span className={className || undefined}>{children}</span>
  return (
    <button
      type="button"
      className={className ? `tl ${className}` : 'tl'}
      onClick={(e) => {
        e.stopPropagation()
        openManagerCard(teamId)
      }}
    >
      {children}
    </button>
  )
}
