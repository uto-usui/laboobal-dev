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
