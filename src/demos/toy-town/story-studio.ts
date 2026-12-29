import type { Models } from './models'

const frame = 0x442f3b,
  trim = 0x355862,
  paper = 0xffebc4,
  gold = 0xe7b863

function camera({ place }: Models, x: number, y: number, z: number) {
  place('bevel', frame, x, y, z, 1.98, 1.16, 0.51)
  place('bevel', paper, x, y + 0.39, z, 1.99, 0.33, 0.52)
  place('bevel', frame, x - 0.08, y + 0.65, z, 0.68, 0.27, 0.39)
  place('box', gold, x - 0.08, y + 0.65, z + 0.2, 0.34, 0.15, 0.05)
  place('tube', gold, x + 0.68, y + 0.62, z, 0.26, 0.14, 0.26)
  for (const [d, r, c] of [
    [0.24, 1.07, trim],
    [0.39, 0.98, gold],
    [0.51, 0.82, frame],
    [0.6, 0.57, 0x246485],
  ]) {
    place('tube', c, x - 0.08, y - 0.04, d + z, r, 0.17, r, Math.PI / 2)
  }
  place('egg', paper, x - 0.18, y + 0.06, z + 0.7, 0.14, 0.14, 0.032)
  place('box', 0xe94f32, x + 0.71, y + 0.38, z + 0.27, 0.15, 0.15, 0.04)
}

function festivalPhoto({ place }: Models) {
  place('box', gold, -0.32, 1.69, 0.51, 2.9, 1.99, 0.08)
  place('box', paper, -0.32, 1.69, 0.562, 2.8, 1.89, 0.038)
  place('box', 0x96c5c6, -0.32, 1.69, 0.59, 2.59, 1.68, 0.03)
  place('box', 0xbb8358, -0.32, 1.19, 0.61, 2.59, 0.66, 0.018)
  place('box', paper, -0.38, 1.88, 0.62, 1.79, 0.61, 0.022)
  place('gable', 0x477b73, -0.38, 2.31, 0.63, 2.09, 0.47, 0.033)
  place('tube', frame, -0.38, 2.27, 0.66, 0.31, 0.038, 0.31, Math.PI / 2)
  place('tube', paper, -0.38, 2.27, 0.69, 0.25, 0.025, 0.25, Math.PI / 2)
  place('box', frame, -0.37, 2.3, 0.716, 0.021, 0.13, 0.01, 0, 0, -0.5)
  for (const x of [-0.91, -0.39, 0.13])
    place('box', trim, x, 1.86, 0.643, 0.36, 0.47, 0.02)
  for (const [i, c] of [
    trim,
    0x87505d,
    0x799e79,
    0xdb7650,
    trim,
    0x985962,
  ].entries()) {
    const x = i * 0.433 - 1.41,
      y = 1.48 + (i % 2) * 0.1
    place('bevel', c, x, y, 0.68, 0.31, 0.55, 0.03)
    place('egg', frame, x, y + 0.31, 0.71, 0.33, 0.36, 0.036)
    place('egg', 0xffcc95, x, y + 0.27, 0.74, 0.26, 0.23, 0.033)
    place(
      'box',
      0x356345,
      x + 0.13,
      y + 0.23,
      0.76,
      0.034,
      0.51,
      0.022,
      0,
      0,
      -0.28,
    )
    for (const u of [-1, 1])
      place(
        'egg',
        u < 0 ? 0xffdc59 : 0xd9403c,
        x + 0.19 + u * 0.056,
        y + 0.44 + u * 0.04,
        0.79,
        0.15,
        0.15,
        0.034,
      )
  }
  // 手前のタムシンが腰に手をあてる。
  place('bevel', 0xf5aa35, -0.25, 1.16, 0.81, 0.46, 0.54, 0.039)
  place('box', 0x493c69, -0.25, 1.13, 0.84, 0.3, 0.46, 0.02)
  for (const s of [-1, 1]) {
    const x = -0.25 + s * 0.31
    place('box', 0xf5aa35, x, 1.26, 0.84, 0.11, 0.35, 0.034, 0, 0, s * 0.82)
    place('box', 0xffce99, x, 1.06, 0.85, 0.091, 0.32, 0.04, 0, 0, -s * 0.83)
  }
  place('egg', 0x873928, -0.25, 1.61, 0.85, 0.58, 0.56, 0.05)
  place('egg', 0xffc390, -0.25, 1.55, 0.88, 0.47, 0.4, 0.04)
  place('egg', 0x873928, -0.4, 1.76, 0.9, 0.32, 0.16, 0.032, 0, 0, 0.45)
  for (const x of [-0.34, -0.16])
    place('egg', frame, x, 1.55, 0.91, 0.046, 0.077, 0.02)
}

export function studio(m: Models) {
  const { place } = m
  place('wall', 0xb46852, 0.33, 1.6, 0.07, 4.13, 3.21, 0.8)
  place('box', trim, -0.32, 1.64, 0.46, 3.08, 2.93, 0.08)
  place('plank', frame, -0.32, 0.35, 0.55, 3.12, 0.58, 0.19)
  place('plank', gold, -0.32, 0.66, 0.7, 3.22, 0.1, 0.58)
  festivalPhoto(m)
  for (const x of [-1.88, 1.25, 2.45])
    place('plank', frame, x, 1.46, 0.51, 0.11, 2.92, 0.21)
  place('box', 0x283544, 1.84, 1.33, 0.48, 1.13, 2.66, 0.06)
  place('box', 0x714a3c, 1.84, 2.45, 0.52, 1.13, 0.39, 0.09)
  place('box', paper, 1.84, 2.45, 0.58, 0.74, 0.19, 0.04)
  place('slab', 0xc78659, 1.84, 0.074, 0.69, 1.22, 0.15, 0.42)
  place('box', trim, 0.28, 3, 0.54, 4.62, 0.28, 0.51)
  place('plank', gold, 0.28, 2.87, 0.81, 4.64, 0.057, 0.04)
  place('slab', frame, 0.27, 3.24, 0.13, 4.75, 0.17, 1.65)
  place('wall', 0xb46852, 2.16, 1.59, -0.73, 0.47, 3.18, 1.82)
  place('box', trim, 2.4, 1.68, -0.77, 0.05, 1.28, 1.18)
  place('pane', 0x347783, 2.44, 1.68, -0.77, 0.045, 1.12, 1)
  place('plank', gold, 2.48, 1.68, -0.77, 0.06, 1.19, 0.065)
  place('slab', frame, 2.14, 3.24, -0.97, 0.64, 0.17, 1.41)
  for (const x of [-1.56, 0.8])
    place('sheen', paper, x, 2.76, 0.7, 0.42, 0.051, 0.24)
  for (const x of [0.55, 1.79])
    place('plank', frame, x, 3.56, 0, 0.12, 0.71, 0.12)
  camera(m, 1.17, 4.12, 0.05)
}
