import {
  JUNCTION_EVERY,
  LAMP_BEHIND,
  ORES,
  type OreId,
  type Path,
  targetsAt,
  veinAt,
} from './mine'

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

/** 掘った長さの上限（m）。壊れた大きな数をそのまま使うと、岩を並べる計算が終わらず、開くたびに固まる */
const FARTHEST = 1_000_000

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
  const path: Path = {
    at,
    side,
    len: Math.min(count(saved?.len), FARTHEST),
    hit: 0,
    lit: [],
  }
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

const write = ({ seed, main, branches, last, found }: MineRecord) => {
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

/** いま残っている記録。ほかのタブが残したものかもしれない */
const readSaved = () => {
  const saved = read(KEY)
  return saved?.v === 2 && saved.main ? build(saved) : undefined
}

export const loadRecord = (): MineRecord => {
  const saved = readSaved()
  if (saved) return saved
  const old = read(OLD_KEY)
  if (old?.v === 1)
    return build({ ...old, main: { len: old.layer, hit: old.hit } })
  const record = build({ seed: Math.floor(Math.random() * 2 ** 31) })
  // 掘る前に種を残す。残さないと、続けて開いたタブが別の種で始まり、記録を合わせられない
  write(record)
  return record
}

/** saved に、mine のほうが進んでいる分を足す */
const merge = (saved: MineRecord, mine: MineRecord): MineRecord => {
  const { seed } = saved
  // 石は、足す長さにある分だけを数える。全体を数え直すと、前から残っている数を変えてしまうことがある
  const found = { ...saved.found }
  const join = (a: Path | undefined, b: Path): Path => {
    const from = a?.len ?? 0
    for (let row = from; row < b.len; row++) {
      const id = veinAt(seed, row, b)?.ore.id
      if (id) found[id] = (found[id] ?? 0) + 1
    }
    const ahead = b.len > from || (b.len === from && b.hit > (a?.hit ?? 0))
    const { len, hit } = ahead || !a ? b : a
    const lit = [...new Set([...(a?.lit ?? []), ...b.lit])].filter(
      (row) => row > len - LAMP_BEHIND,
    )
    return { at: b.at, side: b.side, len, hit, lit }
  }
  const same = (a: Path) => (b: Path) => a.at === b.at && a.side === b.side
  const main = join(saved.main, mine.main)
  const branches = [...saved.branches]
  for (const branch of mine.branches) {
    const i = branches.findIndex(same(branch))
    const joined = join(branches[i], branch)
    if (i < 0) branches.push(joined)
    else branches[i] = joined
  }
  const last = [main, ...branches].find(same(mine.last)) ?? main
  return { seed, main, branches, last, found }
}

/**
 * 記録を残す。ほかのタブで掘った分を消さないよう、残っている記録と合わせる。
 * dug は、掘ったので残すのか。歩いてランプを灯しただけなら、最後に掘っていた道を変えない
 */
export const saveRecord = (mine: MineRecord, dug: boolean) => {
  const saved = readSaved()
  if (!saved) {
    write(mine)
    return
  }
  if (saved.seed !== mine.seed) {
    // 別の坑道とは合わせられない。掘ってあるほうを残す
    if (!saved.main.len && !saved.main.hit) write(mine)
    return
  }
  write(merge(saved, dug ? mine : { ...mine, last: saved.last }))
}
