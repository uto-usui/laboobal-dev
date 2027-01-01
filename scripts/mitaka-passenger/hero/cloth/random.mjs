// 種から決まる操作で歩かせ、毎秒 60 コマの骨の姿勢と、服に渡した値を種ごとに書き出す。count.py が読む。
//   node random.mjs <開発サーバーの URL> <出力のフォルダ> <始めの種> <終わりの種> [<秒数> <速さ>]
import { chromium } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const [base, out, from, until, seconds = '8', speed = '1.4'] =
  process.argv.slice(2)
if (!until)
  throw Error(
    '開発サーバーの URL、出力のフォルダ、始めの種、終わりの種を渡してください',
  )
const cloth = new URL(
  '../../../../src/demos/mitaka-station/next/cloth/cloth.json',
  import.meta.url,
)
const { names } = JSON.parse(await readFile(cloth, 'utf8')).hull
await mkdir(out, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--disable-gpu'],
})
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.error(e.message))
  await page.route('**/random.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><script type="module" src="/scripts/mitaka-passenger/hero/cloth/random.ts"></script>',
    }),
  )
  await page.goto(new URL('/random.html', base).href)
  await page.waitForFunction(() => window.record, null, { timeout: 60000 })
  for (let seed = +from; seed <= +until; seed++) {
    const { bones, ...rest } = await page.evaluate(
      (args) => window.record(...args),
      [seed, +seconds, +speed, names],
    )
    await writeFile(`${out}/${seed}.bin`, Buffer.from(bones, 'base64'))
    await writeFile(`${out}/${seed}.json`, JSON.stringify(rest))
  }
} finally {
  await browser.close()
}
