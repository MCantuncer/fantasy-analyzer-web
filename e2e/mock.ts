// The recorded server (fixtures/api.json) the UI checks run on, and the page helpers they share.
import type { Page, Route } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
export const load = <T,>(file: string): T => JSON.parse(readFileSync(join(here, file), 'utf8')) as T

export const { recordedAt, responses } = load<{ recordedAt: string; responses: Record<string, { status: number; body: unknown }> }>(
  'fixtures/api.json',
)

// A session token the recorded answers belong to; the mocked server takes any token.
export const TOKEN = 'e2e-session'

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


/** `answers`: a fixtures file whose answers stand in for the recorded ones on this page (a night the recording
 *  doesn't hold, like Crazy 1's settled calls), keyed like the recording or by method and address alone.
 *  `edit`: changes a copy of an answer on its way out (a field the recording predates), by address. */
export async function mockServer(
  page: Page,
  missing: Set<string> = new Set(),
  answers?: string,
  edit?: (path: string, body: unknown) => unknown,
) {
  const own = answers ? load<{ responses: Record<string, { status: number; body: unknown }> }>(answers).responses : {}
  await page.route(/^https?:\/\/[^/]*(espncdn\.com|espn\.com)\//, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: PICTURE }))
  await page.route(/accounts\.google\.com|paddle\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }))
  await page.route('**/api/**', (route: Route) => {
    const req = route.request()
    const url = new URL(req.url())
    const hit =
      own[keyOf(req.method(), url.pathname, req.postData())] ??
      own[`${req.method()} ${url.pathname}`] ??
      responses[keyOf(req.method(), url.pathname, req.postData())] ??
      byPath.get(`${req.method()} ${url.pathname}`)
    if (!hit) {
      missing.add(`${req.method()} ${url.pathname}`)
      return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'not recorded' }) })
    }
    const body = edit ? edit(url.pathname, structuredClone(hit.body)) : hit.body
    return route.fulfill({ status: hit.status, contentType: 'application/json', body: JSON.stringify(body) })
  })
}

/** Waits for the page to settle: data in, fonts in, no loading screen. */
export async function settle(page: Page) {
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(400)
}
