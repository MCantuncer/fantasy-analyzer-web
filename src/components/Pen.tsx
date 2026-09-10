import { createContext, useContext, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { CSSProperties, ReactNode, RefObject } from 'react'
import { penArc, penBook, penRing, penStrike, penUnderline } from '../lib/pen'
import type { PenBook, PenKind } from '../lib/pen'
import './Pen.css'

/**
 * The house's pen (Hard Light). It writes only on a judgement, and it writes last: a ring (we called it), an
 * underline (your pick), a correction (one stroke and a word) and an arc (where a number can still land).
 * A page wrapped in `PenPage` gets at most three marks and never two of a kind: the first of each kind is
 * drawn, a later one shows its content unmarked. The ink is decoration; what it says is in the words.
 */

const Book = createContext<PenBook | null>(null)
const never = () => () => {}

/** One page: the marks inside share its limit. */
export function PenPage({ children }: { children: ReactNode }) {
  const book = useMemo(() => penBook(), [])
  return <Book.Provider value={book}>{children}</Book.Provider>
}

/** Whether this mark is one the page draws. Outside a `PenPage` every mark is. */
function usePen(kind: PenKind) {
  const book = useContext(Book)
  const id = useId()
  useLayoutEffect(() => {
    if (!book) return
    book.claim(kind, id)
    return () => book.release(kind, id)
  }, [book, kind, id])
  const get = () => (book ? book.draws(kind, id) : true)
  return useSyncExternalStore(book ? book.subscribe : never, get, get)
}

/** The size of the thing a mark is drawn round, kept as it changes. */
function useSize() {
  const ref = useRef<HTMLSpanElement>(null)
  const [size, setSize] = useState<[number, number]>([0, 0])
  useLayoutEffect(() => {
    const e = ref.current
    if (!e) return
    const read = () => {
      const w = e.offsetWidth
      const h = e.offsetHeight
      setSize((p) => (p[0] === w && p[1] === h ? p : [w, h]))
    }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(e)
    return () => ro.disconnect()
  }, [])
  return [ref, size] as const
}

interface MarkProps {
  children: ReactNode
  /** The same seed always draws the same line. */
  seed?: number
  /** The pen writes last: how long after the page arrives, in ms. */
  delay?: number
  className?: string
}

function Ink({ kind, d, delay }: { kind: PenKind; d: string; delay: number }) {
  return (
    <svg className="pen-ink" data-pen={kind} aria-hidden="true" focusable="false">
      {d && <path d={d} pathLength={1} style={{ '--pen-delay': `${delay}ms` } as CSSProperties} />}
    </svg>
  )
}

function Mark({ kind, path, children, seed = 1, delay = 0, className = '', after }: MarkProps & { kind: PenKind; path: typeof penRing; after?: ReactNode }) {
  const on = usePen(kind)
  const [ref, [w, h]] = useSize()
  return (
    <span ref={ref} className={`pen pen-${kind} ${className}`}>
      {children}
      {on && <Ink kind={kind} d={w && h ? path(w, h, seed) : ''} delay={delay} />}
      {on && after}
    </span>
  )
}

/** We called it: one loose ring round the thing. */
export function PenRing(props: MarkProps) {
  return <Mark kind="ring" path={penRing} {...props} />
}

/** Your pick: one line under it. */
export function PenUnderline(props: MarkProps) {
  return <Mark kind="underline" path={penUnderline} {...props} />
}

/** A correction: one stroke through what stood there, and the word that replaces it. */
export function PenCorrection({ word, delay = 0, ...props }: MarkProps & { word: string }) {
  return (
    <Mark
      kind="correction"
      path={penStrike}
      delay={delay}
      {...props}
      after={
        <span className="pen-word" style={{ '--pen-delay': `${delay}ms` } as CSSProperties}>
          {word}
        </span>
      }
    />
  )
}

/** Where a number can still land: an arc from one thing to another, inside the nearest positioned box.
 *  It leaves the first from its top edge and comes down onto the second. */
export function PenArc({
  from,
  to,
  seed = 1,
  delay = 0,
  bow,
}: {
  from: RefObject<Element | null>
  to: RefObject<Element | null>
  seed?: number
  delay?: number
  bow?: number
}) {
  const on = usePen('arc')
  const svg = useRef<SVGSVGElement>(null)
  const [d, setD] = useState('')
  useLayoutEffect(() => {
    if (!on) return
    const read = () => {
      const s = svg.current?.getBoundingClientRect()
      const a = from.current?.getBoundingClientRect()
      const b = to.current?.getBoundingClientRect()
      if (!s || !a || !b || !a.width || !b.width) return setD('')
      const right = b.left + b.width / 2 >= a.left + a.width / 2
      const x0 = (right ? a.right - a.width * 0.25 : a.left + a.width * 0.25) - s.left
      const x1 = (right ? b.left + b.width * 0.25 : b.right - b.width * 0.25) - s.left
      setD(penArc(x0, a.top - 3 - s.top, x1, b.top - 4 - s.top, (bow ?? 0.18) * (right ? 1 : -1), seed))
    }
    read()
    window.addEventListener('resize', read)
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read)
    if (ro && svg.current?.parentElement) ro.observe(svg.current.parentElement)
    return () => {
      window.removeEventListener('resize', read)
      ro?.disconnect()
    }
  }, [on, from, to, seed, bow])
  if (!on) return null
  return (
    <svg ref={svg} className="pen-ink pen-arc" data-pen="arc" aria-hidden="true" focusable="false">
      {d && <path d={d} pathLength={1} style={{ '--pen-delay': `${delay}ms` } as CSSProperties} />}
    </svg>
  )
}
