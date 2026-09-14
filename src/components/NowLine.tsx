import type { CSSProperties } from 'react'
import './NowLine.css'

/**
 * Now, on any time axis (Hard Light): one line of light, the same on every page. What is behind it has
 * happened, what is ahead has not.
 *  - live: gold, and it breathes three times after it arrives.
 *  - quiet: nothing is on, the line is cream and still.
 *  - final: it is over, the line stands still at the end of its axis.
 * Upright it fills its parent's height at the `left` the parent gives it (the parent is the axis, with
 * `position: relative`); `lying` it runs the parent's width. The words beside it are the page's own.
 */
export function NowLine({
  state = 'live',
  lying = false,
  className = '',
  style,
}: {
  state?: 'live' | 'quiet' | 'final'
  lying?: boolean
  className?: string
  style?: CSSProperties
}) {
  return <i className={`nowline${lying ? ' lying' : ''}${className ? ` ${className}` : ''}`} data-state={state} style={style} aria-hidden="true" />
}
