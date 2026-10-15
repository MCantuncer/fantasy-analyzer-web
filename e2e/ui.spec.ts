// UI checks: opens every main page at phone and desktop widths, light and dark, on recorded data
// (e2e/fixtures/api.json, no server and no ESPN cookies), and fails on what a person would call broken:
// text covered by another box, text drawn over text, text cut off, text past the screen's edge, a page wider
// than the phone, and errors in the console. A failure attaches a screenshot with each problem boxed in red.
import { test as base, expect, type Page, type Route } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { auditPage, type Issue } from './audit'

const here = dirname(fileURLToPath(import.meta.url))
const load = <T,>(file: string): T => JSON.parse(readFileSync(join(here, file), 'utf8')) as T

interface PageSpec {
  name: string
  path: string
  signedOut?: boolean
  /** Opens something first (a card, a sheet): the first element this selector finds is clicked. */
  click?: string
}
interface Known {
  page: string
  kind: Issue['kind']
  where: string
  why: string
  project?: string
}
const pages = load<PageSpec[]>('pages.json')
const known = load<Known[]>('known-issues.json')
const { recordedAt, responses } = load<{ recordedAt: string; responses: Record<string, { status: number; body: unknown }> }>(
  'fixtures/api.json',
)

// A session token the recorded answers belong to; the mocked server takes any token.
const TOKEN = 'e2e-session'

const sortKeys = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(sortKeys)
    : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, sortKeys((v as Record<string, unknown>)[k])]),
        )
      : v
const keyOf = (method: string, path: string, body: string | null) => {
  let b = ''
  if (body) {
    try {
      b = JSON.stringify(sortKeys(JSON.parse(body)))
    } catch {
      b = body
    }
  }
  return `${method} ${path}${b ? ` ${b}` : ''}`
}
// When the exact question was never recorded, the latest answer for the same address stands in.
const byPath = new Map<string, { status: number; body: unknown }>()
for (const [k, v] of Object.entries(responses)) byPath.set(k.split(' ').slice(0, 2).join(' '), v)

// a plain grey square for every ESPN headshot and logo
const PICTURE = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#8a847c"/></svg>'

const test = base.extend<{ theme: 'light' | 'dark' }>({ theme: ['dark', { option: true }] })

async function mockServer(page: Page, missing: Set<string>) {
  await page.route(/^https?:\/\/[^/]*(espncdn\.com|espn\.com)\//, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: PICTURE }))
  await page.route(/accounts\.google\.com|paddle\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }))
  await page.route('**/api/**', (route: Route) => {
    const req = route.request()
    const url = new URL(req.url())
    const hit = responses[keyOf(req.method(), url.pathname, req.postData())] ?? byPath.get(`${req.method()} ${url.pathname}`)
    if (!hit) {
      missing.add(`${req.method()} ${url.pathname}`)
      return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'not recorded' }) })
    }
    return route.fulfill({ status: hit.status, contentType: 'application/json', body: JSON.stringify(hit.body) })
  })
}

/** Waits for the page to settle: data in, fonts in, no loading screen. */
async function settle(page: Page) {
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(400)
}

/** Checks the whole page, scrolling it through one screen at a time. */
async function auditWholePage(page: Page): Promise<Issue[]> {
  const seen = new Map<string, Issue>()
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  const step = page.viewportSize()!.height * 0.8
  for (let y = 0; ; y += step) {
    await page.evaluate((top) => window.scrollTo(0, top), y)
    await page.waitForTimeout(120)
    for (const issue of await page.evaluate(auditPage)) {
      const key = `${issue.kind}|${issue.where}|${issue.text}`
      if (!seen.has(key)) seen.set(key, issue)
    }
    if (y + page.viewportSize()!.height >= height) break
  }
  await page.evaluate(() => window.scrollTo(0, 0))
  return [...seen.values()]
}

/** Boxes each problem in red on a full-page screenshot. */
async function marked(page: Page, issues: Issue[]) {
  await page.evaluate((list) => {
    const layer = document.createElement('div')
    layer.id = 'e2e-marks'
    layer.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none'
    list.forEach((it, i) => {
      const b = document.createElement('div')
      b.style.cssText = `position:absolute;left:${it.box.x - 2}px;top:${it.box.y - 2}px;width:${it.box.w + 4}px;height:${it.box.h + 4}px;outline:2px solid #ff1f3d;background:rgba(255,31,61,.12)`
      const n = document.createElement('span')
      n.textContent = String(i + 1)
      n.style.cssText = 'position:absolute;left:-2px;top:-16px;font:700 11px/14px system-ui;color:#fff;background:#ff1f3d;padding:0 4px'
      b.append(n)
      layer.append(b)
    })
    document.documentElement.append(layer)
  }, issues)
  const shot = await page.screenshot({ fullPage: true })
  await page.evaluate(() => document.getElementById('e2e-marks')?.remove())
  return shot
}

const describe = (it: Issue, i: number) => {
  const what = {
    covered: 'is covered by',
    'text-overlap': 'overlaps text',
    clipped: 'is cut off by',
    'off-screen': 'runs past the screen edge',
    'too-wide': '',
  }[it.kind]
  const by = it.by ? ` ${it.by}${it.byText ? ` ("${it.byText}")` : ''}` : ''
  return `${i + 1}. [${it.kind}] "${it.text}" (${it.where}) ${what}${by}`
}

for (const spec of pages) {
  test(spec.name, async ({ page, theme }, info) => {
    const errors: string[] = []
    const missing = new Set<string>()
    page.on('pageerror', (e) => errors.push(`page error: ${e.message}`))
    page.on('console', (m) => {
      // the app handles the API's own refusals (a 404 for a sample that is off); the browser still logs them
      if (m.type() !== 'error' || (m.text().startsWith('Failed to load resource') && m.location().url.includes('/api/'))) return
      errors.push(`console: ${m.text().slice(0, 160)}`)
    })
    await page.clock.setFixedTime(new Date(recordedAt))
    await page.addInitScript(
      ({ theme, token }) => {
        localStorage.setItem('theme', theme)
        if (token) localStorage.setItem('session-token', token)
      },
      { theme, token: spec.signedOut ? '' : TOKEN },
    )
    await mockServer(page, missing)
    await page.goto(spec.path)
    await settle(page)
    if (spec.click) {
      await page.locator(spec.click).first().click()
      await settle(page)
    }

    if (process.env.E2E_SHOTS) await page.screenshot({ path: info.outputPath('page.png'), fullPage: !spec.click })
    const project = info.project.name
    const found = await auditWholePage(page)
    const isKnown = (it: Issue) =>
      known.some((k) => k.page === spec.name && k.kind === it.kind && it.where.includes(k.where) && (!k.project || project.startsWith(k.project)))
    const issues = found.filter((it) => !isKnown(it))
    const skipped = found.length - issues.length
    if (skipped) info.annotations.push({ type: 'known issues', description: `${skipped} listed in e2e/known-issues.json` })
    if (missing.size) info.annotations.push({ type: 'not recorded', description: [...missing].join(', ') })

    if (issues.length) {
      const path = info.outputPath('marked.png')
      writeFileSync(path, await marked(page, issues))
      await info.attach(`${spec.name}-${project}-marked.png`, { path, contentType: 'image/png' })
    }
    const report = [...issues.map(describe), ...errors]
    expect(report, `${spec.name} at ${project}:\n${report.join('\n')}`).toEqual([])
  })
}
