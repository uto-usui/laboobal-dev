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

/** その 1 m の左右の壁に埋まっている鉱石 */
export const veinAt = (seed: number, layer: number): Vein | undefined => {
  // 入口より手前にはない
  if (layer < 0) return undefined
  // 区切りごとに 1 つ、場所だけでたらめに埋める。1 m ごとにくじを引くと、何分も出ないことがある。
  // 最初の 1 つは、始めてすぐに見つかるよう 3 m 目に置く
  const block = Math.floor(layer / VEIN_EVERY)
  const place = block ? Math.floor(hash(seed, block, 11) * VEIN_EVERY) : 2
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

/** その 1 m で崩すものを、崩す順に並べる。鉱石があれば最後に 1 拍だけ増える */
export const targetsAt = (seed: number, layer: number) => {
  const vein = veinAt(seed, layer)
  return vein ? [...FACE, vein] : FACE
}

/** 掘っている面より奥に、先に置いておく長さ（m）。岩を崩したすき間から見える */
export const AHEAD = 3

/** 道として開いているか。すき間の暗さを決めるのに使う。これから掘る所も、面の暗さは別に付けるので含める */
export const isOpen = (layer: number, x: number, row: number) =>
  Math.abs(x) < 1 && row < layer + AHEAD

const NEXT = [-1, 0, 1]
const around = NEXT.flatMap((x) =>
  NEXT.flatMap((y) => NEXT.map((row) => ({ x, y, row }))),
)

/** from 以上 to 未満の番号に置く岩。掘った升に触れている、まだ崩していない升を集める */
export const rocksBetween = (
  { seed, layer, hit }: { seed: number; layer: number; hit: number },
  from: number,
  to: number,
) => {
  const dug = new Set<number>()
  const rocks = new Map<number, Spot>()
  const key = ({ x, y, row }: Spot) =>
    ((row - from + 1) * 8 + x + 3.5) * 8 + y + 1.5
  const add = (spot: Spot) => {
    if (spot.row >= from && spot.row < to && !dug.has(key(spot)))
      rocks.set(key(spot), spot)
  }

  const path: Spot[] = []
  for (let row = from; row < Math.min(to, layer); row++)
    path.push(...FACE.map((cell) => ({ ...cell, row })))
  if (layer < to)
    path.push(...FACE.slice(0, hit).map((cell) => ({ ...cell, row: layer })))
  for (const spot of path) dug.add(key(spot))

  const veins: Spot[] = []
  for (let row = from; row < Math.min(to, layer + AHEAD); row++) {
    const vein = veinAt(seed, row)
    if (!vein) continue
    veins.push({ x: vein.x, y: vein.y, row })
    if (row < layer) dug.add(key({ ...vein, row }))
  }

  for (const { x, y, row } of path)
    for (const d of around) add({ x: x + d.x, y: y + d.y, row: row + d.row })
  // 石を採った穴の奥
  for (const { x, y, row } of veins) add({ x: x + Math.sign(x), y, row })
  for (let row = Math.max(from, layer); row < layer + AHEAD; row++)
    for (const x of [-1.5, -0.5, 0.5, 1.5])
      for (const y of [-0.5, 0.5, 1.5, 2.5]) add({ x, y, row })
  return [...rocks.values()]
}

export interface Lamp {
  /** 掛ける壁。-1 が左、1 が右 */
  side: number
  color: string
}

/** 採った石で作るランプ。掘り跡の向かいの壁に掛かる。入口より手前には、はじめから橙のランプがある */
export const lampAt = (seed: number, layer: number): Lamp | undefined => {
  if (layer < 0)
    return layer % VEIN_EVERY === -4
      ? { side: -1, color: '#ff9a45' }
      : undefined
  const vein = veinAt(seed, layer)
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
  // 前の石の真ん中から次の石の真ん中までを 1 区切りにして、その 2 種類だけを混ぜる
  const along = row / STONE_EVERY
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
