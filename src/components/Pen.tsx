import { createContext, useContext, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { CSSProperties, ReactNode, RefObject } from 'react'
import { penArc, penBook, penHook, penRing, penStrike, penUnderline } from '../lib/pen'
import type { PenBook, PenKind } from '../lib/pen'
import './Pen.css'

/**
 * The house's pen (Hard Light). It writes only on a judgement, and it writes last: a ring (we called it), an
 * underline (your pick), a correction (one stroke and a word) and an arc (where a number can still land).
 * A page wrapped in `PenPage` gets at most three marks and never two of a kind: the first of each kind is
 * drawn, a later one shows its content unmarked. The ink is decoration; what it says is in the words.
 */

/** The shortest arc worth drawing between two stacked things, in px. */
const STROKE = 18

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
 *  Side by side, it leaves the first from its top edge and comes down onto the second. One above the
 *  other (a lane of the stage), it leaves the side of the first that faces the second, bows out to the
 *  right by at most 22px and stops just short of the second; two things closer than a short stroke get no arc. */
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
      const ax = a.left + a.width / 2
      const bx = b.left + b.width / 2
      const up = b.bottom <= a.top
      if (bow == null && (up || b.top >= a.bottom) && Math.abs(bx - ax) < Math.max(a.width, b.width) / 2) {
        const y0 = up ? a.top - 3 : a.bottom + 3
        const y1 = up ? b.bottom + 4 : b.top - 4
        const len = Math.abs(y1 - y0)
        if (len < STROKE) return setD('')
        const out = Math.min(22, s.width * 0.42) / len
        return setD(penArc(ax + 2 - s.left, y0 - s.top, bx + 5 - s.left, y1 - s.top, up ? -out : out, seed))
      }
      const right = bx >= ax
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

/**
 * Left out: one stroke that rings an empty seat and hooks to the one who should have sat in it, with its
 * word riding the stroke. It is the page's ring. The three things are refs inside the nearest positioned
 * box; `mark` is the figure the seat went without (his points), which the stroke runs under when he stands
 * below the seat. The ink and the word are decoration: the row itself says it in words.
 */
export function PenHook({
  seat,
  face,
  mark,
  word,
  delay = 0,
}: {
  seat: RefObject<Element | null>
  face: RefObject<Element | null>
  mark: RefObject<Element | null>
  word: string
  delay?: number
}) {
  const on = usePen('ring')
  const svg = useRef<SVGSVGElement>(null)
  const label = useRef<HTMLElement>(null)
  const [at, setAt] = useState<ReturnType<typeof penHook> | null>(null)
  useLayoutEffect(() => {
    if (!on) return
    const read = () => {
      const s = svg.current?.getBoundingClientRect()
      const [a, b, c] = [seat, face, mark].map((r) => r.current?.getBoundingClientRect())
      if (!s || !a || !b || !c || !a.width || !b.width) return setAt(null)
      const box = (r: DOMRect) => ({ left: r.left - s.left, top: r.top - s.top, width: r.width, height: r.height })
      const next = penHook(box(a), box(b), box(c), label.current?.offsetWidth ?? 0, label.current?.offsetHeight ?? 0)
      setAt((p) => (p && p.d === next.d && p.x === next.x && p.y === next.y ? p : next))
    }
    read()
    window.addEventListener('resize', read)
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read)
    if (ro && svg.current?.parentElement) ro.observe(svg.current.parentElement)
    return () => {
      window.removeEventListener('resize', read)
      ro?.disconnect()
    }
  }, [on, seat, face, mark, word])
  if (!on) return null
  const style = { '--pen-delay': `${delay}ms` } as CSSProperties
  return (
    <>
      <svg ref={svg} className="pen-ink pen-hook" data-pen="ring" aria-hidden="true" focusable="false">
        {at && <path d={at.d} pathLength={1} style={style} />}
      </svg>
      <b
        ref={label}
        className="pen-hookword"
        aria-hidden="true"
        style={{ ...style, left: at?.x ?? 0, top: at?.y ?? 0, visibility: at ? undefined : 'hidden', '--pen-lean': `${at?.lean ?? 0}deg` } as CSSProperties}
      >
        {word}
      </b>
    </>
  )
}
