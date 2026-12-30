import { summary } from './timing.ts'

export const platform = ['west', 'toward', 'stop']
export const sequence = ['before', ...platform, 'after']

export function intervals(frames) {
  return frames.slice(1).map((frame, i) => frame.ms - frames[i].ms)
}

export function distribution(values) {
  if (!values.length || values.some((x) => !Number.isFinite(x) || x <= 0))
    throw Error('描画間隔を取得できませんでした')
  const share = (limit) =>
    values.filter((x) => x > limit).length / values.length
  return {
    ...summary(values),
    max: Math.max(...values),
    over35: share(35),
    over20: share(20),
  }
}

// 最初の 6 個で基準を固定し、以降は前後の基準だけで使う回を選ぶ。
export function judge(rounds, reference) {
  const normal =
    reference ??
    (rounds.length >= 3
      ? median(rounds.slice(0, 3).flatMap((r) => [r.before.mean, r.after.mean]))
      : null)
  const used = [],
    excluded = []
  if (!normal)
    return {
      normal,
      used,
      excluded,
      verdict: 'pending',
      needed: 3 - rounds.length,
    }
  for (const row of rounds) {
    const slow = ['before', 'after'].filter(
      (key) => row[key].mean > normal + normal * 0.15,
    )
    if (slow.length) {
      excluded.push({ id: row.id, slow })
      if (excluded.length === 3)
        return { normal, used, excluded, verdict: 'unknown' }
      continue
    }
    used.push(row.id)
    if (used.length !== 3 && used.length !== 6) continue
    const stats = Object.fromEntries(
      platform.map((name) => [
        name,
        distribution(
          rounds.filter((r) => used.includes(r.id)).flatMap((r) => r[name]),
        ),
      ]),
    )
    const all = Object.values(stats)
    const pass = all.every((s) => s.mean <= 34.2 && s.over35 <= 0.05)
    const retry =
      !pass && used.length === 3 && all.every((s) => s.over35 <= 0.1)
    if (!retry)
      return {
        normal,
        used,
        excluded,
        stats,
        verdict: pass ? 'pass' : 'fail',
        fps60: all.every((s) => s.mean <= 17.5 && s.over20 <= 0.05),
      }
  }
  return {
    normal,
    used,
    excluded,
    verdict: 'pending',
    needed: (used.length < 3 ? 3 : 6) - used.length,
  }
}

function median(values) {
  const ordered = values.toSorted((a, b) => a - b)
  return (ordered[2] + ordered[3]) / 2
}
