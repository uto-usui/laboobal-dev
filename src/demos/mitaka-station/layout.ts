import { beltPath, caseWidth } from './belt'
import {
  eastShops,
  mealTable,
  packTable,
  riceFixtures,
  storeBlocks,
} from './store-layout'

// 東が +x、南が +z。1階のホームを高さ0とする。単位は m。
export const height = 6
export const hall = { west: -28, east: 26, south: 25 }
// 三つの上り口は売り場の裏まで東へ入り込む。売り場の幅だけは壁を残す。
export const bays = [
  [-hall.south, -13.35],
  [-7.45, 2.5],
  [8.1, hall.south],
].map(([north, south]) => ({
  north,
  south,
  x: hall.east + 1.4,
  z: (north + south) / 2,
  w: 2.8,
  d: south - north,
  east: hall.east + 2.8,
}))
export const eastLimit = (z: number) =>
  bays.find(({ north, south }) => z >= north && z <= south)?.east ?? hall.east
export const islands = [-19, 0, 19]
export const halfWidth = 5.5
export const halfLength = (z: number) => (z === 19 ? 104 : 125)
// 改札は北から14通路。乗客が通る3番・12番の中心は従来の経路に合わせる。
export const gatePitch = 49 / 54
export const gateLane = gatePitch * 4.5
export const westStair = -8
export const eastStair = 7
export const run = 12
// 西階段の下端と上りエスカレーターの間。左右に発車標、中央に角時計を吊る。
export const localBoards = {
  x: westStair - run - 1.86,
  y: 2.94,
  z: 19,
  offset: 1.56,
  width: 2.42,
}
export const radius = 0.32
export const escalator = beltPath(height)
export const rampSpan = (r: Ramp) => (r.belt ? escalator.span : run)
export const rampHeight = (r: Ramp, x: number) =>
  r.belt ? escalator.floor(escalator.distance(x)).y : stairLevel(r, x)

export interface Ramp {
  top: number
  sign: number
  z: number
  width: number
  // ホームから上がる向きが -1。階段は 0。
  belt: number
}
export const ramps: Ramp[] = []
for (const z of islands) {
  ramps.push(
    { top: westStair, sign: -1, z, width: 4, belt: 0 },
    { top: eastStair, sign: 1, z, width: 4, belt: 0 },
    { top: eastLimit(z), sign: 1, z, width: caseWidth, belt: -1 },
  )
}
ramps.push({ top: -23, sign: -1, z: 19, width: caseWidth, belt: -1 })

// 西階段の上の床を受ける梁。幅木と笠木の長さは、ホームへ開く所まで。
export const westEnclosure = {
  length: run - 1,
  thickness: 0.1,
  lintel: 4.91,
  beamAt: 8.52,
  beamDepth: 0.58,
}
export const hasLanding = (r: Ramp) => r.top === westStair
export const enclosed = (r: Ramp) => hasLanding(r) && r.z === 19
// 西へ下る人の右が北。1・2番線の中央には手すりを置かない。
export const centerRail = (r: Ramp) =>
  hasLanding(r) && r.z !== 19 ? r.z - (r.z === 0 ? 0.39 : 0.473) : undefined

// 3・4番線の東階段は途中から売り場の下にもぐる。歩く距離は他の階段と同じ。
export const openingLength = (r: Ramp) =>
  hasLanding(r)
    ? westEnclosure.beamAt
    : r.top === eastStair && r.z === 0
      ? 6
      : rampSpan(r)
export const along = (r: Ramp, x: number) => (x - r.top) * r.sign
export const elevation = (s: number) => height * (1 - s / run)
// 最後の段で踊り場とホームに着くため、通常の踏面は段数より1枚ずつ少ない。
export const flightSteps = (r: Ramp) => (enclosed(r) ? 18 : 16)
export const landingSteps = (r: Ramp) => (enclosed(r) ? 7 : 4)
export const landingDepth = (r: Ramp) => (enclosed(r) ? (run * 7) / 41 : 1.3)
export const railOpening = 0.94
export const stairCount = (r: Ramp) =>
  hasLanding(r) ? 2 * (flightSteps(r) - 1) + landingSteps(r) : 36

// 踊り場だけ一歩の長さが違う。歩いた距離から足の順番へ、靴を置くときは逆に変換する。
function stairPosition(
  at: number,
  span: number,
  flat: number,
  target: number,
  landing: number,
) {
  const onLanding = Math.max(0, Math.min(flat, at - (span - flat) / 2))
  return (
    ((at - onLanding) * (target - landing)) / (span - flat) +
    (onLanding * landing) / flat
  )
}
export function stairIndex(r: Ramp, distance: number) {
  const count = stairCount(r)
  if (!hasLanding(r)) return (distance * count) / run
  return stairPosition(distance, run, landingDepth(r), count, landingSteps(r))
}
export function stairDistance(r: Ramp, index: number) {
  const count = stairCount(r)
  if (!hasLanding(r)) return (index * run) / count
  return stairPosition(index, count, landingSteps(r), run, landingDepth(r))
}
export function stairLevel(r: Ramp, distance: number) {
  if (!hasLanding(r)) return elevation(distance)
  const flight = flightSteps(r)
  // 身体とカメラは段の中心を結ぶ線を通る。両端の半歩で最上段と最下段をつなぐ。
  const t = stairIndex(r, distance)
  const upper = Math.min(flight, t + Math.min(t, 0.5))
  const lower =
    Math.max(0, t - (flight - 1 + landingSteps(r)) + 0.5) +
    Math.max(0, t - stairCount(r) + 0.5)
  return height * (1 - (upper + lower) / (flight * 2))
}
const west = ramps.filter(hasLanding)
// 経路の端点を直線補間すると、踊り場でも乗客の高さが変わってしまう。
export function routeHeight(x: number, z: number, y: number) {
  if (y <= 0 || y >= height || x > westStair || x < westStair - run) return y
  const ramp = west.find((r) => Math.abs(z - r.z) <= r.width / 2)
  return ramp ? stairLevel(ramp, westStair - x) : y
}

export const nearestIsland = (z: number) => islands[Math.round(z / 19) + 1]

export interface Block {
  x: number
  z: number
  w: number
  d: number
  bottom: number
  h: number
  kind:
    | 'shop'
    | 'amenity'
    | 'lift'
    | 'wall'
    | 'column'
    | 'gate'
    | 'upper'
    | 'bench'
    | 'drinks'
    | 'rack'
    | 'bins'
    | 'fire'
    | 'support'
}
export const blocks: Block[] = []
function block(
  kind: Block['kind'],
  x: number,
  z: number,
  w: number,
  d: number,
  bottom = height,
  h = 4.5,
) {
  blocks.push({ kind, x, z, w, d, bottom, h })
}

export const footPost = { x: -20.74, z: 16.87 }
block('support', footPost.x, footPost.z, 0.39, 0.39, 0, 5.55)
block('shop', -27.31, 18.57, 1.23, 7.46, height, 3.71)
block('gate', -28, 0, 1.8, 14, height, 1)
block('amenity', -26.75, 8.09, 2.46, 1.98, height, 3.42)
block('amenity', -26.95, -8.68, 1.88, 4.19, height, 3.42)
block('gate', 0, 25, 3.6, 1.8, height, 1)
for (const side of [-1, 1]) {
  block('wall', -28, 16 * side, 0.4, 18)
  block('wall', 13.9, 25 * side, 24.2, 0.4)
  if (side < 0) block('wall', -14.9, -25, 26.2, 0.4)

  block('column', -11, 9.5 * side, 0.8, 0.8)
}
for (const [i, bay] of bays.entries()) {
  const z = islands[i]
  if (i > 0) {
    const start = bays[i - 1].south
    block('wall', hall.east, (start + bay.north) / 2, 0.4, bay.north - start)
  }
  for (const side of [-1, 1]) {
    const end = side < 0 ? bay.north : bay.south
    const edge = z + side * 1.1
    block('wall', bay.x, end, bay.w, 0.4)
    block('wall', bay.east, (end + edge) / 2, 0.4, Math.abs(end - edge))
    const depth = z < 0 ? 0.7 : 1.266
    block(
      'amenity',
      bay.east - 0.1 - depth / 2,
      z + side * 1.33,
      depth,
      0.46,
      height,
      3.04,
    )
  }
}
// 柵とベルトの手前で足を止める。東の横通路の誘導線は空けておく。
export const queue = { offset: 0.49, d: 2.85, side: 2.423 }
block(
  'amenity',
  23.15 - queue.offset,
  eastShops[0],
  0.072,
  queue.d + 0.068,
  height,
  0.92,
)
block('amenity', 23.299, eastShops[0] + queue.side, 0.081, 0.081, height, 0.947)
export const landingRail = { x: bays[0].east - 1.36, z: -19.82, w: 1.27 }
block(
  'amenity',
  landingRail.x,
  landingRail.z,
  landingRail.w,
  0.055,
  height,
  0.91,
)
block('amenity', 26.223, -7.036, 0.26, 0.261, height, 0.988)
// 北壁に正対する列と、東の昇降路の向かいの小型ロッカーは別の場所。
export const northBank = { x: -4.48, z: -24.418, w: 4.149, d: 0.682 }
block(
  'amenity',
  northBank.x,
  northBank.z,
  northBank.w,
  northBank.d,
  height,
  2.01,
)
block(
  'amenity',
  northBank.x + northBank.w / 2 + 1.068,
  -24.538,
  1.804,
  0.277,
  height,
  2.074,
)
block(
  'amenity',
  northBank.x - northBank.w / 2 - 0.327,
  -24.285,
  0.263,
  0.29,
  height,
  1.48,
)
block(
  'amenity',
  northBank.x - northBank.w / 2 - 1.511,
  -24.24,
  0.852,
  0.44,
  height,
  1.16,
)
export const lockers = { x: 28.232, z: -21.318, w: 0.676, d: 1.781 }
block('amenity', lockers.x, lockers.z, lockers.w, lockers.d, height, 2.08)
// アトレ口の西隣は窓。壁と同じ位置で歩行を止め、向こうに客席を描く。
block('wall', -19.45, 25, 17.1, 0.4)
block('amenity', -6.35, 25, 9.1, 0.4)
// 案内の脚だけを避け、入口を通れる範囲は改札の既存の境で決める。
export const cafeStands = [
  { u: 3.34, v: 0.452, w: 0.362, d: 0.362, h: 1.634 },
  { u: 5.815, v: 0.394, w: 0.714, d: 0.51, h: 1.79 },
]
for (const { u, v, w, d, h } of cafeStands)
  block('amenity', -u, 24.8 - v, w, d, height, h)
for (const { x, z, w, d } of storeBlocks) block('shop', x, z, w, d)
for (const { x, z, w, d } of riceFixtures)
  block('amenity', x, z, w, d, height, 0.83)
for (const t of [mealTable, packTable])
  block('shop', t.x, t.z, t.w, t.d, height, 1.18)
// 5・6番線の囲いの左奥に自販機が見える。正面を階段に向ける。
export const westDrinks: Block = {
  kind: 'drinks',
  x: -20.99,
  z: -17.269,
  w: 0.91,
  d: 1.22,
  bottom: height,
  h: 1.998,
}
blocks.push(westDrinks)
block('shop', -27.07, 11.315, 1.564, 4.493, height, 3.28)
block('amenity', -25.517, -18.896, 1.867, 4.391, height, 3.13)
for (const z of [-19, 0])
  for (const side of [-1, 1])
    block('support', -20.378, z + side * 2.272, 0.484, 0.484, 0, 5.5)
// 南は機体の右側の回収箱を含む。正面から見て右が西になる。
block('drinks', -17.21, 24.2, 1.64, 0.91, height, 1.84)
block('rack', -16.11, 24.17, 0.49, 0.48, height, 1.16)
block('fire', -11.62, -9.5, 0.43, 0.42, height, 1.58)
block('fire', -11.62, 9.5, 0.43, 0.42, height, 1.58)
block('upper', 11.24, -3.93, 9.52, 3.45)
block('wall', 0, -25, 4, 0.4)
block('amenity', -24.7, -22.8, 6, 4.4)
block('amenity', -26.12, -11.04, 3.49, 1.42)
// 1・2番線と3・4番線の北面。掲示のある柱を回った東側を乗降に使う。
for (const z of [0, 19]) {
  block('amenity', 24.102, z - 1.139, 0.92, 1.786, height, 3.04)
  block('amenity', 26.978, z - 0.807, 1.23, 0.052, height, 0.921)
}
block('amenity', 22.813, 17.292, 1.408, 0.455, height, 1.49)
block('amenity', 20.982, -23.833, 2.804, 1.93, height, 3.04)
block('amenity', 24.822, 23.84, 1.08, 0.699, height, 2.092)
block('amenity', 27.724, -20.519, 0.261, 0.26, height, 0.988)
// 東の上り口の先で、柱を背にした2台。間の隙間には背板があり通り抜けられない。
export const eastPost: Block = {
  kind: 'support',
  x: eastLimit(19) + escalator.span + 1.7,
  z: 19,
  w: 0.48,
  d: 0.58,
  bottom: 0,
  h: 3.78,
}
export const eastDrinks: Block = {
  kind: 'drinks',
  x: eastPost.x + 0.83,
  z: eastPost.z,
  w: 0.92,
  d: 3.12,
  bottom: 0,
  h: 1.84,
}
// 5・6番線と、向かいに見える3・4番線の西側。ベンチはほかのホームにも同じ形を使う。
export const westPlatform = (z: number) => z === -19 || z === 0
export const platformPart = (b: Block) =>
  b.bottom === 0 &&
  (b.kind === 'bench' ||
    (b.x <= -36 && westPlatform(nearestIsland(b.z)) && b.kind !== 'support'))
for (const z of islands) {
  for (const x of [westPlatform(z) ? -53.57 : -60, 60])
    block('bench', x, z, 3.57, 1.37, 0, 1.604)
  if (westPlatform(z)) {
    block('amenity', -67.86, z, 5.92, 2.32, 0, 2.75)
    block('amenity', -73.423, z, 2.17, 2.13, 0, 4.392)
    for (const side of [-1, 1])
      block('support', -123.692, z + 2.572 * side, 0.181, 0.186, 0, 3.862)
    block('amenity', -47.18, z - 0.576, 1.839, 1.68, 0, 2.389)
    block('drinks', -94.2, z, 0.905, 1.22, 0, 2.016)
  }
  if (westPlatform(z)) block('drinks', -44, z, 0.905, 1.22, 0, 2.016)
  else block('drinks', -44, z, 1.22, 0.91, 0, 1.84)
  block('bins', westPlatform(z) ? -87.292 : -42.54, z, 1.38, 0.61, 0, 1.08)
  block('fire', -45.14, z, 0.43, 0.42, 0, 1.58)
  if (z === eastDrinks.z) blocks.push(eastPost, eastDrinks)
  else {
    block('drinks', 52.5, z, 1.22, 0.91, 0, 1.84)
    block('bins', 53.96, z, 1.38, 0.61, 0, 1.08)
  }
  block('fire', 51.36, z, 0.43, 0.42, 0, 1.58)
  block('support', 0.92, z, 1.85, 2.21, 0, 5.52)
  // 扉を正面から見た間口は 2.88 m。写真の縦横比からの推定で、描画と通行の境を共用する。
  block('lift', 23, z, 2.43, 2.88, 0, height + 3.04)
  // 支柱の間にベンチと自販機が入るよう、ホームの端ではなく駅の中心から割り付ける。
  const lastColumn = Math.floor((halfLength(z) - 4) / 8) * 8
  for (let x = -lastColumn; x <= lastColumn; x += 8) {
    if (x <= -48 && westPlatform(z)) {
      for (const side of [-1, 1])
        block('column', x, z + side * 2.22, 0.394, 0.229, 0, 3.85)
    } else if (x < -38 || x > 40) block('column', x, z, 0.45, 0.55, 0, 4.4)
  }
}

export function inside(b: Block, x: number, z: number, pad: number) {
  return Math.abs(b.x - x) < b.w / 2 + pad && Math.abs(b.z - z) < b.d / 2 + pad
}
