// The layout checker. `auditPage` runs inside the browser and returns what a person would see as broken:
// text covered by another box, two texts drawn over each other, text cut off by its box, text pushed past
// the screen's edge, and a page wider than the screen. Text only: decoration overlapping decoration is
// left alone, and so is anything a person can scroll to or that sits under the page's own pinned bars.
//
// An element (or its subtree) can opt out with data-e2e-ok="overlap" or "clip" when the overlap or cut is the
// design (say, a name fading under a pinned column on purpose).

export type IssueKind = 'covered' | 'text-overlap' | 'clipped' | 'off-screen' | 'too-wide'

export interface Issue {
  kind: IssueKind
  /** A short path to the element, e.g. `div.kw-hang > div.kw-pk > b`. */
  where: string
  /** The text that is hidden, cut or overlapped. */
  text: string
  /** What covers or overlaps it, when something does. */
  by?: string
  byText?: string
  /** Where on the page (document coordinates), for marking the screenshot. */
  box: { x: number; y: number; w: number; h: number }
}

/** Runs in the page. Self-contained: no imports, no closures over test code. */
export function auditPage(): Issue[] {
  const issues: Issue[] = []
  const vw = document.documentElement.clientWidth
  const vh = window.innerHeight
  const sx = () => window.scrollX
  const sy = () => window.scrollY

  type R = { l: number; t: number; r: number; b: number }
  const rr = (d: DOMRect): R => ({ l: d.left, t: d.top, r: d.right, b: d.bottom })
  const inter = (a: R, b: R): R | null => {
    const l = Math.max(a.l, b.l)
    const t = Math.max(a.t, b.t)
    const r = Math.min(a.r, b.r)
    const bt = Math.min(a.b, b.b)
    return r > l && bt > t ? { l, t, r, b: bt } : null
  }
  const docBox = (x: R) => ({ x: Math.round(x.l + sx()), y: Math.round(x.t + sy()), w: Math.round(x.r - x.l), h: Math.round(x.b - x.t) })

  const name = (el: Element) => {
    const cls = [...el.classList].filter((c) => !/^(num|is-|has-)/.test(c)).slice(0, 2)
    return el.tagName.toLowerCase() + (cls.length ? '.' + cls.join('.') : '')
  }
  const where = (el: Element) => {
    const parts: string[] = []
    for (let e: Element | null = el; e && e !== document.body && parts.length < 4; e = e.parentElement) parts.unshift(name(e))
    return parts.join(' > ')
  }
  const snip = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 60)
  const okFor = (el: Element, what: string) => !!el.closest(`[data-e2e-ok~="${what}"]`)

  const cs = new Map<Element, CSSStyleDeclaration>()
  const style = (el: Element) => {
    let s = cs.get(el)
    if (!s) cs.set(el, (s = getComputedStyle(el)))
    return s
  }
  const alpha = (color: string) => {
    if (color === 'transparent') return 0
    const m = color.match(/rgba?\(([^)]+)\)/) ?? color.match(/color\([^ ]+ ([^)]+)\)/)
    if (!m) return 1
    const parts = m[1].split(/[\s,/]+/).filter(Boolean)
    return parts.length >= 4 ? parseFloat(parts[3]) : 1
  }
  const opacity = (el: Element) => {
    let o = 1
    for (let e: Element | null = el; e; e = e.parentElement) o *= parseFloat(style(e).opacity || '1')
    return o
  }
  const srOnly = (el: Element) => {
    for (let e: Element | null = el; e; e = e.parentElement) {
      const s = style(e)
      if (s.clip === 'rect(0px, 0px, 0px, 0px)' || s.clipPath === 'inset(50%)') return true
      const r = e.getBoundingClientRect()
      if (s.position === 'absolute' && r.width <= 1 && r.height <= 1) return true
    }
    return false
  }

  /** The ancestors that cut what overflows them. */
  const clippers = (el: Element) => {
    const out: { el: Element; x: string; y: string }[] = []
    let fixed = false
    for (let e = el.parentElement; e && e !== document.documentElement; e = e.parentElement) {
      const s = style(e)
      if (s.overflowX !== 'visible' || s.overflowY !== 'visible') out.push({ el: e, x: s.overflowX, y: s.overflowY })
      if (s.position === 'fixed') fixed = true
    }
    return { out, fixed }
  }

  /** The page's own pinned layer an element sits in (top bar, bottom dock, a sheet, a toast), or null for the
   *  page itself. Sticky inside a scroller is part of the content, not a layer. */
  const pinOf = (el: Element): Element | null => {
    let found: Element | null = null
    for (let e: Element | null = el; e; e = e.parentElement) {
      const s = style(e)
      if (s.position === 'fixed') found = e
      else if (s.position === 'sticky') {
        let scroller: Element | null = e.parentElement
        while (scroller && scroller !== document.documentElement) {
          const ss = style(scroller)
          if (/(auto|scroll|hidden)/.test(ss.overflowX + ss.overflowY)) break // clip makes no scroller
          scroller = scroller.parentElement
        }
        if (!scroller || scroller === document.documentElement || scroller === document.body) found = e
      }
    }
    return found
  }
  // Every element with its own words on screen, and the boxes of those words.
  interface T {
    el: Element
    text: string
    rects: R[]
    seen: R[] // the parts not cut away by a clipping ancestor
    fixed: boolean
    pinned: Element | null // the page's own pinned layer it is in (top bar, dock, sheet, toast)
    scrollerX: boolean // inside something that scrolls sideways
  }
  const texts: T[] = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  const byEl = new Map<Element, Text[]>()
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n as Text
    if (!t.data.trim() || !t.parentElement) continue
    const p = t.parentElement
    if (p.closest('script,style,noscript,template,title,svg defs')) continue
    byEl.set(p, [...(byEl.get(p) ?? []), t])
  }
  for (const [el, nodes] of byEl) {
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true })) continue
    if (srOnly(el) || opacity(el) < 0.25 || alpha(style(el).color) < 0.25) continue
    const rects: R[] = []
    for (const t of nodes) {
      const range = document.createRange()
      range.selectNodeContents(t)
      for (const d of range.getClientRects()) if (d.width > 1 && d.height > 1) rects.push(rr(d))
    }
    if (!rects.length) continue
    const { out, fixed } = clippers(el)
    let seen: R[] = rects
    const scrollerX = out.some((c) => c.x === 'auto' || c.x === 'scroll')
    for (const c of out) {
      const box = rr(c.el.getBoundingClientRect())
      // cut sideways or up and down, as that ancestor does
      const cut: R = {
        l: c.x === 'visible' ? -1e9 : box.l,
        r: c.x === 'visible' ? 1e9 : box.r,
        t: c.y === 'visible' ? -1e9 : box.t,
        b: c.y === 'visible' ? 1e9 : box.b,
      }
      seen = seen.map((s) => inter(s, cut)).filter((s): s is R => !!s)
    }
    texts.push({ el, text: nodes.map((n) => n.data).join(' '), rects, seen, fixed, pinned: pinOf(el), scrollerX })
  }

  // ---- text cut off by its own box or a box around it (a hidden overflow; ellipsis and line clamps are meant)
  const meant = (el: Element) => {
    for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) {
      const s = style(e)
      if (s.textOverflow === 'ellipsis' || s.webkitLineClamp !== 'none' || (s as unknown as { lineClamp?: string }).lineClamp === 'auto') return true
      if (s.overflowX !== 'visible' || s.overflowY !== 'visible') break
    }
    return false
  }
  for (const t of texts) {
    if (!t.seen.length || okFor(t.el, 'clip') || meant(t.el)) continue // wholly hidden is a closed drawer, not a cut
    const { out } = clippers(t.el)
    // also the element's own hidden overflow
    const own = style(t.el)
    const boxes = [...(own.overflowX === 'hidden' || own.overflowX === 'clip' || own.overflowY === 'hidden' || own.overflowY === 'clip' ? [{ el: t.el, x: own.overflowX, y: own.overflowY }] : []), ...out]
    cut: for (const c of boxes) {
      if (c.x === 'auto' || c.x === 'scroll') break // the reader can scroll to the rest
      const cs = style(c.el)
      if ((cs.maskImage || cs.webkitMaskImage || 'none') !== 'none') continue // an edge fade says "there's more"
      const box = rr(c.el.getBoundingClientRect())
      for (const r of t.rects) {
        const h = r.b - r.t
        const cutX = (c.x === 'hidden' || c.x === 'clip') && (box.l - r.l > 2 || r.r - box.r > 2)
        const cutY = (c.y === 'hidden' || c.y === 'clip') && (box.t - r.t > Math.max(4, h * 0.3) || r.b - box.b > Math.max(4, h * 0.3))
        // a line wholly outside the box is another page of a pager, not a cut
        if ((cutX || cutY) && inter(r, box)) {
          issues.push({ kind: 'clipped', where: where(t.el), text: snip(t.text), by: where(c.el), box: docBox(r) })
          break cut
        }
      }
    }
  }

  // ---- text past the screen's edge, where no scroll can bring it back
  for (const t of texts) {
    if (t.scrollerX) continue
    for (const r of t.seen) {
      const past = r.l < -2 || r.r > vw + 2
      const onScreen = r.r > 0 && r.l < vw
      if (past && onScreen) {
        issues.push({ kind: 'off-screen', where: where(t.el), text: snip(t.text), box: docBox(r) })
        break
      }
    }
  }

  // ---- text covered by another box (checked where it is on screen now; the test scrolls the page through)
  /** Whether anything between `hit` and `stop` paints over the point (x, y): a background, a picture, a drawn
   *  shape, or its own words there. An empty box over the text (a whole-row button) hides nothing. */
  const solid = (hit: Element, stop: Element | null, x: number, y: number) => {
    if (opacity(hit) < 0.05) return false // an invisible control laid over its label (a styled select)
    for (let e: Element | null = hit; e && e !== stop; e = e.parentElement) {
      if (/^(IMG|CANVAS|VIDEO|img)$/.test(e.tagName)) return true
      if (e instanceof SVGElement && !(e instanceof SVGSVGElement) && e === hit) return true // a drawn shape
      const s = style(e)
      if (alpha(s.backgroundColor) > 0.35 || s.backgroundImage !== 'none') return true
      for (const n of e.childNodes) {
        if (n.nodeType !== 3 || !n.textContent?.trim()) continue
        const range = document.createRange()
        range.selectNodeContents(n)
        for (const d of range.getClientRects()) if (x >= d.left && x <= d.right && y >= d.top && y <= d.bottom) return true
      }
    }
    return false
  }
  const common = (a: Element, b: Element) => {
    for (let e: Element | null = a; e; e = e.parentElement) if (e.contains(b)) return e
    return null
  }
  /** A column pinned inside a sideways scroller (sticky) may hide what slides under it, but cleanly: it must
   *  hide the whole card the text sits on. A pin shorter than the card, or a card half beside the pin, is broken. */
  const cleanPin = (hit: Element, text: Element) => {
    let pin: Element | null = null
    for (let e: Element | null = hit; e; e = e.parentElement) {
      if (e.contains(text)) return false
      if (style(e).position === 'sticky') {
        pin = e
        break
      }
    }
    if (!pin) return false
    const stop = common(pin, text)
    let card: Element = text
    for (let e: Element | null = text; e && e !== stop; e = e.parentElement) {
      const s = style(e)
      if (alpha(s.backgroundColor) > 0.35 || s.backgroundImage !== 'none' || parseFloat(s.borderTopWidth) > 0) card = e
    }
    const p = pin.getBoundingClientRect()
    const c = rr(card.getBoundingClientRect())
    if (p.top > c.t + 1 || p.bottom < c.b - 1) return false // the card peeks out above or below the pin
    // ...and beside it: at rest, whatever of the card the scroller shows must all be under the pin. A card cut in
    // two by the pin's edge (half showing, half under) is a broken board, not a pinned column.
    let scroller: Element | null = pin.parentElement
    while (scroller && !/(auto|scroll|hidden)/.test(style(scroller).overflowX)) scroller = scroller.parentElement
    const shown = scroller ? inter(c, rr(scroller.getBoundingClientRect())) : c
    return !shown || (shown.l >= p.left - 1 && shown.r <= p.right + 1)
  }
  /** A bar pinned (sticky) to the top or bottom of something that scrolls up and down, like a sheet's tabs:
   *  the sheet's content slides under it as the sheet scrolls, the way a page slides under its top bar. */
  const pinnedBar = (hit: Element, text: Element) => {
    for (let e: Element | null = hit; e; e = e.parentElement) {
      if (e.contains(text)) return false
      const s = style(e)
      if (s.position !== 'sticky') continue
      // pinned up or down only; a column pinned sideways is cleanPin's to judge
      if ((s.top === 'auto' && s.bottom === 'auto') || s.left !== 'auto' || s.right !== 'auto') return false
      let scroller: Element | null = e.parentElement
      while (scroller && !/(auto|scroll)/.test(style(scroller).overflowY)) scroller = scroller.parentElement
      return !!scroller && scroller !== document.documentElement && scroller.contains(text)
    }
    return false
  }
  for (const t of texts) {
    // a label the pointer passes through is drawn over the page (a clock on a line): nothing can be found above it
    if (okFor(t.el, 'overlap') || style(t.el).pointerEvents === 'none') continue
    for (const r of t.seen) {
      if (r.b < 0 || r.t > vh || r.r < 0 || r.l > vw) continue
      const y = (r.t + r.b) / 2
      if (y < 0 || y > vh) continue
      let covered: Element | null = null
      for (const f of [0.2, 0.5, 0.8]) {
        const x = r.l + (r.r - r.l) * f
        if (x < 0 || x > vw) continue
        const hit = document.elementFromPoint(x, y)
        if (!hit || hit === t.el || t.el.contains(hit) || hit.contains(t.el)) continue
        const layer = pinOf(hit)
        if ((layer && layer !== t.pinned) || okFor(hit, 'overlap')) continue // a bar or sheet over the page is meant
        if (!solid(hit, common(hit, t.el), x, y) || cleanPin(hit, t.el) || pinnedBar(hit, t.el)) continue
        covered = hit
        break
      }
      if (covered) {
        issues.push({
          kind: 'covered',
          where: where(t.el),
          text: snip(t.text),
          by: where(covered),
          byText: snip((covered as HTMLElement).innerText ?? ''),
          box: docBox(r),
        })
        break
      }
    }
  }

  /** Whether `top` sits on a solid box (below where it and `under` meet) that hides `under`. */
  const hidesUnder = (top: Element, under: Element) => {
    let stop: Element | null = top
    while (stop && !stop.contains(under)) stop = stop.parentElement
    for (let e: Element | null = top; e && e !== stop; e = e.parentElement) {
      const s = style(e)
      if (alpha(s.backgroundColor) > 0.35 || s.backgroundImage !== 'none') return true
    }
    return false
  }

  // ---- two texts drawn over each other
  // a line's box runs from the font's ascent to its descent; the ink (caps, digits, x-height) is the middle of it
  const ink = (t: T, r: R): R => {
    const fs = parseFloat(style(t.el).fontSize) || r.b - r.t
    const mid = (r.t + r.b) / 2
    return { l: r.l, r: r.r, t: Math.max(r.t, mid - fs * 0.38), b: Math.min(r.b, mid + fs * 0.38) }
  }
  const flat = texts.flatMap((t) => t.seen.map((r) => ({ t, r: ink(t, r) })))
  const doc = flat.map((f) => ({ ...f, d: { l: f.r.l + sx(), t: f.r.t + sy(), r: f.r.r + sx(), b: f.r.b + sy() } }))
  const reported = new Set<string>()
  for (let i = 0; i < doc.length; i++) {
    for (let j = i + 1; j < doc.length; j++) {
      const a = doc[i]
      const b = doc[j]
      if (a.t === b.t || a.t.el.contains(b.t.el) || b.t.el.contains(a.t.el)) continue
      if (a.t.pinned !== b.t.pinned) continue // the page's own bars ride over the page on purpose
      const x = inter(a.d, b.d)
      if (!x) continue
      const minH = Math.min(a.d.b - a.d.t, b.d.b - b.d.t)
      if (x.r - x.l <= 2 || x.b - x.t <= minH * 0.35) continue
      if (okFor(a.t.el, 'overlap') || okFor(b.t.el, 'overlap')) continue
      // one text under the other's solid box is hidden, not drawn over: the covered check judges that
      const cx = (x.l + x.r) / 2 - sx()
      const cy = (x.t + x.b) / 2 - sy()
      if (cx < 0 || cx > vw || cy < 0 || cy > vh) continue // judged when the test scrolls it into view
      {
        const hit = document.elementFromPoint(cx, cy)
        const top = hit && (a.t.el.contains(hit) ? a.t : b.t.el.contains(hit) ? b.t : null)
        const under = top === a.t ? b.t : a.t
        if (top && hidesUnder(top.el, under.el)) continue
        if (!top && hit && solid(hit, common(hit, a.t.el), cx, cy)) continue // both under something: covered
      }
      const key = `${where(a.t.el)}|${where(b.t.el)}`
      if (reported.has(key)) continue
      reported.add(key)
      issues.push({
        kind: 'text-overlap',
        where: where(a.t.el),
        text: snip(a.t.text),
        by: where(b.t.el),
        byText: snip(b.t.text),
        box: { x: Math.round(x.l), y: Math.round(x.t), w: Math.round(x.r - x.l), h: Math.round(x.b - x.t) },
      })
    }
  }

  // ---- a page wider than the screen (phones zoom out to fit it)
  const sw = document.documentElement.scrollWidth
  if (sw > vw + 1) {
    const wide = [...document.body.querySelectorAll('*')]
      .filter((e) => {
        const r = e.getBoundingClientRect()
        return r.right > vw + 1 && r.width > 0 && !clippers(e).out.some((c) => c.x !== 'visible')
      })
      .filter((e, _, all) => !all.some((o) => o !== e && e.contains(o)))
      .slice(0, 3)
    for (const e of wide.length ? wide : [document.body])
      issues.push({ kind: 'too-wide', where: where(e), text: `page is ${sw}px on a ${vw}px screen`, box: docBox(rr(e.getBoundingClientRect())) })
  }
  return issues
}
