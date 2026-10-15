// Records what the API answers while the main pages load, into e2e/fixtures/api.json, so the UI checks run
// on real-looking data with no ESPN cookies and no server. Run it against a local API (see e2e/README.md).
//
//   node e2e/record.mjs            (web on http://localhost:5173 with /api proxied to the local API)
import { chromium } from '@playwright/test'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const WEB = process.env.WEB_URL ?? 'http://localhost:5173'
const TOKEN = process.env.E2E_TOKEN
if (!TOKEN) throw new Error('Set E2E_TOKEN to a session token of a local account seated in the league')
const pages = JSON.parse(readFileSync(join(here, 'pages.json'), 'utf8'))
const only = process.env.PAGES?.split(',')
const outFile = join(here, 'fixtures', 'api.json')
let book = {}
try {
  book = JSON.parse(readFileSync(outFile, 'utf8')).responses
} catch {
  // first recording
}

const keyOf = (method, url, body) => {
  const u = new URL(url)
  let b = ''
  if (body) {
    try {
      b = JSON.stringify(sortKeys(JSON.parse(body)))
    } catch {
      b = body
    }
  }
  return `${method} ${u.pathname}${b ? ` ${b}` : ''}`
}
const sortKeys = (v) =>
  Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v

const browser = await chromium.launch()
for (const width of [1280, 390]) {
  for (const p of pages) {
    if (only && !only.includes(p.name)) continue
    const ctx = await browser.newContext({ viewport: { width, height: 900 } })
    if (!p.signedOut) await ctx.addInitScript((t) => localStorage.setItem('session-token', t), TOKEN)
    await ctx.route(/espncdn\.com|espn\.com\/(i|combiner)\//, (r) => r.abort())
    const page = await ctx.newPage()
    let last = Date.now()
    page.on('response', async (r) => {
      const req = r.request()
      if (!new URL(r.url()).pathname.startsWith('/api/') || req.method() === 'OPTIONS') return
      last = Date.now()
      let body
      try {
        body = await r.json()
      } catch {
        return
      }
      book[keyOf(req.method(), r.url(), req.postData())] = { status: r.status(), body }
    })
    await page.goto(WEB + p.path)
    if (p.click) {
      await page.waitForLoadState('networkidle')
      await page.locator(p.click).first().click()
    }
    // wait until the page has gone quiet (a running analysis keeps polling until it is done)
    const start = Date.now()
    while (Date.now() - last < 6000 && Date.now() - start < 8 * 60_000) await page.waitForTimeout(500)
    await page.waitForTimeout(1500)
    console.log(`${width} ${p.name}: ${Math.round((Date.now() - start) / 1000)}s`)
    await ctx.close()
  }
}
await browser.close()
mkdirSync(dirname(outFile), { recursive: true })
writeFileSync(outFile, JSON.stringify({ recordedAt: new Date().toISOString(), responses: book }, null, 1) + '\n')
console.log(`${Object.keys(book).length} responses -> ${outFile}`)
