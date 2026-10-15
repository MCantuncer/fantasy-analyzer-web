// The checker's own test: a page with one of each kind of break must be caught, and the patterns the site uses
// on purpose (an ellipsis, a pinned top bar, a whole-row button, a full-height pinned column) must not be.
import { test, expect } from '@playwright/test'
import { auditPage } from './audit'

test.skip(({ viewport }) => viewport?.width !== 1280, 'one size is enough for the checker itself')

const kinds = async (html: string, page: import('@playwright/test').Page) => {
  await page.setContent(`<!doctype html><html><body style="margin:0;font:16px/1.3 sans-serif">${html}</body></html>`)
  return (await page.evaluate(auditPage)).map((i) => `${i.kind}:${i.text}`)
}

test('catches each kind of break', async ({ page }) => {
  expect(
    await kinds(
      `<div style="position:relative;height:60px">
         <span>Morant</span>
         <div style="position:absolute;left:0;top:0;width:90px;height:20px;background:#222;color:#fff">4.01</div>
       </div>
       <div style="position:relative;height:40px"><b>Alpha</b><b style="position:absolute;left:8px;top:0">Beta</b></div>
       <div style="width:60px;overflow:hidden;white-space:nowrap">Antetokounmpo scores</div>
       <p style="margin-left:1200px;white-space:nowrap">past the edge of the screen</p>
       <div style="overflow-x:auto;width:300px"><div style="display:grid;grid-template-columns:150px 150px 150px 80px;width:530px">
         <div style="height:70px;background:#333;color:#fff">first</div>
         <div style="height:70px;background:#333;color:#fff;text-align:right">Half card</div>
         <div style="height:70px;background:#333;color:#fff">third</div>
         <div style="position:sticky;right:0;align-self:stretch;background:#000;color:#fff">9.99</div>
       </div></div>`,
      page,
    ),
  ).toEqual(
    expect.arrayContaining([
      'covered:Morant',
      expect.stringMatching(/^text-overlap:(Alpha|Beta)$/),
      'clipped:Antetokounmpo scores',
      'off-screen:past the edge of the screen',
      expect.stringMatching(/^too-wide:page is \d+px on a 1280px screen$/),
      'covered:Half card',
    ]),
  )
})

test('leaves the patterns we mean alone', async ({ page }) => {
  expect(
    await kinds(
      `<header style="position:sticky;top:0;height:40px;background:#111;color:#fff">Top bar</header>
       <div style="width:60px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">Antetokounmpo</div>
       <div style="position:relative;height:40px"><span>Row label</span><button style="position:absolute;inset:0;background:none;border:0"></button></div>
       <div style="overflow-x:auto;width:300px"><div style="display:grid;grid-template-columns:220px 200px 80px;width:500px">
         <div style="height:70px;background:#333;color:#fff">first</div>
         <div style="height:70px;background:#333;color:#fff">Morant card</div>
         <div style="position:sticky;right:0;align-self:stretch;background:#000;color:#fff">4.01</div>
       </div></div>
       <div style="height:2000px"></div>`,
      page,
    ),
  ).toEqual([])
})
