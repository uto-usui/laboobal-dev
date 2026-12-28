// ページで歩かせ、毎秒 60 コマの骨の行列と、服に渡した値を書き出す。replay.py が読む。
//   node record.mjs <URL> <出力の JSON> <秒数> '<[{"from":0.5,"until":9,"dir":3.14,"speed":1.7}]>'
import { chromium } from '@playwright/test'
import { writeFile } from 'node:fs/promises'

const [base, out, seconds, keys] = process.argv.slice(2)
const url = new URL('/lab/mitaka-platform/', base)
url.search = new URL(base).search
const start = { x: -70, z: -3.4, yaw: Math.PI, heading: -Math.PI / 2, time: 40 }
for (const [key, value] of Object.entries({
  ...start,
  mode: 'manual',
  solo: 1,
  hide: 1,
}))
  if (!url.searchParams.has(key)) url.searchParams.set(key, value)
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 160, height: 90 } })
  await page.goto(url.href, { timeout: 180000 })
  await page.waitForFunction(() => window.lab, null, { timeout: 240000 })
  const data = await page.evaluate(
    async ({ keys, last }) => {
      const { lab } = window
      const { rig } = lab.hero
      const names = [...rig.bones.keys()]
      const rows = []
      for (let i = 1; i <= last; i++) {
        const t = i / 60
        const key = keys.find((k) => t > k.from && t <= k.until)
        lab.step(1, {
          x: key ? Math.cos(key.dir) * key.speed : 0,
          z: key ? Math.sin(key.dir) * key.speed : 0,
        })
        rows.push(
          names.map((n) =>
            rig.bones
              .get(n)
              .matrixWorld.elements.map((v) => Math.round(v * 1e6) / 1e6),
          ),
        )
        if (i % 30 === 0) await new Promise(requestAnimationFrame)
      }
      const frames = lab
        .report()
        .frames.map(({ current, previous, blend, fallback }) => ({
          current,
          previous,
          blend,
          fallback,
        }))
      return { names, rows, frames }
    },
    { keys: JSON.parse(keys), last: Math.round(Number(seconds) * 60) },
  )
  await writeFile(out, JSON.stringify(data))
  console.log(`${data.rows.length} コマを書き出しました`)
} finally {
  await browser.close()
}
