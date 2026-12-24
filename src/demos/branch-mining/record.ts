import { JUNCTION_EVERY, ORES, type OreId, type Path, targetsAt } from './mine'

const KEY = 'labobal:branch-mining:2'
/** 枝道がなかったころの記録。前のコードに戻しても続きから掘れるよう、読むだけにして書き換えない */
const OLD_KEY = 'labobal:branch-mining'

export interface MineRecord {
  seed: number
  main: Path
  branches: Path[]
  /** 最後に掘っていた道 */
  last: Path
  found: Partial<Record<OreId, number>>
}

const count = (value: unknown) =>
  Number.isSafeInteger(value) && (value as number) >= 0 ? (value as number) : 0

// biome-ignore lint/suspicious/noExplicitAny: 保存データは壊れていることがあるので、1 つずつ確かめる
type Saved = any

const read = (key: string): Saved => {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    return Number.isSafeInteger(saved?.seed) ? saved : undefined
  } catch {
    // 途中で切れたデータと、localStorage に触るだけで例外になる iframe の中
    return undefined
  }
}

const readPath = (
  seed: number,
  saved: Saved,
  at: number,
  side: Path['side'],
) => {
  const path: Path = { at, side, len: count(saved?.len), hit: 0, lit: [] }
  path.hit = Math.min(
    count(saved?.hit),
    targetsAt(seed, path.len, path).length - 1,
  )
  if (Array.isArray(saved?.lit))
    path.lit = saved.lit.filter(
      (row: unknown) => Number.isSafeInteger(row) && (row as number) < path.len,
    )
  return path
}

const build = (saved: Saved): MineRecord => {
  const { seed } = saved
  const main = readPath(seed, saved.main, 0, 0)
  const branches: Path[] = []
  let last = main
  const list: Saved[] = Array.isArray(saved.branches) ? saved.branches : []
  list.forEach((branch, i) => {
    const at = count(branch?.at)
    const side = branch?.side
    // 本道の掘った所から出ていない枝道と、2 つ目の同じ枝道だけを捨てる
    if (side !== -1 && side !== 1) return
    if (!at || at % JUNCTION_EVERY || at >= main.len) return
    if (branches.some((b) => b.at === at && b.side === side)) return
    const path = readPath(seed, branch, at, side)
    if (!path.len && !path.hit) return
    branches.push(path)
    if (saved.last === i) last = path
  })
  const found: MineRecord['found'] = {}
  for (const { id } of ORES) {
    const n = count(saved.found?.[id])
    if (n) found[id] = n
  }
  return { seed, main, branches, last, found }
}

export const loadRecord = (): MineRecord => {
  const saved = read(KEY)
  if (saved?.v === 2 && saved.main) return build(saved)
  const old = read(OLD_KEY)
  if (old?.v === 1)
    return build({ ...old, main: { len: old.layer, hit: old.hit } })
  return build({ seed: Math.floor(Math.random() * 2 ** 31) })
}

export const saveRecord = ({
  seed,
  main,
  branches,
  last,
  found,
}: MineRecord) => {
  const state = ({ len, hit, lit }: Path) =>
    lit.length ? { len, hit, lit } : { len, hit }
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        v: 2,
        seed,
        main: state(main),
        branches: branches.map((path) => ({
          at: path.at,
          side: path.side,
          ...state(path),
        })),
        last: branches.indexOf(last),
        found,
      }),
    )
  } catch {}
}
