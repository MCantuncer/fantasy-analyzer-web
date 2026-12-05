// UI checks: opens every main page at phone and desktop widths, light and dark, on recorded data
// (e2e/fixtures/api.json, no server and no ESPN cookies), and fails on what a person would call broken:
// text covered by another box, text drawn over text, text cut off, text past the screen's edge, a page wider
// than the phone, and errors in the console. A failure attaches a screenshot with each problem boxed in red.
import { test as base, expect, type Page } from '@playwright/test'
import { writeFileSync } from 'node:fs'
import { auditPage, type Issue } from './audit'
import { load, mockServer, recordedAt, settle, TOKEN } from './mock'

interface PageSpec {
  name: string
  path: string
  signedOut?: boolean
  /** Opens something first (a card, a sheet): the first element this selector finds is clicked. */
  click?: string
  /** A fixtures file whose answers stand in for the recorded ones on this page. */
  answers?: string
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
const test = base.extend<{ theme: 'light' | 'dark' }>({ theme: ['dark', { option: true }] })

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
  // an open sheet scrolls on its own: check it through, one screen at a time, too
  const box = '[aria-modal="true"] [data-e2e-scroller]'
  const tall = await page.evaluate(() => {
    const dialog = document.querySelector('[aria-modal="true"]')
    if (!dialog) return 0
    const s = [dialog, ...dialog.querySelectorAll('*')].find(
      (e) => e.scrollHeight > e.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(e).overflowY),
    )
    if (!s) return 0
    s.setAttribute('data-e2e-scroller', '')
    return s.scrollHeight
  })
  for (let y = 0; tall && y < tall; y += step) {
    await page.locator(box).evaluate((e, top) => (e.scrollTop = top), y)
    await page.waitForTimeout(120)
    for (const issue of await page.evaluate(auditPage)) {
      const key = `${issue.kind}|${issue.where}|${issue.text}`
      if (!seen.has(key)) seen.set(key, issue)
    }
  }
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
    await mockServer(page, missing, spec.answers)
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
