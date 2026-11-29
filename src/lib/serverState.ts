import { useEffect, useState } from 'react'
import { serverAnswers } from '../api/client'

/** What a long load is waiting on: not known yet, a server that answers (the load itself is slow), or
 * a server that doesn't (it is restarting, e.g. after running out of memory). */
export type ServerState = 'unknown' | 'up' | 'down'

/** How often a long load looks at the server again. */
export const SERVER_LOOK_MS = 4000

/** While ``active``, looks at the server now and every SERVER_LOOK_MS; 'unknown' when not active. */
export function useServerState(active: boolean, check: () => Promise<boolean> = serverAnswers): ServerState {
  const [state, setState] = useState<ServerState>('unknown')
  useEffect(() => {
    if (!active) {
      setState('unknown')
      return
    }
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const look = async () => {
      const ok = await check()
      if (stopped) return
      setState(ok ? 'up' : 'down')
      timer = setTimeout(look, SERVER_LOOK_MS)
    }
    void look()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [active, check])
  return state
}
