import { chromium } from '@playwright/test'
import { existsSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { cpus } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { parseArgs } from 'node:util'
import { features, parts, pairHair } from './features.ts'
import { pairs, suite, table, cases, verdict } from './comparison.mjs'
import { checkLoad, load, machine, fabrics } from './machine.mjs'

const {
  positionals: [address = 'http://localhost:4321', output, limit = '600'],
  values: { suite: directory, smoke, row, skin = false },
} = parseArgs({
  allowPositionals: true,
  options: {
    suite: { type: 'string' },
    smoke: { type: 'boolean' },
    row: { type: 'string' },
    skin: { type: 'boolean' },
  },
})
if ((row || skin) && !directory)
  throw Error('--row と --skin は --suite と併用してください')
if (row !== undefined && !cases.some(([id]) => id === row))
  throw Error('--row は noise, all, light, motion, cloth のいずれかです')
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
  if (!row) throw Error('--suite は --row で 1 行ずつ計測してください')
  const query = new URL(address).searchParams
  if (
    [...query.keys()].some((key) => key !== 'speed') ||
    (query.has('speed') && query.get('speed') !== '1.4')
  )
    throw Error('--suite は 1.4 m/s で測ります')
  url.searchParams.set('speed', '1.4')
  for (const part of skin ? features : parts)
    if (
      !existsSync(
        new URL(
          `../../src/demos/mitaka-station/next/${part}/index.ts`,
          import.meta.url,
        ),
      )
    )
      throw Error(`next/${part}/index.ts がないため合否を判定できません`)
  if (!resolve(directory).startsWith(resolve('.work') + sep))
    throw Error('処理名を含む記録は .work/ に保存してください')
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
checkLoad()
if (directory) await mkdir(directory, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
async function open() {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
  })
  const errors = []
  const clothFiles = new Set()
  page.on('response', (response) => {
    const path = new URL(response.url()).pathname
    if (response.ok() && path.endsWith('/cloth.bin.gzip')) clothFiles.add(path)
  })
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.text().includes('簡易表示'))
      errors.push(msg.text())
  })
  await page.goto(url.href)
  await page.waitForFunction(() => window.lab, null, { timeout: 180000 })
  function check() {
    if (
      directory &&
      url.searchParams.get('cloth') === 'new' &&
      clothFiles.size !== 2
    )
      throw Error('上着とズボンの両方を読み込めませんでした')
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
  const before = load(Boolean(directory))
  const { page, check } = await open()
  try {
    const data = await page.evaluate(() => window.lab.finish())
    const after = load(Boolean(directory))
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
      before.cpuLoad1m,
      after.cpuLoad1m,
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
  const result = await pairs(measure, enabled, smoke ? 1 : 6)
  return { smoke: Boolean(smoke), ...result }
}

async function runSuite() {
  const meta = {
    startedAt: new Date().toISOString(),
    ...machine(browser),
    cpu: cpus()[0].model,
    speed: Number(url.searchParams.get('speed')),
    skin,
    cloth: fabrics(),
  }
  const previous = []
  for (const [id] of cases) {
    const file = [`${id}-12.json`, `${id}.json`]
      .map((name) => join(directory, name))
      .find((path) => existsSync(path))
    if (!file) continue
    const { meta: old, ...result } = JSON.parse(await readFile(file, 'utf8'))
    if (
      !['commit', 'chrome', 'os', 'model', 'speed', 'skin', 'cloth'].every(
        (key) => JSON.stringify(meta[key]) === JSON.stringify(old[key]),
      )
    )
      throw Error('保存済みの計測と条件が違います')
    previous.push(result)
    for (const r of [...result.old.runs, ...result.new.runs])
      order = Math.max(order, r.order)
  }
  if (previous.some((r) => r.id === row)) {
    const noise = previous.find((r) => r.id === 'noise')
    const all = previous.find((r) => r.id === 'all')
    const next =
      noise &&
      all &&
      (verdict(noise, all) === 'repeat'
        ? 'noise'
        : noise.old.runs.length === 12 && all.old.runs.length === 6
          ? 'all'
          : null)
    if (row !== next) throw Error('この組み合わせは計測済みです')
  }
  const results = await suite(
    measure,
    async (result) => {
      meta.finishedAt = new Date().toISOString()
      await writeFile(
        join(
          directory,
          `${result.id}${result.old.runs.length === 12 ? '-12' : ''}.json`,
        ),
        `${JSON.stringify({ meta, ...result })}\n`,
        { flag: 'wx' },
      )
    },
    { row, skin, previous },
  )
  meta.startedAt = results
    .flatMap((r) => [...r.old.runs, ...r.new.runs])
    .map((r) => r.before.at)
    .sort()[0]
  const report = table(meta, results)
  await writeFile(join(directory, 'summary.md'), report)
  console.log(report)
}
try {
  if (directory) await runSuite()
  else console.log(JSON.stringify(output ? await record() : await compare()))
} finally {
  await browser.close()
}
