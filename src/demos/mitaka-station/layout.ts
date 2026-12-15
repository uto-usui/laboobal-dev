import { beltPath, caseWidth } from './belt'
import { mealTable, storeBlocks } from './store-layout'

// 東が +x、南が +z。1階のホームを高さ0とする。単位は m。
export const height = 6
export const hall = { west: -28, east: 26, south: 25 }
// 5・6 番線側だけ、囲いから東壁までにエスカレーターの乗降スペースがある。
const corner = -13.35,
  extra = 2.8
export const bay = {
  x: hall.east + extra / 2,
  z: (corner - hall.south) / 2,
  w: extra,
  d: hall.south + corner,
  south: corner,
  east: hall.east + extra,
}
export const eastLimit = (z: number) => (z < bay.south ? bay.east : hall.east)
export const islands = [-19, 0, 19]
export const halfWidth = 5.5
export const halfLength = (z: number) => (z === 19 ? 104 : 125)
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
  r.belt ? escalator.floor(escalator.distance(x)).y : elevation(x)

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

// 1・2番線西階段の囲いは最後の約3段を残す想定。描画とカメラで共有する。
export const westEnclosure = {
  length: run - 1,
  thickness: 0.1,
  lintel: 4.63,
  beamAt: 8.66,
  beamDepth: 0.58,
}
export const enclosed = (r: Ramp) => r.top === westStair && r.z === 19

// 3・4番線の東階段は途中から売り場の下にもぐる。歩く距離は他の階段と同じ。
export const openingLength = (r: Ramp) =>
  r.top === eastStair && r.z === 0 ? 6 : rampSpan(r)
export const along = (r: Ramp, x: number) => (x - r.top) * r.sign
export const elevation = (s: number) => height * (1 - s / run)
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

block('gate', -28, 0, 1.8, 14, height, 1)
block('gate', 0, 25, 3.6, 1.8, height, 1)
for (const side of [-1, 1]) {
  block('wall', -28, 16 * side, 0.4, 18)
  block('wall', 13.9, 25 * side, 24.2, 0.4)
  if (side < 0) block('wall', -14.9, -25, 26.2, 0.4)

  block('column', -11, 9.5 * side, 0.8, 0.8)
}
block('wall', hall.east, 9.5, 0.4, 17)
block('wall', hall.east, 22.5, 0.4, 5)
block('wall', hall.east, (bay.south - 1) / 2, 0.4, -1 - bay.south)
block('wall', bay.x, bay.south, bay.w, 0.4)
block('wall', bay.x, -hall.south, bay.w, 0.4)
for (const [start, end] of [
  [-hall.south, -20.1],
  [-17.9, bay.south],
]) {
  block('wall', bay.east, (start + end) / 2, 0.4, end - start)
}
for (const side of [-1, 1])
  block('amenity', bay.east - 0.45, -19 + side * 1.33, 0.7, 0.46, height, 3.04)
export const lockers = { x: 20.655, z: -22.03, w: 0.51, d: 1.56 }
block('amenity', lockers.x, lockers.z, lockers.w, lockers.d, height, 2.08)
// アトレ口の西隣は窓。壁と同じ位置で歩行を止め、向こうに客席を描く。
block('wall', -19.45, 25, 17.1, 0.4)
block('amenity', -6.35, 25, 9.1, 0.4)
for (const { x, z, w, d } of storeBlocks) block('shop', x, z, w, d)
block('shop', mealTable.x, mealTable.z, mealTable.w, mealTable.d, height, 1.54)
block('drinks', -20.9, -19.4, 1.22, 0.91, height, 1.84)
// 南は機体の右側の回収箱を含む。正面から見て右が西になる。
block('drinks', -17.21, 24.2, 1.64, 0.91, height, 1.84)
block('rack', -16.11, 24.17, 0.49, 0.48, height, 1.16)
block('fire', -11.62, -9.5, 0.43, 0.42, height, 1.58)
block('fire', -11.62, 9.5, 0.43, 0.42, height, 1.58)
block('upper', 11.24, -3.93, 9.52, 3.45)
block('wall', 0, -25, 4, 0.4)
block('amenity', -24.7, -22.8, 6, 4.4)
block('amenity', -26.12, -11.04, 3.49, 1.42)
// 東の上り口の先で、柱を背にした2台。間の隙間には背板があり通り抜けられない。
export const eastPost: Block = {
  kind: 'support',
  x: hall.east + escalator.span + 2.1,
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
for (const z of islands) {
  for (const x of [-60, 60]) block('bench', x, z, 3.12, 1.2, 0, 1.05)
  block('drinks', -44, z, 1.22, 0.91, 0, 1.84)
  block('bins', -42.54, z, 1.38, 0.61, 0, 1.08)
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
    if (x < -38 || x > 40) block('column', x, z, 0.45, 0.55, 0, 4.4)
  }
}

export function inside(b: Block, x: number, z: number, pad: number) {
  return Math.abs(b.x - x) < b.w / 2 + pad && Math.abs(b.z - z) < b.d / 2 + pad
}
