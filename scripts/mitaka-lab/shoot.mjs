import { current, pairHair } from './features.ts'
import { chromium } from '@playwright/test'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
const { positionals: names, values } = parseArgs({
  allowPositionals: true,
  options: {
    review: { type: 'string', default: 'scripts/mitaka-review' },
    url: { type: 'string', default: 'http://localhost:4321' },
    out: { type: 'string', default: '.work/mitaka-lab' },
    video: { type: 'boolean' },
    old: { type: 'boolean' },
  },
})
if (!names.length) throw Error('撮る画角を指定してください')
const library = async (name) =>
  JSON.parse(await readFile(join(values.review, `${name}.json`), 'utf8'))
const added = [
  // 静止姿勢にも視線と布の更新を反映するため、撮影時刻の1秒前から進める。
  ...['W1', 'E1'].map((name, i) => ({
    name,
    size: [1920, 1080],
    start: { x: -60, z: 3.6, yaw: i ? 0 : Math.PI, time: 107 },
    at: [1],
    shot: {
      world: true,
      from: [i ? -63.4 : -56.6, 1.9, 3.6],
      to: [i ? -57 : -63, 1.2, 3.6],
    },
  })),
  {
    name: 'G3',
    size: [1280, 720],
    start: { yaw: Math.PI },
    every: 1,
    total: 10,
    shot: { follow: true },
  },
]
const motionScenes = JSON.parse(
  await readFile(new URL('./motion-scenes.json', import.meta.url), 'utf8'),
)
const jobs = [
  ...added,
  ...motionScenes,
  ...(await library(values.video ? 'videos' : 'stills')),
  ...(await library(values.video ? 'stills' : 'videos')),
  ...(await library('extra')),
]
const browser = await chromium.launch({ channel: 'chrome' })
await mkdir(values.out, { recursive: true })
const photos = []
try {
  for (const name of names) {
    const job = jobs.find((j) => j.name === name)
    if (!job) throw Error(`画角がありません ${name}`)
    const {
      shot,
      start,
      size: [width, height],
    } = job
    const url = new URL('/lab/mitaka-platform/', values.url)
    url.search = new URL(values.url).search
    const params = url.searchParams
    for (const [key, value] of Object.entries({
      ...start,
      heading: Math.PI / 2 - start.yaw,
      mode: 'manual',
      fov: shot.fov ?? 55,
      shot: name,
    }))
      if (!params.has(key) || key === 'mode' || key === 'shot')
        params.set(key, value)
    if (values.old) current(params)
    pairHair(params)
    if (shot.hero === false) params.set('hide', '1')
    if (!shot.follow) {
      params.set('camera', [...shot.from, ...shot.to].join(','))
      if (!shot.world) params.set('relative', '1')
    }
    const page = await browser.newPage({ viewport: { width, height } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error' || msg.text().includes('簡易表示'))
        errors.push(msg.text())
    })
    await page.goto(url.href, { timeout: 180000 })
    await page.waitForFunction(() => window.lab, null, { timeout: 240000 })
    const fps = job.fps ?? 60
    const last = Math.round((job.total ?? Math.max(...job.at)) * fps)
    const movie =
      values.video || name === 'G3' || name === 'G1' || name === 'G2'
    if (movie && !job.total) throw Error(`${name} の動画の長さが未指定です`)
    const wanted = new Set((job.at ?? []).map((t) => Math.round(t * fps)))
    if (movie || job.every)
      for (let i = movie ? 1 : job.every; i <= last; i += movie ? 1 : job.every)
        wanted.add(i)
    const paths = []
    const ticks = []
    await page.exposeFunction('saveFrame', async (data, tick) => {
      ticks.push(tick)
      const path = join(
        values.out,
        wanted.size === 1
          ? `${name}.jpg`
          : `${name}-${String(paths.length + 1).padStart(4, '0')}.jpg`,
      )
      paths.push(path)
      await writeFile(path, Buffer.from(data, 'base64'), { flag: 'wx' })
    })
    const result = await page.evaluate(
      async ({ job, fps, last, wanted, movie }) => {
        const { lab } = window
        const canvas = document.querySelector('canvas')
        const gl = canvas.getContext('webgl2')
        const targets = new Set(wanted)
        const save = () =>
          window.saveFrame(
            canvas.toDataURL('image/jpeg', 0.93).split(',')[1],
            lab.tick,
          )
        for (let i = 0; i <= last; i++) {
          if (i) {
            const t = i / fps
            const key = job.keys?.find((k) => t > k.from && t <= k.until)
            const input = key
              ? {
                  x: Math.cos(key.dir) * key.speed,
                  z: Math.sin(key.dir) * key.speed,
                }
              : { x: 0, z: 0 }
            lab.step(60 / fps, job.name === 'G3' ? undefined : input)
          }
          if (!targets.has(i)) continue
          if (!movie)
            for (let n = 0; n < 12; n++) {
              lab.settle(10)
              gl.finish()
              await new Promise(requestAnimationFrame)
            }
          if (gl.isContextLost()) throw Error('描画中に WebGL が切れました')
          await save()
        }
        const { device, loaded, bytes, slip } = lab.report()
        return { device, loaded, bytes, slip }
      },
      { job, fps, last, wanted: [...wanted], movie },
    )
    await page.close()
    if (errors.length) throw Error(errors.join('\n'))
    console.log(name, paths.length, result.device, result.loaded, result.bytes)
    if (movie) {
      const first = Math.round((job.skip ?? 0) * fps) + 1
      if (
        ticks.length !== last ||
        ticks.some((t, i) => t !== ((i + 1) * 60) / fps)
      )
        throw Error(`${name} のコマに欠落または重複があります`)
      await writeFile(
        join(values.out, `${name}.frames.json`),
        JSON.stringify({
          job,
          params: Object.fromEntries(params),
          loaded: result.loaded,
          ticks: ticks.slice(first - 1),
          slip: result.slip,
        }),
        { flag: 'wx' },
      )
      const video = spawnSync(
        'ffmpeg',
        [
          '-loglevel',
          'error',
          '-n',
          '-framerate',
          String(fps),
          '-start_number',
          String(first),
          '-i',
          join(values.out, `${name}-%04d.jpg`),
          '-frames:v',
          String(paths.length - first + 1),
          '-c:v',
          'libx264',
          '-crf',
          motionScenes.includes(job) ? '20' : '16',
          '-threads',
          '3',
          '-movflags',
          '+faststart',
          '-pix_fmt',
          'yuv420p',
          join(values.out, `${name}.mp4`),
        ],
        { stdio: 'inherit' },
      )
      if (video.status !== 0) throw Error('動画を保存できませんでした')
    } else photos.push(...paths)
  }
} finally {
  await browser.close()
}
if (photos.length) {
  const result = spawnSync(
    'uv',
    ['run', join(values.review, 'luminance.py'), ...photos],
    { stdio: 'inherit' },
  )
  if (result.status !== 0) throw Error('明るさを測れませんでした')
}
