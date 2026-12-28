/** 坑道の中身。種と升の座標だけから決まるので、開き直しても同じ壁と同じ掘り跡になる */

export const ORES = [
  { id: 'quartz', name: '水晶', color: '#cfe6ff', weight: 38 },
  { id: 'amber', name: '琥珀', color: '#ff9d2e', weight: 27 },
  { id: 'fluorite', name: '蛍石', color: '#4fe0b0', weight: 20 },
  { id: 'amethyst', name: '紫水晶', color: '#a66bff', weight: 11 },
  { id: 'rose', name: '紅玉', color: '#ff4d6d', weight: 4 },
] as const
export type OreId = (typeof ORES)[number]['id']

export interface Cell {
  x: number
  y: number
}

/** 1 m の升。x と y は升の真ん中、row は入口から数えた奥行きの番号 */
export interface Spot extends Cell {
  row: number
}

/**
 * 掘った道。side が 0 なら本道、-1 と 1 は、奥を向いて左と右へ出る枝道。
 * 道の中の場所は、道の奥を向いたときの横 x と、掘り始めから数えた奥行きの番号 row で表す
 */
export interface Path {
  /** 本道の何 m から出ているか */
  at: number
  side: -1 | 0 | 1
  /** 掘り終えた長さ（m） */
  len: number
  /** いまの 1 m で崩し終えた数 */
  hit: number
  /** まだ近くにいるうちに、歩いて離れたことで先に灯ったランプ */
  lit: number[]
}

/** 枝道を掘り始められる場所の間隔（m）。隣の枝道との間に 4 m の岩が残り、採った穴がつながらない */
export const JUNCTION_EVERY = 6

/** 道の中の場所を、本道から見た場所に直す。x と row は升の番号でも、途中の値でもよい */
export const toMine = ({ at, side }: Path, x: number, row: number) =>
  side ? { x: side * (row + 1.5), row: at - 0.5 - side * x } : { x, row }

/** toMine の逆 */
export const toPath = ({ at, side }: Path, x: number, row: number) =>
  side ? { x: -side * (row + 0.5 - at), row: side * x - 1.5 } : { x, row }

/** 1 m に崩す 4 つの岩。順番も変えない */
export const FACE: readonly Cell[] = [
  { x: -0.5, y: 1.5 },
  { x: 0.5, y: 0.5 },
  { x: 0.5, y: 1.5 },
  { x: -0.5, y: 0.5 },
]

/** 石を採ってから、その石のランプが掛かるまでに掘り進む長さ（m）。視界のすぐ横で灯って眩しくならない距離 */
export const LAMP_BEHIND = 5

/** 0〜1 の乱数。同じ引数なら同じ値 */
export const hash = (seed: number, a: number, b = 0, c = 0) => {
  let h = seed | 0
  for (const n of [a, b, c]) {
    h = Math.imul(h ^ Math.round(n * 2), 0x9e3779b1)
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
    h ^= h >>> 13
  }
  h = Math.imul(h ^ (h >>> 16), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32
}

export interface Vein extends Cell {
  ore: (typeof ORES)[number]
}

/** 鉱石を 1 つ埋める区切り（m） */
const VEIN_EVERY = 8

/** 道ごとの種。本道では元の種のまま */
export const pathSeed = (seed: number, { at, side }: Path) =>
  side ? (seed ^ Math.imul(at * 2 + side, 0x9e3779b1)) >>> 0 : seed

/** その 1 m の左右の壁に埋まっている鉱石 */
export const veinAt = (
  base: number,
  layer: number,
  path?: Path,
): Vein | undefined => {
  // 入口より手前にはない
  if (layer < 0) return undefined
  const seed = path ? pathSeed(base, path) : base
  // 区切りごとに 1 つ、場所だけでたらめに埋める。1 m ごとにくじを引くと、何分も出ないことがある。
  // 最初の 1 つは、始めてすぐに見つかるよう 3 m 目に置く
  const block = Math.floor(layer / VEIN_EVERY)
  // 枝道の口の 2 m には埋めない。本道の壁の石と重なることがある
  const place = block
    ? Math.floor(hash(seed, block, 11) * VEIN_EVERY)
    : path?.side
      ? 2 + Math.floor(hash(seed, 0, 11) * (VEIN_EVERY - 2))
      : 2
  if (layer % VEIN_EVERY !== place) return undefined
  const total = ORES.reduce((sum, { weight }) => sum + weight, 0)
  let rest = hash(seed, layer, 12) * total
  const ore = ORES.find(({ weight }) => (rest -= weight) < 0) ?? ORES[0]
  return {
    x: hash(seed, layer, 13) < 0.5 ? -1.5 : 1.5,
    y: hash(seed, layer, 14) < 0.4 ? 0.5 : 1.5,
    ore,
  }
}

/** 掘った道に木枠を立てる間隔（m） */
const FRAME_EVERY = 50

/**
 * n 番目の木枠を立てる所（m）。岩と岩の境目に立てる。
 * 本道では、枝道の口と重ならないよう、交差点どうしの真ん中へ寄せる。鉱石があれば 1 m ずらす
 */
const frameAt = (seed: number, path: Path, n: number) => {
  const middle = JUNCTION_EVERY / 2
  const base = path.side
    ? n * FRAME_EVERY
    : Math.ceil((n * FRAME_EVERY - middle) / JUNCTION_EVERY - 0.5) *
        JUNCTION_EVERY +
      middle
  const isClear = (at: number) =>
    !veinAt(seed, at - 1, path) && !veinAt(seed, at, path)
  return [base, base - 1, base + 1].find(isClear) ?? base
}

/** 道の from 以上 to 未満で、木枠を立てる所（m） */
export const framesIn = (
  seed: number,
  path: Path,
  from: number,
  to: number,
) => {
  const found: number[] = []
  // 立てる所は、50 m の倍数から 4 m までしかずれない
  for (
    let n = Math.max(1, Math.ceil((from - 4) / FRAME_EVERY));
    n * FRAME_EVERY - 4 < to;
    n++
  ) {
    const at = frameAt(seed, path, n)
    if (at >= from && at < to) found.push(at)
  }
  return found
}

/** 化石を 1 つ置く区切り（m）と、区切りの両端で空けておく長さ（m） */
const FOSSIL_EVERY = 80
const FOSSIL_MARGIN = 10

/** 化石を付ける 1 m。鉱石の穴、枝道の口、木枠を避け、なるべくランプから 2〜3 m の所を選ぶ */
const fossilAt = (seed: number, path: Path, n: number) => {
  const has = (row: number) => !!veinAt(seed, row, path)
  const spots: number[] = []
  for (let i = FOSSIL_MARGIN; i < FOSSIL_EVERY - FOSSIL_MARGIN; i++) {
    const row = n * FOSSIL_EVERY + i
    // 本道では、交差点どうしの間の、口に接しない 2 m だけ
    const between = row % JUNCTION_EVERY
    if (!path.side && between !== 2 && between !== 3) continue
    if (has(row - 1) || has(row) || has(row + 1)) continue
    if (framesIn(seed, path, row - 1, row + 3).length) continue
    spots.push(row)
  }
  const lit = spots.filter((row) =>
    [-3, -2, 2, 3].some((off) => has(row + off)),
  )
  const pool = lit.length ? lit : spots
  return pool[Math.floor(hash(pathSeed(seed, path), n, 91) * pool.length)]
}

/** 道の from 以上 to 未満で、左の壁か天井の岩に化石がある所（奥行きの番号） */
export const fossilsIn = (
  seed: number,
  path: Path,
  from: number,
  to: number,
) => {
  const found: number[] = []
  for (
    let n = Math.max(0, Math.floor(from / FOSSIL_EVERY));
    n * FOSSIL_EVERY < to;
    n++
  ) {
    // 枝道は口の数 m しか描かないことが多い。区切りの端だけなら探さない
    const start = n * FOSSIL_EVERY
    if (to <= start + FOSSIL_MARGIN) break
    if (from >= start + FOSSIL_EVERY - FOSSIL_MARGIN) continue
    const row = fossilAt(seed, path, n)
    if (row >= from && row < to) found.push(row)
  }
  return found
}

/** その 1 m で崩すものを、崩す順に並べる。鉱石があれば最後に 1 拍だけ増える */
export const targetsAt = (
  seed: number,
  layer: number,
  path?: Path,
): readonly (Cell | Vein)[] => {
  let face = FACE
  if (path?.side && !layer) {
    // 本道の石を採った穴が枝道の口に重なると、崩す岩が 1 つ減る
    const { side } = path
    face = FACE.filter(({ x, y }) => {
      const hole = veinAt(seed, toMine(path, x, 0).row)
      return hole?.x !== side * 1.5 || hole.y !== y
    })
  }
  const vein = veinAt(seed, layer, path)
  return vein ? [...face, vein] : face
}

/** 掘っている面より奥に、先に置いておく長さ（m）。岩を崩したすき間から見える */
export const AHEAD = 3

const RING = [-1.5, -0.5, 0.5, 1.5]
const HEIGHTS = [-0.5, 0.5, 1.5, 2.5]

/** 始まりの部屋の奥行き、外へ出る所、その先に続く足元（m）。0 m より手前へ測る */
export const ROOM = 4
export const OUTSIDE = 8
const LEDGE = 3

/** 0 m より手前の升が空いているか。部屋は幅 4 m で、天井は真ん中が 3 m、両側が 2 m。その後ろが幅 2 m の通路と外 */
const isHollow = (x: number, y: number, row: number) => {
  if (y < 0) return false
  if (row < -OUTSIDE) return true
  const wide = Math.abs(x)
  if (row < -ROOM) return wide < 1 && y < 2
  return wide < 2 && y < (wide < 1 ? 3 : 2)
}

/** 本道のその 1 m が、どの交差点のどこにあたるか。to を足すと交差点の m になる。inside は枝道の中、でなければ枝道の壁 */
const crossing = (row: number) => {
  const step = (((row + 1) % JUNCTION_EVERY) + JUNCTION_EVERY) % JUNCTION_EVERY
  if (step < 2) return { to: 1 - step, inside: true }
  if (step === 2) return { to: -1, inside: false }
  return step === JUNCTION_EVERY - 1 ? { to: 2, inside: false } : undefined
}

/** 本道と枝道をまとめて、どこが掘ってあるかを調べる。座標は本道から見たもの */
export const createMine = (seed: number, main: Path, branches: Path[]) => {
  const branchAt = (at: number, side: number) =>
    branches.find((path) => path.at === at && path.side === side)
  /** いま調べている枝道。同じ所を続けて調べるので、前の答えを覚えておく */
  let known: Path | undefined
  let knownAt = Number.NaN
  let knownCount = 0
  const find = (at: number, side: number) => {
    if (at * side !== knownAt || branches.length !== knownCount) {
      known = branchAt(at, side)
      knownAt = at * side
      knownCount = branches.length
    }
    return known
  }
  const broken = (path: Path, x: number, y: number) =>
    path.hit > 0 &&
    targetsAt(seed, path.len, path)
      .slice(0, path.hit)
      .some((cell) => cell.x === x && cell.y === y)

  /** 崩した岩、または採った石の升か */
  const isDug = (x: number, y: number, row: number) => {
    if (row < 0) return isHollow(x, y, row)
    if (y < 0 || y > 2) return false
    const wide = Math.abs(x)
    if (wide < 1)
      return row < main.len || (row === main.len && broken(main, x, y))
    if (wide === 1.5 && row < main.len) {
      const vein = veinAt(seed, row)
      if (vein?.x === x && vein.y === y) return true
    }
    const near = crossing(row)
    if (!near) return false
    const branch = find(row + near.to, Math.sign(x))
    if (!branch) return false
    const deep = wide - 1.5
    if (deep > branch.len) return false
    const across = toPath(branch, x, row).x
    if (near.inside) return deep < branch.len || broken(branch, across, y)
    if (deep === branch.len) return false
    const vein = veinAt(seed, deep, branch)
    return vein?.x === across && vein.y === y
  }

  /**
   * 道として開いているか。すき間の暗さを決めるのに使う。
   * 掘っている道だけは、これから掘る所も含める。面の暗さは別に付ける
   */
  const isOpen = (x: number, row: number, digging: Path) => {
    if (row < 0) return isHollow(x, 0.5, row)
    const wide = Math.abs(x)
    if (wide < 1) return row < main.len + (digging === main ? AHEAD : 0)
    const near = crossing(row)
    if (!near?.inside) return false
    const { side, at } = digging
    if (side && side === Math.sign(x) && at === row + near.to)
      return wide - 1.5 < digging.len + AHEAD
    const branch = find(row + near.to, Math.sign(x))
    return !!branch && wide - 1.5 < branch.len
  }

  /** 部屋の岩のまわりで、その升が空いているか。isOpen と違い、高さも分ける */
  const isOpenAt = (x: number, y: number, row: number, digging: Path) =>
    row < 0 ? isHollow(x, y, row) : y > 0 && y < 2 && isOpen(x, row, digging)

  /** 部屋と通路のまわりの岩と、外の足元の岩の升 */
  const roomRocks: Spot[] = []
  for (let row = -OUTSIDE - LEDGE; row <= 0; row++)
    for (let x = -3.5; x < 4; x++)
      for (let y = -0.5; y < 4; y++) {
        const tunnel = !row && Math.abs(x) < 2 && y < 3
        if (tunnel || (row < 0 && isHollow(x, y, row))) continue
        let near = row < -OUTSIDE
        for (let i = 0; i < 27 && !near; i++) {
          const beside = row + Math.floor(i / 9) - 1
          near =
            beside < 0 &&
            beside >= -OUTSIDE &&
            isHollow(x + (i % 3) - 1, y + (Math.floor(i / 3) % 3) - 1, beside)
        }
        if (near) roomRocks.push({ x, y, row })
      }

  /**
   * 道の from 以上 to 未満のまわりに置く岩の升。道の中の場所で返す。
   * 枝道の 0 番は本道の壁と同じ升なので、本道のものとして返す
   */
  const rocksAlong = (path: Path, from: number, to: number, ahead: boolean) => {
    const spots: Spot[] = []
    const add = (x: number, y: number, row: number) => {
      const cell = toMine(path, x, row)
      if (!isDug(cell.x, y, cell.row)) spots.push({ x, y, row })
    }
    const end = Math.min(to, path.len + (ahead || path.hit ? AHEAD : 1))
    if (!path.side)
      spots.push(...roomRocks.filter(({ row }) => row >= from && row < to))
    for (let row = Math.max(path.side ? 1 : 0, from); row < end; row++) {
      for (const x of RING)
        for (const y of HEIGHTS)
          if (row >= path.len || Math.abs(x) > 1 || y < 0 || y > 2)
            add(x, y, row)
      // 石を採った穴の奥
      const vein = veinAt(seed, row, path)
      if (vein) add(vein.x + Math.sign(vein.x), vein.y, row)
    }
    return spots
  }

  /** ランプを掛ける所。壁が枝道の口になったら、口のすぐ奥の壁へ移す */
  const lampSpot = (path: Path, row: number, side: number) => {
    if (!path.side && isDug(side * 1.5, 1.5, row)) {
      const branch = branches.find(
        (b) => b.side === side && (row === b.at || row === b.at - 1),
      )
      if (branch) {
        const near = Math.sign(toPath(branch, side * 1.5, row).x)
        const solid = [near, -near].find((x) => {
          const wall = toMine(branch, x * 1.5, 0)
          return !isDug(wall.x, 1.5, wall.row)
        })
        return { path: branch, row: 0, side: solid ?? near }
      }
    }
    return { path, row, side }
  }

  return { branchAt, isDug, isOpen, isOpenAt, rocksAlong, lampSpot }
}

export interface Lamp {
  /** 掛ける壁。-1 が左、1 が右 */
  side: number
  color: string
}

/** 採った石で作るランプ。掘り跡の向かいの壁に掛かる */
export const lampAt = (
  seed: number,
  layer: number,
  path?: Path,
): Lamp | undefined => {
  const vein = veinAt(seed, layer, path)
  return vein && { side: -Math.sign(vein.x), color: vein.ore.color }
}

/** 石の種類。明るい石と暗い石を交互に並べ、隣どうしで混ざっても見分けられるようにする */
export const STONES = [
  { id: 'sandstone', name: '砂岩', color: '#94836c' },
  { id: 'andesite', name: '安山岩', color: '#7b7a75' },
  { id: 'granite', name: '花崗岩', color: '#a5a19a' },
  { id: 'basalt', name: '玄武岩', color: '#575756' },
  { id: 'tuff', name: '凝灰岩', color: '#83897c' },
  { id: 'slate', name: '粘板岩', color: '#626a70' },
] as const

/** 主な石が次の石へ入れ替わる長さ（m）。見渡せる長さより長くして、一度に見える種類を 3 つまでにする */
export const STONE_EVERY = 60

/** 0〜1 の、なめらかに変わる乱数。1 進むと別の値になる */
const smooth = (seed: number, x: number, y: number, z: number) => {
  const at = [x, y, z].map(Math.floor)
  const [u, v, w] = [x, y, z].map((n, i) => {
    const t = n - at[i]
    return t * t * (3 - 2 * t)
  })
  let sum = 0
  for (let i = 0; i < 8; i++) {
    const [a, b, c] = [i & 1, (i >> 1) & 1, i >> 2]
    sum +=
      hash(seed, at[0] + a, at[1] + b, at[2] + c) *
      (a ? u : 1 - u) *
      (b ? v : 1 - v) *
      (c ? w : 1 - w)
  }
  return sum
}

/** その升の石の種類（STONES の番号）。升の座標だけで決まる */
export const stoneAt = (seed: number, x: number, y: number, row: number) => {
  // 枝道では、本道から離れた分だけ種類を進める
  // 前の石の真ん中から次の石の真ん中までを 1 区切りにして、その 2 種類だけを混ぜる
  const along = (row + Math.max(0, Math.abs(x) - 2.5)) / STONE_EVERY
  const block = Math.floor(along)
  // かたまりと、壁を斜めに横切る帯
  const lump = smooth(seed ^ 0x51ed, x / 3.2, y / 2.6, row / 4.2)
  const slope = hash(seed, block, 31) < 0.5 ? 1 : -1
  const band = smooth(
    seed ^ 0x2b7e,
    (row * 0.8 + (x + y) * 0.6 * slope) / 3.4,
    (row * 0.6 - (x + y) * 0.8 * slope) / 11,
    (x - y) / 11,
  )
  const mixed = ((lump + band) / 2 - 0.25) / 0.5
  // 次の石の割合。区切りの真ん中で半分になり、端では 1〜2 割のかたまりだけが残る
  const t = along - block
  const share = 0.16 + 0.68 * t * t * (3 - 2 * t)
  const turn = hash(seed, 0, 32) < 0.5 ? 1 : -1
  const first = Math.floor(hash(seed, 0, 33) * STONES.length)
  const kind = first + turn * (block + (mixed < share ? 1 : 0))
  return ((kind % STONES.length) + STONES.length) % STONES.length
}
