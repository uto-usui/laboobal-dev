export function summary(values: number[]) {
  const sorted = values.toSorted((a, b) => a - b)
  const quantile = (p: number) =>
    sorted[Math.ceil(sorted.length * p) - 1] ?? null
  return {
    count: values.length,
    mean: values.length
      ? values.reduce((a, b) => a + b, 0) / values.length
      : null,
    p50: quantile(0.5),
    p95: quantile(0.95),
  }
}

export function frameQueue(gl: WebGL2RenderingContext, single: boolean) {
  const pending: WebGLSync[] = []
  const warmup: number[] = []
  let completed = 0
  let readyAt = 0
  let losses = 0
  function limit() {
    return single || completed < 60 ? 1 : 2
  }
  function complete() {
    if (++completed === 60) readyAt = performance.now()
  }
  function poll() {
    // 同じキューへ送ったので、先頭が未完ならそれより後も待つ。
    while (pending.length) {
      const fence = pending[0]
      const state = gl.clientWaitSync(fence, 0, 0)
      if (state === gl.TIMEOUT_EXPIRED || gl.isContextLost()) break
      if (state === gl.WAIT_FAILED) throw Error('描画の完了を確認できません')
      gl.deleteSync(fence)
      pending.shift()
      complete()
    }
  }
  function submit() {
    if (completed < 60) warmup.push(performance.now())
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (fence) {
      pending.push(fence)
      gl.flush()
    } else if (!gl.isContextLost()) {
      gl.finish()
      while (pending.length) {
        gl.deleteSync(pending.shift()!)
        complete()
      }
      complete()
    }
  }
  return {
    submit,
    available(drain: boolean) {
      poll()
      return !gl.isContextLost() && pending.length < (drain ? 1 : limit())
    },
    lost() {
      losses++
      pending.length = warmup.length = completed = readyAt = 0
    },
    report() {
      return {
        limit: limit(),
        completed,
        pending: pending.length,
        readyAt,
        warmup,
        losses,
      }
    },
  }
}

export function timing(gl: WebGL2RenderingContext) {
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const pending: WebGLQuery[] = []
  const gpu: number[] = []
  const intervals: number[] = []
  let last = 0
  let skipped = 0
  let disjoint = 0
  function collect() {
    if (!timer) return
    if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
      disjoint += pending.length
      for (const q of pending) gl.deleteQuery(q)
      pending.length = 0
    }
    while (
      pending.length &&
      gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)
    ) {
      const q = pending.shift()!
      gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6)
      gl.deleteQuery(q)
    }
  }
  function draw(render: () => void) {
    collect()
    const now = performance.now()
    if (last) intervals.push(now - last)
    last = now
    const q = timer && gl.createQuery()
    if (q) gl.beginQuery(timer.TIME_ELAPSED_EXT, q)
    render()
    if (q) {
      gl.endQuery(timer.TIME_ELAPSED_EXT)
      pending.push(q)
    }
  }
  async function finish() {
    const deadline = performance.now() + 5000
    while (pending.length && performance.now() < deadline) {
      await new Promise(requestAnimationFrame)
      collect()
    }
    return {
      intervalMs: summary(intervals),
      gpuMs: timer ? summary(gpu) : null,
      skipped,
      disjoint,
      pending: pending.length,
      intervals,
      gpu,
    }
  }
  return {
    draw,
    skip() {
      skipped++
    },
    finish,
  }
}
