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
