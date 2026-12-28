import assert from 'node:assert/strict'
import { test } from 'node:test'
import { verifyFrames } from './check-video.mjs'

const capture = {
  job: { name: 'test', size: [1280, 720], total: 1.1, skip: 1, fps: 30 },
  ticks: [62, 64, 66],
}
const video = {
  streams: [
    { width: 1280, height: 720, time_base: '1/15360', duration_ts: 1536 },
  ],
  frames: [0, 512, 1024].map((best_effort_timestamp) => ({
    best_effort_timestamp,
  })),
}
test('先頭を切った動画でも撮影時刻と再生時刻を区別する', () => {
  assert.equal(verifyFrames(capture, video, ['a', 'b', 'c']).frames, 3)
})
test('撮影時の抜け、動画の重複した時刻、連続する同じ画像を区別する', () => {
  assert.throws(
    () =>
      verifyFrames({ ...capture, ticks: [62, 66, 68] }, video, ['a', 'b', 'c']),
    /撮影時/,
  )
  assert.throws(
    () =>
      verifyFrames(
        capture,
        {
          ...video,
          frames: [video.frames[0], video.frames[0], video.frames[2]],
        },
        ['a', 'b', 'c'],
      ),
    /表示時刻/,
  )
  assert.throws(() => verifyFrames(capture, video, ['a', 'a', 'c']), /同じ画像/)
  assert.throws(() => verifyFrames(capture, video, ['a', 'b']), /コマ数/)
})
