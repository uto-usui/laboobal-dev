import { chromium } from '@playwright/test'
import { mkdir, writeFile, readFile, readdir } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { parseArgs } from 'node:util'
import { features } from './features.ts'
import { checkLoad, load, machine, fabrics } from './machine.mjs'
import { distribution, intervals, judge, sequence } from './rounds.mjs'

const east = { yaw: 0, heading: Math.PI / 2 }
export const routes = {
  west: { start: {}, keys: [[10000, 'Up']] },
  toward: { start: {}, keys: [[10000, 'Down']] },
  // 西向きの画面では反転しても頭の差が小さい。南向きにして体の向きが 180 度になる歩きも試す。
  cross: {
    start: { x: -60, yaw: Math.PI / 2, heading: Math.PI },
    keys: [[4000, 'Down'], [6000]],
  },
  east: { start: { x: -66, ...east }, keys: [[10000, 'Up']] },
  'east-back': { start: { x: -66, ...east }, keys: [[10000, 'Down']] },
  stop: { start: { x: -62, time: 94 }, keys: [[3000, 'Down'], [7000]] },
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
  const { origin, loaded, device, speed, width, height, queue } = lab.report()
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
      inputs.push({
        ms: performance.now(),
        stationTime: origin.time + lab.tick / 60,
        type,
        code: e.code,
      })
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
      contact: [...hero.rig.contact],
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
  return {
    loaded,
    device,
    speed,
    width,
    height,
    viewport: [innerWidth, innerHeight],
    dpr: devicePixelRatio,
    warmup: {
      limit: queue.limit,
      readyAt: queue.readyAt,
      submitted: queue.warmup,
    },
  }
}

function plantedAround(frames, i) {
  // 速度を測った区間の前後 0.5 秒を、姿勢の更新時刻で調べる。
  const time = (f) => f.tick + f.fraction
  const start = time(frames[i - 1]) - 30
  const end = time(frames[i]) + 30
  if (time(frames[0]) > start || time(frames.at(-1)) < end) return false
  for (let j = i - 1; j >= 0 && time(frames[j]) >= start; j--)
    if (!bothDown(frames[j])) return false
  for (let j = i; j < frames.length && time(frames[j]) <= end; j++)
    if (!bothDown(frames[j])) return false
  return true
}

function bothDown({ contact }) {
  return contact?.[0] === true && contact[1] === true
}

export function analyze(name, { frames, inputs, contactTail = [] }) {
  const contacts = name === 'stop' ? frames.concat(contactTail) : frames
  const failures = []
  const intervals = []
  const turns = []
  const idle = []
  const speeds = []
  const exceeded = new Set()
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
    // 描く間隔が均等とは限らない。壁時計ではなく姿勢の更新時刻で補う。
    const dt = b.tick - a.tick + (b.fraction - a.fraction)
    const standing = a.ms >= released + 2000 && !a.keys.length && !b.keys.length
    if (standing && dt > 0) {
      const speed =
        (60 * Math.hypot(...b.head.map((p, k) => p - a.head[k]))) / dt
      speeds.push(speed)
      if (speed > 120) {
        const limit = name === 'stop' && plantedAround(contacts, i) ? 200 : 120
        if (speed > limit) exceeded.add(limit)
      }
    }
    if (!c) continue
    const span = c.tick - a.tick + (c.fraction - a.fraction)
    if (span <= 0) continue
    const t = dt / span
    const error = Math.hypot(
      ...b.head.map((p, k) => p - (a.head[k] + (c.head[k] - a.head[k]) * t)),
    )
    if (standing && !c.keys.length) idle.push(error)
    if (name === 'toward' || (name === 'cross' && c.ms < released))
      residuals.push(error)
  }
  if (turns.length) failures.push('連続するコマで逆方向に 5 度以上回った')
  const idlePx = idle.length ? Math.max(...idle) : null
  const idlePxPerSecond = speeds.length ? Math.max(...speeds) : null
  const towardPx = residuals.length ? Math.max(...residuals) : null
  if (idlePx > 2) failures.push('停止後の頭のずれが 2 画素を超えた')
  for (const limit of exceeded)
    failures.push(`停止後の頭の速さが毎秒 ${limit} 画素を超えた`)
  if (towardPx > 12) failures.push('歩行中の頭のずれが 12 画素を超えた')
  if (
    ['stop', 'directions', 'cross'].includes(name) &&
    (idlePx === null || idlePxPerSecond === null)
  )
    failures.push('停止後の記録がない')
  if (['toward', 'cross'].includes(name) && towardPx === null)
    failures.push('歩行中の頭の記録がない')
  const first = frames[0].position
  const last = frames.at(-1).position
  if (name === 'toward' && last[0] <= first[0])
    failures.push('カメラに向かって歩いていない')
  if (name === 'east' && last[0] <= first[0]) failures.push('東へ進んでいない')
  if (name === 'east-back' && last[0] >= first[0])
    failures.push('東を向いて後退していない')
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
  } else if (
    name === 'cross' ? first[2] - last[2] < 1 : Math.abs(last[0] - first[0]) < 1
  )
    failures.push('歩いていない')
  return {
    mixed,
    maxTilt,
    turns,
    idlePx,
    idlePxPerSecond,
    towardPx,
    intervalMs: distribution(intervals),
    failures,
  }
}

async function record(browser, url, name, baseline = false) {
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
    if (!baseline) target.search = url.search
    for (const [key, value] of Object.entries({
      mode: 'live',
      // 最初の 60 コマを待つ間も電車が進むので、駅の時計を 3 秒早く始める。
      time: 95,
      speed: 1.4,
      light: 'new',
      motion: 'new',
      cloth: 'new',
      hair: 'new',
      ...routes[name].start,
    }))
      target.searchParams.set(key, String(value))
    if (baseline) {
      for (const key of features) target.searchParams.set(key, 'old')
      target.searchParams.set('shadow', 'full')
      target.searchParams.set('wait', '1')
    }
    await page.goto(target.href, { timeout: 120000 })
    await page.waitForFunction(() => window.lab?.queue.readyAt > 0, null, {
      timeout: 180000,
    })
    const meta = await page.evaluate(observe)
    if (meta.warmup.limit !== (target.searchParams.get('wait') === '1' ? 1 : 2))
      throw Error('描画の待ち方が指定と違います')
    if (/SwiftShader|llvmpipe|software rasterizer/i.test(meta.device))
      throw Error('GPU を使っていません')
    if (baseline && meta.loaded.length)
      throw Error('基準に新しい機能が含まれています')
    if (
      !baseline &&
      (!['light', 'motion', 'cloth', 'hair'].every((k) =>
        meta.loaded.includes(k),
      ) ||
        !['cloth/cloth.bin.gzip', 'cloth/trousers/cloth.bin.gzip'].every(
          (file) => [...cloth].some((path) => path.endsWith(`/${file}`)),
        ))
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
    if (name === 'stop') {
      // 最後の速度も前後を見て判定する。描画間隔や頭のずれには延長分を含めない。
      const last = data.frames.at(-1)
      await page.waitForFunction(
        (end) => {
          const f = window.liveRecord.frames.at(-1)
          return f.tick + f.fraction >= end
        },
        last.tick + last.fraction + 30,
        { timeout: 10000 },
      )
      data.contactTail = await page.evaluate(
        (count) =>
          window.liveRecord.frames
            .slice(count)
            .map(({ tick, fraction, contact }) => ({
              tick,
              fraction,
              contact,
            })),
        data.frames.length,
      )
    }
    if (await page.evaluate(() => window.lab.queue.losses))
      throw Error('計測中に WebGL の描画が切れました')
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

async function round(browser, url, dir, reference, group, control) {
  if (!resolve(dir).startsWith(resolve('.work') + sep))
    throw Error('処理名を含む記録は .work/ に保存してください')
  await mkdir(dir, { recursive: true })
  const files = (await readdir(dir))
    .filter((f) => /^round-\d+\.json$/.test(f))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  const read = async (path) => JSON.parse(await readFile(path, 'utf8'))
  const history = []
  const meta = {
    ...machine(browser),
    query: url.search,
    cloth: fabrics(),
    group,
    control: control.origin,
  }
  const prior = reference ? await read(reference) : null
  const sameHost = (m) =>
    ['chrome', 'model', 'os'].every((k) => meta[k] === m[k])
  if (prior && (!sameHost(prior.meta) || !prior.normal))
    throw Error('基準値か実行環境が違います')
  for (const file of files) {
    const r = await read(join(dir, file))
    if (
      !sameHost(r.meta) ||
      (r.meta.group ?? 'standard') !== group ||
      meta.commit !== r.meta.commit ||
      meta.query !== r.meta.query ||
      JSON.stringify(meta.cloth) !== JSON.stringify(r.meta.cloth)
    )
      throw Error('計測条件が変わりました。新しい保存先を使ってください')
    history.push(r)
  }
  const normal = prior?.normal ?? history[0]?.reference
  if (history.length && history[0].reference !== normal)
    throw Error('途中で基準を変更できません')
  const { verdict } = judge(history, normal, group)
  if (verdict === 'unknown') {
    if (
      new Date(history.at(-1).end.at).toDateString() ===
      new Date().toDateString()
    )
      throw Error('除外が 3 回になりました。日を改めて続けてください')
  } else if (verdict !== 'pending') throw Error('判定済みです')
  if (history.length && Date.now() - Date.parse(history.at(-1).end.at) < 600000)
    throw Error('前の計測の終了から 10 分以上あけてください')
  const id = history.length + 1
  const row = { id, meta, reference: normal, start: load(), results: {} }
  for (const key of sequence(group)) {
    const baseline = key === 'before' || key === 'after'
    const check = key === 'controlBefore' || key === 'controlAfter'
    const data = check
      ? await record(browser, control, 'toward')
      : await record(browser, url, baseline ? 'west' : key, baseline)
    if (
      key === 'east' &&
      data.frames.at(-1).position[0] - data.frames[0].position[0] < 1
    )
      throw Error('東への前進を確認できません')
    row.results[key] = data
    row[key] =
      baseline || check ? data.result.intervalMs : intervals(data.frames)
    console.log(key, JSON.stringify(data.result))
  }
  row.end = load()
  const decision = judge([...history, row], normal, group)
  const save = (path, obj) =>
    writeFile(join(dir, path), `${JSON.stringify(obj, null, 2)}\n`, {
      flag: 'wx',
    })
  await save(`round-${id}.json`, row)
  await save(`decision-${id}.json`, { meta, ...decision })
  console.log(decision)
  if (['fail', 'unknown'].includes(decision.verdict)) process.exitCode = 1
}

async function main() {
  const {
    positionals: [address, dir, ...selected],
    values,
  } = parseArgs({
    allowPositionals: true,
    options: {
      once: { type: 'boolean' },
      round: { type: 'boolean' },
      reference: { type: 'string' },
      control: { type: 'string' },
      'with-east': { type: 'boolean' },
      'east-only': { type: 'boolean' },
      integration: { type: 'boolean' },
    },
  })
  if (
    !address ||
    !dir ||
    new Set(selected).size !== selected.length ||
    selected.some((k) => !Object.hasOwn(routes, k))
  )
    throw Error(
      'live.mjs URL 保存先 [west east east-back toward cross stop up down hall directions] [--once] または --round --control e1b195c5のURL [--with-east | --east-only | --integration] [--reference 基準の判定ファイル]',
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
  const groups = ['with-east', 'east-only', 'integration'].filter(
    (k) => values[k],
  )
  if (
    groups.length > 1 ||
    (values.round
      ? values.once || selected.length
      : values.reference || values.control || groups.length)
  )
    throw Error('計測の指定を確認してください')
  const control = values.control ? new URL(values.control) : null
  if (
    values.round &&
    (!control || control.origin === url.origin || control.search)
  )
    throw Error(
      '--control に e1b195c5 の別サーバーの URL を引数なしで指定してください',
    )
  const initialLoad = checkLoad()
  if (!values.round) await mkdir(dir)
  const save = (file, data) =>
    writeFile(join(dir, `${file}.json`), `${JSON.stringify(data, null, 2)}\n`, {
      flag: 'wx',
    })
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    if (values.round)
      return await round(
        browser,
        url,
        dir,
        values.reference,
        groups[0] ?? 'standard',
        control,
      )
    const meta = machine(browser)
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
      totals[name] = distribution(intervals)
    }
    const report = {
      ...meta,
      load: initialLoad,
      intervalMs: totals,
      runs,
      motion: runs.every((r) => !r.failures.length),
    }
    await save('summary', report)
    console.log('動き', report.motion)
    if (!report.motion) process.exitCode = 1
  } finally {
    await browser.close()
  }
}

if (import.meta.main) await main()
