import { useEffect, useState } from 'react'

/** How long Crazy 1's loading scene stays after the calls land, giving way to the World under it. */
export const CRAZY_LOADING_LEAVE_MS = 560

/** True while `on`, and for `ms` after it turns off (so a leaving part can finish its exit). */
export function useLinger(on: boolean, ms: number) {
  const [held, setHeld] = useState(on)
  useEffect(() => {
    if (on) {
      setHeld(true)
      return
    }
    const t = window.setTimeout(() => setHeld(false), ms)
    return () => window.clearTimeout(t)
  }, [on, ms])
  return on || held
}
