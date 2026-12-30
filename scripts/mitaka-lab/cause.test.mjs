import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compare, inputs, order } from './cause.mjs'

function sample(time) {
  return { js: Array(12).fill(10), total: Array(12).fill(time) }
}

function series(after, repeat = 20) {
  return Array.from({ length: 50 }, () => ({
    before: sample(20),
    after: sample(after),
    repeat: sample(repeat),
  }))
}

test('順番は6組で全通りを使い、最初に戻る', () => {
  const orders = Array.from({ length: 6 }, (_, i) => order(i).join())
  assert.equal(new Set(orders).size, 6)
  assert.deepEqual(order(6), order(0))
})

test('判定と同じ方向へ10秒進み、電車を見るときは3秒で止まる', () => {
  for (const [name, speed] of Object.entries({
    west: -1.4,
    toward: 1.4,
    east: 1.4,
    stop: 1.4,
  })) {
    const frames = inputs(name)
    assert.equal(frames.length, 600)
    frames.forEach(({ x, z }, i) => {
      assert.equal(x, name === 'stop' && i >= 180 ? 0 : speed)
      assert.ok(Math.abs(z) < 1e-10)
    })
  }
  assert.throws(() => inputs('cross'))
})

test('12コマの平均から変更前2枚の平均を引き、中央2組の平均を使う', () => {
  const rows = series(22, 21)
  for (const row of rows.slice(0, 25)) row.after.total[0] = 10
  const result = compare(rows)
  assert.equal(result.total.difference, 1)
  assert.equal(result.total.noise, 1)
  assert.equal(result.verdict, 'keep')
  assert.equal(compare(series(22, 21)).verdict, 'increase')
  assert.equal(compare(series(18)).verdict, 'keep')
})

test('変更前同士の差がどちら向きでも1msを超えたら判定を保留する', () => {
  for (const t of [18, 22])
    assert.equal(compare(series(30, t)).verdict, 'repeat')
})

test('組やコマが欠けた結果を判定しない', () => {
  const rows = series(20)
  assert.throws(() => compare(rows.slice(1)))
  rows[2].after.total.pop()
  assert.throws(() => compare(rows))
})
