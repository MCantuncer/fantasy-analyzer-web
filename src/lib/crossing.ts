/**
 * Trade Park's crossing light: a player in the deal sends a beam from his wall to the centre seam, and the
 * seam is lit between the highest and the lowest beam, so the light runs from one wall to the other. There is
 * something to cross only when both walls have a player in the deal.
 */
export function crossing(give: number[], get: number[]): { top: number; bottom: number } | null {
  if (give.length === 0 || get.length === 0) return null
  const ys = [...give, ...get]
  return { top: Math.min(...ys), bottom: Math.max(...ys) }
}

/** The middle of each element, measured down from `from`'s top edge. */
const middles = (els: Iterable<Element>, from: number) =>
  [...els].map((e) => {
    const r = e.getBoundingClientRect()
    return r.top + r.height / 2 - from
  })

/**
 * Measure the deal on a trading table and set the lit stretch of its seam (`--cross-top`, `--cross-bottom`
 * and `data-cross` on `.tt-mid`). Returns the way to stop following the table's size.
 */
export function followCrossing(table: HTMLElement): () => void {
  const mid = table.querySelector<HTMLElement>('.tt-mid')
  if (!mid) return () => {}
  const measure = () => {
    const from = mid.getBoundingClientRect().top
    const span = crossing(
      middles(table.querySelectorAll('.park-row.park-in'), from),
      middles(table.querySelectorAll('.park-get .park-card'), from),
    )
    mid.toggleAttribute('data-cross', !!span)
    if (span) {
      mid.style.setProperty('--cross-top', `${span.top}px`)
      mid.style.setProperty('--cross-bottom', `${span.bottom}px`)
    }
  }
  measure()
  const sized = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null
  sized?.observe(table)
  return () => {
    sized?.disconnect()
    mid.removeAttribute('data-cross')
  }
}
