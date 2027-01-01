import { chromium } from '@playwright/test'
import { readFile, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { dev } from 'astro'
import { parseArgs } from 'node:util'
import { relative, sep } from 'node:path'
const {
  positionals: [prefix, ref],
  values: { views },
} = parseArgs({
  allowPositionals: true,
  options: { views: { type: 'boolean' } },
})
if (!prefix) throw Error('出力先を指定してください')
const commit =
  ref &&
  execFileSync(
    'git',
    ['rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`],
    { encoding: 'utf8' },
  ).trim()

const server = await dev({
  server: { port: 4487 },
  vite: {
    plugins: commit
      ? [
          {
            name: 'reference-station',
            enforce: 'pre',
            load(id) {
              const path = relative(process.cwd(), id.split('?')[0])
                .split(sep)
                .join('/')
              if (/^src\/demos\/mitaka-station\/(?!next\/).+\.ts$/.test(path)) {
                return execFileSync('git', ['show', `${commit}:${path}`], {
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
  channel: views || process.env.METAL ? 'chrome' : undefined,
})
try {
  if (views) await captureViews()
  else await captureConcourse()
} finally {
  await browser.close()
  await server.stop()
}

async function captureConcourse() {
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
}

async function captureViews() {
  const review = 'scripts/mitaka-review'
  const jobs = []
  for (const file of ['stills', 'extra'])
    jobs.push(...JSON.parse(await readFile(`${review}/${file}.json`, 'utf8')))
  for (const name of ['L1', 'S4', 'L7', 'P4', 'C1']) {
    const job = jobs.find((j) => j.name === name)
    if (!job?.at?.length) throw Error(`${name} の撮影時刻が見つかりません`)
    const [width, height] = job.size
    const page = await browser.newPage({ viewport: { width, height } })
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error' || /簡易表示|Context Lost/.test(msg.text()))
        errors.push(msg.text())
    })
    // Astro のページと同じサーバーから stage.js を読み、比較元の差し替えを全画角に適用する。
    const entry = `${review}/index.html`
    await page.route(`**/${entry}`, (route) => route.fulfill({ path: entry }))
    await page.goto(`${url}/${entry}`)
    await page.waitForFunction(
      () => 'stage' in window || document.querySelector('.demo-fallback'),
      null,
      { timeout: 180000 },
    )
    const frames = await page.evaluate((job) => {
      const { stage } = window
      if (!stage) throw Error('三鷹駅を描画できませんでした')
      const fps = job.fps ?? 60
      const ticks = job.at.map((t) => Math.round(t * fps))
      const images = []
      stage.start(job.start)
      for (let i = 1; i <= Math.max(...ticks); i++) {
        const t = i / fps
        const key = job.keys?.find((k) => t > k.from && t <= k.until)
        const draw = ticks.some((at) => at >= i && at - i <= 20)
        stage.step(1 / fps, key, job.shot, draw)
        if (ticks.includes(i)) images.push(stage.image())
      }
      return images
    }, job)
    await page.close()
    if (errors.length) throw Error(errors.join('\n'))
    for (const [i, frame] of frames.entries()) {
      const suffix =
        frames.length === 1 ? '' : `-${String(i + 1).padStart(4, '0')}`
      await writeFile(
        `${prefix}-${name}${suffix}.jpg`,
        Buffer.from(frame.split(',')[1], 'base64'),
      )
    }
    console.log(name, frames.length)
  }
}
