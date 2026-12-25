import type { Target, Pages } from './encounters'

export function storybook() {
  const seen = new Map<string, number[]>()
  const last = new Map<string, number>()
  return ({ topic, seed }: Target, data: Pages) => {
    const id = topic + seed
    const voices =
      'c' in data ? [data.b, data.a, data.d, data.c] : [data.b, data.a]
    const voice = seed % voices.length
    const remaining = seen.get(id)
    const visit = remaining ? 'again' : 'first'
    const pool = voices[voice][visit]
    const group = topic + voice + visit
    const start = Math.floor(seed / voices.length) % pool.length
    let index: number
    if (!remaining) {
      index = start === last.get(group) ? (start + 1) % pool.length : start
      // どこまで歩いても記録を増やし続けない。
      if (seen.size >= 256) seen.delete(seen.keys().next().value!)
      seen.set(id, [])
    } else {
      if (!remaining.length) {
        for (let i = 0; i < pool.length; i++)
          remaining.push((start + i) % pool.length)
      }
      // 直前の相手と同じ話なら、未読の話がほかにもある間は順番だけ入れ替える。
      const skip = remaining.length > 1 && remaining[0] === last.get(group)
      index = remaining.splice(skip ? 1 : 0, 1)[0]
    }
    last.set(group, index)
    return pool[index]
  }
}
