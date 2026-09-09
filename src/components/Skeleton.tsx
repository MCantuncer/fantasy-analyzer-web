import './Skeleton.css'

/**
 * A grey placeholder block for one piece inside a page that is already up (a row, a number, a small panel).
 * A whole page waiting for its data shows `Waiting` instead.
 */
export function Bone({ w = '100%', h = 12, round = false, className = '' }: { w?: number | string; h?: number; round?: boolean; className?: string }) {
  return <span className={`sk-bone${round ? ' sk-round' : ''} ${className}`} style={{ width: w, height: h }} aria-hidden="true" />
}
