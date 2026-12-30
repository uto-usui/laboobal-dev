import { summary } from './timing.ts'

const platform = ['west', 'toward', 'stop']
const groups = {
  standard: platform,
  integration: platform,
  'with-east': [...platform, 'east'],
  'east-only': ['east'],
}

export function sequence(group) {
  return ['controlBefore', 'before', ...groups[group], 'after', 'controlAfter']
}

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
export function judge(rounds, reference, group = 'standard') {
  const integration = group === 'integration'
  if (integration && !(reference > 0))
    throw Error('取り込み時は --reference で以前の基準を指定してください')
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
    // この確認を足す前に取った回も、元の基準で数える。
    if (row.meta?.control || row.controlBefore || row.controlAfter) {
      for (const key of ['controlBefore', 'controlAfter']) {
        if (!Number.isFinite(row[key]?.over35))
          throw Error('比較用の歩行記録が足りません')
        if (row[key].over35 > 0.1) slow.push(key)
      }
    }
    if (slow.length) {
      excluded.push({ id: row.id, slow })
      if (excluded.length % 3 === 0 && row === rounds.at(-1))
        return { normal, used, excluded, verdict: 'unknown' }
      continue
    }
    used.push(row.id)
    const firstCheck = integration && used.length === 1
    if (!firstCheck && used.length !== 3 && used.length !== 6) continue
    const stats = Object.fromEntries(
      groups[group].map((name) => [
        name,
        distribution(
          rounds.filter((r) => used.includes(r.id)).flatMap((r) => r[name]),
        ),
      ]),
    )
    const all = Object.values(stats)
    const pass = all.every((s) => s.mean <= 34.2 && s.over35 <= 0.05)
    if (firstCheck && !pass) continue
    const retry =
      !integration &&
      !pass &&
      used.length === 3 &&
      all.every((s) => s.over35 <= 0.1)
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
    needed:
      integration && !used.length ? 1 : (used.length < 3 ? 3 : 6) - used.length,
  }
}

function median(values) {
  const ordered = values.toSorted((a, b) => a - b)
  return (ordered[2] + ordered[3]) / 2
}
