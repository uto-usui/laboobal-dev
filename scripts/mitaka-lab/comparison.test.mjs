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

test('5通りを30回で比較し、同じ値ならGPU時間や描画待ちが増えても合格する', async () => {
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
      r.old.runs.map((x) => x.order - 6 * i),
      [1, 4, 5],
    )
    assert.deepEqual(
      r.new.runs.map((x) => x.order - 6 * i),
      [2, 3, 6],
    )
    assert.ok(r.old.runs.every((x) => x.enabled.length === 0))
  }
  const text = table({ preflight: [], speed: 1.4 }, results)
  assert.match(text, /1\.4 m\/s/)
  assert.match(table({ preflight: [], speed: 1.7 }, results), /1\.7 m\/s/)
  assert.equal(text.match(/^\| \d+ \|/gm).length, 30)
  assert.match(
    text,
    /\| 30 \| 服と髪 \| 3 \| 今回 \| 40.00 \| 5 \| 5 \| 2.00 \| 2.00 \|/,
  )
})

test('回ごとの平均を平均せず、全間隔の平均と95パーセンタイルを比べる', async () => {
  const r = await pairs(
    fake(({ side, pair }) =>
      side === 'new' && pair === 1 ? [20, 20, 20] : [40],
    ),
    [],
  )
  assert.equal(r.new.intervalMs.mean, 28)
  assert.equal(r.new.intervalMs.p95, 40)
  assert.deepEqual(r.difference.mean, { ms: -12, percent: -30 })
})

for (const [later, verdict] of [
  [38, 'pass'],
  [40, 'increase'],
]) {
  test(`現行同士の差が負でも絶対値までの増加は6組で再判定する（${verdict}）`, async () => {
    const results = await suite(
      fake(({ side, pair, enabled }) => {
        if (side === 'old') return [30, 50]
        if (!enabled.length) return [28, 48]
        if (enabled.length === 4) return [pair <= 3 ? 34 : 2 * later - 50, 50]
        return [60]
      }),
      () => {},
    )
    const all = results[1]
    assert.equal(all.verdict, verdict)
    assert.deepEqual(
      all.old.runs.map((r) => r.order),
      [7, 10, 11, 14, 15, 18],
    )
    assert.equal(all.firstDifference.mean.ms, 2)
    assert.equal(results[4].new.runs.at(-1).order, 36)
  })
}

test('平均が改善しても上位5%が揺れを超えたら3組で増加と判定する', async () => {
  const results = await suite(
    fake(({ enabled }) => (enabled.length === 4 ? [30, 41] : [40])),
    () => {},
  )
  assert.equal(results[1].verdict, 'increase')
  assert.equal(results[1].old.runs.length, 3)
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
