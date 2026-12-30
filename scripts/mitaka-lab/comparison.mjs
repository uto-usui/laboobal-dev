import { summary } from './timing.ts'

import { parts, features } from './features.ts'
export const cases = [
  ['noise', '現行同士', []],
  ['all', 'すべて', parts],
  ['light', '光', ['light']],
  ['motion', '動き', ['motion']],
  ['cloth', '服と髪', ['cloth', 'hair']],
]
const metrics = ['mean', 'p95']

function aggregate(runs) {
  return {
    intervalMs: summary(runs.flatMap((r) => r.intervals)),
    gpuMs: summary(runs.flatMap((r) => r.gpu)),
    skipped: runs.reduce((sum, r) => sum + r.skipped, 0),
    runs,
  }
}

function compare(runs) {
  const old = aggregate(runs.old)
  const current = aggregate(runs.new)
  function delta(metric) {
    const baseline = old.intervalMs[metric]
    const ms = current.intervalMs[metric] - baseline
    return {
      ms,
      percent: baseline > 0 ? (100 * ms) / baseline : null,
    }
  }
  return {
    old,
    new: current,
    difference: { mean: delta('mean'), p95: delta('p95') },
  }
}

export async function pairs(measure, enabled, count = 6, previous) {
  const runs = {
    old: [...(previous?.old.runs ?? [])],
    new: [...(previous?.new.runs ?? [])],
  }
  const start = runs.old.length
  for (let i = start; i < start + count; i++) {
    const order = i % 2 ? ['new', 'old'] : ['old', 'new']
    for (const side of order) {
      const request = {
        side,
        pair: i + 1,
        enabled: side === 'old' ? [] : enabled,
      }
      runs[side].push({ ...request, ...(await measure(request)) })
    }
  }
  return compare(runs)
}

export function verdict(noise, all) {
  const count = noise.old.runs.length
  if (count !== all.old.runs.length) return 'pending'
  if (Math.abs(noise.difference.mean.percent) > 5)
    return count === 6 ? 'repeat' : 'unknown'
  return metrics.some(
    (key) => all.difference[key].ms > Math.abs(noise.difference[key].ms),
  )
    ? 'increase'
    : 'pass'
}

export async function suite(
  measure,
  save,
  { row, skin = false, previous = [] } = {},
) {
  const results = [...previous]
  for (const [id, label, base] of cases) {
    if (row && row !== id) continue
    const enabled = id === 'all' && skin ? features : base
    const sample = async (request) => {
      const data = await measure(request)
      if (
        features.some(
          (name) =>
            data.loaded.includes(name) !== request.enabled.includes(name),
        )
      )
        throw Error(
          `${label}の読み込み結果が指定と違います: ${data.loaded.join(', ')}`,
        )
      if (
        !data.intervals.length ||
        data.intervals.some((v) => !Number.isFinite(v) || v <= 0)
      )
        throw Error('描画間隔を取得できませんでした')
      return data
    }
    const index = results.findIndex((r) => r.id === id)
    const result = {
      id,
      label,
      ...(await pairs(sample, enabled, 6, results[index])),
    }
    if (index < 0) results.push(result)
    else results[index] = result
    const noise = results.find((r) => r.id === 'noise')
    if (id === 'all' && noise) result.verdict = verdict(noise, result)
    await save(result)
  }
  return results
}

export function table(meta, results) {
  const format = (v) => v.toFixed(2)
  const noise = results.find((r) => r.id === 'noise')
  const all = results.find((r) => r.id === 'all')
  const decisions = {
    pending: '現行同士とすべての変更を同じ組数で測るまで判定を保留します。',
    pass: '平均と上位 5% の増加はどちらも現行同士の揺れ以下です。',
    increase: '現行同士の揺れを超えて描画間隔が増えました。',
    repeat:
      '現行同士の平均の差が 5% を超えたので、現行同士とすべての変更をもう 6 組ずつ測ります。',
    unknown:
      '12 組でも現行同士の平均の差が 5% を超え、違いを見分けられません。',
  }
  const lines = [
    '# ホームの描画間隔',
    '',
    `${meta.model}、${meta.cpu}、${results[0].old.runs[0].device}、Chrome ${meta.chrome}、1920 × 1080、${meta.speed} m/s、10 秒`,
    `開始 ${meta.startedAt}、終了 ${meta.finishedAt}、コミット ${meta.commit}`,
    '',
    decisions[noise && all ? verdict(noise, all) : 'pending'],
    '',
    '| 比較 | 組数 | 指標 | 現行 (ms) | 今回 (ms) | 差 (ms) | 差 (%) |',
    '| --- | ---: | --- | ---: | ---: | ---: | ---: |',
  ]
  for (const result of results) {
    for (const key of metrics) {
      const delta = result.difference[key]
      lines.push(
        `| ${result.label} | ${result.old.runs.length} | ${key === 'mean' ? '平均' : '上位 5%'} | ${format(result.old.intervalMs[key])} | ${format(result.new.intervalMs[key])} | ${format(delta.ms)} | ${format(delta.percent)} |`,
      )
    }
  }
  lines.push(
    '',
    '| 順 | 比較 | 組 | 側 | 平均 (ms) | 開始前 GPU (%) | 終了後 GPU (%) | 開始前 CPU 負荷 | 終了後 CPU 負荷 |',
    '| ---: | --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |',
  )
  for (const result of results) {
    const runs = [...result.old.runs, ...result.new.runs].sort(
      (a, b) => a.order - b.order,
    )
    for (const r of runs)
      lines.push(
        `| ${r.order} | ${result.label} | ${r.pair} | ${r.side === 'old' ? '現行' : '今回'} | ${format(r.intervalMs.mean)} | ${r.before.gpuPercent} | ${r.after.gpuPercent} | ${format(r.before.cpuLoad1m)} | ${format(r.after.cpuLoad1m)} |`,
      )
  }
  return `${lines.join('\n')}\n`
}
