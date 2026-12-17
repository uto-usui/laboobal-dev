import type { Box } from './boxes'
import { surface } from './finishes'
import type { trimBatch } from './atrium'
import { type shopParts, west, south, north, steel } from './store-materials'
import { stairWall, stairFrames } from './store-layout'

type Faces = ReturnType<typeof shopParts>['face']
type Trim = ReturnType<typeof trimBatch>['add']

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
