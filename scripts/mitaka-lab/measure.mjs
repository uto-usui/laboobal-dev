import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
const [url = 'http://localhost:4321', speed = '1.7', motion = 'old'] =
  process.argv.slice(2)
if (!['1.7', '1.4'].includes(speed))
  throw Error('速さは 1.7 か 1.4 を指定してください')
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  await page.route('**/measure.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  )
  await page.goto(new URL('/measure.html', url).href)
  const report = await page.evaluate(
    async ({ pace, motion }) => {
      const { measure, measureNext } = await import(
        '/scripts/mitaka-lab/scenarios.ts'
      )
      return motion === 'new' ? measureNext(pace) : measure(pace)
    },
    { pace: Number(speed), motion },
  )
  if (speed === '1.7' && motion === 'old') {
    // progress/r50-motion の表は一歩ごとのずれを集計してから mm 単位に丸めている。
    const expected = {
      walk: [0, 0],
      run: [4, 11],
      startstop: [0, 0],
      turn90: [9, 79],
      turn180: [25, 97],
      zig: [22, 95],
      zag: [31, 109],
      run180: [22, 215],
      idle: [0, 0],
    }
    for (const [name, pair] of Object.entries(expected)) {
      const { meanMm, maxMm } = report[name]
      assert.ok(Number.isFinite(meanMm) && Number.isFinite(maxMm), name)
      assert.deepEqual([Math.round(meanMm), Math.round(maxMm)], pair, name)
    }
  }
  console.log(JSON.stringify(report))
  for (const [name, entry] of Object.entries(report))
    assert.ok(entry.valid, `${name} で接地を測れませんでした`)
} finally {
  await browser.close()
}
