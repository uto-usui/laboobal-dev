import { chromium } from '@playwright/test'
import { existsSync } from 'node:fs'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, writeFile } from 'node:fs/promises'
import { cpus, loadavg } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { features, parts, pairHair } from './features.ts'
import { pairs, suite, table } from './comparison.mjs'

const {
  positionals: [address = 'http://localhost:4321', output, limit = '600'],
  values: { suite: directory, smoke },
} = parseArgs({
  allowPositionals: true,
  options: { suite: { type: 'string' }, smoke: { type: 'boolean' } },
})
if (directory === '') throw Error('出力先を指定してください')
if ([output, directory, smoke].filter(Boolean).length > 1)
  throw Error('録画、--smoke、--suite は同時に指定できません')
const url = new URL('/lab/mitaka-platform/', address)
url.search = new URL(address).search
pairHair(url.searchParams)
url.searchParams.set('mode', output ? 'manual' : 'bench')
if (smoke) url.searchParams.set('smoke', '1')
else url.searchParams.delete('smoke')
if (directory) {
  const query = new URL(address).searchParams
  const speed = query.get('speed') ?? '1.4'
  if (
    [...query.keys()].some((key) => key !== 'speed') ||
    !['1.4', '1.7'].includes(speed)
  )
    throw Error('--suite は speed=1.4 または speed=1.7 のみ指定できます')
  url.searchParams.set('speed', speed)
  for (const part of parts)
    if (
      !existsSync(
        new URL(
          `../../src/demos/mitaka-station/next/${part}/index.ts`,
          import.meta.url,
        ),
      )
    )
      throw Error(`next/${part}/index.ts がないため合否を判定できません`)
  if (existsSync(directory)) throw Error('新しい出力フォルダを指定してください')
}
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
function load() {
  const stats = spawnSync('ioreg', ['-r', '-d1', '-c', 'IOAccelerator'], {
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
  })
  const devices = [
    ...(stats.stdout ?? '').matchAll(/"Device Utilization %"\s*=\s*(\d+)/g),
  ].map((m) => Number(m[1]))
  const gpuPercent = devices.length ? Math.max(...devices) : null
  if (directory && gpuPercent === null)
    throw Error('GPU の使用率を取得できませんでした')
  return { at: new Date().toISOString(), gpuPercent, cpuLoad1m: loadavg()[0] }
}
const preflight = []
if (directory) {
  for (let i = 0; i < 3; i++) {
    if (i) await sleep(3000)
    preflight.push(load())
    console.error(preflight.at(-1))
  }
  if (preflight.some((s) => s.gpuPercent > 10))
    throw Error(
      '開始前の GPU 使用率が 10% を超えています。ほかの作業の負荷を確認してください',
    )
  await mkdir(directory, { recursive: true })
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
let order = 0
async function measure({ side, pair, enabled }) {
  for (const name of features)
    url.searchParams.set(name, enabled.includes(name) ? 'new' : 'old')
  const before = load()
  const { page, check } = await open()
  try {
    const data = await page.evaluate(() => window.lab.finish())
    const after = load()
    check()
    if (
      data.frames.length !== (smoke ? 12 : 600) ||
      data.width !== 1920 ||
      data.height !== 1080
    )
      throw Error('計測条件が違います')
    if (
      directory &&
      (data.speed !== Number(url.searchParams.get('speed')) ||
        /SwiftShader|llvmpipe|software rasterizer/i.test(data.device))
    )
      throw Error('歩行速度か描画環境が違います')
    order++
    console.error(
      order,
      pair,
      side,
      data.intervalMs,
      data.loaded,
      before,
      after,
    )
    return { order, before, after, ...data }
  } finally {
    await page.close()
  }
}

async function compare() {
  const enabled = features.filter(
    (name) => url.searchParams.get(name) !== 'old',
  )
  const result = await pairs(measure, enabled, smoke ? 1 : 3)
  return { smoke: Boolean(smoke), ...result }
}

async function runSuite() {
  const meta = {
    startedAt: new Date().toISOString(),
    commit: execFileSync('git', ['rev-parse', 'HEAD'], {
      encoding: 'utf8',
    }).trim(),
    model: execFileSync('sysctl', ['-n', 'hw.model'], {
      encoding: 'utf8',
    }).trim(),
    cpu: cpus()[0].model,
    chrome: browser.version(),
    speed: Number(url.searchParams.get('speed')),
    preflight,
  }
  const results = await suite(measure, async (result) => {
    await writeFile(
      join(directory, `${result.id}.json`),
      `${JSON.stringify({ meta, ...result })}\n`,
      { flag: 'wx' },
    )
  })
  meta.finishedAt = new Date().toISOString()
  const report = table(meta, results)
  await writeFile(join(directory, 'summary.md'), report, { flag: 'wx' })
  console.log(report)
}
try {
  if (directory) await runSuite()
  else console.log(JSON.stringify(output ? await record() : await compare()))
} finally {
  await browser.close()
}
