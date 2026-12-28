import { chromium } from '@playwright/test'
const [url = 'http://localhost:4321', speed = '1.7'] = process.argv.slice(2)
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  await page.route('**/measure.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }),
  )
  await page.goto(new URL('/measure.html', url).href)
  const report = await page.evaluate(async (pace) => {
    const { measure } = await import('/scripts/mitaka-lab/scenarios.ts')
    return measure(pace)
  }, Number(speed))
  console.log(JSON.stringify(report))
} finally {
  await browser.close()
}
