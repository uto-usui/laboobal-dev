import { chromium } from '@playwright/test'
import { writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { dev } from 'astro'
const [prefix, ref] = process.argv.slice(2)
const server = await dev({
  server: { port: 4487 },
  vite: {
    plugins: ref
      ? [
          {
            name: 'reference-station',
            enforce: 'pre',
            load(id) {
              const path = id.slice(process.cwd().length + 1)
              if (
                /^src\/demos\/mitaka-station\/(station|places|render|lens|people\/actor)\.ts$/.test(
                  path,
                )
              ) {
                console.error(path)
                return execFileSync('git', ['show', `${ref}:${path}`], {
                  encoding: 'utf8',
                })
              }
            },
          },
        ]
      : [],
  },
})
const url = `http://localhost:${server.address.port}`
const browser = await chromium.launch({
  channel: process.env.METAL ? 'chrome' : undefined,
})
try {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    reducedMotion: 'reduce',
  })
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window)
    // 最初の描画で視野内の乗客を登録し、読み込み中の描画回数で姿勢に差が出ないようにする。
    let registered = false
    window.requestAnimationFrame = (callback) => {
      if (callback.name !== 'tick') return raf(callback)
      function draw() {
        if (document.querySelector('.mitaka .loading')) {
          if (registered || !document.querySelector('.mitaka[data-playable]')) {
            raf(draw)
            return
          }
          registered = true
        }
        callback(0)
      }
      return raf(draw)
    }
  })
  const files = new Set()
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (u.protocol === 'http:' && u.origin === new URL(url).origin) {
      u.searchParams.delete('t')
      u.searchParams.delete('v')
      files.add(u.pathname + u.search)
    }
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.text().includes('簡易表示'))
      errors.push(msg.text())
  })
  await page.goto(new URL('/mitaka-station/', url).href, { timeout: 300000 })
  await page.waitForSelector('.mitaka[data-playable]', { timeout: 300000 })
  await page.waitForSelector('.mitaka .loading', {
    state: 'detached',
    timeout: 300000,
  })
  await page.waitForLoadState('networkidle')
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise((resolve) => setTimeout(resolve, 1000))
    for (let i = 0; i < 3; i++) {
      window.dispatchEvent(new Event('blur'))
      await new Promise((resolve) => setTimeout(resolve, 300))
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
    }
  })
  await page.addStyleTag({
    content: '.mitaka .hud,.info-toggle{display:none!important}',
  })
  console.log(
    await page.evaluate(() => {
      const canvas = document.querySelector('.mitaka .view')
      const gl = canvas.getContext('webgl2')
      return [
        canvas.width,
        canvas.height,
        gl.getParameter(
          gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL,
        ),
      ]
    }),
  )
  await page.locator('.mitaka .view').screenshot({ path: `${prefix}.png` })
  await writeFile(`${prefix}.json`, JSON.stringify([...files].sort(), null, 2))
  const details = [...files].filter((path) => path.endsWith('.glb.gzip'))
  if (details.length !== 9)
    throw Error(`駅の詳細モデルの取得数が違います ${details.length}`)
  if (errors.length) throw Error(errors.join('\n'))
  console.log(files.size)
} finally {
  await browser.close()
  await server.stop()
}
