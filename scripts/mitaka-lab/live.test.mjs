import assert from 'node:assert/strict'
import { test } from 'node:test'
import { analyze } from './live.mjs'

function recording(yaws) {
  return {
    inputs: [
      { type: 'keydown', ms: 0 },
      { type: 'keyup', ms: 100 },
    ],
    frames: yaws.map((yaw, i) => ({
      yaw,
      tilt: 0,
      tick: 60 * i,
      ms: 1000 * i,
      fraction: 0.5,
      head: [800, 450],
      position: [Math.min(2, i), 0, 1],
      keys: [],
    })),
  }
}

test('方位が 180 度をまたいでも、同じ方向に回っていれば反転と数えない', () => {
  const r = recording([170, 179, -175, -165, -164, -164])
  assert.deepEqual(analyze('stop', r).failures, [])
  r.frames[3].yaw = 179
  assert.deepEqual(analyze('stop', r).turns, [3, 4])
  assert.deepEqual(analyze('west', recording([-90, 90, -90])).turns, [2])
})

test('補間のない記録と、根元の傾きをそれぞれ検出する', () => {
  const r = recording([0, 0, 0, 0, 0, 0])
  for (const f of r.frames) f.fraction = 1
  r.frames[2].tilt = 1.01
  assert.equal(analyze('stop', r).failures.length, 2)
})

test('停止して 2 秒後から、描く間隔が長くても等速の動きを震えと数えない', () => {
  const r = recording([0, 0, 0, 0, 0, 0])
  r.frames[2].head = [740, 450]
  r.frames[4].tick = 182
  r.frames[4].fraction = 0
  r.frames[5].tick = 185
  r.frames[4].head = [800, 453]
  r.frames[5].head = [800, 460]
  assert.equal(analyze('stop', r).idlePx, 0)
  assert.equal(analyze('stop', r).idlePxPerSecond, 120)
  assert.deepEqual(analyze('stop', r).failures, [])
  r.frames[4].head = [800, 451]
  assert.equal(analyze('stop', r).idlePx, 2)
  assert.equal(analyze('stop', r).failures.length, 1)
  r.frames[4].head = [800, 450]
  assert.equal(analyze('stop', r).failures.length, 2)
})

test('歩行中も前後のコマの時刻と位置で補い、ずれた距離を画素で記録する', () => {
  const r = recording([0, 0, 0])
  r.frames[1].head = [803, 454]
  assert.equal(analyze('toward', r).towardPx, 5)
  r.frames[1].head = [812, 450]
  assert.deepEqual(analyze('toward', r).failures, [])
  r.frames[1].head[0] = 812.1
  assert.equal(analyze('toward', r).failures.length, 1)
  r.frames.at(-1).position[0] = -2
  assert.ok(
    analyze('toward', r).failures.includes('カメラに向かって歩いていない'),
  )
})

test('南向きでは北へ歩いている間だけ中間からのずれを調べる', () => {
  const r = recording([0, 0, 0, 0, 0, 0, 0])
  r.inputs[1].ms = 3100
  for (const [i, f] of r.frames.entries())
    f.position = [-60, 0, 3 - Math.min(3, i)]
  r.frames[4].head = [745, 450]
  assert.equal(analyze('cross', r).towardPx, 0)
  r.frames[1].head = [769, 450]
  const result = analyze('cross', r)
  assert.equal(result.towardPx, 31)
  assert.ok(result.failures.includes('歩行中の頭のずれが 12 画素を超えた'))
})

test('東向きの前進と後退は x 座標が増えるかどうかで区別する', () => {
  const r = recording([90, 90, 90])
  assert.deepEqual(analyze('east', r).failures, [])
  assert.ok(analyze('east-back', r).failures.length)
  r.frames.reverse().forEach((f, i) => {
    f.ms = i * 1000
    f.tick = i * 60
  })
  assert.deepEqual(analyze('east-back', r).failures, [])
  assert.ok(analyze('east', r).failures.length)
})
