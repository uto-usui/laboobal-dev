import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'

// Vite 経由で配布時の GLB と同じデコーダー、歩行、毛先の透明度を使う。
const [number = '35', origin = 'http://localhost:5317'] = process.argv.slice(2)
assert.match(number, /^\d+$/)
const browser = await chromium.launch({ args: ['--enable-gpu'] })
try {
  const page = await browser.newPage()
  const entry = new URL('/__coverage__', origin).href
  await page.route(entry, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><link rel="icon" href="data:,">',
    }),
  )
  await page.goto(entry)
  const report = await page.evaluate(async (number) => {
    const { verify } = await import(
      '/scripts/mitaka-passenger/study/coverage.js'
    )
    return verify(number)
  }, number)
  if (report.ground) {
    console.table(report.ground)
    assert.equal(report.ground.frames, 176)
    assert(
      report.ground.min >= -0.002 && report.ground.max <= 0.002,
      'ヒールの支持点が床から2 mmを超えてずれています',
    )
  }
  console.table(report.ears)
  console.table(report.eyes)
  for (const row of report.eyes) {
    assert(row.bare > 100, '目の検査範囲を確認してください')
    assert.equal(row.covered, 0, '前髪が目に重なっています')
  }
  for (const row of report.ears) {
    assert(row.bare > 100, '耳の検査範囲を確認してください')
    assert.equal(row.exposed, 0, '耳を覆う毛束に隙間があります')
  }
} finally {
  await browser.close()
}
