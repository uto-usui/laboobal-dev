import assert from 'node:assert/strict'
import { test } from 'node:test'
import { frameQueue } from './timing.ts'

function setup(single = false) {
  const gl = {
    TIMEOUT_EXPIRED: 1,
    WAIT_FAILED: 2,
    sent: 0,
    done: 0,
    deleted: [],
    fenceSync() {
      return ++this.sent
    },
    clientWaitSync(id) {
      return id <= this.done ? 0 : this.TIMEOUT_EXPIRED
    },
    deleteSync(id) {
      this.deleted.push(id)
    },
    flush() {},
    isContextLost() {
      return false
    },
  }
  const queue = frameQueue(gl, single)
  for (let i = 0; i < 60; i++) {
    assert.equal(queue.available(false), true)
    queue.submit()
    assert.equal(queue.available(false), false)
    gl.done++
  }
  assert.equal(queue.report().limit, 1)
  assert.equal(queue.available(false), true)
  assert.equal(queue.report().completed, 60)
  return { gl, queue }
}

test('最初の60コマが終わると、未完のコマを二つまでにする', () => {
  const { gl, queue } = setup()
  assert.equal(queue.report().warmup.length, 60)
  queue.submit()
  assert.equal(queue.available(false), true)
  queue.submit()
  assert.equal(queue.available(false), false)
  gl.done++
  assert.equal(queue.available(false), true)
  assert.equal(queue.available(true), false)
  gl.done++
  assert.equal(queue.available(true), true)
  assert.deepEqual(
    gl.deleted,
    Array.from({ length: 62 }, (_, i) => i + 1),
  )
})

test('wait=1 では準備が終わっても前のコマを待つ', () => {
  const { queue } = setup(true)
  assert(queue.report().readyAt > 0)
  queue.submit()
  assert.equal(queue.available(false), false)
})

test('描画が切れたら無効な同期オブジェクトを使わず、最初から数え直す', () => {
  const { gl, queue } = setup()
  queue.submit()
  queue.lost()
  assert.equal(queue.available(false), true)
  assert.equal(gl.deleted.length, 60)
  assert.deepEqual(queue.report(), {
    losses: 1,
    limit: 1,
    completed: 0,
    pending: 0,
    warmup: [],
    readyAt: 0,
  })
  queue.submit()
  assert.equal(queue.available(false), false)
})
