import { creamShop, northLanding } from './cream-shop'
import { foldingTables, packs, riceFront, skewers } from './south-deli'
import type { Prints } from './west-print'
import { surface } from './finishes'
import { trimBatch } from './atrium'
import { plazaFronts } from './plaza-fronts'
import { marketDisplay, deliDisplay } from './store-displays'
import { boxedMeals, islandTop } from './merchandise'
import type * as T from 'three'
import type { Box } from './boxes'
import { height } from './layout'
import { passageCeilings } from './passages'
import { counter, shelves } from './store-cases'
import {
  bakery,
  market,
  marketEdge,
  deli,
  southShops,
  kiosk,
  rollsShop,
  mealTable,
  packTable,
  eastShops,
  riceCounterX,
  riceFixtures,
} from './store-layout'
import {
  type Face,
  shopParts,
  east,
  west,
  north,
  south,
  steel,
  gold,
  paving,
} from './store-materials'
import { board, eave, foodPanel } from './store-signs'

const ivory = 0xf6ecd4
const dark = 0x392b28

function lights({ add }: Face, w: number, z: number) {
  const n = Math.ceil(w / 0.91)
  for (let i = 0; i < n; i++) {
    const x = w * ((i + 0.5) / n - 0.5)
    add(x, 2.488, z, 0.163, 0.024, 0.163, steel, 'metal', 'drum')
    add(x, 2.47, z, 0.117, 0.019, 0.117, 0xfff4d7, 'light', 'drum')
  }
  add(0, 2.49, z - 0.285, w * 0.86, 0.03, 0.061, dark)
  add(0, 2.47, z - 0.285, w * 0.855, 0.01, 0.016, steel)
}

function till({ add }: Face, x: number, z: number, y = 1.235) {
  add(x, y - 0.176, z, 0.286, 0.046, 0.213, 0x2a2827)
  add(x, y - 0.08, z, 0.061, 0.21, 0.056, steel)
  add(x, y, z, 0.317, 0.201, 0.064, 0x262323, 'paint', 'slab', -0.16)
  add(x, y, z + 0.034, 0.274, 0.16, 0.008, 0x608699, 'paint', 'slab', -0.16)
  add(x, y - 0.064, z + 0.05, 0.279, 0.02, 0.013, 0xddcba4)
}

// カウンターと作業台の間はスタッフが立つので、奥壁から手前へ棚や機器を置く。
function kitchen({ add }: Face, w: number, d: number, wood = false) {
  add(
    0,
    1.25,
    -d + 0.055,
    w,
    2.5,
    0.11,
    wood ? 0xc69462 : 0xe3dfcf,
    wood ? 'wood' : 'paint',
  )
  add(0, 0.45, -d + 0.393, w - 0.135, 0.9, 0.55, wood ? 0x845239 : steel)
  add(0, 0.91, -d + 0.41, w - 0.095, 0.072, 0.63, steel)
  const n = Math.ceil(w / 0.74)
  for (let i = 0; i < n; i++) {
    const x = w * ((i + 0.5) / n - 0.5)
    add(
      x,
      0.462,
      -d + 0.68,
      w / n - 0.046,
      0.743,
      0.029,
      wood ? 0xba8651 : steel,
    )
    add(x, 0.733, -d + 0.717, 0.19, 0.022, 0.052, dark)
    if (wood) {
      add(x, 1.69, -d + 0.135, 0.036, 1.58, 0.047, dark)
      for (let j = 0; j < 3; j++)
        add(x, 1.26 + j * 0.4, -d + 0.14, w / n, 0.029, 0.044, dark)
    }
    if (i % 3 === 1) {
      add(x, 1.362, -d + 0.39, 0.58, 0.806, 0.535, steel)
      for (let j = 0; j < 3; j++) {
        add(x, 1.111 + j * 0.234, -d + 0.669, 0.485, 0.17, 0.023, 0x322e2d)
        add(x, 1.168 + j * 0.234, -d + 0.696, 0.409, 0.025, 0.06, steel)
      }
    } else {
      for (let j = 0; j < 4 + (i % 4); j++)
        add(
          x,
          0.973 + 0.039 * j,
          -d + 0.45,
          0.361,
          0.029,
          0.276,
          j % 2 ? 0xe3d1b6 : 0xfff4da,
        )
    }
  }
  add(0, 2.25, -d + 0.39, w - 0.13, 0.39, 0.62, wood ? dark : steel)
  add(0, 2.039, -d + 0.6, w - 0.16, 0.029, 0.056, 0xffefd2, 'light')
}

function lintel(face: Face, w: number, name: string, wood = false) {
  const { add } = face
  add(0, 2.01, -0.38, w, 0.182, 0.118, wood ? 0x64392a : dark, 'wood')
  for (const s of [-1, 1])
    add(s * w * 0.35, 2.26, -0.38, 0.05, 0.506, 0.05, dark)
  board(
    face,
    0,
    2.021,
    -0.303,
    name === '米八' ? 0.805 : 1.1,
    0.336,
    name,
    wood ? '#fff9e7' : '#e0a95b',
  )
}

function miniOne(front: Face, side: Face) {
  eave(front, bakery.d, 'mini', 0.35, true)
  lights(front, bakery.d, -0.47)
  front.add(-1.79, 1.25, -0.46, 1.059, 2.5, 0.91, ivory)
  front.add(-1.79, 0.493, -0.008, 1.06, 0.168, 0.03, 0x971b2d)
  foodPanel(front, -1.79, 1.467, 0.021, 0.75, 1.15, true)
  counter(front, 'pastry', 0.506, 3.43)
  till(front, -0.874, -0.64, 1.42)
  for (const x of [-0.93, -0.26, 0.41, 1.08, 1.75]) {
    front.add(x, 2.29, -0.64, 0.012, 0.428, 0.012, gold)
    front.add(x, 2.046, -0.64, 0.192, 0.207, 0.192, gold, 'metal', 'globe')
    front.add(x, 2.009, -0.64, 0.164, 0.153, 0.164, 0xffcf79, 'light', 'globe')
  }
  eave(side, bakery.w, 'potato', 0.71, true)
  lights(side, bakery.w, -0.42)
  kitchen(side, bakery.w, 4.59)
  front.add(0, 1.25, -5.735, bakery.d, 2.5, 0.085, ivory)
  shelves(front, 3.73, -5.377, true)
  counter(side, 'pastry', -1.157, 1.59)
  counter(side, 'potato', 1.268, 3.089)
  side.add(1.96, 1.25, -0.987, 1.66, 2.5, 0.124, 0x815236, 'wood')
  for (let i = 0; i < 18; i++)
    side.add(
      1.96,
      0.098 + i * 0.134,
      -0.901,
      1.66,
      0.067,
      0.053,
      0xe3bc8e,
      'wood',
    )
  board(
    side,
    1.96,
    1.828,
    -0.834,
    1.347,
    0.553,
    '松蔵ポテト',
    '#552689',
    '#ffffff',
  )
}

type Front = ReturnType<typeof shopParts>['face']
function supermarket(face: Front) {
  const [main, bridge, back] = market
  const open = face(main.x, -12.2, south)
  eave(open, main.w, 'market', -0.5, true)
  lights(open, main.w, -0.452)
  open.add(-2.608, 1.25, -0.344, 1.426, 2.5, 0.687, ivory)
  board(open, -2.608, 1.75, 0.013, 1.35, 0.33, 'QUEEN’S ISETAN', '#f4edda')
  const corner = face(marketEdge - 0.325, -12.2, south)
  corner.add(0, 1.25, -0.596, 0.65, 2.5, 1.185, ivory)
  board(
    corner,
    0,
    1.25,
    0.007,
    0.65,
    2.347,
    'QUEEN’S ISETAN',
    '#f7efdc',
    undefined,
    true,
  )
  const side = face(marketEdge, -18.48, east)
  eave(side, 12.56, 'market', -2.96)
  lights(side, 12.56, -0.394)
  const end = face(7.15, back.z, west)
  eave(end, back.d, 'market', 0, true)
  end.add(0, 1.25, -0.133, back.d, 2.5, 0.256, ivory)
  for (const [x, w] of [
    [-3.45, 3.18],
    [0.508, 4.32],
    [5.84, 0.85],
  ]) {
    side.glass(x, 1.74, -0.062, w, 1.49)
    side.glass(x, 0.548, -0.062, w, 0.927, 0, true)
    for (const y of [0.07, 1.027, 2.412])
      side.add(x, y, -0.066, w, 0.093, 0.126, 0x9b6b41, 'wood')
    for (const s of [-1, 1])
      side.add(x + (s * w) / 2, 1.25, -0.073, 0.039, 2.5, 0.063, steel)
  }
  side.add(0.521, 1.25, -bridge.w + 0.085, bridge.d, 2.5, 0.162, ivory)
  side.add(
    0.521,
    0.45,
    -bridge.w / 2,
    bridge.d,
    0.9,
    bridge.w - 0.035,
    0xbb8859,
    'wood',
  )
  open.add(0, 1.25, -4.564, main.w, 2.5, 0.11, ivory)
  shelves(open, main.w - 0.12, -4.21, true)
  for (const [variant, x] of [14.94, 16.5, 18.31].entries()) {
    const top = 0.3 + (2 + variant) * 0.336
    const island = face(x, [-13.27, -13.88, -13.53][variant], south)
    shelves(island, 1.26, -1.39, false, variant)
    if (variant === 2) deliDisplay(island)
    else {
      shelves(island, 1.26, 0, false, variant)
      islandTop(island, top, variant)
      if (variant === 0) marketDisplay(island, top)
    }
    island.add(0, 0.137, 0.14, 1.46, 0.274, 0.701, 0xaf8354, 'wood')
    island.add(0, 0.071, 0.462, 1.445, 0.053, 0.06, 0xffc06b, 'light')
  }
  for (let j = 0; j < 5; j++)
    open.add(
      0,
      2.456,
      -0.79 - j * 0.85,
      main.w - 0.2,
      0.037,
      0.062,
      0xfffbe5,
      'light',
    )
  const aisle = face(back.x, -21.16, south)
  shelves(aisle, back.w - 0.41, -3.19, true)
  aisle.add(-bridge.w / 2, 1.25, -0.059, back.w - bridge.w, 2.5, 0.11, ivory)
  for (let j = 0; j < 7; j++) {
    const x = 8.14 + j * 1.77
    shelves(face(x, -22.72, east), 1.612, -0.043)
    aisle.add(x - back.x, 2.45, -1.79, 0.071, 0.041, 3.42, 0xfffbe5, 'light')
  }
}

function central(face: Front) {
  const donut = face(kiosk.x, -8.4, north)
  const rolls = face(rollsShop.x, 2, south)
  const rear = face(16.1, kiosk.z, west)
  // 角で出会う軒と柱は 5 mm ほど引く。隣の面とそろえると、2 つの絵が入れ替わって点滅する。
  eave(donut, kiosk.w - 0.01, 'donut', 0.26)
  eave(rolls, rollsShop.w - 0.01, 'gimbap', -0.45)
  eave(rear, kiosk.d - 0.01)
  rear.add(0, 1.25, -0.084, kiosk.d, 2.5, 0.157, 0xdac4a3, 'wood')
  rear.add(0, 0.076, 0, kiosk.d, 0.152, 0.028, 0x554238, 'wood')
  for (let i = -3; i <= 3; i++)
    rear.add((i * kiosk.d) / 7, 1.32, 0, 0.012, 2.34, 0.015, 0x886c52, 'wood')
  const returnWall = face(13.15, rollsShop.z, west)
  eave(returnWall, rollsShop.d - 0.01)
  returnWall.add(0, 1.25, -0.07, rollsShop.d, 2.5, 0.14, ivory)
  for (const [f, w] of [
    [donut, kiosk.w],
    [rolls, rollsShop.w],
  ] as const) {
    lights(f, w, -0.64)
    for (const s of [-1, 1])
      f.add(s * (w / 2 - 0.143), 1.25, -0.137, 0.28, 2.5, 0.28, steel)
  }
  kitchen(face(17.36, -8.4, north), 2.14, 4.18)
  kitchen(face(15.83, 2, south), 5.29, 4.1, true)
  // 隣の菓子店の背板はキンパ売場側からは木目の間仕切りに見える。
  const divider = face(18.481, -0.391, west)
  divider.add(0, 1.25, -0.012, 3.44, 2.5, 0.032, 0xa7794f, 'wood')
  for (let i = -5; i <= 5; i++)
    divider.add(i * 0.318, 1.25, 0.019, 0.034, 2.5, 0.055, dark, 'wood')
  for (const y of [0.944, 1.707, 2.42])
    divider.add(0, y, 0.019, 3.437, 0.036, 0.058, dark, 'wood')
  counter(donut, 'donut', 0.226, 3.226)
  counter(rolls, 'roll', -0.429, 5.87)
  till(donut, 1.503, -0.508, 1.409)
  till(rolls, -2.72, -0.508, 1.409)
  for (const v of [-1.71, -2.98]) lights(rolls, 5.28, v)
}

function sweets(face: Front) {
  const side = face(20.4, -3.2, east)
  for (const i of [-1, 1]) {
    const f = face(20.4, -3.2 + i * 2.6, east)
    // 南半分は青緑の什器だけが写真で分かる。上の軒は無地にする。
    eave(f, 5.2, i === -1 ? 'koto' : undefined)
    lights(f, 5.2, -0.32)
    counter(f, i === -1 ? 'sweets' : 'tart', -i * 0.343, 3.99)
    // 北面と南面のケースの奥で折り返し、東側の作業スペースを取る。
    const back = face(20.4, -3.2 + i * 2.02, east)
    back.add(0, 1.25, -1.87, 4.21, 2.5, 0.064, i === -1 ? ivory : 0x579e8a)
    till(f, i * 0.759, -0.479, 1.393)
    back.add(0, 2.27, -1.648, 4.18, 0.262, 0.347, ivory)
    back.add(0, 2.123, -1.609, 4.14, 0.016, 0.069, 0xffedd1, 'light')
    if (i === 1) {
      for (let k = 0; k < 2; k++) {
        back.add(0, 1.3 + k * 0.34, -1.682, 4.18, 0.035, 0.285, ivory)
        for (let j = 0; j < 5; j++) {
          back.add(
            (j - 2) * 0.285,
            1.407 + k * 0.34,
            -1.69,
            0.261,
            0.178,
            0.242,
            j % 3 ? 0xfaf2df : 0x8fcbb7,
          )
          back.add(
            (j - 2) * 0.285,
            1.486 + k * 0.34,
            -1.69,
            0.274,
            0.039,
            0.259,
            0xe5d7b1,
          )
        }
      }
    } else
      for (let j = -1; j <= 1; j++) {
        back.add(j * 0.469, 1.783, -1.817, 0.435, 0.656, 0.04, steel)
        back.add(
          j * 0.469,
          1.783,
          -1.788,
          0.39,
          0.608,
          0.025,
          [0x762424, 0x5fb699, 0xf7eddd][j + 1],
        )
        for (let k = 0; k < 3; k++)
          back.add(
            j * 0.469 + 0.096 * (k - 1),
            1.78 + 0.062 * Math.sin(k * 3.6 + j),
            -1.764,
            0.131,
            0.13,
            0.046,
            k === 1 ? 0xefb672 : 0xffeccc,
            'food',
            'globe',
          )
      }
  }
  side.add(0, 1.25, -0.48, 0.083, 2.5, 0.951, steel)
}

function riceShop(face: Front, z: number) {
  const f = face(riceCounterX, z, west)
  const w = 4.24
  eave(f, w, 'rice')
  lights(f, w, -0.426)
  kitchen(f, w, 1.405, true)
  for (const s of [-1, 1])
    f.add(s * 2.185, 1.25, -1.194, 0.13, 2.5, 0.479, ivory)
  for (const s of [-1, 1]) {
    const angle = west + (s * Math.PI) / 4
    const chamfer = face(riceCounterX + 0.34, z + s * 2.46, angle)
    eave(chamfer, 0.962)
    chamfer.add(0, 1.25, -0.088, 0.962, 2.5, 0.17, 0xd1ae81, 'wood')
    chamfer.add(0, 3.74, -0.12, 0.965, 1.298, 0.23, ivory)
    const side = face(
      (riceCounterX + 0.68 + 25.8) / 2,
      z + s * 2.8,
      s < 0 ? north : south,
    )
    eave(side, 0.77)
    side.add(0, 1.25, -0.097, 0.77, 2.5, 0.188, 0xd5b993, 'wood')
    side.add(0, 3.74, -0.131, 0.77, 1.298, 0.24, ivory)
    f.add(s * 2.024, 1.25, -0.13, 0.195, 2.5, 0.263, steel)

    board(chamfer, 0, 1.505, 0.018, 0.75, 0.466, 'ほんのり屋', '#e4dbce')
    board(side, 0, 1.51, 0.016, 0.681, 0.325, 'ほんのり屋', '#e4dbce')
  }
  counter(f, 'rice', -0.901, 1.85)
  for (const x of [-1.85, 0.062, 1.876])
    f.add(x, 1.25, -0.09, 0.064, 2.5, 0.178, dark)
  for (const [y, h] of [
    [0.526, 1.052],
    [2.034, 0.931],
  ])
    f.add(0.977, y, -0.111, 1.777, h, 0.133, 0xd2b68f, 'wood')
  f.glass(0.977, 1.31, -0.052, 1.777, 0.513)
  for (const y of [1.056, 1.567])
    f.add(0.977, y, -0.044, 1.79, 0.052, 0.071, dark)
  f.add(-0.904, 2.122, -0.147, 1.888, 0.297, 0.166, 0x553528, 'wood')
  f.add(-0.904, 1.965, -0.152, 1.888, 0.023, 0.101, 0xffbf69, 'light')
  for (let i = 0; i < 9; i++) {
    const x = -1.724 + 0.205 * i
    f.add(
      x,
      2.116,
      -0.045,
      0.179,
      0.035,
      0.179,
      gold,
      'metal',
      'drum',
      Math.PI / 2,
    )
    f.add(
      x,
      2.116,
      -0.024,
      0.134,
      0.018,
      0.134,
      0xdfb676,
      'wood',
      'drum',
      Math.PI / 2,
    )
  }
  f.add(0, 3.742, -0.164, w, 1.299, 0.31, ivory)
  f.add(0, 3.47, -1.117, w + 1.29, 1.947, 0.642, ivory)
  f.add(0, 2.56, -0.45, w, 0.12, 0.94, ivory)
}

// 北面が連続するので、通路の角と正面を同じ区画に所属させる。
export function southRow(
  face: Front,
  prints: Prints,
  box: Box,
  area: 'deli' | 'market' | 'sushi',
) {
  if (area === 'deli') {
    const front = face(7.15, deli.z, west)
    const corner = face(7.15, 8.7, west)
    eave(front, deli.d, undefined, 0, true)
    lights(front, deli.d, -0.601)
    counter(corner, 'salad', 0.71, 3.49)
    shelves(face(10.952, 8.37, west), 2.31, -0.043, true)
    corner.add(0.41, 2.247, -0.988, 3.97, 0.392, 1.19, steel)
    for (let i = -3; i <= 3; i++) {
      corner.add(
        0.41 + 0.47 * i,
        2.036,
        -0.794,
        0.089,
        0.046,
        0.596,
        0xfffbed,
        'light',
      )
    }
    till(corner, 1.971, -0.486, 1.491)
    for (const s of [-1, 1])
      corner.add(s * 2.582, 1.25, -0.127, 0.227, 2.5, 0.242, steel)
    // 角を回って見えるガラスケース。柱で区切り、奥の棚まで見通せるようにする。
    const second = face(7.15, 14.12, west)
    counter(second, 'salad', -0.34, 4.12)
    kitchen(second, 5.34, 4.92)
    lights(second, 5.32, -2.09)
    till(second, 1.86, -0.713, 1.094)
    for (const x of [2.41, 2.61])
      second.add(x, 1.25, -0.188, 0.196, 2.5, 0.366, steel)
    second.add(2.624, 1.22, -2.8, 0.155, 2.44, 5.48, ivory)
  } else if (area === 'sushi') {
    const back = face(20.6, 14.12, east)
    eave(back, 5.44)
    back.add(0, 1.25, -0.094, 5.44, 2.5, 0.16, ivory)
    for (let i = -3; i <= 3; i++)
      back.add(0.734 * i, 1.25, -0.007, 0.016, 2.49, 0.019, steel)
    const wall = face(deli.x, 16.84, south)
    wall.add(0, 1.25, -0.06, deli.w, 2.5, 0.117, 0xc7b8a5)
    wall.add(0, 3.45, -0.13, deli.w, 1.9, 0.19, 0xd5c6af)
  } else {
    foldingTables(
      face(mealTable.x, mealTable.z, north),
      prints.face(mealTable.x, mealTable.z, -1),
    )
    packs(
      face(packTable.x, packTable.z, north),
      prints.face(packTable.x, packTable.z, -1),
    )
  }
  for (const { west: left, east: right, front: z, kind } of southShops) {
    const section =
      kind === 'salad' ? 'deli' : kind === 'sushi' ? 'sushi' : 'market'
    if (area !== section) continue
    const mid = (left + right) / 2,
      w = right - left
    const f = face(mid, z, north)
    const edge = face(mid, 6, north)
    if (kind === 'salad' || kind === 'sushi')
      eave(edge, w, kind === 'sushi' ? 'sushi' : undefined, 0, true)
    lights(f, w, -0.522)
    lights(f, w, -2.21)
    if (kind === 'salad') kitchen(face(9.588, z, north), 2.928, 5.267)
    else if (kind === 'sushi') kitchen(face(18.737, z, north), 2.09, 11.267 - z)

    const offset = kind === 'salad' ? -0.48 : kind === 'sushi' ? 0.46 : 0
    counter(f, kind, offset, w - 0.072 - Math.abs(offset) * 2)
    if (kind !== 'sushi') {
      const workZ = kind === 'salad' ? -2.998 : -1.775
      const workWidth = kind === 'salad' ? 2.074 : w - 0.28
      f.add(0, 0.51, workZ, workWidth, 1.02, 0.801, steel)
      f.add(0, 1.04, workZ, workWidth + 0.06, 0.068, 0.886, ivory)
      if (kind === 'salad')
        for (let i = 0; i < 4; i++) {
          const x = (i - 1.5) * 0.54
          for (let j = 0; j < (i % 3) + 2; j++) {
            f.add(
              x,
              1.115 + j * 0.059,
              -3,
              0.35,
              0.054,
              0.294,
              kind === 'salad' ? steel : dark,
            )
            f.add(x, 1.146 + j * 0.059, -3, 0.365, 0.012, 0.301, ivory)
          }
        }
    }
    if (kind !== 'salad') {
      const depth = 11.21 - z
      // 手元は腰壁で隠し、上は通路から隣の作業台まで見通せる透明板にする。
      const divider = w / 2 - 0.039
      f.add(divider, 0.5, -depth / 2, 0.07, 1, depth, 0x724b36, 'wood')
      f.add(divider, 1.018, -depth / 2, 0.101, 0.037, depth, 0xb78f59, 'wood')
      f.add(divider, 1.25, -0.014, 0.067, 2.5, 0.066, 0x493729, 'wood')
      for (const angle of [east, west])
        face(left + 0.039, z + depth / 2, angle).glass(
          0,
          1.37,
          0.005,
          depth - 0.06,
          0.67,
        )
      for (const edge of [-0.04, -depth + 0.04, -depth / 2])
        f.add(divider, 1.37, edge, 0.022, 0.687, 0.027, steel)
      f.add(divider, 1.716, -depth / 2, 0.024, 0.016, depth, steel)
    }
    if (kind === 'sushi') {
      lintel(f, w, '千代田鮨')
      // 角を回るケースの間にある黄土色の小台。写真で見える小袋と札を載せる。
      f.add(-1.018, 0.477, -0.332, 0.803, 0.954, 0.64, 0xdb9e44, 'wood')
      f.add(-1.018, 0.962, -0.332, 0.826, 0.035, 0.661, 0x966230, 'wood')
      f.add(-1.018, 0.088, -0.006, 0.811, 0.135, 0.031, 0x573526)
      for (let j = 0; j < 5; j++) {
        const x = -1.314 + 0.145 * j
        f.add(
          x,
          1.053,
          -0.249,
          0.127,
          0.154,
          0.115,
          j < 2 ? 0x83282f : 0xf6d494,
          'wrap',
          'pouch',
          -0.17,
          0.052 * Math.sin(j),
        )
      }
      f.add(
        -0.981,
        1.058,
        -0.054,
        0.342,
        0.158,
        0.022,
        0xffedc2,
        'paint',
        'slab',
        -0.16,
      )
      f.add(
        -0.981,
        1.086,
        -0.043,
        0.316,
        0.052,
        0.012,
        0x993d21,
        'paint',
        'slab',
        -0.16,
      )
      till(f, -1.181, -0.584, 1.179)
    }
    if (kind === 'bento' || kind === 'chicken') {
      const put = prints.face(mid, z, -1)
      if (kind === 'bento') {
        box(
          mid,
          height + 2.892,
          5.58,
          w,
          0.744,
          0.138,
          surface(0xfdfbf6, 'fascia'),
        )
        put('name', 0, 2.803, z - 5.453, 0.937, 0.435, 1.27, 0.053)
        riceFront(f, put, w)
      } else skewers(f, put, w)
      boxedMeals(f, kind === 'chicken')
      till(f, kind === 'bento' ? -1.13 : 0.19, -0.49, 1.131)
    }
    if (kind === 'salad') {
      f.add(0, 2.154, -1.236, w - 0.15, 0.43, 1.475, steel)
      f.add(0, 1.926, -0.562, w - 0.171, 0.025, 0.091, 0xfffbec, 'light')
      till(f, -1.42, -0.57, 1.488)
    }
  }
  if (area !== 'sushi') return
  const end = face(20.6, 8.7, east)
  eave(end, 5.4, 'sushi')
  lights(end, 5.4, -0.47)
  lintel(end, 5.2, '千代田鮨')
  counter(end, 'sushi', 0.311, 4.35)
  shelves(end, 2.39, -2.43, true)
  till(end, -1.56, -0.421, 1.486)
  end.add(-2.3, 1.25, -0.463, 0.764, 2.5, 0.83, 0xc6a379, 'wood')
  end.add(2.584, 1.25, -0.12, 0.225, 2.5, 0.234, steel)
}

export function chouxFront(face: Front) {
  const front = face(23.15, eastShops[0], west)
  kitchen(front, 4.24, 2.593)
  till(front, 1.49, -0.51, 1.229)
  creamShop(face, front)
}

export function eastCounters(face: Front, prints: Prints, box: Box) {
  for (const b of [bakery, ...market]) {
    box(b.x, height + 3.461, b.z, b.w - 0.36, 1.88, b.d - 0.36, 0x574336)
    face(b.x, b.z, south).add(0, 2.519, 0, b.w - 0.02, 0.044, b.d - 0.02, ivory)
  }
  supermarket(face)
  miniOne(face(7.15, bakery.z, west), face(bakery.x, -12.2, south))
  northLanding(face, prints)
  southRow(face, prints, box, 'sushi')
  sweets(face)
  riceShop(face, eastShops[1])
  const [table, board] = riceFixtures
  box(table.x, height + 0.788, table.z, table.w, 0.026, table.d, 0xcaae7f)
  for (const k of [-1, 1]) {
    for (const j of [-1, 1])
      box(
        table.x + k * (table.w / 2 - 0.014),
        height + 0.393,
        table.z + j * (table.d / 2 - 0.014),
        0.023,
        0.786,
        0.023,
        steel,
      )
  }
  box(board.x, height + 0.361, board.z, 0.031, 0.74, board.d, 0xe6dccf, -0.32)
}

// 駅の案内板と異なり、店名は軒の折れ線や光の上に直接描く。
export function stores(
  scene: T.Scene,
  box: Box,
  cube: T.IUniform,
  cross: T.Object3D,
) {
  const { face, finish } = shopParts(scene, cube)
  paving(scene, cross)
  for (const b of [kiosk, rollsShop, deli]) {
    box(b.x, height + 3.461, b.z, b.w - 0.36, 1.88, b.d - 0.36, 0x574336)
    box(b.x, height + 3.14, b.z, b.w - 0.14, 0.021, b.d - 0.14, 0xffefd3)
    face(b.x, b.z, south).add(0, 2.519, 0, b.w - 0.02, 0.044, b.d - 0.02, ivory)
  }
  central(face)
  passageCeilings(face)
  const trim = trimBatch(scene, cube)
  plazaFronts(face, box, trim.add)
  trim.finish()
  finish()
}
