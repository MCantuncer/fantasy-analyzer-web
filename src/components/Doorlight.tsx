import { ArrowLeft } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useEntryFrom } from '../lib/pageHistory'
import './Doorlight.css'

/** Phones: the door stands at the left wall above the bottom bar (same breakpoint as the bar). */
const PHONE = '(max-width: 640px)'
/** How long a landing's own scroll may run before scrolling counts as the visitor's. */
const SETTLE_MS = 1200

function usePhone() {
  const [phone, setPhone] = useState(() => window.matchMedia?.(PHONE).matches ?? false)
  useEffect(() => {
    const m = window.matchMedia?.(PHONE)
    if (!m) return
    const on = () => setPhone(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return phone
}

/** Phones: scrolling down folds the door to its edge and arrow; scrolling up or reaching the end opens it. */
function useFolded(active: boolean) {
  const [folded, setFolded] = useState(false)
  useEffect(() => {
    setFolded(false)
    if (!active) return
    let last = window.scrollY
    // The page may still be gliding to what the link landed on: only the visitor's own scrolling folds it.
    let calm = false
    const settle = window.setTimeout(() => {
      calm = true
      last = window.scrollY
    }, SETTLE_MS)
    const onScroll = () => {
      if (!calm) return
      const y = window.scrollY
      const end = y + window.innerHeight >= document.documentElement.scrollHeight - 24
      if (end || y < last - 4) setFolded(false)
      else if (y > last + 4) setFolded(true)
      last = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.clearTimeout(settle)
      window.removeEventListener('scroll', onScroll)
    }
  }, [active])
  return folded
}

/**
 * Doorlight: the way back to the page a link came from. The room you left keeps its light on,
 * and it comes in through a door in the left wall naming that room (and the part you pressed).
 * Taking it is the browser's Back, so Forward still works. Desktop: in the top bar after the
 * league; phones: at the left wall above the bottom bar.
 */
export function Doorlight() {
  const from = useEntryFrom()
  const phone = usePhone()
  const open = from !== null
  const folded = useFolded(phone && open)

  // Toasts on a phone stand above the door while it is there.
  useEffect(() => {
    if (!open || !phone) return
    document.documentElement.setAttribute('data-door', '')
    return () => document.documentElement.removeAttribute('data-door')
  }, [open, phone])

  if (!from) return null
  const name = from.section ? `Back to ${from.page}, ${from.section}` : `Back to ${from.page}`
  const door = (
    <nav className={phone ? 'door door-phone' : 'door door-bar'} data-folded={folded ? '' : undefined} aria-label="Return">
      <a
        className="door-link"
        href={from.url ?? '/'}
        aria-label={name}
        title={phone ? undefined : name}
        onClick={(e) => {
          // A new tab or window (middle click, ⌘/Ctrl) opens the page left by its address.
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
          e.preventDefault()
          window.history.back()
        }}
      >
        <ArrowLeft className="door-arrow" size={phone ? 20 : 18} weight="bold" aria-hidden="true" />
        <span className="door-words" aria-hidden="true">
          <span className="door-page">{from.page}</span>
          {from.section && <span className="door-part">{from.section}</span>}
        </span>
      </a>
    </nav>
  )
  return phone ? createPortal(door, document.body) : door
}
