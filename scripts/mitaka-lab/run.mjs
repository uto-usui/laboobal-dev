import { chromium } from '@playwright/test'
import { existsSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { summary } from './timing.ts'

const [address = 'http://localhost:4321', output, limit = '600'] =
  process.argv.slice(2)
const url = new URL('/lab/mitaka-platform/', address)
url.search = new URL(address).search
url.searchParams.set('mode', output ? 'manual' : 'bench')
if (output) {
  if (existsSync(output)) throw Error('録画の保存先に同名のファイルがあります')
  if (
    !Number.isInteger(Number(limit)) ||
    Number(limit) < 1 ||
    Number(limit) > 600
  )
    throw Error('1〜600 コマを指定してください')
  if (spawnSync('ffmpeg', ['-version']).status !== 0)
    throw Error('録画には ffmpeg が必要です')
}
const browser = await chromium.launch({ channel: 'chrome' })
async function open() {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.text().includes('簡易表示'))
      errors.push(msg.text())
  })
  await page.goto(url.href)
  await page.waitForFunction(() => window.lab, null, { timeout: 180000 })
  function check() {
    if (errors.length) throw Error(errors.join('\n'))
  }
  check()
  return { page, check }
}
async function record() {
  const { page, check } = await open()
  const encoder = spawn(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-n',
      '-f',
      'image2pipe',
      '-framerate',
      '60',
      '-i',
      '-',
      '-c:v',
      'libx264',
      '-crf',
      '16',
      '-pix_fmt',
      'yuv420p',
      output,
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  )
  const closed = once(encoder, 'close')
  try {
    for (let i = 0; i < Number(limit); i++) {
      const jpeg = await page.evaluate(() => {
        window.lab.step()
        return document
          .querySelector('canvas')
          .toDataURL('image/jpeg', 0.96)
          .split(',')[1]
      })
      check()
      if (encoder.exitCode !== null) throw Error('録画に失敗しました')
      if (!encoder.stdin.write(Buffer.from(jpeg, 'base64')))
        await once(encoder.stdin, 'drain')
    }
  } finally {
    encoder.stdin.end()
  }
  if ((await closed)[0] !== 0) throw Error('録画に失敗しました')
  return page.evaluate(() => window.lab.report())
}
async function compare() {
  const runs = { old: [], new: [] }
  const choices = new URLSearchParams(url.search)
  for (let i = 0; i < 3; i++) {
    for (const key of ['old', 'new']) {
      for (const name of ['motion', 'light', 'cloth'])
        url.searchParams.set(
          name,
          key === 'old' ? 'old' : (choices.get(name) ?? 'new'),
        )
      const { page, check } = await open()
      const data = await page.evaluate(() => window.lab.finish())
      check()
      await page.close()
      if (
        data.frames.length !== 600 ||
        data.width !== 1920 ||
        data.height !== 1080
      )
        throw Error('計測条件が違います')
      console.error(
        key,
        i + 1,
        data.intervalMs,
        data.gpuMs,
        data.skipped,
        data.loaded,
      )
      runs[key].push(data)
    }
  }
  return Object.fromEntries(
    Object.entries(runs).map(([name, list]) => [
      name,
      {
        intervalMs: summary(list.flatMap((r) => r.intervals)),
        gpuMs: summary(list.flatMap((r) => r.gpu)),
        skipped: list.reduce((sum, r) => sum + r.skipped, 0),
        runs: list,
      },
    ]),
  )
}
try {
  console.log(JSON.stringify(output ? await record() : await compare()))
} finally {
  await browser.close()
}
