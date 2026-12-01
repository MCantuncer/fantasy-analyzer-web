// The Our Estimates board on a long night scrolls sideways under its pinned names and total. A pin may hide a game
// only whole: no card cut in two by a pin's edge or peeking out around it, at any desktop width, at rest or after
// the reader scrolls (the board shows whole games and stops on a game's edge). Can found this twice by hand.
import { test, expect } from '@playwright/test'
import { auditPage } from './audit'
import { mockServer, recordedAt, settle, TOKEN } from './mock'

test.skip(({ viewport }) => viewport?.width !== 1280, 'this spec sets its own widths')

for (const width of [1100, 1280, 1440, 1920]) {
  test(`whole games beside the pins at ${width}`, async ({ page, colorScheme }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.clock.setFixedTime(new Date(recordedAt))
    await page.addInitScript(
      ({ token, theme }) => {
        localStorage.setItem('session-token', token)
        localStorage.setItem('theme', theme)
      },
      { token: TOKEN, theme: colorScheme === 'light' ? 'light' : 'dark' },
    )
    await mockServer(page)
    await page.goto('/?view=estimates')
    await settle(page)
    const board = page.locator('.kw')
    await board.scrollIntoViewIfNeeded()
    expect(await board.getAttribute('data-wide'), 'the recorded night is long enough to scroll').not.toBeNull()

    const scroller = page.locator('.kw-scroll')
    const problems: string[] = []
    for (const to of [0, 37, 200, 'end'] as const) {
      await scroller.evaluate((el, x) => el.scrollTo({ left: x === 'end' ? el.scrollWidth : x, behavior: 'instant' }), to)
      await page.waitForTimeout(300) // the snap
      for (const it of await page.evaluate(auditPage))
        if (it.where.includes('kw-')) problems.push(`scrolled to ${to}: [${it.kind}] "${it.text}" (${it.where}) by ${it.by ?? ''}`)
    }
    expect(problems, problems.join('\n')).toEqual([])
  })
}
