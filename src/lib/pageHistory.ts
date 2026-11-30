import { useSyncExternalStore } from 'react'

// COURT's pages live in one URL (?league=…&tab=…&film=…), so without help the browser has a single
// history entry for the whole visit and its Back button leaves the site. Here each page someone
// moves to (a tab, a league, Film Room, Our Estimates) gets its own entry, so Back and Forward
// step through them; everything else (a season filled in, a page's own picks) edits the entry in place.

/** How long after a tap its URL change still counts as moving to a new page. */
const NAV_WINDOW_MS = 1000

/**
 * Where a page was opened from, when a link inside another page opened it (the Game plan's arrow,
 * "View moves"): the page left and, when the link sat in a named part of it, that part. The
 * history entry carries it, so the way back (Doorlight) survives a reload and returns with Back
 * and Forward. A tab tap opens a page from nowhere in particular: no ``from``.
 */
export interface EntryFrom {
  /** The page left, as the section nav names it ("League"). */
  page: string
  /** The part of that page the link sat in ("Game plan"). */
  section?: string
  /** The section nav id of the page left, so its tab can keep an ember. */
  tab?: string
  /** The address of the page left (filled in when the entry is made), the door's link. */
  url?: string
}

let navAt = Number.NEGATIVE_INFINITY
let navTop = true
let navFrom: EntryFrom | null = null

/**
 * Call when the visitor asks for another page; the next URL write gets its own history entry and
 * the new page opens at its top (a page that lands on something scrolls there after that).
 * `keepScroll` leaves the scroll alone, for a switch made from inside the page itself. ``from``
 * names the page (and part) whose link asked, for the way back.
 */
export function markNavigation({
  keepScroll = false,
  from = null,
}: { keepScroll?: boolean; from?: EntryFrom | null } = {}) {
  navAt = Date.now()
  navTop = !keepScroll
  navFrom = from
}

/** The ``from`` a history entry carries, or null. */
export function entryFrom(state: unknown): EntryFrom | null {
  if (!state || typeof state !== 'object') return null
  const f = (state as { from?: unknown }).from
  if (!f || typeof f !== 'object' || typeof (f as EntryFrom).page !== 'string') return null
  const { page, section, tab, url } = f as EntryFrom
  return {
    page,
    ...(typeof section === 'string' ? { section } : {}),
    ...(typeof tab === 'string' ? { tab } : {}),
    ...(typeof url === 'string' && url.startsWith('/') ? { url } : {}),
  }
}

// Who wants to hear when the entry on screen changes (a push here, or Back/Forward).
const listeners = new Set<() => void>()
let version = 0
const changed = () => {
  version++
  listeners.forEach((l) => l())
}

/** Subscribe to the entry on screen changing (for useSyncExternalStore); the snapshot is ``entryVersion``. */
export function onEntryChange(listener: () => void) {
  if (listeners.size === 0) window.addEventListener('popstate', changed)
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) window.removeEventListener('popstate', changed)
  }
}

export const entryVersion = () => version

/** The page on screen was opened by a link inside another page: where from, else null. */
export function useEntryFrom(): EntryFrom | null {
  useSyncExternalStore(onEntryChange, entryVersion)
  return entryFrom(window.history.state)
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
  const from = navFrom
  navAt = Number.NEGATIVE_INFINITY
  navFrom = null
  const here = window.location.pathname + window.location.search
  const next = new URL(url, window.location.href)
  if (fresh && next.pathname + next.search !== here) {
    const state = window.history.state
    window.history.replaceState({ ...(state && typeof state === 'object' ? state : {}), scrollY: window.scrollY }, '')
    window.history.pushState(from ? { from: { ...from, url: here } } : null, '', url)
    if (navTop) window.scrollTo({ top: 0 })
    changed()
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
