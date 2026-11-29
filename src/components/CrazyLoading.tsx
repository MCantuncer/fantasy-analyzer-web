import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import './CrazyLoading.css'

/** LOADING, "Heat check, in place": his hero already where the World puts it, and below it a court as tall as
 *  the coming sky and as wide as the room. From its floor he keeps shooting at his own moon, each shot from
 *  further out. The first three are lobs that come up under his name into the moon; the fourth, the heat
 *  check, goes up over his name and drops in from above, and gets the one pen ring. Older flights stay as
 *  fainter ink. */
const LD_SET = 140 // the dip before the release
const LD_LAND = 220 // the ball settling into his moon
const LD_FLY = [620, 680, 740, 1150]
const ldShot = (i: number) => LD_SET + LD_FLY[i] + LD_LAND
const LD_RING = 520 // the heat check's pen ring
const LD_REST = 700
const LD_FADE = 420
const LD_LOOP = LD_FLY.reduce((a, _, i) => a + ldShot(i), 0) + LD_RING + LD_REST + LD_FADE
const LD_INK = [0.14, 0.24, 0.42] // flights behind the ball, oldest faintest
const LD_SLOW_MS = 9000

type Pt = [number, number]
interface Box {
  l: number
  t: number
  r: number
  b: number
}
interface LdGeo {
  W: number
  H: number
  c: Pt // the face's centre
  face: number // the face's outer ring radius
  moon: Pt
  ballR: number
  floor: [number, number, number] // x0, x1, y
  shots: { from: Pt; d: string; ok: number }[]
  ring: string
}

const f1 = (n: number) => n.toFixed(1)
const cubicAt = (p: Pt[], t: number): Pt => {
  const u = 1 - t
  const a = u * u * u
  const b = 3 * u * u * t
  const c = 3 * u * t * t
  const d = t * t * t
  return [a * p[0][0] + b * p[1][0] + c * p[2][0] + d * p[3][0], a * p[0][1] + b * p[1][1] + c * p[2][1] + d * p[3][1]]
}
const cubicD = (p: Pt[]) => `C${f1(p[1][0])} ${f1(p[1][1])} ${f1(p[2][0])} ${f1(p[2][1])} ${f1(p[3][0])} ${f1(p[3][1])}`

/** The court in the loading box's own pixels, from where the hero's words and the top bar's marks really are,
 *  so no flight ever crosses a word. */
function ldGeo(
  W: number,
  H: number,
  m: { face: Box; role: Box; name: Box; voice: Box; back: Box; proof: Box; court: Box; roomTop: number },
): LdGeo {
  const s = (m.face.r - m.face.l) / 132
  const c: Pt = [(m.face.l + m.face.r) / 2, (m.face.t + m.face.b) / 2]
  // the World's moon sits at -42deg on its orbit (START_DEG), 21 units out
  const a = (-42 * Math.PI) / 180
  const moon: Pt = [c[0] + 21 * s * Math.cos(a), c[1] + 21 * s * Math.sin(a)]
  const small = W < 600
  const pad = small ? 14 : 24
  const fy = m.court.b - (small ? 30 : 36)
  const cw = m.court.r - m.court.l
  const said = m.voice.r - m.voice.l > 1 ? [m.voice] : []
  const words: Box = {
    l: Math.min(m.role.l, m.name.l),
    t: m.role.t,
    r: Math.max(m.role.r, m.name.r),
    b: Math.max(m.name.b, ...said.map((v) => v.b)),
  }
  // where a flight may not go: the hero's words (and the slow-server line once it is there), the top bar's marks
  const keep = [m.role, m.name, ...said, m.back, m.proof].map((k) => ({
    l: k.l - 6,
    t: k.t - 5,
    r: k.r + 6,
    b: k.b + 5,
  }))
  const clear = (p: Pt[]) => {
    let worst = Infinity
    for (let k = 0; k <= 90; k++) {
      const [x, y] = cubicAt(p, k / 90)
      // inside his face the line is masked off, only the ball goes on
      if (Math.hypot(x - c[0], y - c[1]) < 62 * s) continue
      for (const q of keep) {
        if (x > q.l && x < q.r && y > q.t && y < q.b) {
          worst = Math.min(worst, -Math.min(x - q.l, q.r - x, y - q.t, q.b - y))
        } else {
          const dx = Math.max(q.l - x, 0, x - q.r)
          const dy = Math.max(q.t - y, 0, y - q.b)
          worst = Math.min(worst, Math.hypot(dx, dy))
        }
      }
      if (y < m.roomTop + 12) worst = Math.min(worst, y - m.roomTop - 12)
    }
    return worst
  }
  // launch spots along the floor, further and further out; the heat check from the far corner
  // the lobs stay within a lob's reach of the moon (out no further than they fall), so on a
  // wide court they still bend instead of running flat; only the heat check uses the whole floor
  const reach = Math.min(m.court.l + 0.68 * cw - moon[0], 0.8 * (fy - moon[1]))
  const xs = [0.38, 0.68, 1].map((f) => moon[0] + f * reach)
  xs.push(m.court.r - (small ? 12 : 34))
  const shots = xs.map((x, i) => {
    const from: Pt = [x, fy]
    if (i < 3) {
      // a line drive: steep off the floor, bending in under his words, into the moon. One bend only: the two
      // controls sit on the launch and entry tangents, so the arc never wobbles.
      const under: Pt = [words.l - 2, words.b + 12]
      const base = Math.atan2(under[1] - moon[1], under[0] - moon[0])
      let best: { p: Pt[]; ok: number } | null = null
      for (let dphi = 3; dphi <= 45; dphi += 3) {
        const phi = base + (dphi * Math.PI) / 180
        // as steep off the floor as it is flat coming in: the bend of a real lob, highest for the deepest shot
        const chord = Math.atan2(fy - moon[1], x - moon[0])
        const al = Math.min(2 * chord - phi, (118 * Math.PI) / 180)
        // launch ray L + t(-cos al, -sin al) meets entry ray M + u(cos phi, sin phi)
        const u1: Pt = [-Math.cos(al), -Math.sin(al)]
        const u2: Pt = [Math.cos(phi), Math.sin(phi)]
        const det = u1[0] * -u2[1] - u1[1] * -u2[0]
        if (Math.abs(det) < 1e-6) continue
        const rx = moon[0] - x
        const ry = moon[1] - fy
        const t = (rx * -u2[1] - ry * -u2[0]) / det
        const u = (u1[0] * ry - u1[1] * rx) / det
        if (t <= 0 || u <= 0) continue
        const X: Pt = [x + t * u1[0], fy + t * u1[1]]
        const p: Pt[] = [from, [x + 0.62 * (X[0] - x), fy + 0.62 * (X[1] - fy)], [moon[0] + 0.62 * (X[0] - moon[0]), moon[1] + 0.62 * (X[1] - moon[1])], moon]
        const ok = clear(p)
        if (!best || ok > best.ok + 0.5) best = { p, ok }
        if (ok >= 6) break
      }
      return { from, d: `M${f1(x)} ${f1(fy)}${cubicD(best!.p)}`, ok: best!.ok }
    }
    // the heat check: up beside his name, over it, through the gap under the top bar and down into the moon
    const gap: Pt = [words.l - 6, (Math.max(m.back.b, m.roomTop) + words.t) / 2]
    const dl = Math.hypot(moon[0] - gap[0], moon[1] - gap[1])
    const d: Pt = [(moon[0] - gap[0]) / dl, (moon[1] - gap[1]) / dl]
    let best: { d: string; ok: number } | null = null
    for (const fa of [0.58, 0.5, 0.66, 0.42, 0.74]) {
      const ax = gap[0] + fa * (x - gap[0])
      const overProof = ax + 40 > m.proof.l - 8
      const ay = overProof ? m.proof.b + 14 : Math.max(m.roomTop + 24, Math.min(gap[1] - 40, m.back.t))
      const apex: Pt = [ax, ay]
      for (const lean of [0.28, 0.18, 0.38, 0.08]) {
        const up: Pt[] = [from, [x - lean * (x - ax), fy - 0.62 * (fy - ay)], [ax + 0.6 * (x - ax), ay], apex]
        for (const k1 of [0.45, 0.3, 0.6]) {
          for (const k of [1.2, 0.9, 1.6, 0.6]) {
            // one sweep from the apex to the moon, coming in along the line through the gap
            const L2 = k * dl
            const over: Pt[] = [apex, [ax - k1 * (ax - gap[0]), ay], [moon[0] - d[0] * L2, moon[1] - d[1] * L2], moon]
            const ok = Math.min(clear(up), clear(over))
            if (!best || ok > best.ok + 0.5) best = { d: `M${f1(x)} ${f1(fy)}${cubicD(up)}${cubicD(over)}`, ok }
          }
        }
      }
    }
    return { from, d: best!.d, ok: best!.ok }
  })
  // a loose ink loop round the face, starting at 1 o'clock and overshooting its start a little
  const r = 62 * s + (small ? 6 : 9)
  const pts: string[] = []
  for (let k = 0; k <= 44; k++) {
    const t = k / 40
    const ang = -Math.PI / 3 + t * 2 * Math.PI
    const rr = r * (1 + 0.05 * Math.sin(t * 5.2) + 0.04 * t)
    pts.push(`${f1(c[0] + rr * Math.cos(ang) * 1.04)} ${f1(c[1] + rr * Math.sin(ang))}`)
  }
  return {
    W,
    H,
    c,
    face: 62 * s,
    moon,
    ballR: small ? 6 : 7.5,
    floor: [m.court.l + pad, m.court.r - pad, fy],
    shots,
    ring: `M${pts.join('L')}`,
  }
}

export function CrazyLoading({ leaving }: { leaving: boolean }) {
  const self = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const ids = useId().replace(/:/g, '')
  const [geo, setGeo] = useState<LdGeo | null>(null)
  const [still] = useState(
    () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [slow, setSlow] = useState(false)
  const [at, setAt] = useState<CSSProperties | undefined>()

  useEffect(() => {
    // a real fact, only once the wait is long: the free server is waking up
    const t = window.setTimeout(() => setSlow(true), LD_SLOW_MS)
    return () => window.clearTimeout(t)
  }, [])

  // measure where everything really is (face, words, the top bar's marks, the court) and lay the flights round it
  useLayoutEffect(() => {
    const el = self.current
    const room = el?.closest('.cz-room')
    if (!el || !room) return
    const read = () => {
      const o = el.getBoundingClientRect()
      const box = (r: DOMRect | null): Box =>
        r ? { l: r.left - o.left, t: r.top - o.top, r: r.right - o.left, b: r.bottom - o.top } : { l: 0, t: 0, r: 0, b: 0 }
      const tight = (n: Element | null) => {
        if (!n) return null
        const rg = document.createRange()
        rg.selectNodeContents(n)
        return rg.getBoundingClientRect()
      }
      const q = (sel: string, from: Element = el) => from.querySelector(sel)
      const back = q('.cz-top .cz-back', room)
      const proof = q('.cz-top .cz-proof', room)
      const ins = q('.cz-top .cz-proof ins', room)
      const pr = box(proof?.getBoundingClientRect() ?? null)
      const ir = box(ins?.getBoundingClientRect() ?? null)
      const W = Math.round(el.clientWidth)
      const H = Math.round(el.clientHeight)
      if (!W) return
      setGeo(
        ldGeo(W, H, {
          face: box(q('.cz-face')?.getBoundingClientRect() ?? null),
          role: box(tight(q('.cz-role'))),
          name: box(tight(q('.cz-name'))),
          voice: box(tight(q('.cz-voice'))),
          back: box(tight(back)),
          proof: ins ? { l: Math.min(pr.l, ir.l), t: Math.min(pr.t, ir.t), r: Math.max(pr.r, ir.r), b: pr.b } : pr,
          court: box(q('.cz-ld-court')?.getBoundingClientRect() ?? null),
          roomTop: room.getBoundingClientRect().top - o.top,
        }),
      )
    }
    read()
    document.fonts?.ready.then(read).catch(() => {})
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [slow])

  // leaving: lifted out at the spot it held in the flow while waiting (kept from before the World came in
  // above it), before paint, so it lies exactly over the World's top
  const spot = useRef<CSSProperties | undefined>(undefined)
  useLayoutEffect(() => {
    const el = self.current
    if (el && !leaving) spot.current = { top: el.offsetTop, left: el.offsetLeft, width: el.offsetWidth }
  })
  useLayoutEffect(() => {
    if (leaving && !at) setAt(spot.current)
  }, [leaving, at])

  useEffect(() => {
    const root = svg.current
    const face = self.current?.querySelector('.cz-face')
    if (!geo || still || !root || !face) return
    const q = <T extends Element>(sel: string) => Array.from(root.querySelectorAll<T>(sel))
    const trails = q<SVGPathElement>('.cz-ld-trail')
    const ticks = q<SVGPathElement>('.cz-ld-tick')
    const ball = root.querySelector<SVGGElement>('.cz-ld-ball')
    const ring = root.querySelector<SVGPathElement>('.cz-ld-ring')
    const rim = face.querySelector<SVGCircleElement>('.cz-ld-rim')
    const moon = face.querySelector<SVGGElement>('.cz-ld-moon')
    if (!ball || !ring || !rim || !moon) return
    // each flight sampled once, timed like a real ball: quick off the floor, hanging where it is highest
    const flights = trails.map((p) => {
      const len = p.getTotalLength()
      const n = 180
      const raw = Array.from({ length: n + 1 }, (_, k) => {
        const at = (len * k) / n
        const pt = p.getPointAtLength(at)
        return { x: pt.x, y: pt.y, at, t: 0 }
      })
      const top = Math.min(...raw.map((r) => r.y))
      const low = Math.max(...raw.map((r) => r.y))
      const hang = 0.05 * (low - top) + 16
      let sum = 0
      for (let k = 1; k <= n; k++) {
        sum += (len / n) / Math.sqrt(hang + raw[k].y - top)
        raw[k].t = sum
      }
      raw.forEach((r) => (r.t /= sum))
      p.style.strokeDasharray = `${len} ${len + 4}`
      return { len, pts: raw }
    })
    const along = (f: (typeof flights)[number], u: number) => {
      let k = 1
      while (k < f.pts.length - 1 && f.pts[k].t < u) k++
      const a = f.pts[k - 1]
      const b = f.pts[k]
      const w = b.t === a.t ? 0 : (u - a.t) / (b.t - a.t)
      return { x: a.x + (b.x - a.x) * w, y: a.y + (b.y - a.y) * w, at: a.at + (b.at - a.at) * w }
    }
    const ringLen = ring.getTotalLength()
    ring.style.strokeDasharray = `${ringLen} ${ringLen + 4}`
    const ease = (t: number) => 1 - Math.pow(1 - t, 3)
    let frame = 0
    const t0 = performance.now()
    const draw = (now: number) => {
      let t = (now - t0) % LD_LOOP
      const loopFade = t > LD_LOOP - LD_FADE ? 1 - (t - (LD_LOOP - LD_FADE)) / LD_FADE : 1
      let shot = -1
      let phase = 0
      for (let i = 0; i < LD_FLY.length; i++) {
        if (t < ldShot(i)) {
          shot = i
          phase = t
          break
        }
        t -= ldShot(i)
      }
      const after = shot < 0 ? t : 0 // time since the heat check landed
      let swell = 0
      for (let i = 0; i < LD_FLY.length; i++) {
        const f = flights[i]
        const p = trails[i]
        const tick = ticks[i]
        if (shot >= 0 && i > shot) {
          p.style.opacity = '0'
          tick.style.opacity = '0'
          continue
        }
        tick.style.opacity = String((i === shot && phase < LD_SET ? phase / LD_SET : 1) * 0.7 * loopFade)
        if (i === shot) {
          const fl = phase - LD_SET
          p.style.strokeDashoffset = String(fl <= 0 ? f.len : f.len - along(f, Math.min(1, fl / LD_FLY[i])).at)
          p.style.opacity = '1'
        } else {
          // flights behind the ball step down in ink, newest strongest
          const past = (shot < 0 ? LD_FLY.length : shot) - i
          p.style.strokeDashoffset = '0'
          p.style.opacity = String(LD_INK[Math.max(0, 3 - past)] * loopFade)
        }
      }
      if (shot >= 0) {
        const f = flights[shot]
        const fl = phase - LD_SET
        let x: number, y: number, r: number, spin: number, show: number
        if (fl < 0) {
          // the set: the ball shows at the spot and dips a touch before it goes
          const u = phase / LD_SET
          x = f.pts[0].x
          y = f.pts[0].y - geo.ballR - 1 + Math.sin(u * Math.PI) * 3
          r = geo.ballR * ease(Math.min(1, u * 1.6))
          spin = 0
          show = 1
        } else if (fl < LD_FLY[shot]) {
          const u = fl / LD_FLY[shot]
          const pt = along(f, u)
          // off the floor it lifts from resting on the line to riding it
          const lift = Math.max(0, 1 - u * 8) * (geo.ballR + 1)
          x = pt.x
          y = pt.y - lift
          r = geo.ballR
          spin = u * 540
          show = 1
        } else {
          // the make: the ball sinks into his moon, which swells once and settles
          const u = ease(Math.min(1, (fl - LD_FLY[shot]) / LD_LAND))
          x = geo.moon[0]
          y = geo.moon[1]
          r = geo.ballR * (1 - 0.5 * u)
          spin = 540
          show = 1 - u
          swell = 1 - u
        }
        ball.setAttribute('transform', `translate(${f1(x)} ${f1(y)}) rotate(${spin.toFixed(0)}) scale(${(r / 10).toFixed(3)})`)
        ball.style.opacity = String(show)
      } else {
        ball.style.opacity = '0'
      }
      moon.style.transform = `scale(${(1 + 0.12 * Math.sin(swell * Math.PI)).toFixed(3)})`
      rim.style.strokeOpacity = String(swell)
      // the heat check's ring: drawn once it drops (fading up from nothing, so no stray cap), gone with the lines
      const ru = shot < 0 ? Math.min(1, after / LD_RING) : 0
      ring.style.strokeDashoffset = String(ringLen * (1 - ease(ru)))
      ring.style.opacity = String(shot < 0 ? 0.9 * Math.min(1, ru * 6) * loopFade : 0)
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [geo, still])

  const g = geo
  const out = leaving && at
  return (
    <div
      ref={self}
      className={`cz-ld${still ? ' is-still' : ''}${out ? ' is-leaving' : ''}`}
      style={out ? at : undefined}
      aria-busy={!leaving}
    >
      <span className="sr-only">Loading Crazy 1’s calls</span>
      <div className="cz-hero cz-ld-hero">
        <div className="cz-who">
          <svg className="cz-face" viewBox="0 0 132 132" aria-hidden="true">
            <circle className="o1" cx="66" cy="66" r="62" />
            <circle className="cz-ld-rim" cx="66" cy="66" r="62" style={{ strokeOpacity: 0 }} />
            <circle className="o2" cx="66" cy="66" r="54" />
            <circle className="disc" cx="66" cy="66" r="42" />
            <g transform="rotate(-42 66 66)">
              <g className="cz-ld-moon">
                <circle className="moon" cx="87" cy="66" r="16" />
                <circle className="eye" cx="95" cy="66" r="4" />
              </g>
            </g>
          </svg>
          <div className="cz-who-t">
            <p className="cz-role" aria-hidden="true">
              Heat Check
            </p>
            <p className="cz-name" aria-hidden="true">
              Crazy <em>1</em>
            </p>
            <p className="cz-voice cz-ld-voice" role="status">
              {slow ? 'The server is waking up. After a quiet spell that takes up to a minute.' : ''}
            </p>
          </div>
        </div>
        <div className="cz-ld-row" />
      </div>
      <div className="cz-ld-court" />
      {g && (
        <svg ref={svg} className="cz-ld-shots" width={g.W} height={g.H} viewBox={`0 0 ${g.W} ${g.H}`} aria-hidden="true">
          <defs>
            {/* the lines stop at his face's outer ring; only the ball goes on into the moon */}
            <mask id={`${ids}m`} maskUnits="userSpaceOnUse" x={-g.W} y={-g.H} width={g.W * 3} height={g.H * 3}>
              <rect x={-g.W} y={-g.H} width={g.W * 3} height={g.H * 3} fill="#fff" />
              <circle cx={g.c[0]} cy={g.c[1]} r={g.face + 1} fill="#000" />
            </mask>
          </defs>
          <path className="cz-ld-floor" d={`M${f1(g.floor[0])} ${f1(g.floor[2] + 0.5)}H${f1(g.floor[1])}`} />
          {g.shots.map((sh, i) => (
            <path
              key={`k${i}`}
              className="cz-ld-tick"
              d={`M${f1(sh.from[0])} ${f1(sh.from[1] - 7)}v7`}
              style={{ opacity: still ? 0.7 : 0 }}
            />
          ))}
          <g mask={`url(#${ids}m)`}>
            {g.shots.map((sh, i) => (
              <path
                key={i}
                className="cz-ld-trail"
                d={sh.d}
                style={{ opacity: still ? [...LD_INK, 0.8][i] : 0 }}
              />
            ))}
          </g>
          <path className="cz-ld-ring" d={g.ring} style={{ opacity: still ? 0.9 : 0 }} />
          {!still && (
            <g className="cz-ld-ball" style={{ opacity: 0 }}>
              <circle r="10" />
              <path className="cz-ld-seam" d="M-10 0H10M0-10V10M-6.6-7.4Q-2.6 0-6.6 7.4M6.6-7.4Q2.6 0 6.6 7.4" />
            </g>
          )}
        </svg>
      )}
    </div>
  )
}
