import { chromium } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { loadavg } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { summary } from './timing.ts'

const platform = ['west', 'toward', 'stop']
const east = { yaw: 0, heading: Math.PI / 2 }
const routes = {
  west: { start: {}, keys: [[10000, 'Up']] },
  toward: { start: { x: -66, heading: Math.PI / 2 }, keys: [[10000, 'Down']] },
  stop: { start: { x: -62, time: 97 }, keys: [[3000, 'Down'], [7000]] },
  up: { start: { x: 20.78, z: 1 }, keys: [[10000, 'Up']] },
  down: { start: { ...east, x: 4.8, y: 6, z: 1 }, keys: [[10000, 'Up']] },
  hall: { start: { ...east, x: -21, y: 6, z: 4.1 }, keys: [[10000, 'Up']] },
  directions: {
    start: { x: -61, z: 2.8 },
    keys: [
      [1200, 'Up'],
      [1200, 'Down'],
      [900, 'Left'],
      [900, 'Right'],
      [900, 'Up', 'Left'],
      [900, 'Down', 'Right'],
      [900, 'Up', 'Right'],
      [900, 'Down', 'Left'],
      [3000],
    ],
  },
}

// 影や反射のカメラは除く。描画のあとには補間前の姿勢に戻る。
function observe() {
  const { lab } = window
  const { hero, scene, camera } = lab
  const { root } = hero
  const head = hero.rig.bones.get('head')
  if (!head) throw Error('頭の骨が見つかりません')
  const frames = []
  const inputs = []
  const keys = new Set()
  const view = hero.view
  const before = scene.onBeforeRender
  const point = root.position.clone()
  let fraction = 1
  let sampled = false
  hero.view = function (t) {
    view.call(this, t)
    fraction = t
    sampled = false
  }
  for (const type of ['keydown', 'keyup'])
    window.addEventListener(type, (e) => {
      if (type === 'keydown') keys.add(e.code)
      else keys.delete(e.code)
      inputs.push({ ms: performance.now(), type, code: e.code })
    })
  scene.onBeforeRender = function (...args) {
    before.apply(this, args)
    if (args[2] !== camera || sampled || !inputs.length) return
    sampled = true
    const ms = performance.now()
    const m = root.matrixWorld.elements
    const up = m[5] / Math.hypot(m[4], m[5], m[6])
    point.setFromMatrixPosition(head.matrixWorld).project(camera)
    frames.push({
      ms,
      tick: lab.tick,
      fraction,
      yaw: (Math.atan2(m[8], m[10]) * 180) / Math.PI,
      tilt: (Math.acos(Math.max(-1, Math.min(1, up))) * 180) / Math.PI,
      head: [
        ((point.x + 1) * innerWidth) / 2,
        ((1 - point.y) * innerHeight) / 2,
      ],
      position: root.position.toArray(),
      keys: [...keys],
    })
  }
  window.liveRecord = { frames, inputs }
  const { loaded, device, speed, width, height } = lab.report()
  return {
    loaded,
    device,
    speed,
    width,
    height,
    viewport: [innerWidth, innerHeight],
    dpr: devicePixelRatio,
  }
}

export function analyze(name, { frames, inputs }) {
  const failures = []
  const intervals = []
  const turns = []
  const idle = []
  const residuals = []
  const mixed = frames.filter((f) => f.fraction > 0 && f.fraction < 1).length
  if (!mixed) failures.push('補間したコマがない')
  if (frames.length < 3) throw Error('描いたコマが足りません')
  const released = inputs.findLast((e) => e.type === 'keyup')?.ms
  const maxTilt = Math.max(...frames.map((f) => f.tilt))
  if (maxTilt > 1) failures.push('根元の傾きが 1 度を超えた')
  let previous = 0
  for (const [i, b] of frames.entries()) {
    if (
      ![
        b.ms,
        b.tick,
        b.fraction,
        b.yaw,
        b.tilt,
        ...b.head,
        ...b.position,
      ].every(Number.isFinite)
    )
      throw Error('不正な姿勢または時刻です')
    if (!i) continue
    const a = frames[i - 1]
    const c = frames[i + 1]
    intervals.push(b.ms - a.ms)
    const radians = ((b.yaw - a.yaw) * Math.PI) / 180
    const delta =
      (Math.atan2(Math.sin(radians), Math.cos(radians)) * 180) / Math.PI
    if (
      previous * delta < 0 &&
      Math.min(Math.abs(previous), Math.abs(delta)) >= 5
    )
      turns.push(i)
    previous = delta
    if (a.ms >= released + 2000 && !a.keys.length && !b.keys.length)
      idle.push(Math.hypot(...b.head.map((p, k) => p - a.head[k])))
    if (name === 'toward' && c)
      residuals.push(
        Math.hypot(...b.head.map((p, k) => p - (a.head[k] + c.head[k]) / 2)),
      )
  }
  if (turns.length) failures.push('連続するコマで逆方向に 5 度以上回った')
  const idlePx = idle.length ? Math.max(...idle) : null
  const towardPx = residuals.length ? Math.max(...residuals) : null
  if (idlePx > 2) failures.push('停止後の頭の移動が 2 画素を超えた')
  if (['stop', 'directions'].includes(name) && idlePx === null)
    failures.push('停止後の記録がない')
  if (name === 'toward' && towardPx === null)
    failures.push('歩行中の頭の記録がない')
  const first = frames[0].position
  const last = frames.at(-1).position
  if (
    (name === 'up' && last[1] - first[1] < 1) ||
    (name === 'down' && first[1] - last[1] < 1)
  )
    failures.push('階段を移動していない')
  if (name === 'directions') {
    const directions = new Set(frames.map((f) => f.keys.toSorted().join()))
    for (const [, ...keys] of routes.directions.keys)
      if (
        !directions.has(
          keys
            .map((k) => `Arrow${k}`)
            .sort()
            .join(),
        )
      )
        failures.push(`操作が記録されていない ${keys.join('+')}`)
  } else if (Math.abs(last[0] - first[0]) < 1) failures.push('歩いていない')
  return {
    mixed,
    maxTilt,
    turns,
    idlePx,
    towardPx,
    intervalMs: summary(intervals),
    failures,
  }
}

async function record(browser, url, name) {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 900 },
    deviceScaleFactor: 2,
    reducedMotion: 'no-preference',
  })
  const errors = []
  const cloth = new Set()
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('簡易表示'))
      errors.push(m.text())
  })
  page.on('response', (res) => {
    const path = new URL(res.url()).pathname
    if (res.ok() && path.endsWith('/cloth.bin.gzip')) cloth.add(path)
  })
  try {
    const target = new URL('/lab/mitaka-platform/', url)
    target.search = url.search
    for (const [key, value] of Object.entries({
      mode: 'live',
      speed: 1.4,
      light: 'new',
      motion: 'new',
      cloth: 'new',
      hair: 'new',
      ...routes[name].start,
    }))
      target.searchParams.set(key, String(value))
    await page.goto(target.href, { timeout: 120000 })
    await page.waitForFunction(() => window.lab?.tick > 1, null, {
      timeout: 180000,
    })
    const meta = await page.evaluate(observe)
    if (/SwiftShader|llvmpipe|software rasterizer/i.test(meta.device))
      throw Error('GPU を使っていません')
    if (
      !['light', 'motion', 'cloth', 'hair'].every((k) =>
        meta.loaded.includes(k),
      ) ||
      !['cloth/cloth.bin.gzip', 'cloth/trousers/cloth.bin.gzip'].every((file) =>
        [...cloth].some((path) => path.endsWith(`/${file}`)),
      )
    )
      throw Error(
        '光、動き、上着、ズボン、髪の読み込みを確認できません ' +
          JSON.stringify([meta.loaded, ...cloth]),
      )
    for (const [ms, ...keys] of routes[name].keys) {
      for (const key of keys) await page.keyboard.down(`Arrow${key}`)
      await page.waitForTimeout(ms)
      for (const key of keys) await page.keyboard.up(`Arrow${key}`)
    }
    const data = await page.evaluate(() => window.liveRecord)
    if (errors.length) throw Error(errors.join('\n'))
    return {
      name,
      params: Object.fromEntries(target.searchParams),
      meta,
      ...data,
      result: analyze(name, data),
    }
  } finally {
    await page.close()
  }
}

async function main() {
  const {
    positionals: [address, dir, ...selected],
    values,
  } = parseArgs({
    allowPositionals: true,
    options: { once: { type: 'boolean' } },
  })
  if (
    !address ||
    !dir ||
    new Set(selected).size !== selected.length ||
    selected.some((k) => !Object.hasOwn(routes, k))
  )
    throw Error(
      'live.mjs URL 新しい保存先 [west toward stop up down hall directions] [--once]',
    )
  const names = selected.length ? selected : Object.keys(routes)
  const url = new URL(address)
  if (
    [...url.searchParams.keys()].some((k) =>
      [
        'solo',
        'silhouette',
        'camera',
        'hide',
        'x',
        'y',
        'z',
        'yaw',
        'heading',
        'time',
        'test',
        'shot',
      ].includes(k),
    )
  )
    throw Error('開始位置、カメラ、人物の表示は操作ごとに指定します')
  const load = loadavg()[0]
  if (load > 18) throw Error(`1 分の負荷が 18 を超えています: ${load}`)
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], {
    encoding: 'utf8',
  }).trim()
  await mkdir(dir)
  const save = (file, data) =>
    writeFile(join(dir, `${file}.json`), `${JSON.stringify(data, null, 2)}\n`, {
      flag: 'wx',
    })
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const runs = []
    const totals = {}
    for (const name of names) {
      const intervals = []
      const count = values.once || name === 'directions' ? 1 : 3
      for (let i = 1; i <= count; i++) {
        const data = await record(browser, url, name)
        const file = `${name}-${i}`
        await save(file, data)
        const { frames, result } = data
        for (let j = 1; j < frames.length; j++)
          intervals.push(frames[j].ms - frames[j - 1].ms)
        console.log(file, JSON.stringify(result))
        runs.push({ file, ...result })
      }
      totals[name] = summary(intervals)
    }
    function meets(mean, p95) {
      return platform.every(
        (name) => totals[name].mean <= mean && totals[name].p95 <= p95,
      )
    }
    const complete = !values.once && platform.every((name) => totals[name])
    const report = {
      commit,
      chrome: browser.version(),
      load,
      intervalMs: totals,
      runs,
      motion: runs.every((r) => !r.failures.length),
      fps30: complete ? meets(33.3, 35) : null,
      fps60: complete ? meets(16.7, 20) : null,
    }
    await save('summary', report)
    console.log(
      '動き',
      report.motion,
      '30 コマ',
      report.fps30,
      '60 コマ',
      report.fps60,
    )
    if (!report.motion || report.fps30 === false) process.exitCode = 1
  } finally {
    await browser.close()
  }
}

if (import.meta.main) await main()
