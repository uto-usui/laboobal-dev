import { chromium } from '@playwright/test'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
const [folder, origin = 'http://localhost:5317'] = process.argv.slice(2)
const lens = JSON.parse(readFileSync(join(folder, 'camera.json')))
const out = join(folder, 'lighting')
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ args: ['--enable-gpu'] })
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 600))
  })
  // Vite 単体にはサイトのトップがない。撮影用の空のページから同じオリジンのモジュールを読む。
  const entry = new URL('/__portrait__', origin).href
  await page.route(entry, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><link rel="icon" href="data:,">',
    }),
  )
  await page.goto(entry)
  const images = await page.evaluate(async (lens) => {
    const { compare } = await import(
      '/scripts/mitaka-passenger/study/compare-light.js'
    )
    return compare(lens)
  }, lens)
  if (errors.length) throw new Error(errors.join('\n'))
  for (const [name, pixels] of Object.entries(images)) {
    writeFileSync(join(out, `${name}.png`), Buffer.from(pixels, 'base64'))
  }
  console.log(lens.number, Object.keys(images))
} finally {
  await browser.close()
}
