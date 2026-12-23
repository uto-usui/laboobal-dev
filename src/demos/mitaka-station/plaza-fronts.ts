import type { Box } from './boxes'
import { surface } from './finishes'
import type { trimBatch } from './atrium'
import {
  type Face,
  type shopParts,
  west,
  south,
  north,
  steel,
} from './store-materials'
import { deli, plazaPosts, stairWall, stairFrames } from './store-layout'

type Faces = ReturnType<typeof shopParts>['face']
type Trim = ReturnType<typeof trimBatch>['add']

// 一般の書体で組んだ文字を、背板から手前へ立ち上げる。
function letters(
  f: Face,
  label: string,
  u: number,
  h: number,
  v: number,
  w: number,
  color: string,
  light = 1,
) {
  f.picture(
    u,
    h,
    v,
    w,
    0.392,
    (c) => {
      c.font = '600 .301px Georgia,serif'
      c.fillStyle = color
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(label, w / 2, 0.204, w - 0.036)
    },
    light,
    410,
    0.036,
  )
}

function column(box: Box, trim: Trim, z: number) {
  const stone = surface(0xa8a49e, 'granite')
  box(6.37, 8.14, z, 0.329, 4.28, 0.263, stone)
  trim(6.36, 6.123, z, 0.403, 0.246, 0.322)
  box(6.159, 9.87, z, 0.037, 0.55, 0.283, 0x77716b)
  for (let i = 0; i < 4; i++)
    for (let j = -1; j <= 1; j++)
      box(6.13, 9.717 + i * 0.091, z + j * 0.077, 0.019, 0.036, 0.036, 0x403a3a)
}

export function basePillars(box: Box, trim: Trim) {
  for (const { z } of plazaPosts) column(box, trim, z)
}

export function upperSign(face: Faces) {
  const upper = face(6.93, -3.93, west)
  letters(upper, 'atré vie', 0, 3.82, 0.056, 2.28, '#a11e3a', 1.45)
}

export function deliFront(face: Faces, trim: Trim) {
  const shop = face(7.15, deli.z, west)
  letters(shop, 'Green', -3.386, 2.791, 0.058, 1.07, '#326337', 1.47)
  letters(shop, 'gourmet', -2.114, 2.791, 0.058, 1.42, '#85a831', 1.39)
  // 冷蔵ケースの上に隠れないよう、開口の端に縦のガラス戸を並べる。
  for (const z of [10.52, 16.07]) {
    const f = face(7.21, z, west)
    f.add(0, 0.973, -0.449, 1.06, 1.89, 0.105, steel)
    for (let i = 0; i < 5; i++) {
      const y = 0.44 + i * 0.261
      f.add(0, y, -0.266, 1.03, 0.025, 0.345, 0xf1e9da)
      f.add(0, y + 0.016, -0.124, 0.98, 0.019, 0.032, 0xf1feff, 'light')
      for (let j = -2; j <= 2; j++)
        f.add(
          j * 0.194,
          y + 0.106,
          -0.261,
          0.177,
          0.146,
          0.119,
          0xf4ebc8,
          'wrap',
        )
    }
    f.glass(0, 1.012, -0.093, 1.025, 1.505)
    for (const i of [-1, 0, 1])
      trim(7.285, 7.012, z + i * 0.506, 0.037, 1.53, 0.022)
    trim(7.285, 7.786, z, 0.054, 0.052, 1.073)
  }
}

export function stairTrim(box: Box, trim: Trim, center: number) {
  if (!center)
    box(6.79, 10.276, center, 0.355, 0.296, 4.41, surface(0xe7e4db, 'truss'))
  for (const offset of [-1.19, 1.19])
    trim(6.84, 9.55, center + offset, 0.031, 1.29, 0.029)
  for (const s of [-1, 1]) {
    trim(7.09, 7.34, center + 1.952 * s, 0.157, 2.68, 0.088)
    trim(7.9, 7.026, center + 1.913 * s, 1.58, 0.06, 0.058)
    for (let j = 0; j < 5; j++)
      trim(7.137 + 0.331 * j, 6.503, center + 1.914 * s, 0.033, 0.981, 0.037)
    if (center)
      box(6.68, 6.028, center + s * 0.902, 0.329, 0.024, 1.22, 0xf7bb42)
  }
}

// 柱の内側だけに押さえ縁を出し、ホームへの階段の幅は残す。
export function plazaFronts(face: Faces, box: Box, trim: Trim) {
  // 階段上部まで隣の売場と同じ横桟が続く。
  const stairs = face(7.15, 19, west)
  stairs.add(0, 3.844, -0.159, 4.39, 1.208, 0.32, 0xecd8b2)
  stairs.add(0, 3.027, -0.14, 4.39, 0.485, 0.31, 0xfff6ea)
  for (let i = 0; i < 5; i++) {
    stairs.add(0, 3.421 + i * 0.19, 0.048, 4.39, 0.069, 0.15, 0x6e452d, 'wood')
    stairs.add(
      0,
      3.381 + i * 0.19,
      0.004,
      4.39,
      0.022,
      0.058,
      0xffe8c7,
      'light',
    )
  }
  for (const y of [0, 0.78, 1.56])
    stairs.add(y - 1, 3.845, 0.007, 0.029, 1.08, 0.121, steel)
  const wall = stairWall.z - stairWall.d / 2
  box(
    12.95,
    8.022,
    wall + 0.053,
    11.87,
    4.85,
    0.09,
    surface(0xf0eae8, 'cladding'),
  )
  box(12.97, 6.045, wall - 0.002, 11.94, 0.203, 0.085, 0x544339)
  for (const x of [7.32, 8.7, 10.1])
    trim(x, 7.75, wall - 0.007, 0.043, 3.17, 0.026)
  for (const x of stairFrames) {
    trim(x, 7.534, wall - 0.046, 0.859, 1.33, 0.057)
  }
  {
    const center = 19
    // ステンレスの縁と誘導ブロックの終端。上部の幕板は案内板の取り付け下地。
    box(6.79, 10.276, center, 0.355, 0.296, 4.41, surface(0xe7e4db, 'truss'))
    for (const s of [-1, 1])
      box(6.68, 6.028, s * 0.902, 0.329, 0.024, 1.22, 0xf7bb42)
  }
  // 惣菜店の上だけは従来の窓が広場を向く。
  {
    const f = face(7.18, 8.58, west)
    f.glass(0, 6.391, 0, 4.72, 2.47)
    f.add(0, 6.192, -0.19, 4.72, 2.14, 0.111, 0x493b3c)
    for (const u of [-1.92, -0.69, 0.61, 1.94]) {
      f.add(u, 6.37, 0.035, 0.056, 2.54, 0.073, 0x241f24)
      f.add(u + 0.31, 6.076, -0.014, 0.41, 1.42, 0.057, 0x656164, 'metal')
    }
    f.add(0, 5.18, 0.018, 4.71, 0.079, 0.13, 0x271e21)
  }
  // 4階の窓は床端から奥へ引っ込み、エスカレーターを挟んで向かい合う。
  for (const side of [-1, 1]) {
    const f = face(10.31, side < 0 ? -6.75 : 4.6, side < 0 ? south : north)
    f.glass(0, 6.45, 0, 6.49, 2.12)
    f.add(0, 6.45, -0.64, 6.55, 2.42, 0.084, 0x8d8883)
    for (let j = -2; j <= 2; j++) {
      const u = 1.31 * j
      f.add(u, 6.863, -0.339, 0.57, 0.051, 0.337, 0xfff8ee, 'light')
      f.add(u, 5.642, -0.326, 1.217, 0.47, 0.21, 0xd6ccc0)
    }
    for (let j = -2; j <= 3; j++)
      f.add(1.288 * (j - 0.5), 6.462, 0.034, 0.059, 2.21, 0.094, 0x241f24)
    for (const h of [5.38, 6.58, 7.53])
      f.add(0, h, 0.037, 6.51, 0.061, 0.094, 0x251f24)
    f.add(0, 7.986, 0.03, 6.62, 0.837, 0.158, 0xf7d498)
    f.add(0, 8.384, 0.12, 6.62, 0.041, 0.088, 0xffdda2, 'light')
  }
}
