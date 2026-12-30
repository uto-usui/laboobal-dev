import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { routes } from './live.mjs'
import { features, pairHair } from './features.ts'
import { checkLoad, load, machine } from './machine.mjs'

const labels = ['before', 'after', 'repeat']
const groups = 50
const size = 12
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length

export function order(index) {
  const turn = index % labels.length
  const rotated = [...labels.slice(turn), ...labels.slice(0, turn)]
  return index % 2 ? rotated.reverse() : rotated
}

export function inputs(name) {
  if (!['west', 'toward', 'stop', 'east'].includes(name))
    throw Error('操作は west、toward、stop、east から選んでください')
  const { start, keys } = routes[name]
  const yaw = start.yaw ?? Math.PI
  const frames = keys.flatMap(([ms, key]) => {
    const pace = key === 'Up' ? 1.4 : key === 'Down' ? -1.4 : 0
    return Array((ms * 60) / 1000).fill(
      pace
        ? { x: pace * Math.cos(yaw), z: pace * Math.sin(yaw) }
        : { x: 0, z: 0 },
    )
  })
  if (frames.length !== groups * size)
    throw Error('操作の長さが 10 秒ではありません')
  return frames
}

function median(values) {
  const sorted = values.toSorted((a, b) => a - b)
  return (sorted[groups / 2 - 1] + sorted[groups / 2]) / 2
}

export function compare(rows) {
  if (rows.length !== groups) throw Error('50 組の記録が必要です')
  function metric(key) {
    const values = rows.map((row) => {
      const [a, b, c] = labels.map((label) => {
        const v = row[label][key]
        if (v.length !== size || !v.every((t) => Number.isFinite(t) && t >= 0))
          throw Error('12 コマ分の計測値がありません')
        return mean(v)
      })
      return {
        before: a,
        after: b,
        repeat: c,
        difference: b - (a + c) / 2,
        noise: c - a,
      }
    })
    return {
      difference: median(values.map((v) => v.difference)),
      noise: median(values.map((v) => v.noise)),
      values,
    }
  }
  const js = metric('js')
  const total = metric('total')
  const verdict =
    Math.abs(total.noise) > 1
      ? 'repeat'
      : total.difference > 1
        ? 'increase'
        : 'keep'
  return { verdict, js, total }
}

function target(base, name) {
  const url = new URL('/lab/mitaka-platform/', base)
  url.search = base.search
  pairHair(url.searchParams)
  for (const [key, value] of Object.entries({
    mode: 'manual',
    speed: 1.4,
    time: 95,
    x: -52,
    y: 0,
    z: 3.6,
    yaw: Math.PI,
    heading: -Math.PI / 2,
    ...routes[name].start,
  }))
    url.searchParams.set(key, String(value))
  return url
}

async function open(browser, url, errors) {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 900 },
    deviceScaleFactor: 2,
  })
  const cloth = new Set()
  page.on('response', (res) => {
    const path = new URL(res.url()).pathname
    if (res.ok() && path.endsWith('/cloth.bin.gzip')) cloth.add(path)
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('簡易表示'))
      errors.push(m.text())
  })
  await page.goto(url.href, { timeout: 120000 })
  await page.waitForFunction(() => window.lab, null, { timeout: 180000 })
  const meta = await page.evaluate(() => {
    const { lab } = window
    const canvas = document.querySelector('canvas')
    const gl = canvas.getContext('webgl2')
    const pixel = new Uint8Array(4)
    const { origin, loaded, device, speed, width, height } = lab.report()
    // live で最初の 60 コマを待つ約 3 秒を、全ページで同じ長さにする。
    lab.step(180, { x: 0, z: 0 })
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    window.measureBlock = (frames) => {
      const js = [],
        total = []
      for (const input of frames) {
        const start = performance.now()
        lab.step(1, input)
        const submitted = performance.now()
        // 画面の 1 画素を読み戻すと、そのコマの描画が終わるまで待てる。
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
        const end = performance.now()
        js.push(submitted - start)
        total.push(end - start)
      }
      if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR)
        throw Error('WebGL の描画または読み戻しに失敗しました')
      return {
        js,
        total,
        tick: lab.tick,
        position: lab.hero.root.position.toArray(),
      }
    }
    return { origin, loaded, device, speed, width, height }
  })
  if (
    meta.speed !== 1.4 ||
    /SwiftShader|llvmpipe|software rasterizer/i.test(meta.device)
  )
    throw Error('歩く速さか描画環境が違います')
  for (const key of features) {
    const selected = url.searchParams.get(key)
    if (key === 'skin' && !selected) continue
    if (meta.loaded.includes(key) !== (selected !== 'old'))
      throw Error(`${key} の読み込み結果が指定と違います`)
  }
  if (meta.loaded.includes('cloth') && cloth.size !== 2)
    throw Error('上着とズボンの布がそろっていません')
  return { page, meta }
}

async function main([before, after, name, dir, ...extra]) {
  if (!dir || extra.length || !resolve(dir).startsWith(resolve('.work') + sep))
    throw Error('cause.mjs 変更前のURL 変更後のURL 操作 .work/新しい保存先')
  const frames = inputs(name)
  const urls = [before, after].map((s) => target(new URL(s), name))
  if (urls[0].href === urls[1].href) throw Error('比較する URL が同じです')
  checkLoad()
  await mkdir(resolve(dir, '..'), { recursive: true })
  await mkdir(dir)
  const save = (file, data) =>
    writeFile(join(dir, file), `${JSON.stringify(data, null, 2)}\n`, {
      flag: 'wx',
    })
  const start = load()
  await save('start.json', { start, name, urls: urls.map((u) => u.href) })
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const pages = {},
      meta = {},
      errors = []
    for (const label of labels) {
      const url = urls[Number(label === 'after')]
      const opened = await open(browser, url, errors)
      pages[label] = opened.page
      meta[label] = opened.meta
      const { width, height, device, loaded } = opened.meta
      if (
        width !== meta.before.width ||
        height !== meta.before.height ||
        device !== meta.before.device
      )
        throw Error('ページの描画条件がそろっていません')
      if (label === 'repeat' && loaded.join() !== meta.before.loaded.join())
        throw Error('変更前の 2 ページで読み込み結果が違います')
      if (errors.length) throw Error(errors.join('\n'))
    }
    const rows = []
    for (let i = 0; i < groups; i++) {
      const block = frames.slice(i * size, (i + 1) * size)
      const row = { order: order(i) }
      for (const label of row.order) {
        const data = await pages[label].evaluate(
          (batch) => window.measureBlock(batch),
          block,
        )
        if (data.tick !== 180 + (i + 1) * size)
          throw Error('更新番号がそろっていません')
        if (errors.length) throw Error(errors.join('\n'))
        row[label] = data
      }
      rows.push(row)
    }
    const end = load()
    const result = compare(rows)
    await save('frames.json', rows)
    await save('result.json', {
      name,
      urls: urls.map((u) => u.href),
      start,
      end,
      runner: machine(browser),
      meta,
      ...result,
    })
    await pages.after.screenshot({ path: join(dir, 'after.jpg'), scale: 'css' })
    console.log(
      result.verdict,
      '変更後の増分 (ms)',
      result.total.difference,
      '変更前同士の差 (ms)',
      result.total.noise,
    )
    process.exitCode = result.verdict === 'keep' ? 0 : 1
  } finally {
    // Chrome のプロセスが終了しても close() が戻らず、次の計測にロックが渡らないことがある。
    const timer = setTimeout(() => {
      console.warn('Chrome の終了通知を 15 秒待ちました')
      process.exit(process.exitCode ?? 1)
    }, 15000)
    try {
      await browser.close()
    } finally {
      clearTimeout(timer)
    }
  }
}

if (import.meta.main) await main(process.argv.slice(2))
