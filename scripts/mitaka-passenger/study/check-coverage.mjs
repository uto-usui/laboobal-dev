import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'

// Vite 経由で配布時の GLB と同じデコーダー、歩行、毛先の透明度を使う。
const [number = '35', origin = 'http://localhost:5317'] = process.argv.slice(2)
assert.match(number, /^\d+$/)
const browser = await chromium.launch({ args: ['--enable-gpu'] })
try {
  const page = await browser.newPage()
  await page.goto(origin)
  const report = await page.evaluate(async (number) => {
    const { verify } = await import(
      '/scripts/mitaka-passenger/study/coverage.js'
    )
    return verify(number)
  }, number)
  console.table(report)
  for (const row of report) {
    assert(row.bare > 100, '耳の検査範囲を確認してください')
    assert.equal(row.exposed, 0, '耳を覆う毛束に隙間があります')
  }
} finally {
  await browser.close()
}
