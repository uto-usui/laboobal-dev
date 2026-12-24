import { ORES, type OreId } from './mine'

const KEY = 'labobal:branch-mining'

export interface MineRecord {
  v: 1
  seed: number
  /** 掘り終えた長さ（m） */
  layer: number
  /** いまの 1 m で崩し終えた数 */
  hit: number
  found: Partial<Record<OreId, number>>
}

const count = (value: unknown) =>
  Number.isSafeInteger(value) && (value as number) >= 0 ? (value as number) : 0

// 記事の iframe の中では、設定によって localStorage に触るだけで例外になる。そのときは残さずに遊べるようにする
export const loadRecord = (): MineRecord => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (saved?.v === 1 && Number.isSafeInteger(saved.seed)) {
      const found: MineRecord['found'] = {}
      for (const { id } of ORES) {
        const n = count(saved.found?.[id])
        if (n) found[id] = n
      }
      return {
        v: 1,
        seed: saved.seed,
        layer: count(saved.layer),
        hit: Math.min(count(saved.hit), 4),
        found,
      }
    }
  } catch {}
  return {
    v: 1,
    seed: Math.floor(Math.random() * 2 ** 31),
    layer: 0,
    hit: 0,
    found: {},
  }
}

export const saveRecord = (record: MineRecord) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(record))
  } catch {}
}
