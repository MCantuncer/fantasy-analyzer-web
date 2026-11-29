/**
 * Everything is linked (Hard Light). A thing on the page says which keys it lives under (`data-k`), and a
 * thing you can point at says which keys it lights (`data-h`). Pointing at one keeps every element that
 * shares a key lit and lets the other keyed things step back (styles/hard-light.css). With a mouse that is
 * hovering; on a touch screen a tap lights and a tap elsewhere, or on the same thing, lets go.
 */

/** The key of a scoring category, shared by every place the category shows. */
export const catKey = (category: string) => `cat:${category}`

/** A thing that lives under these keys: it stays lit when one of them is pointed at anywhere on the page. */
export function lives(...keys: string[]) {
  return { 'data-k': keys.join(' ') }
}

/** A thing that lives under these keys and, pointed at, lights them everywhere. */
export function linked(...keys: string[]) {
  const k = keys.join(' ')
  return { 'data-k': k, 'data-h': k }
}

/** Pointing has to rest this long before the page answers, so crossing it with the mouse lights nothing. */
const DWELL_MS = 90
/** A gap between two linked things is crossed without letting go. */
const GRACE_MS = 70
/** A tap on one of these is that control's own business, not pointing. */
const CONTROLS = 'a, button, input, select, textarea, summary, label, [role="button"], [role="tab"]'

const select = (key: string) => `[data-k~="${key.replace(/["\\]/g, '\\$&')}"]`

function keysAt(target: EventTarget | null): string[] {
  const el = target instanceof Element ? target.closest('[data-h]') : null
  return el?.getAttribute('data-h')?.split(/\s+/).filter(Boolean) ?? []
}

/** Start listening, once for the whole app. Returns the way to stop. */
export function startLinking(): () => void {
  const root = document.documentElement
  let lit = ''
  let hot: Element[] = []
  let timer = 0
  let touch = false

  const set = (keys: string[]) => {
    window.clearTimeout(timer)
    const next = keys.join(' ')
    if (next === lit) return
    lit = next
    for (const e of hot) e.removeAttribute('data-hot')
    hot = keys.length ? [...document.querySelectorAll(keys.map(select).join(','))] : []
    for (const e of hot) e.setAttribute('data-hot', '')
    root.toggleAttribute('data-linking', hot.length > 0)
  }
  const soon = (keys: string[], ms: number) => {
    window.clearTimeout(timer)
    if (keys.join(' ') !== lit) timer = window.setTimeout(() => set(keys), ms)
  }
  const letGo = () => set([])

  const over = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return
    const keys = keysAt(e.target)
    // already pointing: the next thing answers at once
    if (keys.length) soon(keys, lit ? 0 : DWELL_MS)
    else soon([], GRACE_MS)
  }
  const down = (e: PointerEvent) => {
    touch = e.pointerType === 'touch'
    // a press is an action of its own, and what it opens must not come up dimmed
    if (!touch) letGo()
  }
  const tap = (e: MouseEvent) => {
    if (!touch) return
    const keys = e.target instanceof Element && e.target.closest(CONTROLS) ? [] : keysAt(e.target)
    set(keys.join(' ') === lit ? [] : keys)
  }

  document.addEventListener('pointerover', over)
  document.addEventListener('pointerdown', down)
  document.addEventListener('click', tap)
  document.addEventListener('keydown', letGo)
  root.addEventListener('pointerleave', letGo)
  window.addEventListener('blur', letGo)
  return () => {
    letGo()
    document.removeEventListener('pointerover', over)
    document.removeEventListener('pointerdown', down)
    document.removeEventListener('click', tap)
    document.removeEventListener('keydown', letGo)
    root.removeEventListener('pointerleave', letGo)
    window.removeEventListener('blur', letGo)
  }
}
