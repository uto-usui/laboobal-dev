import { trimBatch } from './atrium'
import { plazaFronts } from './plaza-fronts'
import { marketDisplay, deliDisplay, takeaway } from './store-displays'
import { boxedMeals, islandTop } from './merchandise'
import type * as T from 'three'
import type { Box } from './boxes'
import { height } from './layout'
import type { Sign } from './signs'
import { passageCeilings } from './passages'
import { counter, shelves } from './store-cases'
import {
  bakery,
  market,
  deli,
  southShops,
  kiosk,
  rollsShop,
  mealTable,
  eastShops,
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
  open.add(-3.01, 1.25, -0.344, 1.426, 2.5, 0.687, ivory)
  board(open, -3.01, 1.75, 0.013, 1.35, 0.33, 'QUEEN’S ISETAN', '#f4edda')
  const corner = face(19.72, -12.2, south)
  corner.add(0, 1.25, -0.596, 1.35, 2.5, 1.185, ivory)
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
  const side = face(20.4, -18.48, east)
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
  side.add(0.521, 0.45, -0.69, bridge.d, 0.9, 0.69, 0xbb8859, 'wood')
  open.add(0, 1.25, -4.564, main.w, 2.5, 0.11, ivory)
  shelves(open, main.w - 0.12, -4.21, true)
  for (const [variant, x] of [14.94, 16.5, 18.67].entries()) {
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
  aisle.add(-0.608, 1.25, -0.059, 12.01, 2.5, 0.11, ivory)
  for (let j = 0; j < 7; j++) {
    const x = 8.14 + j * 1.77
    shelves(face(x, -22.72, east), 1.612, -0.043)
    aisle.add(x - back.x, 2.45, -1.79, 0.071, 0.041, 3.42, 0xfffbe5, 'light')
  }
}

function central(face: Front) {
  const donut = face(kiosk.x, -8.4, north)
  const rolls = face(rollsShop.x, 2, south)
  const side = face(20.4, -3.2, east)
  const rear = face(16.1, kiosk.z, west)
  eave(donut, kiosk.w, 'donut', 0.26)
  eave(rolls, rollsShop.w, 'gimbap', -0.45)
  eave(rear, kiosk.d)
  rear.add(0, 1.25, -0.084, kiosk.d, 2.5, 0.157, 0xdac4a3, 'wood')
  rear.add(0, 0.076, 0, kiosk.d, 0.152, 0.028, 0x554238, 'wood')
  for (let i = -3; i <= 3; i++)
    rear.add((i * kiosk.d) / 7, 1.32, 0, 0.012, 2.34, 0.015, 0x886c52, 'wood')
  const returnWall = face(13.15, rollsShop.z, west)
  eave(returnWall, rollsShop.d)
  returnWall.add(0, 1.25, -0.07, rollsShop.d, 2.5, 0.14, ivory)
  for (const [f, w] of [
    [donut, kiosk.w],
    [rolls, rollsShop.w],
  ] as const) {
    lights(f, w, -0.64)
    for (const s of [-1, 1])
      f.add(s * (w / 2 - 0.14), 1.25, -0.14, 0.28, 2.5, 0.28, steel)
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

function eastWall(face: Front, z: number, papa: boolean) {
  const f = face(23.15, z, west)
  const w = 4.24
  eave(f, w, papa ? 'papa' : 'rice')
  lights(f, w, -0.426)
  kitchen(f, w, 2.593, !papa)
  for (const s of [-1, 1])
    f.add(s * 2.185, 1.25, -1.723, 0.13, 2.5, 1.78, ivory)
  for (const s of [-1, 1]) {
    const angle = west + (s * Math.PI) / 4
    const chamfer = face(23.49, z + s * 2.46, angle)
    eave(chamfer, 0.962)
    chamfer.add(
      0,
      1.25,
      -0.088,
      0.962,
      2.5,
      0.17,
      papa ? steel : 0xd1ae81,
      papa ? 'metal' : 'wood',
    )
    chamfer.add(0, 3.74, -0.12, 0.965, 1.298, 0.23, ivory)
    const side = face(24.816, z + s * 2.8, s < 0 ? north : south)
    eave(side, 1.972)
    side.add(
      0,
      1.25,
      -0.097,
      1.97,
      2.5,
      0.188,
      papa ? steel : 0xd5b993,
      papa ? 'metal' : 'wood',
    )
    side.add(0, 3.74, -0.131, 1.98, 1.298, 0.24, ivory)
    f.add(s * 2.024, 1.25, -0.13, 0.195, 2.5, 0.263, steel)
    if (!papa) {
      board(chamfer, 0, 1.505, 0.018, 0.75, 0.466, 'ほんのり屋', '#e4dbce')
      board(side, 0, 1.51, 0.016, 1.79, 0.514, 'ほんのり屋', '#e4dbce')
    }
  }
  if (papa) {
    for (let i = -1; i <= 1; i++)
      foodPanel(f, i * 1.25, 2.032, -0.12, 1.207, 0.689)
    counter(f, 'puff', 0, 3.79)
    till(f, 1.44, -0.601, 1.399)
  } else {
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
  }
  f.add(0, 3.742, -0.164, w, 1.299, 0.31, ivory)
  f.add(0, 3.47, -1.602, w + 1.29, 1.947, 1.87, ivory)
  f.add(0, 2.56, -0.45, w, 0.12, 0.94, ivory)
}

function southRow(face: Front) {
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
  const back = face(20.6, 14.12, east)
  eave(back, 5.44)
  back.add(0, 1.25, -0.094, 5.44, 2.5, 0.16, ivory)
  for (let i = -3; i <= 3; i++)
    back.add(0.734 * i, 1.25, -0.007, 0.016, 2.49, 0.019, steel)
  const wall = face(deli.x, 16.84, south)
  wall.add(0, 1.25, -0.06, deli.w, 2.5, 0.117, 0xc7b8a5)
  wall.add(0, 3.45, -0.13, deli.w, 1.9, 0.19, 0xd5c6af)
  takeaway(face(mealTable.x, mealTable.z, north))
  const end = face(20.6, 8.7, east)
  for (const { west: left, east: right, front: z, kind } of southShops) {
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
    else kitchen(f, w, 11.267 - z, true)
    const offset = kind === 'salad' ? -0.48 : kind === 'sushi' ? 0.46 : 0
    counter(f, kind, offset, w - 0.072 - Math.abs(offset) * 2)
    if (kind !== 'sushi') {
      const workWidth = kind === 'salad' ? 2.074 : w - 0.28
      f.add(0, 0.51, -2.998, workWidth, 1.02, 0.801, steel)
      f.add(0, 1.04, -2.998, workWidth + 0.06, 0.068, 0.886, ivory)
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
      lintel(f, w, kind === 'bento' ? '米八' : '鶏三和', true)
      f.add(0, 1.846, -0.421, w - 0.12, 0.024, 0.047, 0xffcf82, 'light')
      f.add(0, 0.949, -0.666, w - 0.186, 0.041, 0.336, 0x783f27, 'wood')
      boxedMeals(f, kind === 'chicken')
      // 奥の下ごしらえ台に積み重ねた包材と、棚下の手元灯。
      f.add(0, 1.91, -2.99, w - 0.36, 0.045, 0.38, 0x715339, 'wood')
      f.add(0, 1.873, -2.82, w - 0.48, 0.024, 0.054, 0xffe4b0, 'light')
      for (let j = 0; j < (kind === 'chicken' ? 4 : 7); j++) {
        const x = kind === 'chicken' ? 1.23 : -1.08
        f.add(x, 1.1 + 0.039 * j, -2.9, 0.34, 0.035, 0.28, 0xe0c9a8)
        f.add(x, 1.12 + 0.039 * j, -2.9, 0.353, 0.007, 0.29, 0x8f6942, 'wood')
      }
      for (let i = -1; i <= 1; i++) {
        f.add(
          i * 1.011,
          1.728,
          -0.614,
          0.108,
          0.239,
          0.108,
          0xffcb7c,
          'light',
          'drum',
        )
        f.add(i * 1.011, 1.943, -0.614, 0.019, 0.207, 0.019, dark)
      }
      f.add(-1.13, 1.062, -0.928, 0.422, 0.343, 0.235, 0x624231, 'wood')
      till(f, -1.13, -0.893, 1.43)
      for (const s of [-1, 1]) {
        f.add(
          s * (w / 2 - 0.066),
          1.25,
          -0.401,
          0.076,
          2.5,
          0.091,
          dark,
          'wood',
        )
        for (let i = 0; i < 3; i++)
          f.add(
            s * (w / 2 - 0.233 - i * 0.086),
            2.25,
            -0.426,
            0.027,
            0.5,
            0.039,
            dark,
          )
      }
    }
    if (kind === 'salad') {
      f.add(0, 2.154, -1.236, w - 0.15, 0.43, 1.475, steel)
      f.add(0, 1.926, -0.562, w - 0.171, 0.025, 0.091, 0xfffbec, 'light')
      till(f, -1.42, -0.57, 1.488)
    }
  }
  eave(end, 5.4, 'sushi')
  lights(end, 5.4, -0.47)
  lintel(end, 5.2, '千代田鮨')
  counter(end, 'sushi', 0.311, 4.35)
  shelves(end, 2.39, -2.43, true)
  till(end, -1.56, -0.421, 1.486)
  end.add(-2.3, 1.25, -0.463, 0.764, 2.5, 0.83, 0xc6a379, 'wood')
  end.add(2.584, 1.25, -0.12, 0.225, 2.5, 0.234, steel)
}

// 駅の案内板と異なり、店名は軒の折れ線や光の上に直接描く。
export function stores(
  scene: T.Scene,
  box: Box,
  _sign: Sign,
  cube: T.IUniform,
) {
  const { face, finish } = shopParts(scene, cube)
  paving(scene)
  for (const b of [bakery, ...market, kiosk, rollsShop, deli]) {
    box(b.x, height + 3.461, b.z, b.w - 0.36, 1.88, b.d - 0.36, 0x574336)
    box(b.x, height + 3.14, b.z, b.w - 0.14, 0.021, b.d - 0.14, 0xffefd3)
    face(b.x, b.z, south).add(0, 2.519, 0, b.w - 0.02, 0.044, b.d - 0.02, ivory)
  }
  miniOne(face(7.15, bakery.z, west), face(bakery.x, -12.2, south))
  supermarket(face)
  central(face)
  eastShops.forEach((z, i) => eastWall(face, z, i === 0))
  southRow(face)
  passageCeilings(face)
  cafeWindows(face)
  const trim = trimBatch(scene, cube)
  plazaFronts(face, box, trim.add)
  trim.finish()
  finish()
}

// アトレ口の外の客席はガラス越しに見える部分だけを作る。u の正方向が西。
function cafeWindows(face: Front) {
  const { add, glass, picture } = face(-1.8, 24.8, north)
  const wood = 0x95683e,
    stain = 0x402820
  add(2.75, -0.02, -2.94, 13.42, 0.052, 6.34, 0xead9bf)
  add(-1.81, 0.014, -2.91, 3.62, 0.013, 6.11, 0xe8d3b1)
  for (let i = 0; i < 11; i++)
    add(-1.81, 0.023, -0.56 * i, 3.62, 0.003, 0.009, 0x927a65)
  for (let i = 0; i < 3; i++)
    add(-1.81, 0.025, -0.036 * i, 3.52, 0.016, 0.014, steel)
  add(2.76, 3.48, -2.9, 13.42, 0.184, 6.39, 0xf4d9b3)
  add(2.76, 1.73, -6, 13.42, 3.46, 0.22, 0xeee7dc)
  add(0.089, 1.64, -3.1, 0.13, 3.28, 5.89, 0xf4dfc7)
  for (let i = 0; i < 6; i++)
    add(-1.76, 3.27, -0.72 - i * 0.85, 2.97, 0.057, 0.16, 0xfffbed, 'light')
  add(2.76, 3.99, -0.13, 13.42, 1.025, 0.23, 0xf6e8da)
  for (const x of [-3.83, 9.17]) {
    add(x, 1.75, -3.05, 0.206, 3.5, 6.1, 0x9f754b, 'wood')
    for (let j = 0; j < 9; j++)
      add(x * 0.946, 1.72, -0.4 - 0.65 * j, 0.105, 3.44, 0.075, stain, 'wood')
  }
  // 3枚の窓を淡い木の角柱と濃い縦桟で区切る。
  for (let i = 0; i <= 3; i++) {
    const u = 0.27 + i * 2.85
    add(u, 1.739, -0.123, 0.49, 3.42, 0.304, 0xc99a60, 'wood')
    for (let j = -2; j <= 2; j++)
      add(u + j * 0.108, 1.739, 0.036, 0.024, 3.38, 0.03, stain, 'wood')
    if (i === 3) continue
    const mid = u + 1.425
    for (const y of [0.12, 3.318]) {
      add(mid, y, -0.043, 2.37, 0.062, 0.071, 0xc9b398, 'metal')
    }
    glass(mid, 1.737, -0.058, 2.36, 3.17)
    add(mid, 0.096, -0.04, 2.38, 0.186, 0.16, steel)
    for (const k of [-1, 1]) {
      const x = mid + 1.154 * k
      add(x, 1.731, -0.061, 0.052, 3.26, 0.094, stain)
      add(x, 1.731, -0.002, 0.014, 3.26, 0.026, steel)
    }
  }
  for (const u of [-2.5, -1.08, 0.88, 2.64, 4.83, 6.68, 8.15]) {
    for (const v of [-0.69, -2.82, -4.99]) {
      add(u, 3.38, v, 0.208, 0.048, 0.208, 0x483526, 'metal', 'drum')
      add(u, 3.355, v, 0.137, 0.027, 0.137, 0xffe8ba, 'light', 'drum')
    }
  }
  for (const y of [0.4, 0.86, 1.29, 1.8, 2.34]) {
    add(3.55, y, -5.7, 9.68, 0.06, 0.554, wood, 'wood')
    add(3.55, y - 0.057, -5.52, 9.53, 0.046, 0.053, 0xffc980, 'light')
    for (let j = 0; j < 21; j++) {
      const section = Math.floor(j / 4 + y * 4)
      if ((section + j) % 6 === 0) continue
      const h = 0.17 + 0.08 * Math.cos(section * 3.127) + 0.035 * (j % 3)
      add(
        -0.63 + 0.426 * j,
        y + 0.03 + h / 2,
        -5.688,
        0.169 + 0.015 * (j % 3),
        h,
        0.169,
        [0x632d1d, 0xe6be92, 0x90714e, 0x445b3c][section % 4],
        'wood',
      )
    }
  }
  for (const [i, u] of [1.57, 3.62, 5.75, 7.76].entries()) {
    for (const v of [-1.01, -3.22]) {
      add(u, 0.745, v, 0.87, 0.062, 0.87, 0xc09056, 'wood', 'drum')
      add(u, 0.38, v, 0.091, 0.735, 0.091, dark, 'metal', 'drum')
      add(u, 0.043, v, 0.421, 0.06, 0.421, dark, 'metal', 'drum')
      if (i % 2 === 1) {
        add(
          u - 0.159,
          0.857,
          v + 0.07,
          0.088,
          0.162,
          0.088,
          0xfff0cd,
          'paint',
          'drum',
        )
        add(
          u - 0.159,
          0.947,
          v + 0.07,
          0.097,
          0.016,
          0.097,
          0x382416,
          'paint',
          'drum',
        )
      }
      for (const s of [-1, 1]) {
        const cx = u + s * (0.59 + 0.068 * Math.cos(i * 4 + v)),
          cz = v + 0.138 * Math.sin(i * 3 + s)
        add(cx, 0.452, cz, 0.476, 0.081, 0.472, 0x55392f, 'wood')
        for (const a of [-1, 1])
          for (const b of [-1, 1]) {
            const back = a === s
            add(
              cx + 0.188 * a,
              back ? 0.48 : 0.21,
              cz + 0.19 * b,
              0.036,
              back ? 0.96 : 0.42,
              0.036,
              wood,
              'wood',
            )
          }
        for (const y of [0.68, 0.835])
          add(cx + 0.19 * s, y, cz, 0.054, 0.106, 0.454, wood, 'wood')
      }
    }
  }
  // 改札の横は縦長の電照案内。内容が時期で変わるので行の位置と色を描く。
  add(0.275, 1.453, 0.108, 0.624, 1.588, 0.135, 0x2b262a)
  for (const i of [-1, 1])
    add(0.275 + i * 0.311, 1.453, 0.16, 0.017, 1.592, 0.051, steel)
  picture(
    0.275,
    1.453,
    0.182,
    0.543,
    1.48,
    (c) => {
      c.fillStyle = '#bbd4ed'
      c.fillRect(0, 0, 0.543, 1.48)
      c.fillStyle = '#253c5d'
      c.font = '600 .049px system-ui'
      c.fillText('フロアガイド', 0.033, 0.069)
      for (let i = 0; i < 3; i++) {
        const y = 0.106 + i * 0.405
        c.fillStyle = '#faf9f7'
        c.fillRect(0.02, y, 0.506, 0.39)
        c.fillStyle = '#38476c'
        c.fillText(`${4 - i}F`, 0.041, y + 0.062)
        for (let j = 0; j < 10; j++) {
          c.fillStyle = ['#e8b39c', '#c1dbf1', '#d6cb98', '#ddd8cf'][
            (j + i) % 4
          ]
          c.fillRect(
            0.045 + (j % 5) * 0.092,
            y + 0.082 + Math.floor(j / 5) * 0.089,
            0.088,
            0.08,
          )
        }
        for (let j = 0; j < 4; j++) {
          c.fillStyle = '#67616d'
          c.fillRect(
            0.04,
            y + 0.279 + j * 0.027,
            0.29 + 0.079 * Math.sin(i + j),
            0.006,
          )
        }
      }
    },
    1.35,
  )
  for (let i = -2; i <= 2; i++) {
    add(0.275 + i * 0.117, 0.536, 0.144, 0.102, 0.207, 0.051, 0x8dab5e)
    add(0.275 + i * 0.117, 0.494, 0.199, 0.121, 0.116, 0.067, steel)
  }
}
