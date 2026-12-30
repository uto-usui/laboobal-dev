import assert from 'node:assert/strict'
import { test } from 'node:test'
import { judge, sequence } from './rounds.mjs'

function rounds(...means) {
  return means.map((mean, i) => ({
    id: i + 1,
    before: { mean },
    after: { mean },
    west: [33],
    toward: [33],
    stop: [33],
  }))
}

test('東へ進む場面は指定したときだけ、後の基準の直前に入れる', () => {
  const original = [
    'controlBefore',
    'before',
    'west',
    'toward',
    'stop',
    'after',
    'controlAfter',
  ]
  assert.deepEqual(sequence('standard'), original)
  assert.deepEqual(sequence('integration'), original)
  assert.deepEqual(sequence('with-east'), [
    'controlBefore',
    'before',
    'west',
    'toward',
    'stop',
    'east',
    'after',
    'controlAfter',
  ])
  assert.deepEqual(sequence('east-only'), [
    'controlBefore',
    'before',
    'east',
    'after',
    'controlAfter',
  ])
  const rows = rounds(40, 40, 40).map((r) => ({ ...r, east: [87] }))
  assert.equal(judge(rows, 40).verdict, 'pass')
  assert.equal(judge(rows, 40, 'with-east').verdict, 'fail')
  const east = judge(rows, 40, 'east-only')
  assert.deepEqual(Object.keys(east.stats), ['east'])
  assert.equal(east.verdict, 'fail')
})

test('以前の回を残し、合格済みのページが前後どちらかで10%を超えた回だけを外す', () => {
  const r = rounds(40, 40, 40, 40)
  r[1].controlBefore = { over35: 0.1 }
  r[1].controlAfter = { over35: 0.101 }
  r[2].controlBefore = r[2].controlAfter = { over35: 0.1 }
  const result = judge(r, 40)
  assert.deepEqual(result.used, [1, 3, 4])
  assert.deepEqual(result.excluded, [{ id: 2, slow: ['controlAfter'] }])
  delete r[1].controlAfter
  assert.throws(() => judge(r, 40), /比較用/)
  delete r[1].controlBefore
  r[1].meta = { control: 'http://localhost:4468' }
  assert.throws(() => judge(r, 40), /比較用/)
})

test('同じ回の超過はまとめて数え、除外が3回になった後も採用済みの回を引き継ぐ', () => {
  const rows = rounds(40, 50, 40, 50, 40, 40)
  for (const i of [1, 2, 3]) {
    rows[i].controlBefore = { over35: 0.2 }
    rows[i].controlAfter = { over35: 0.3 }
  }
  const interrupted = judge(rows.slice(0, 4), 40)
  assert.equal(interrupted.verdict, 'unknown')
  assert.equal(interrupted.excluded.length, 3)
  const resumed = judge(rows, 40)
  assert.equal(resumed.verdict, 'pass')
  assert.deepEqual(resumed.used, [1, 5, 6])
})

test('取り込み時は初回だけで合格できるが、不合格の確定には3回必要', () => {
  const data = rounds(40, 40, 40)
  assert.throws(() => judge(data, null, 'integration'), /reference/)
  assert.equal(judge(data.slice(0, 1), 40, 'integration').verdict, 'pass')
  data[0].stop = [38]
  assert.equal(judge(data.slice(0, 1), 40, 'integration').needed, 2)
  assert.equal(judge(data.slice(0, 2), 40, 'integration').needed, 1)
  assert.equal(judge(data, 40, 'integration').verdict, 'fail')
  data[0].stop = [36, 36, ...Array(16).fill(30)]
  assert.equal(judge(data, 40, 'integration').verdict, 'fail')
  assert.equal(judge(data, 40).needed, 3)
  data[0].before.mean = 47
  const accepted = judge(data.slice(0, 2), 40, 'integration')
  assert.equal(accepted.verdict, 'pass')
  assert.deepEqual(accepted.used, [2])
})
test('前後の基準6つの中央値を固定し、15%を超えた回だけを除く', () => {
  const r = rounds(40, 42, 40, 40)
  r[1].after.mean = 80
  r[2].before.mean = 46
  r[1].west = [300]
  const result = judge(r)
  assert.equal(result.normal, 41)
  assert.deepEqual(result.excluded, [{ id: 2, slow: ['after'] }])
  assert.deepEqual(result.used, [1, 3, 4])
  assert.equal(result.verdict, 'pass')
  assert.equal(judge(rounds(46, 46, 46), 40).verdict, 'pass')
  assert.equal(judge(rounds(47, 47, 47), 40).verdict, 'unknown')
})
test('35ms超の割合は全コマで決め、5%超10%以下のときだけ追加する', () => {
  const r = rounds(40, 40, 40, 40, 40, 40)
  r[0].stop = [36, 36, ...Array(16).fill(30)]
  for (const row of r.slice(3)) row.stop = Array(10).fill(30)
  assert.equal(judge(r.slice(0, 3)).needed, 3)
  assert.equal(judge(r).verdict, 'pass')
  r[0].stop = [36, 36, 36, ...Array(15).fill(30)]
  assert.equal(judge(r).verdict, 'fail')
  r[0].stop = [36, ...Array(17).fill(30)]
  assert.equal(judge(r.slice(0, 3)).verdict, 'pass')
})
test('平均だけが超過する場合は6回で決める', () => {
  const r = rounds(35, 35, 35, 35, 35, 35)
  for (const row of r) row.west = [35]
  assert.equal(judge(r.slice(0, 3)).verdict, 'pending')
  assert.equal(judge(r).verdict, 'fail')
})
