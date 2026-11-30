// COURT's pages live in one URL (?league=…&tab=…&film=…), so without help the browser has a single
// history entry for the whole visit and its Back button leaves the site. Here each page someone
// moves to (a tab, a league, Film Room, Our Estimates) gets its own entry, so Back and Forward
// step through them; everything else (a season filled in, a page's own picks) edits the entry in place.

/** How long after a tap its URL change still counts as moving to a new page. */
const NAV_WINDOW_MS = 1000

let navAt = Number.NEGATIVE_INFINITY
let navTop = true

/**
 * Call when the visitor asks for another page; the next URL write gets its own history entry and
 * the new page opens at its top (a page that lands on something scrolls there after that).
 * `keepScroll` leaves the scroll alone, for a switch made from inside the page itself.
 */
export function markNavigation({ keepScroll = false }: { keepScroll?: boolean } = {}) {
  navAt = Date.now()
  navTop = !keepScroll
}

/** The scroll position saved with a history entry when the visitor left it, or null. */
export function savedScroll(state: unknown): number | null {
  if (!state || typeof state !== 'object') return null
  const y = (state as { scrollY?: unknown }).scrollY
  return typeof y === 'number' && Number.isFinite(y) && y >= 0 ? y : null
}

/**
 * Puts the page's URL (`?…`, or the bare path) in the address bar. Right after
 * `markNavigation()` a different URL is a new history entry, and the entry being left keeps its
 * scroll position so coming Back lands where the visitor was. Otherwise the entry is replaced.
 */
export function writePageUrl(url: string) {
  const fresh = Date.now() - navAt < NAV_WINDOW_MS
  navAt = Number.NEGATIVE_INFINITY
  const here = window.location.pathname + window.location.search
  const next = new URL(url, window.location.href)
  if (fresh && next.pathname + next.search !== here) {
    const state = window.history.state
    window.history.replaceState({ ...(state && typeof state === 'object' ? state : {}), scrollY: window.scrollY }, '')
    window.history.pushState(null, '', url)
    if (navTop) window.scrollTo({ top: 0 })
    return
  }
  window.history.replaceState(window.history.state, '', url)
}

/** After Back or Forward has rendered the page, scroll to where the visitor was on it (top when new). */
export function restoreScroll(state: unknown) {
  const y = savedScroll(state) ?? 0
  // Two frames: the first commits the restored page, the second has its height laid out.
  requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo({ top: y })))
}
