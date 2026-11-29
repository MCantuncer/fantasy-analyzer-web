/** The house's waiting scene (Hard Light). The idea is Crazy 1's heat check in the house's own hand: shots
 *  rise from a floor, each from further out, and go into the page's lamp. The last one is the heat check and
 *  gets the one pen ring. A make is what switches the light on.
 *
 *  Wide screens: the lamp is the line under the open section tab, and shots rise into it.
 *  Phones: the lamp is the line over your section in the bottom bar, so shots rise and drop into it.
 *  A page with its own name and no section tab (Our Estimates): the lamp is that name (`data-wait-lamp`).
 *  Nothing else (the account loading, My leagues): the lamp is the COURT mark in the header.
 *  A flight always ends on something you can see; with nothing to aim at, nothing is drawn.
 *
 *  It is drawn by hand on a layer over the page, in the screen's own coordinates, so it can cross from the
 *  page into the bars and can finish after the part that asked for it has gone: data is never held back.
 *  What the page brings in is in the document at once; only its rise (styles/hard-light.css) waits for the
 *  shot in the air, a quarter second at most, so the make is the first instant of the arrival.
 *
 *  A part inside a page that already stands (My Players, the trade list) waits the same way at its own size:
 *  its lamp is its own name, and its scene is drawn inside the part, so it scrolls and stacks with it. Where
 *  the name sits outside the box the part scrolls in (the player card's body under its head), the scene is
 *  drawn over the screen instead, above the card it belongs to. */

const NS = 'http://www.w3.org/2000/svg'
// one loop: set 140, flight 620 / 680 / 740 and 1150 for the heat check, make 220; then the ring, a hold, a fade
const FL = [620, 680, 740, 1150]
const ST = [200, 1240, 2340, 3500]
const SET = 140
const MAKE = 220
const LOOP = 6800
const RING0 = ST[3] + SET + FL[3]
const HOLD = RING0 + 520 + 700
const FADE = 420
/** The one still a reader who asked for no motion sees: every flight drawn, the ring closed. */
const STILL_AT = 5560
/** Once the data is in, a ball in the air takes the rest of its flight in at most this long. */
const LAND_MAX = 240
/** How long the lines take to step back over the arriving page. */
const LEAVE = 480
const INK = [0.42, 0.24, 0.14]

type Pt = [number, number]
type Curve = [Pt, Pt, Pt, Pt]
type Box = [number, number, number, number]
interface Shot {
  lx: number
  tick: SVGElement
  path: SVGPathElement
  len: number
}
interface Geo {
  shots: Shot[]
  floor: SVGElement
  ring: SVGPathElement
  glow: SVGElement
  ball: SVGElement
  miss: SVGElement
  stop: number
  mode: 'tab' | 'bar' | 'name' | 'mark'
}

export interface WaitingScene {
  /** The data is in (or the part is gone): finish the shot in the air, switch the light on, step back. */
  land(): void
  /** Something on the page moved or appeared: measure again. */
  relay(): void
  /** The server gave up: the last flight stops short at a cross, with the way to try again standing at it. */
  fail(retry: HTMLElement | null): void
}

const made = (i: number) => ST[i] + SET + FL[i]
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const out3 = (u: number) => 1 - Math.pow(1 - u, 3)
const fly = (u: number) => 1 - Math.pow(1 - u, 1.7)
const rng = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1))
const f1 = (n: number) => n.toFixed(1)
const at = (p: Curve, u: number): Pt => {
  const v = 1 - u
  const a = v * v * v
  const b = 3 * v * v * u
  const c = 3 * v * u * u
  const d = u * u * u
  return [a * p[0][0] + b * p[1][0] + c * p[2][0] + d * p[3][0], a * p[0][1] + b * p[1][1] + c * p[2][1] + d * p[3][1]]
}
const dOf = (p: Curve) => `M${p[0].map(f1)} C${p[1].map(f1)} ${p[2].map(f1)} ${p[3].map(f1)}`

/** A loose pen loop: a little off round, overshooting its own start. The same seed always draws the same loop. */
export function ringPath(cx: number, cy: number, rx: number, ry: number, seed = 1) {
  const rnd = (i: number) => {
    const x = Math.sin(seed * 97.13 + i * 12.9898) * 43758.5453
    return x - Math.floor(x)
  }
  const n = 14
  const start = -2.2 + rnd(0) * 0.6
  const pts: Pt[] = []
  for (let i = 0; i <= n + 2; i++) {
    const a = start + (i / n) * Math.PI * 2
    const w = 1 + (rnd(i + 1) - 0.5) * 0.13 + i * 0.006
    pts.push([cx + Math.cos(a) * rx * w, cy + Math.sin(a) * ry * w])
  }
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`
  for (let i = 1; i < pts.length - 1; i++) {
    d += ` Q${f1(pts[i][0])} ${f1(pts[i][1])} ${f1((pts[i][0] + pts[i + 1][0]) / 2)} ${f1((pts[i][1] + pts[i + 1][1]) / 2)}`
  }
  return d
}

/** Where a landing at loop time `lt` leaves the scene: the shot to finish (if one is in the air) and the
 *  loop time the scene rests at once it has. */
export function landing(lt: number): { finish: { i: number; u0: number; ms: number } | null; rest: number } {
  for (let i = 0; i < 4; i++) {
    const a = lt - ST[i]
    if (a < 0) break
    // still dipping before the release: that shot is never taken
    if (a < SET) return { finish: null, rest: ST[i] - 1 }
    if (lt < made(i)) {
      const u0 = (a - SET) / FL[i]
      return { finish: { i, u0, ms: Math.min(FL[i] * (1 - u0), LAND_MAX) }, rest: made(i) }
    }
  }
  return { finish: null, rest: lt }
}

/** The element if it is really on screen: laid out, not hidden, not faded out, not inside a closed menu. */
const seen = <T extends Element>(e: T | null): T | null => {
  if (!e || !e.getClientRects().length) return null
  if (typeof e.checkVisibility === 'function') return e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? e : null
  const shut = e.closest('details:not([open])')
  if (shut && !e.closest('summary')) return null
  return getComputedStyle(e).visibility === 'visible' ? e : null
}

/** The sheet or dialog an element sits in: the nearest layer fixed to the screen (none on the plain page). */
const layer = (e: Element) => {
  for (let p: Element | null = e; p; p = p.parentElement) if (getComputedStyle(p).position === 'fixed') return p
  return null
}

/** The stacking level of that layer (0 on the plain page). */
const over = (e: Element) => {
  const l = layer(e)
  return l ? Number(getComputedStyle(l).zIndex) || 0 : 0
}

/** True when something between a part and its name would cut a drawing that reaches from one to the other. */
const cutOff = (stage: Element, name: Element) => {
  for (let p = stage.parentElement; p && !p.contains(name); p = p.parentElement) {
    const cs = getComputedStyle(p)
    if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') return true
  }
  return false
}

/** How light a colour is, 0 to 1, from its computed `rgb(...)`. */
const light = (e: Element) => {
  const [r, g, b] = (getComputedStyle(e).color.match(/[\d.]+/g) ?? []).map(Number)
  return (0.2126 * (r || 0) + 0.7152 * (g || 0) + 0.0722 * (b || 0)) / 255
}

/** The scene the lamp is listening to: the newest one on screen. */
let lit: object | null = null

/**
 * Arrival animations that have only just been born (styles/hard-light.css `.rise`, the pen's strokes): what a
 * page brings in at the instant its data lands. Anything already on its way, or long in place, is left alone.
 */
export function newborn(): Animation[] {
  if (typeof document.getAnimations !== 'function') return []
  return document.getAnimations().filter((a) => {
    const name = (a as CSSAnimation).animationName
    return typeof name === 'string' && /^(arrive|pen)-/.test(name) && a.playState !== 'paused' && Number(a.currentTime ?? 0) < 34
  })
}

/** The same for a part's own name: the newest scene aimed at it. */
const litParts = new WeakMap<Element, object>()

export function startScene(stage: HTMLElement, own: Element | null = null): WaitingScene {
  if (typeof SVGPathElement === 'undefined' || typeof SVGPathElement.prototype.getTotalLength !== 'function') {
    return { land() {}, relay() {}, fail() {} }
  }
  const root = document.documentElement
  const calm = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const me = {}
  const svg = document.createElementNS(NS, 'svg')
  // a part's scene lives in the part, unless the part's box would cut it off from its name
  const inPart = !!own && !cutOff(stage, own)
  svg.setAttribute('class', inPart ? 'wt-sv wt-sv-part' : 'wt-sv')
  svg.setAttribute('aria-hidden', 'true')
  if (own) {
    // a name written light on dark over a part written dark on light (the player card's head in the light
    // theme): one ink cannot show on both, so the lines take the opposite of whatever is under them
    if (Math.abs(light(own) - light(stage)) > 0.5) svg.classList.add('wt-sv-mixed')
    // only its own name listens
    if (inPart) {
      // over whatever its name is lifted on (a pinned row of tabs), so the flights reach the name
      let z = 0
      for (let p: Element | null = own; p && !p.contains(stage); p = p.parentElement) z = Math.max(z, Number(getComputedStyle(p).zIndex) || 0)
      if (z) svg.style.zIndex = String(z + 1)
      stage.append(svg)
    } else {
      svg.style.zIndex = String(over(stage) + 1)
      document.body.append(svg)
    }
    litParts.set(own, me)
  } else {
    document.body.append(svg)
    lit = me
    root.setAttribute('data-wait', '')
  }

  const t0 = performance.now()
  let G: Geo | null = null
  let retry: HTMLElement | null = null
  let failed = false
  let raf = 0
  let relayRaf = 0
  let gone = false
  // landing: when it was asked, when the shot in the air is in, and the loop times either side of that
  let land: { asked: number; th: number; rest: number; finish: ReturnType<typeof landing>['finish'] } | null = null
  let lampOn = false
  // a part's scene: where its stage stood when it was measured, and the name it was aimed at when its data came in
  let S0: Pt = [0, 0]
  let N0: Pt = [0, 0]
  let named: string | null = null
  let held: Animation[] = []

  const el = <T extends SVGElement = SVGElement>(tag: string, cls: string, attrs: Record<string, string | number> = {}) => {
    const e = document.createElementNS(NS, tag) as T
    e.setAttribute('class', cls)
    for (const k in attrs) e.setAttribute(k, String(attrs[k]))
    svg.append(e)
    return e
  }

  /** Every word and control on the screen, with 6px of air round each. The lamp's own tab is the one thing a flight may reach. */
  function air(emblem: Element | null): Box[] {
    const out: Box[] = []
    const VH = window.innerHeight
    const add = (r: DOMRect) => {
      if (r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < VH) out.push([r.left - 6, r.top - 6, r.right + 6, r.bottom + 6])
    }
    // a part in a card or sheet only minds the words of that card: the page behind it is not in its way
    const room = (own && layer(stage)) || document.body
    const tw = document.createTreeWalker(room, NodeFilter.SHOW_TEXT)
    let n: Node | null
    while ((n = tw.nextNode())) {
      const e = n.parentElement
      if (!n.textContent?.trim() || !e || e.closest('.sr-only,script,style,svg,.wt-retry,.toast') || emblem?.contains(e) || !seen(e)) continue
      const g = document.createRange()
      g.selectNodeContents(n)
      for (const r of g.getClientRects()) add(r)
    }
    room.querySelectorAll('a,button,input,select,[role="button"],[role="tab"]').forEach((e) => {
      if (e === emblem || e.closest('.wt-retry,.toast') || !seen(e)) return
      add(e.getBoundingClientRect())
    })
    return out
  }

  function layout() {
    measure()
    // the name is dim only while there is a scene to light it: a part that is not on screen (a closed tab's
    // panel) leaves its name alone
    if (own && !lampOn && litParts.get(own) === me) own.toggleAttribute('data-waiting', !!G)
  }

  function measure() {
    svg.replaceChildren()
    G = null
    const S = stage.getBoundingClientRect()
    if (S.width < 40 || S.height < 40) return
    const W = window.innerWidth
    const VH = window.innerHeight
    const bar = own ? null : seen(document.querySelector('.sn-bar'))
    const barTab = bar ? seen(bar.querySelector('[aria-current="page"]')) : null
    const topTab = own || barTab ? null : seen(document.querySelector('.topbar .sn-tabs [aria-selected="true"]'))
    const tabbed = barTab ?? topTab
    const name = tabbed ? null : seen(own ?? document.querySelector('[data-wait-lamp]'))
    const brand = own || tabbed || name ? null : seen(document.querySelector('.topbar .brand'))
    const mark = name ?? (brand ? seen(brand.querySelector('.court-mark .span-box')) : null)
    const mode: Geo['mode'] = barTab ? 'bar' : topTab ? 'tab' : name ? 'name' : 'mark'
    if (lit === me) root.setAttribute('data-wait', mode)
    // a shot to nowhere is worse than no shot
    if (!tabbed && !mark) return
    const emblem = tabbed ?? name ?? brand
    const boxes = air(emblem)
    const inBox = (x: number, y: number, pad = 0) => boxes.some((b) => x > b[0] - pad && x < b[2] + pad && y > b[1] - pad && y < b[3] + pad)
    const hits = (p: Curve) => {
      let n = 0
      for (let i = 1; i < 90; i++) {
        const q = at(p, i / 90)
        if (inBox(q[0], q[1])) n++
      }
      return n
    }
    const x0 = Math.max(S.left, 8)
    const x1 = Math.min(S.right, W - 8)
    const limit = bar ? bar.getBoundingClientRect().top - 2 : VH - 6
    // a part's floor is its own, wherever the screen ends; the layer is in the part and moves with it
    const floorY = own ? S.bottom - 12 : Math.min(S.bottom - 12, limit - 16)
    if (own) {
      const r = own.getBoundingClientRect()
      N0 = [r.left, r.top]
    }
    if (inPart) {
      S0 = [S.left, S.top]
      svg.style.transform = `translate(${f1(-S.left)}px, ${f1(-S.top)}px)`
    }
    const fact = seen(stage.querySelector('.wt-fact'))
    let zoneTop = S.top + 8
    const fr = fact?.getBoundingClientRect()
    if (fr && fr.top < floorY) zoneTop = Math.max(zoneTop, fr.bottom + 12)
    let tx: number
    let ty: number
    let ps: (Curve & { lx?: number })[]
    let ringD: string
    let stop: number

    if (barTab && bar) {
      // the bottom bar: the lamp is the line over your section. Shots rise from the floor, each from further out
      // and each higher, and drop into it
      const tr = barTab.getBoundingClientRect()
      const br = bar.getBoundingClientRect()
      tx = tr.left + tr.width / 2
      ty = br.top
      const side = tx - x0 >= x1 - tx ? -1 : 1
      const span = (side < 0 ? tx - x0 : x1 - tx) - 14
      const d0 = Math.min(62, span * 0.3)
      const xs = [0, 1, 2, 3].map((i) => tx + side * (d0 + ((span - d0) * i) / 3))
      const zh = floorY - zoneTop
      const arc = (lx: number, h: number): Curve => {
        const dx = tx - lx
        return [
          [lx, floorY],
          [lx + dx * 0.2, floorY - h * 1.36],
          [tx - dx * 0.05, ty - h * 1.3],
          [tx, ty],
        ]
      }
      const top = (p: Curve) => Math.min(...rng(0, 1, 41).map((u) => at(p, u)[1]))
      ps = xs.map((lx, i) => {
        let h = Math.min((0.4 + (0.56 * i) / 3) * zh, 70 + 1.1 * Math.abs(tx - lx))
        let p = arc(lx, h)
        for (let n = 0; n < 60 && (top(p) < zoneTop || hits(p)); n++) {
          h -= 4
          p = arc(lx, h)
        }
        return Object.assign(p, { lx })
      })
      ringD = ringPath(tx, br.top + Math.min(br.height, 64) / 2 + 1, Math.min(30, tr.width / 2 - 2), 25, 3)
      stop = 0.42
    } else {
      // a lamp overhead: the line under the open tab, or the page's name or the COURT mark when no section is
      // open. Shots start further and further out, on the side of the lamp that has the room
      // a name is as wide as its words, whatever room its box was given
      const words = name ? document.createRange() : null
      words?.selectNodeContents(name as Element)
      const wr = words?.getBoundingClientRect()
      const tr = wr && wr.width > 1 ? wr : (topTab ?? (mark as Element)).getBoundingClientRect()
      tx = tr.left + tr.width / 2
      ty = topTab ? tr.bottom - 1 : tr.bottom + 1
      const side = x1 - tx >= tx - x0 ? 1 : -1
      const far = side > 0 ? x1 - 10 : x0 + 10
      const H = floorY - ty
      // a part's shots stay by its name: as far out as the part is tall, and a half more
      const span = own ? Math.min(Math.abs(far - tx), Math.max(260, H * 1.5)) : Math.abs(far - tx)
      const xs = [0.2, 0.45, 0.7, 1].map((k) => tx + side * span * k)
      const curve = (lx: number, a: number, b: number, c: number): Curve => {
        const dx = lx - tx
        return [
          [lx, floorY],
          [lx, floorY - a * H],
          [tx + b * dx, ty + c * H],
          [tx + side * 1.5, ty + 2],
        ]
      }
      // every candidate bend is tried against the measured boxes of the words; the clearest one nearest the wanted shape wins
      const best = (lx: number, want: number[], A: number[], B: number[], C: number[]) => {
        let w: Curve | null = null
        let ws = 1e9
        for (const a of A)
          for (const b of B)
            for (const c of C) {
              const p = curve(lx, a, b, c)
              const sc = hits(p) * 100 + Math.abs(a - want[0]) * 3 + Math.abs(b - want[1]) * 3 + Math.abs(c - want[2]) * 6
              if (sc < ws) {
                w = p
                ws = sc
              }
            }
        return { p: w as Curve, sc: ws }
      }
      const lob = (lx: number) => best(lx, [0.5, 0.3, 0.2], rng(0.25, 0.85, 7), rng(0, 0.8, 9), rng(0.08, 0.4, 6))
      // the heat check goes up the highest. Under a tab it skims in along the lamp; into the mark it comes down
      // out of the page, so it never runs along the header
      const heat = (lx: number) =>
        topTab
          ? best(lx, [0.92, 0.78, 0.035], rng(0.7, 1, 5), [...rng(0.3, 1, 8), 0.2, 0.1, 0, -0.1], [0.03, 0.05, 0.08, 0.12, 0.18, 0.26, 0.36])
          : best(lx, [0.96, 0.66, 0.15], rng(0.7, 1, 5), [...rng(0.3, 1, 8), 0.2, 0.1], [0.11, 0.13, 0.15, 0.18, 0.22, 0.28, 0.36])
      // a launch mark whose flight would cross a word steps aside, a little at a time, until the way is clear
      ps = xs.map((lx0, i) => {
        const fn = i === 3 ? heat : lob
        let w = fn(lx0)
        let lx = lx0
        for (let s = 2; s <= 22 && w.sc >= 100; s += 2)
          for (const k of [-1, 1]) {
            const x = lx0 + k * s
            if (x < x0 + 2 || x > x1 - 2 || (x - tx) * side < 30) continue
            const q = fn(x)
            if (q.sc + s < w.sc) {
              w = q
              lx = x
            }
          }
        return Object.assign(w.p, { lx })
      })
      ringD = topTab
        ? ringPath(tx, tr.top + tr.height / 2 + 3, tr.width / 2 + 3, tr.height / 2 - 2, 3)
        : ringPath(tx, tr.top + tr.height / 2, tr.width / 2 + 8, tr.height / 2 + 6, 3)
      stop = topTab ? 0.86 : 0.6
    }

    // a part's floor is as long as its scene; a page's runs the page
    const lxs = ps.map((p) => p.lx as number)
    const fx0 = own ? Math.max(x0, Math.min(tx, ...lxs) - 28) : x0
    const fx1 = own ? Math.min(x1, Math.max(tx, ...lxs) + 28) : x1
    const floor = el('line', 'wt-floor', { x1: fx0, x2: fx1, y1: floorY, y2: floorY })
    const shots = ps.map((p, i) => {
      const lx = p.lx as number
      const tick = el('line', 'wt-tick', { x1: lx, x2: lx, y1: floorY, y2: floorY - 7 })
      const path = el<SVGPathElement>('path', 'wt-trail' + (i === 3 ? ' wt-heat' : ''), { d: dOf(p), pathLength: 1 })
      return { lx, tick, path, len: path.getTotalLength() }
    })
    const miss = el('path', 'wt-miss', { d: 'M-5 -5L5 5M5 -5L-5 5' })
    const ring = el<SVGPathElement>('path', 'wt-ring', { d: ringD, pathLength: 1 })
    const glow = el('circle', 'wt-glow', { r: 10 })
    const ball = el('circle', 'wt-ball', { r: 4 })

    if (failed) {
      // the flight that stopped short and the way to try again are one thing: the cross, and the button standing
      // right at it, in clear air
      const s = shots[3]
      const pointAt = (k: number) => s.path.getPointAtLength(s.len * k)
      // the cross stands where the page has clear air: short of the header when the flight was bound for the mark
      const order =
        mode === 'bar' ? [0.42, 0.36, 0.48, 0.3, 0.54, 0.24, 0.6] : mode === 'tab' ? [0.86, 0.8, 0.74, 0.68, 0.62, 0.56, 0.5] : [0.6, 0.54, 0.66, 0.48, 0.42, 0.36]
      const bw = retry?.offsetWidth ?? 0
      const bh = retry?.offsetHeight ?? 44
      const smp = shots.map((x) => rng(0, 1, 81).map((u) => x.path.getPointAtLength(x.len * u)))
      const free = (x: number, y: number, k: number) =>
        x >= 12 &&
        x + bw <= W - 12 &&
        y >= zoneTop &&
        y + bh <= floorY - 10 &&
        !boxes.some((b) => x < b[2] && x + bw > b[0] && y < b[3] + 0 && y + bh > b[1]) &&
        !smp.some((a, i) => a.some((q, j) => (i < 3 || j / 80 <= k) && q.x > x - 6 && q.x < x + bw + 6 && q.y > y - 6 && q.y < y + bh + 6))
      let spot: Pt | null = null
      for (const k of order) {
        const q = pointAt(k)
        if (inBox(q.x, q.y, 8)) continue
        if (!retry) {
          stop = k
          break
        }
        for (const [ox, oy] of [
          [-bw / 2, -bh - 15],
          [15, -bh / 2],
          [-bw - 15, -bh / 2],
          [15, -bh - 6],
          [-bw - 15, -bh - 6],
          [-bw / 2, 15],
        ]) {
          if (free(q.x + ox, q.y + oy, k)) {
            spot = [q.x + ox, q.y + oy]
            stop = k
            break
          }
        }
        if (spot) break
      }
      if (retry) {
        if (!spot) {
          const q = pointAt(stop)
          spot = [clamp(q.x - bw / 2, 12, W - bw - 12), clamp(q.y - bh - 15, zoneTop, Math.max(zoneTop, floorY - bh - 10))]
        }
        retry.style.left = `${Math.round(spot[0] - S.left)}px`
        retry.style.top = `${Math.round(spot[1] - S.top)}px`
      }
    }
    G = { shots, floor, ring, glow, ball, miss, stop, mode }
  }

  function render(t: number) {
    if (!G) return
    let lt = failed ? HOLD - 1 : t % LOOP
    let over = 1
    let landedFor = -1
    if (land) {
      if (t < land.th && land.finish) {
        // the ball in the air takes the rest of its flight at once
        const f = land.finish
        lt = ST[f.i] + SET + FL[f.i] * (f.u0 + (1 - f.u0) * clamp((t - land.asked) / f.ms))
      } else {
        // landed: the last make plays out, and the lines step back while the page arrives under them
        landedFor = t - land.th
        over = 1 - clamp(landedFor / LEAVE)
        const last = [3, 2, 1, 0].find((i) => land!.rest >= made(i) - 1) ?? -1
        const cap = last < 3 ? ST[last + 1] - 1 : HOLD - 1
        lt = land.rest >= cap ? land.rest : Math.min(land.rest + landedFor, cap)
      }
    }
    const fade = (lt > HOLD ? 1 - clamp((lt - HOLD) / FADE) : 1) * over
    let lk = 0
    let wk = 0
    let cur = -1
    let bx = 0
    let by = 0
    let bs = 0
    G.shots.forEach((s, i) => {
      const a = lt - ST[i]
      let on = 0
      let op = 0
      let tk = 0
      if (a >= 0) {
        tk = clamp(a / SET)
        const u = clamp((a - SET) / FL[i])
        on = fly(u)
        if (a < SET + FL[i] + MAKE) {
          cur = i
          const p = s.path.getPointAtLength(s.len * on)
          bx = p.x
          by = p.y
          bs = a < SET ? out3(a / SET) : u < 1 ? 1 : 1 - out3((a - SET - FL[i]) / MAKE)
          if (a < SET) by += 3 * Math.sin((Math.PI * a) / SET)
        }
        // flights behind the ball step down in ink, newest strongest
        const ink = [i === 3 ? 1 : 0.9, ...INK]
        const later = [1, 2, 3].filter((k) => i + k < 4 && lt >= ST[i + k]).length
        const blend = later ? clamp((lt - ST[i + later]) / 300) : 1
        op = ink[Math.max(0, later - 1)] + (ink[later] - ink[Math.max(0, later - 1)]) * blend
        const m = a - SET - FL[i]
        if (m >= 0) {
          lk = Math.max(lk, 1 - clamp(m / 700))
          wk = Math.max(wk, 0.6 * (1 - clamp(m / 520)))
        }
      }
      if (failed) {
        op = [0.14, 0.24, 0.42, 0.5][i]
        on = i === 3 ? G!.stop : 1
        tk = 1
      }
      s.path.style.strokeDashoffset = String(1 - on)
      s.path.style.opacity = String(op * fade)
      s.tick.style.opacity = String(tk * 0.8 * fade)
    })
    G.floor.style.opacity = String(over)
    let ringOn = lt >= RING0 ? clamp((lt - RING0) / 520) : 0
    let ringOp = ringOn ? fade : 0
    if (landedFor >= 0 && lt >= RING0) {
      // a heat check that lands the page keeps its ring a moment longer than its lines
      ringOn = Math.max(ringOn, clamp(landedFor / 420))
      ringOp = 1 - clamp((landedFor - 620) / 380)
    }
    // in the bar and on the mark the heat check leaves the lamp on while the pen goes round it, so the ring is
    // round something lit; the room's wedge of light belongs to a section tab only
    if (G.mode !== 'tab' && lt >= made(3)) lk = Math.max(lk, fade)
    if (G.mode !== 'tab') wk = 0
    if (calm || failed) cur = -1
    G.ball.style.opacity = String(cur < 0 ? 0 : clamp(bs * 2))
    G.glow.style.opacity = String(cur < 0 ? 0 : 0.22 * bs)
    if (cur >= 0) {
      G.ball.setAttribute('transform', `translate(${f1(bx)} ${f1(by)}) scale(${bs.toFixed(3)})`)
      G.glow.setAttribute('transform', `translate(${f1(bx)} ${f1(by)})`)
    }
    G.ring.style.strokeDashoffset = String(1 - out3(ringOn))
    G.ring.style.opacity = String(failed ? 0 : ringOp)
    if (failed) {
      const s = G.shots[3]
      const p = s.path.getPointAtLength(s.len * G.stop)
      G.miss.setAttribute('transform', `translate(${f1(p.x)} ${f1(p.y)})`)
      G.miss.style.opacity = '1'
      lk = wk = 0
    } else {
      G.miss.style.opacity = '0'
    }
    if (own && !lampOn && litParts.get(own) === me) (own as HTMLElement).style.setProperty('--lk', (lk * lk).toFixed(3))
    if (lit === me && !lampOn) {
      root.style.setProperty('--lk', (lk * lk).toFixed(3))
      root.style.setProperty('--wk', wk.toFixed(3))
    }
  }

  /** The light comes on: the lamp stops listening to the scene and burns as it does on a loaded page. */
  function switchOn() {
    if (lampOn) return
    lampOn = true
    // the make is the first instant of the page's arrival: what waited for it starts now
    for (const h of held) h.play()
    held = []
    if (own && litParts.get(own) === me) {
      litParts.delete(own)
      own.removeAttribute('data-waiting')
      ;(own as HTMLElement).style.removeProperty('--lk')
    }
    if (lit !== me) return
    lit = null
    root.removeAttribute('data-wait')
    root.style.removeProperty('--lk')
    root.style.removeProperty('--wk')
  }

  function end() {
    if (gone) return
    gone = true
    cancelAnimationFrame(raf)
    cancelAnimationFrame(relayRaf)
    window.removeEventListener('resize', relay)
    window.removeEventListener('scroll', relay, inner)
    clearTimeout(settled)
    sized?.disconnect()
    switchOn()
    svg.remove()
  }

  const now = () => (calm ? STILL_AT : performance.now() - t0)

  function frame() {
    const t = performance.now() - t0
    if (land && t >= land.th) switchOn()
    if (land && t > land.th + 1100) return end()
    if (named !== null) {
      // a part that left with its whole page (another section was opened) takes its lines with it: they finish
      // only where the part's name still stands, and only if no newer wait is aimed at that name
      const was = named
      named = null
      const mine = (h: Element) => (h === own ? litParts.get(h) === me || !litParts.has(h) : !h.hasAttribute('data-waiting'))
      const stands = (h: Element) => h.textContent?.trim() === was && !!seen(h) && mine(h)
      if (!own || !(stands(own) || [...document.querySelectorAll('h1,h2,h3,[data-part-lamp]')].some(stands))) return end()
      // a card that changed shape as it filled took its name somewhere else: lines drawn over the screen would
      // finish where the name no longer is
      if (!inPart) {
        const r = own.getBoundingClientRect()
        if (Math.abs(r.left - N0[0]) > 3 || Math.abs(r.top - N0[1]) > 3) return end()
      }
    }
    render(t)
    raf = requestAnimationFrame(frame)
  }

  function relay() {
    if (gone || land) return
    cancelAnimationFrame(relayRaf)
    relayRaf = requestAnimationFrame(() => {
      if (gone || land) return
      layout()
      render(now())
    })
  }

  layout()
  render(now())
  window.addEventListener('resize', relay)
  // a layer in its part moves with the part, and is measured again only when the part changes size. One over
  // the screen follows every scroll, the card's own too, and is measured once more when the card has opened
  const inner = !!own && !inPart
  if (!inPart) window.addEventListener('scroll', relay, { passive: true, capture: inner })
  const settled = inner ? window.setTimeout(relay, 260) : undefined
  const sized = own && typeof ResizeObserver === 'function' ? new ResizeObserver(relay) : null
  sized?.observe(stage)
  document.fonts?.ready.then(relay).catch(() => {})
  if (!calm) raf = requestAnimationFrame(frame)

  return {
    land() {
      if (gone || land) return
      const t = performance.now() - t0
      // nothing drawn yet (a quick load), nothing to finish (no motion asked for, or a failed wait): the light just comes on
      if (calm || failed || !G || t < ST[0]) return end()
      if (own) named = own.textContent?.trim() ?? ''
      if (inPart) {
        // the part is about to be replaced by what it waited for: the lines step out onto the page, where they
        // stand, and finish there
        const r = stage.getBoundingClientRect()
        svg.style.transform = `translate(${f1(r.left + window.scrollX - S0[0])}px, ${f1(r.top + window.scrollY - S0[1])}px)`
        svg.style.zIndex = String(over(stage) + 1)
        document.body.append(svg)
      }
      const l = landing(t % LOOP)
      land = { asked: t, th: t + (l.finish?.ms ?? 0), rest: l.rest, finish: l.finish }
      // what the page brings in with this data (it is in the document once this commit is done) waits for the make
      if (l.finish)
        queueMicrotask(() => {
          if (lampOn) return
          held = newborn()
          for (const h of held) h.pause()
        })
    },
    relay,
    fail(btn) {
      if (gone || land) return
      failed = true
      retry = btn
      layout()
      render(now())
    },
  }
}
