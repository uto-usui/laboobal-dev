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

function cafe(face: Faces, trim: Trim, box: Box) {
  const f = face(0, 24.8, north)
  const { add } = f
  // 開口の左右を薄い金属で巻いて、木の庇の端から少し下げる。
  for (const side of [-1, 1]) {
    trim(1.724 * side, 7.49, 24.701, 0.077, 2.98, 0.231)
    for (let j = 0; j < 5; j++) {
      add(
        side * (1.835 + j * 0.085),
        1.51,
        0.081,
        0.069,
        3.02,
        0.088,
        0xa37e56,
        'wood',
      )
      add(side * (1.872 + j * 0.085), 1.51, 0.115, 0.018, 3.02, 0.061, 0x291d19)
    }
  }
  trim(0, 8.98, 24.72, 3.48, 0.07, 0.25)
  trim(-6.32, 6.084, 24.756, 8.65, 0.115, 0.226)
  for (const y of [1.01, 2.06, 3.3])
    add(6.28, y, 0.059, 8.23, 0.047, 0.07, 0xfff9ec)
  // 無地の円板をガラスの内側に吊るす。
  add(3.54, 2.89, -0.215, 0.023, 0.98, 0.029, 0x302522)
  add(
    3.54,
    2.41,
    -0.212,
    0.648,
    0.098,
    0.648,
    0x373c32,
    'metal',
    'drum',
    Math.PI / 2,
  )
  add(
    3.54,
    2.41,
    -0.149,
    0.598,
    0.041,
    0.598,
    0x198363,
    'paint',
    'drum',
    Math.PI / 2,
  )
  add(0, 3.232, 0.174, 3.51, 0.414, 0.184, 0x33482b)
  letters(f, 'atré vie', 0, 3.195, 0.332, 1.63, '#fffef4', 4.1)
  for (const x of [2.8, 3.31, 4.47, 5.84, 6.94, 7.86]) {
    // 窓際のカウンター席。足元は腰板越しにだけ見える。
    add(x, 0.73, -0.46, 0.57, 0.053, 0.66, 0xc09d69, 'wood')
    add(x, 0.363, -0.46, 0.053, 0.72, 0.053, steel)
    for (const s of [-1, 1])
      for (const t of [-1, 1])
        add(
          x + s * 0.157,
          0.197,
          -0.77 + t * 0.17,
          0.036,
          0.39,
          0.036,
          0x624535,
          'wood',
        )
    add(x, 0.42, -0.77, 0.43, 0.093, 0.446, 0xad7442, 'wood')
    add(x, 0.7, -1.02, 0.44, 0.51, 0.069, 0x7d5030, 'wood')
    add(x, 0.817, -0.41, 0.067, 0.122, 0.067, 0xf5eee7, 'paint', 'drum')
  }
  const canopy = surface(0xc98d54, 'soffit')
  box(-4.08, 9.57, 24.015, 13.62, 0.126, 1.83, canopy)
  box(-4.08, 9.908, 23.145, 13.62, 0.632, 0.12, canopy)
  box(-4.08, 10.241, 23.22, 13.62, 0.05, 0.078, 0xffe19e)
  for (let i = 0; i < 9; i++) {
    const x = 1.89 - i * 1.53
    box(x, 9.504, 23.88, 0.168, 0.023, 0.168, 0x6c5643, 0, 0, 'post')
    box(x, 9.49, 23.88, 0.143, 0.016, 0.143, 0xfffaef, 0, 0, 'post')
  }
  // 目線より少し下のチラシ入れ。架空の紙面を透明な前板で押さえる。
  for (let i = 0; i < 5; i++) {
    const u = 2.075 + (i - 2) * 0.119
    add(
      u,
      0.588,
      0.229,
      0.106,
      0.174,
      0.018,
      [0xf3dfa6, 0xf5cfc8, 0x96bdd1, 0xd1e3ae, 0xecbf80][i],
    )
    add(u, 0.617, 0.241, 0.079, 0.018, 0.002, 0x763946)
    add(u, 0.559, 0.241, 0.08, 0.009, 0.003, 0x544336)
  }
  f.glass(2.075, 0.541, 0.257, 0.628, 0.116)
  // 壁面の消火栓。呼び出し灯を箱から少し出す。
  add(-2.327, 1.77, 0.056, 1.02, 3.54, 0.18, 0xfff6eb)
  add(-2.327, 0.061, 0.144, 1.03, 0.122, 0.051, 0x453831)
  add(-2.323, 0.826, 0.161, 0.734, 1.421, 0.034, 0xada38d)
  add(-2.323, 0.826, 0.183, 0.702, 1.396, 0.022, 0xece4d7)
  for (const y of [1.29, 1.439])
    add(
      -2.32,
      y,
      0.21,
      0.099,
      0.051,
      0.099,
      0xb6101c,
      'paint',
      'drum',
      Math.PI / 2,
    )
  add(-2.593, 0.79, 0.208, 0.021, 0.146, 0.017, steel)
  add(-2.32, 0.997, 0.202, 0.207, 0.025, 0.011, 0xcd3a32)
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

// 柱の内側だけに押さえ縁を出し、ホームへの階段の幅は残す。
export function plazaFronts(face: Faces, box: Box, trim: Trim) {
  cafe(face, trim, box)
  const upper = face(6.93, -3.93, west)
  letters(upper, 'atré vie', 0, 3.82, 0.056, 2.28, '#a11e3a', 1.45)
  const shop = face(7.15, deli.z, west)
  letters(shop, 'Green', -3.386, 2.791, 0.058, 1.07, '#326337', 1.47)
  letters(shop, 'gourmet', -2.114, 2.791, 0.058, 1.42, '#85a831', 1.39)
  for (const { z } of plazaPosts) column(box, trim, z)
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
  for (const center of [0, 19]) {
    // ステンレスの縁と誘導ブロックの終端。上部の幕板は案内板の取り付け下地。
    box(6.79, 10.276, center, 0.355, 0.296, 4.41, surface(0xe7e4db, 'truss'))
    for (const offset of [-1.19, 1.19])
      trim(6.84, 9.55, center + offset, 0.031, 1.29, 0.029)
    for (const s of [-1, 1]) {
      trim(7.09, 7.34, center + 1.952 * s, 0.157, 2.68, 0.088)
      trim(7.9, 7.026, center + 1.913 * s, 1.58, 0.06, 0.058)
      for (let j = 0; j < 5; j++)
        trim(7.137 + 0.331 * j, 6.503, center + 1.914 * s, 0.033, 0.981, 0.037)
      box(6.68, 6.028, center + s * 0.902, 0.329, 0.024, 1.22, 0xf7bb42)
    }
  }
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
