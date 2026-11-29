import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useServerState } from '../lib/serverState'
import { startScene } from '../lib/waitingScene'
import type { WaitingScene } from '../lib/waitingScene'
import './Waiting.css'

/** A wait says nothing until it runs this long. */
const SLOW_MS = 6_000
/** Past this the server is not coming back on its own: say so instead of counting on. */
export const GIVE_UP_SECONDS = 90

function useSeconds() {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const start = Date.now()
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000)
    return () => clearInterval(id)
  }, [])
  return seconds
}

/**
 * A page that is waiting for its data (Hard Light). The room stands as it will stand and its light is not on
 * yet: shots rise from the floor, each from further out, into the page's lamp, and the last one gets the pen
 * ring (lib/waitingScene). No words while the wait is short. A long one says the one real fact, what it is
 * waiting on and for how long; after 90 seconds, that the server isn't answering, with the way to try again.
 * Screen readers hear one status line.
 */
export function Waiting({ label, className = '' }: { label: string; className?: string }) {
  const stage = useRef<HTMLDivElement>(null)
  const retry = useRef<HTMLButtonElement>(null)
  const scene = useRef<WaitingScene | null>(null)
  const seconds = useSeconds()
  const slow = seconds * 1000 >= SLOW_MS
  const down = seconds >= GIVE_UP_SECONDS
  const server = useServerState(slow && !down)

  useLayoutEffect(() => {
    if (!stage.current) return
    const s = startScene(stage.current)
    scene.current = s
    return () => s.land()
  }, [])

  // the fact line is one more thing the flights go round
  useLayoutEffect(() => {
    if (down) scene.current?.fail(retry.current)
    else if (slow) scene.current?.relay()
  }, [slow, down])

  return (
    <div ref={stage} className={`wt ${className}`} aria-busy="true">
      <span className="sr-only" role="status">
        {label}
      </span>
      {slow && !down && (
        <p className="wt-fact" role="status">
          <i className="wt-mk" aria-hidden="true" />
          <span>
            {server === 'down' ? 'The server is restarting · back in under a minute' : server === 'up' ? 'Still loading' : 'Reaching the server'}
          </span>
          <span className="tnum wt-s">{seconds}s</span>
        </p>
      )}
      {down && (
        <>
          <p className="wt-fact" role="alert">
            <i className="wt-mk wt-mk-miss" aria-hidden="true" />
            <span>The server isn't answering right now</span>
          </p>
          <button ref={retry} type="button" className="secondary wt-retry" onClick={() => window.location.reload()}>
            Try again
          </button>
        </>
      )}
    </div>
  )
}
