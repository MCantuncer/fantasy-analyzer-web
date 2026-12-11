// Steady / Swingy (PlayerRef.pts_tag, PlayerCardExtras.pts_spread) on recorded data: the recording predates
// the fields, so they are added on the way out. FA Targets with a swingy, a steady and an untagged row, then the
// card opened from the corner under a face, landing at Next game with his nights. Checked like the UI checks
// (covered, overlapping, cut off, off-screen text; console errors), and at rest under reduced motion.
import { test as base, expect, type Page } from '@playwright/test'
import { auditPage, type Issue } from './audit'
import { mockServer, recordedAt, settle, TOKEN } from './mock'

const test = base.extend<{ theme: 'light' | 'dark' }>({ theme: ['dark', { option: true }] })

const TAGS: (string | null)[] = ['swingy', null, 'steady', 'swingy', null, 'steady', null, null]

// 30 nights over two seasons, around a line of 12: most close, a few 10+ off, one past the clamp.
const Z = [0.3, -0.8, 1.6, -0.4, 0.9, -1.7, 0.2, 2.1, -0.6, 0.5, -1.1, 3.1, 0.7, -0.3, -1.9, 1.2, 0.1, -0.7, 1.8, -1.4,
  0.4, 2.4, -0.2, 0.8, -1.6, 0.6, -0.9, 1.5, -0.5, 0.3]
const WIDTH = 6.1
const spread = {
  j: 1.18,
  width: 6.2,
  low: 4.9,
  high: 19.5,
  nights: Z.map((z, i) => ({ season: i < 12 ? 2026 : 2027, line: 12, did: Math.max(0, Math.round(12 + z * WIDTH)), z })),
}

interface Report {
  pickups?: { add: { pts_tag?: string | null } }[]
}

function edit(path: string, body: unknown): unknown {
  const b = body as Record<string, unknown>
  if (path === '/api/analyze/job') {
    for (const r of [b.report, b.preview] as (Report | null | undefined)[]) {
      r?.pickups?.forEach((p, i) => (p.add.pts_tag = TAGS[i % TAGS.length]))
    }
  }
  if (path === '/api/player-card/extras') {
    b.pts_tag = 'swingy'
    b.pts_spread = spread
  }
  return b
}

async function open(page: Page, theme: string) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() !== 'error' || (m.text().startsWith('Failed to load resource') && m.location().url.includes('/api/'))) return
    errors.push(`console: ${m.text().slice(0, 160)}`)
  })
  await page.clock.setFixedTime(new Date(recordedAt))
  await page.addInitScript(
    ({ theme, token }) => {
      localStorage.setItem('theme', theme)
      localStorage.setItem('session-token', token)
    },
    { theme, token: TOKEN },
  )
  await mockServer(page, new Set(), undefined, edit)
  await page.goto('/?league=744636428&season=2027&tab=moves')
  await settle(page)
  return errors
}

const said = (list: Issue[]) => list.map((it) => `[${it.kind}] "${it.text}" (${it.where}) ${it.by ?? ''}`)

test('FA rows carry the word, and its corner opens the card at Next game with his nights', async ({ page, theme }, info) => {
  const errors = await open(page, theme)
  const margins = page.locator('.fa-margin .hand')
  await expect(margins.first()).toBeVisible()
  expect(await page.locator('.fa-item').first().locator('.fa-margin .hand').getAttribute('data-k')).toBe('swingy')
  expect(await page.locator('.fa-item').nth(1).locator('.fa-margin').count()).toBe(0)
  await page.locator('.fa-item').first().scrollIntoViewIfNeeded()
  const rowIssues = (await page.evaluate(auditPage)).filter((it) => /fa-|hand/.test(it.where))
  if (process.env.E2E_SHOTS) await page.locator('.fa-list').screenshot({ path: info.outputPath('rows.png') })
  // a 44px tap target in the corner under the face
  const box = (await page.locator('.fa-margin button').first().boundingBox())!
  expect(box.height).toBeGreaterThanOrEqual(44)

  await page.locator('.fa-margin button').first().click()
  await settle(page)
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('.spread svg')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Swingy, see his nights against our line' })).toBeVisible()
  await expect(dialog.getByRole('img', { name: /^Swingy\. His last 30 nights against our points line/ })).toBeVisible()
  // landed at Next game: its title in view under the tabs
  const title = (await dialog.locator('#pc-next-title').boundingBox())!
  expect(title.y).toBeGreaterThan(0)
  expect(title.y).toBeLessThan(page.viewportSize()!.height * 0.6)
  const cardIssues = (await page.evaluate(auditPage)).filter((it) => /pc-|ng-|spread|hand/.test(it.where))
  if (process.env.E2E_SHOTS) await page.screenshot({ path: info.outputPath('card.png') })
  // at rest under reduced motion: nothing moving
  const moving = await page.evaluate(
    () => document.getAnimations().filter((a) => a.playState === 'running' && /hand|sp-/.test(String((a.effect as KeyframeEffect)?.target?.getAttribute?.('class') ?? ''))).length,
  )
  expect(moving).toBe(0)
  const report = [...said(rowIssues), ...said(cardIssues), ...errors]
  expect(report, report.join('\n')).toEqual([])
})
