import { useEffect, useState } from 'react'

/** How far the light leans toward the middle of the room when its tab is at the room's edge. */
const LEAN_DEG = 18

/**
 * Hard Light: the page under the section tabs is a room lit from the open tab. Returns a ref for the
 * room (`.room`), and keeps `--tab-x` (the open tab's centre, in the room's own pixels) and `--lean`
 * on it, so the light in styles/hard-light.css falls from the right place. A change of section flips
 * `data-beat`, which replays the light opening.
 */
export function useRoomLight(active: string | null) {
  const [room, setRoom] = useState<HTMLElement | null>(null)

  useEffect(() => {
    if (!room || active === null) return
    room.dataset.beat = room.dataset.beat === 'a' ? 'b' : 'a'
  }, [room, active])

  useEffect(() => {
    if (!room || active === null) return
    const tabs = document.querySelector<HTMLElement>('.sn-tabs')
    const place = () => {
      const tab = tabs?.querySelector<HTMLElement>('[aria-selected="true"]')
      const t = tab?.getBoundingClientRect()
      // No tab row on screen (phones): the stylesheet shows no light from above.
      if (!t || t.width === 0) return
      const r = room.getBoundingClientRect()
      const x = t.left + t.width / 2 - r.left
      // -1 at the room's left edge, 0 in the middle, 1 at its right edge
      const off = Math.max(-1, Math.min(1, (x - r.width / 2) / (r.width / 2)))
      room.style.setProperty('--tab-x', `${Math.round(x)}px`)
      // a positive lean swings the light to the right, so a tab on the left lights the middle of the room
      room.style.setProperty('--lean', `${Math.round(-off * LEAN_DEG)}deg`)
    }
    place()
    let live = true
    document.fonts?.ready.then(() => live && place())
    window.addEventListener('resize', place)
    tabs?.addEventListener('scroll', place, { passive: true })
    // Tabs can arrive after the room (once the league loads).
    const seen = tabs && typeof MutationObserver !== 'undefined' ? new MutationObserver(place) : null
    if (tabs) seen?.observe(tabs, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected'] })
    return () => {
      live = false
      window.removeEventListener('resize', place)
      tabs?.removeEventListener('scroll', place)
      seen?.disconnect()
    }
  }, [room, active])

  return setRoom
}
