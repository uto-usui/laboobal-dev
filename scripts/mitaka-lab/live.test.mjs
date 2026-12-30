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
  const r = recording([170, 179, -175, -165, -164])
  assert.deepEqual(analyze('stop', r).failures, [])
  r.frames[3].yaw = 179
  assert.deepEqual(analyze('stop', r).turns, [3, 4])
  assert.deepEqual(analyze('west', recording([-90, 90, -90])).turns, [2])
})

test('補間のない記録と、根元の傾きをそれぞれ検出する', () => {
  const r = recording([0, 0, 0, 0, 0])
  for (const f of r.frames) f.fraction = 1
  r.frames[2].tilt = 1.01
  assert.equal(analyze('stop', r).failures.length, 2)
})

test('停止直後を除き、2 秒後から連続する頭の位置を比べる', () => {
  const r = recording([0, 0, 0, 0, 0])
  r.frames[2].head = [740, 450]
  r.frames[4].head = [800, 452]
  assert.equal(analyze('stop', r).idlePx, 2)
  assert.deepEqual(analyze('stop', r).failures, [])
  r.frames[4].head = [800, 453]
  assert.equal(analyze('stop', r).failures.length, 1)
})

test('歩行中は前後のコマの中間からずれた距離を画素で記録する', () => {
  const r = recording([0, 0, 0])
  r.frames[1].head = [803, 454]
  assert.equal(analyze('toward', r).towardPx, 5)
  r.frames.at(-1).position[0] = -2
  assert.ok(
    analyze('toward', r).failures.includes('カメラに向かって歩いていない'),
  )
})
