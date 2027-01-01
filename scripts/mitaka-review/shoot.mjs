import { spawnSync } from 'node:child_process'
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium } from '@playwright/test'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string' },
    video: { type: 'boolean', default: false },
    log: { type: 'boolean', default: false },
  },
})
const [file, ...names] = positionals
if (!file || !values.out) {
  console.error(
    '使い方: node scripts/mitaka-review/shoot.mjs <stills|videos|extra|一覧の JSON> [名前...] --out <出力先> [--video] [--log]',
  )
  process.exit(1)
}
const list = file.endsWith('.json') ? resolve(file) : join(here, `${file}.json`)
const all = JSON.parse(readFileSync(list, 'utf8'))
const unknown = names.filter((name) => !all.some((job) => job.name === name))
if (unknown.length) throw new Error(`一覧に無い名前: ${unknown.join(', ')}`)
const jobs = names.length ? all.filter((job) => names.includes(job.name)) : all
for (const { name, at, every, total } of jobs) {
  if (every ? !(every > 0 && total > 0) : !at?.length)
    throw new Error(`${name}: at か、every と total を正しく指定する`)
  if (values.video && every !== 1)
    throw new Error(`${name}: 動画は every が 1 のものだけを撮れる`)
}
const out = resolve(values.out)
mkdirSync(out, { recursive: true })

// Vite は astro の依存なので、直接 import できない
const astro = createRequire(import.meta.url).resolve('astro/package.json')
const vite = createRequire(astro).resolve('vite')
const { createServer } = await import(pathToFileURL(vite))
const page = `/${relative(root, here)}/index.html`
const server = await createServer({
  configFile: false,
  root,
  logLevel: 'error',
  cacheDir: '.work/mitaka-review/vite',
  optimizeDeps: { entries: [page.slice(1)] },
  // 撮影の途中で、ほかの作業の保存による再読み込みを起こさない
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
})
await server.listen()
const origin = `http://127.0.0.1:${server.httpServer.address().port}`
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
})

const failures = []
try {
  const queue = [...jobs]
  const work = async () => {
    while (queue.length) {
      const job = queue.shift()
      try {
        await shoot(job)
      } catch (error) {
        failures.push(`${job.name}: ${error.message}`)
      }
    }
  }
  await Promise.all([work(), work(), work()])
} finally {
  // 撮り終えたあと、閉じる処理が返ってこないことがある
  await Promise.race([browser.close(), sleep(5000)])
}
if (failures.length) console.error(failures.join('\n'))
process.exit(failures.length ? 1 : 0)

// 露出、足の接地点、乗客の状態が次の撮影に残らないよう、1 件ごとに開き直す
async function shoot(job) {
  for (const file of readdirSync(out))
    if (file.startsWith(`${job.name}-`) && /-\d{4}\.jpg$/.test(file))
      rmSync(join(out, file))
  const [width, height] = job.size
  const tab = await browser.newPage({ viewport: { width, height } })
  try {
    await capture(tab, job)
  } finally {
    await tab.close()
  }
  if (values.video) encode(job)
}

async function capture(tab, job) {
  tab.on('pageerror', (error) => failures.push(`${job.name}: ${error.message}`))
  tab.on('console', (message) => {
    // 読み込みに失敗した区画は、警告だけを出して簡易表示のまま続く
    if (/簡易表示|Context Lost/.test(message.text()))
      failures.push(`${job.name}: ${message.text()}`)
  })
  await tab.exposeFunction('save', (name, url) =>
    writeFileSync(
      join(out, `${name}.jpg`),
      Buffer.from(url.split(',')[1], 'base64'),
    ),
  )
  await tab.goto(origin + page)
  await tab.waitForFunction(() => window.stage, null, { timeout: 300_000 })
  const gpu = await tab.evaluate(() => window.stage.gpu())
  const states = await tab.evaluate(run, job)
  console.log(`${job.name}: ${states.length} 枚、${gpu}`)
  if (values.log)
    writeFileSync(
      join(out, `${job.name}.json`),
      `${JSON.stringify(states, null, 1)}\n`,
    )
}

// ブラウザの中で動く
async function run(job) {
  const { stage, save } = window
  const fps = job.fps ?? 60
  const wanted = new Set((job.at ?? []).map((t) => Math.round(t * fps)))
  const last = Math.round((job.total ?? Math.max(...job.at)) * fps)
  for (let i = job.every; i <= last; i += job.every) wanted.add(i)
  const states = []
  stage.start(job.start)
  for (let i = 1; i <= last; i++) {
    const t = i / fps
    const key = job.keys?.find(({ from, until }) => t > from && t <= until)
    // 描かない間の画面が薄く残るので、直前の 20 コマも描く
    let draw = false
    for (let ahead = 0; ahead <= 20; ahead++) draw ||= wanted.has(i + ahead)
    const state = stage.step(1 / fps, key, job.shot, draw)
    if (!wanted.has(i)) continue
    states.push({ t, ...state })
    const number = String(states.length).padStart(4, '0')
    await save(
      wanted.size > 1 ? `${job.name}-${number}` : job.name,
      stage.image(),
    )
  }
  return states
}

function encode(job) {
  const fps = job.fps ?? 60
  const skip = Math.round((job.skip ?? 0) * fps)
  const count = Math.round(job.total * fps)
  const { status, stderr } = spawnSync(
    'ffmpeg',
    [
      ...['-v', 'error', '-y', '-framerate', String(fps)],
      ...['-start_number', String(skip + 1)],
      ...['-i', join(out, `${job.name}-%04d.jpg`)],
      ...['-frames:v', String(count - skip)],
      ...['-c:v', 'libx264', '-crf', '24', '-preset', 'slow'],
      ...['-pix_fmt', 'yuv420p', '-movflags', '+faststart'],
      join(out, `${job.name}.mp4`),
    ],
    { encoding: 'utf8' },
  )
  if (status !== 0) {
    failures.push(`${job.name}: 動画にできなかった ${stderr ?? ''}`)
    return
  }
  for (let i = 1; i <= count; i++)
    rmSync(join(out, `${job.name}-${String(i).padStart(4, '0')}.jpg`))
}
