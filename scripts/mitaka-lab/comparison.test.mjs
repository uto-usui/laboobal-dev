import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pairs, suite, table } from './comparison.mjs'
import { summary } from './timing.ts'

function fake(intervals = [40]) {
  let order = 0
  return async ({ side, pair, enabled }) => {
    const values =
      typeof intervals === 'function'
        ? intervals({ side, pair, enabled })
        : intervals
    const sample = { gpuPercent: 5, cpuLoad1m: 2 }
    return {
      order: ++order,
      loaded: enabled,
      intervals: values,
      intervalMs: summary(values),
      before: sample,
      after: sample,
      device: 'test',
      gpu: [side === 'new' ? 200 : 10],
      skipped: side === 'new' ? 99 : 0,
    }
  }
}

test('5通りを60回で比較し、同じ値ならGPU時間や描画待ちが増えても合格する', async () => {
  const saved = []
  const results = await suite(fake(), (r) => saved.push(r.id))
  assert.deepEqual(saved, ['noise', 'all', 'light', 'motion', 'cloth'])
  assert.equal(results[1].verdict, 'pass')
  assert.deepEqual(
    results.map((r) => r.new.runs[0].enabled),
    [
      [],
      ['light', 'motion', 'cloth', 'hair'],
      ['light'],
      ['motion'],
      ['cloth', 'hair'],
    ],
  )
  for (const [i, r] of results.entries()) {
    assert.deepEqual(
      r.old.runs.map((x) => x.order - 12 * i),
      [1, 4, 5, 8, 9, 12],
    )
    assert.deepEqual(
      r.new.runs.map((x) => x.order - 12 * i),
      [2, 3, 6, 7, 10, 11],
    )
    assert.ok(r.old.runs.every((x) => x.enabled.length === 0))
  }
  const text = table({ preflight: [], speed: 1.4 }, results)
  assert.match(text, /1\.4 m\/s/)
  assert.match(table({ preflight: [], speed: 1.7 }, results), /1\.7 m\/s/)
  assert.equal(text.match(/^\| \d+ \|/gm).length, 60)
  assert.match(
    text,
    /\| 60 \| 服と髪 \| 6 \| 現行 \| 40.00 \| 5 \| 5 \| 2.00 \| 2.00 \|/,
  )
})

test('回ごとの平均を平均せず、全間隔の平均と95パーセンタイルを比べる', async () => {
  const r = await pairs(
    fake(({ side, pair }) =>
      side === 'new' && pair === 1 ? [20, 20, 20] : [40],
    ),
    [],
  )
  assert.equal(r.new.intervalMs.mean, 32.5)
  assert.equal(r.new.intervalMs.p95, 40)
  assert.deepEqual(r.difference.mean, { ms: -7.5, percent: -18.75 })
})

for (const [later, verdict] of [
  [42, 'pass'],
  [43, 'increase'],
]) {
  test(`現行同士の差が負でも絶対値までの増加は合格にする（${verdict}）`, async () => {
    const results = await suite(
      fake(({ side, enabled }) => {
        if (side === 'old') return [30, 50]
        if (!enabled.length) return [28, 48]
        if (enabled.length === 4) return [2 * later - 50, 50]
        return [60]
      }),
      () => {},
    )
    const all = results[1]
    assert.equal(all.verdict, verdict)
    assert.equal(all.old.runs.length, 6)
  })
}

test('平均が改善しても上位5%が揺れを超えたら6組で増加と判定する', async () => {
  const results = await suite(
    fake(({ enabled }) => (enabled.length === 4 ? [30, 41] : [40])),
    () => {},
  )
  assert.equal(results[1].verdict, 'increase')
  assert.equal(results[1].old.runs.length, 6)
})

test('揺れが5%を超えると2行だけ測り直し、12組でも大きければ見分けられない', async () => {
  const measure = fake(({ side, enabled }) => [
    side === 'new' && !enabled.length ? 43 : 40,
  ])
  const run = (row, previous) =>
    suite(measure, () => {}, { row, previous, skin: true })
  const noise = await run('noise')
  assert.equal(noise.length, 1)
  const all = await run('all', noise)
  assert.equal(all[1].verdict, 'repeat')
  assert.ok(all[1].new.runs.every((r) => r.enabled.includes('skin')))
  const repeated = await run('all', await run('noise', all))
  assert.equal(repeated[1].verdict, 'unknown')
  assert.equal(repeated[0].old.runs.length, 12)
  assert.equal(repeated[1].new.runs.length, 12)
})

test('読み込めなかった処理や空の測定結果を合格にしない', async () => {
  await assert.rejects(
    suite(
      async () => ({ loaded: [], intervals: [40], gpu: [], skipped: 0 }),
      () => {},
    ),
    /読み込み結果/,
  )
  await assert.rejects(
    suite(fake([]), () => {}),
    /描画間隔/,
  )
})
