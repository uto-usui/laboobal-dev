import type * as T from 'three'
import type { Box } from './boxes'
import { surface } from './finishes'
import type { trimBatch } from './atrium'
import { type Face, steel } from './store-materials'
import { seating } from './cafe-furniture'
import { cafePrints, coffeeMenu } from './cafe-print'
import { windowGlass } from './cafe-glass'

const stain = 0x33231e
// 通路の奥行きや改札の位置は保ち、左右の袖壁の間だけを開口とする。
const jambs = [-1.17, 1.48] as const

function entrance({ add }: Face) {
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

function passage(f: Face) {
  const { add } = f
  add(0, -0.012, -4.85, 3.66, 0.042, 10.1, 0xead9bf)
  add(0, 3.453, -4.89, 3.64, 0.135, 10.19, 0xead2a9)
  add(0, 1.69, -9.9, 3.83, 3.38, 0.12, 0xab8a65)
  for (const s of [-1, 1]) {
    add(s * 1.84, 1.695, -4.99, 0.113, 3.39, 9.96, 0xd9be96)
    for (let i = 0; i < 9; i++) {
      add(s * 1.775, 1.724, -0.65 - i * 1.1, 0.02, 3.449, 0.04, stain)
      add(
        s * 0.75,
        3.367,
        -0.75 - i * 1.04,
        0.621,
        0.026,
        0.234,
        0xfffceb,
        'light',
      )
    }
    for (let i = 0; i <= 4; i++) {
      const x = s * (0.988 + 0.172 * i)
      add(x, 0.488, -2.12, 0.028, 0.976, 0.028, steel, 'metal', 'drum')
    }
    for (const h of [0.139, 0.96])
      add(s * 1.332, h, -2.12, 0.716, 0.032, 0.034, steel)
    add(s * 1.45, 1.22, -2.31, 0.39, 0.51, 0.04, 0x462f29)
    f.picture(s * 1.45, 1.22, -2.285, 0.361, 0.482, (c) => {
      c.scale(0.001, 0.001)
      c.fillStyle = '#f7e6cd'
      c.fillRect(0, 0, 361, 482)
      c.fillStyle = '#a12621'
      c.fillRect(17, 25, 327, 72)
      c.font = 'bold 31px sans-serif'
      c.fillStyle = '#fff'
      c.fillText('お出かけの前に', 59, 74)
      c.fillStyle = '#42332b'
      c.font = 'bold 42px sans-serif'
      c.fillText('IC カード専用', 36, 189, 297)
      for (let i = 0; i < 6; i++) c.fillRect(44, 244 + i * 29, 272 - i * 12, 7)
    })
  }
  // 通路の奥では柱の陰から窓と店舗の入口がのぞく。
  for (let i = 0; i < 5; i++) {
    const x = 0.69 * i - 1.38
    add(x, 1.85, -9.788, 0.642, 2.944, 0.071, i % 2 ? 0xa48075 : 0xf2e5cb)
    add(x, 2.963, -9.746, 0.614, 0.057, 0.044, 0xfff7e5, 'light')
    add(x, 2.13, -9.74, 0.625, 0.076, 0.033, stain)
    add(x + 0.339, 1.68, -9.71, 0.06, 3.36, 0.111, stain)
  }
  for (const s of [-1, 1]) {
    add(s * 1.421, 1.698, -6.542, 0.626, 3.403, 0.57, 0xffe0b4)
    add(s * 1.421, 2.202, -6.24, 0.503, 0.837, 0.036, stain)
    add(s * 1.421, 2.18, -6.211, 0.44, 0.725, 0.03, 0xffdd92, 'light')
    for (let k = 0; k < 6; k++)
      add(
        s * 1.421,
        2.35 - 0.069 * k,
        -6.191,
        0.318 - 0.06 * (k % 3),
        0.014,
        0.012,
        stain,
      )
  }
  // 赤い案内の奥に見える通路の明かりと細い袖看板。
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.64
    add(x, 2.32, -7.74, 0.452, 0.46, 0.083, 0x322321)
    add(
      x,
      2.31,
      -7.688,
      0.382,
      0.38,
      0.018,
      i === 1 ? 0xe18b76 : 0xd9e1ef,
      'light',
    )
    for (let j = 0; j < 4; j++)
      add(x, 2.41 - j * 0.058, -7.668, 0.26 - j * 0.017, 0.017, 0.014, stain)
  }
  for (let i = 0; i < 3; i++) {
    add(-1.752, 1.57, -1.05 - i * 0.82, 0.038, 2.904, 0.744, 0xd9c6a7)
    add(-1.722, 1.63, -1.05 - i * 0.82, 0.022, 0.205, 0.022, steel)
  }
  for (let i = 0; i < 18; i++)
    add(0, 0.01, -0.55 * i, 3.64, 0.004, 0.009, 0x988070)
  for (let i = 0; i < 3; i++)
    add(0, 0.022, -0.041 * i, 3.52, 0.019, 0.018, steel)
  for (const edge of jambs) {
    const end = Math.sign(edge) * 1.826
    const width = Math.abs(end - edge)
    const center = (end + edge) / 2
    add(center, 1.505, -0.242, width, 3.01, 0.654, 0xc4ac8c, 'wood')
    const count = Math.round(width / 0.12)
    for (let j = 0; j <= count; j++)
      add(
        edge + ((end - edge) * j) / count,
        1.505,
        0.096,
        0.022,
        3.01,
        0.032,
        stain,
        'wood',
      )
    for (const y of [0.104, 1.122, 2.086, 2.996])
      add(center, y, 0.096, width, 0.021, 0.032, stain, 'wood')
    for (let j = 1; j < 5; j++)
      add(edge, 1.505, 0.08 - j * 0.137, 0.021, 3.01, 0.022, stain, 'wood')
  }
  add(0, 3.232, 0.174, 3.51, 0.414, 0.184, 0x1d391c)
  add(0, 3.211, 0.272, 3.407, 0.365, 0.018, 0x0d4620, 'wood')
  f.picture(
    0.224,
    3.253,
    0.511,
    1.472,
    0.39,
    (c) => {
      c.scale(0.001, 0.001)
      c.fillStyle = '#f5fffd'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = '500 320px Georgia,serif'
      c.fillText('atré', 497, 163, 587)
      c.font = 'italic 500 261px Georgia,serif'
      c.fillText('vie', 1014, 185, 418)
      c.fillRect(192, 306, 1062, 20)
    },
    4.04,
    930,
    0.016,
  )
}

function counter(f: Face) {
  const { add } = f
  add(6.34, -0.009, -3.22, 9.14, 0.027, 6.49, 0x9b7959, 'wood')
  add(6.34, 3.487, -3.238, 9.14, 0.18, 6.63, 0xd8ad75, 'wood')
  add(6.34, 1.698, -6.45, 9.14, 3.399, 0.11, 0x7c5437, 'wood')
  add(10.77, 1.695, -3.18, 0.126, 3.39, 6.42, 0x97613b, 'wood')
  for (const x of [3.55, 5.4, 7.25, 9.1]) {
    for (const v of [-0.73, -2.55, -4.37, -6.19]) {
      add(x, 3.388, v, 0.169, 0.028, 0.169, stain, 'metal', 'drum')
      add(x, 3.368, v, 0.123, 0.022, 0.123, 0xffefd1, 'light', 'drum')
    }
    for (let i = 1; i < 5; i++)
      add(x, 3.364, -1.73 * i, 0.038, 0.062, 1.742, 0x765134, 'wood')
  }
  for (const x of [4.51, 6.36, 8.21]) {
    add(x, 2.929, -2.149, 0.017, 0.927, 0.017, stain, 'metal', 'drum')
    add(x, 2.475, -2.149, 0.351, 0.207, 0.351, 0x56311e, 'metal', 'shade')
    add(x, 2.371, -2.149, 0.333, 0.016, 0.333, 0xffd689, 'light', 'drum')
  }
  // 出入口から見える奥の受け渡し台。カップと機器の間から木壁がのぞく。
  add(6.32, 0.492, -4.74, 4.95, 0.984, 0.725, 0x452a22, 'wood')
  for (let i = 0; i < 55; i++)
    add(3.88 + 0.09 * i, 0.496, -4.367, 0.055, 0.937, 0.034, 0xa36436, 'wood')
  add(6.32, 1.009, -4.724, 5.07, 0.079, 0.881, 0xe1c59d)
  add(6.32, 0.945, -4.333, 4.93, 0.018, 0.028, 0xffbf75, 'light')
  add(6.36, 2.73, -6.32, 8.85, 0.039, 0.042, 0xffc77f, 'light')
  for (const x of [4.33, 7.06]) {
    add(x, 1.274, -4.7, 0.605, 0.43, 0.453, 0x432e2b, 'metal')
    add(x, 1.314, -4.455, 0.52, 0.137, 0.044, steel)
    for (const s of [-1, 1]) {
      add(
        x + s * 0.164,
        1.428,
        -4.451,
        0.068,
        0.037,
        0.068,
        0x2c2927,
        'metal',
        'drum',
        Math.PI / 2,
      )
      add(
        x + s * 0.164,
        1.169,
        -4.448,
        0.046,
        0.14,
        0.047,
        steel,
        'metal',
        'drum',
      )
    }
  }
  for (const x of [5.27, 5.39, 5.51, 7.82, 7.94, 8.06]) {
    for (let j = 0; j < 6; j++)
      add(
        x,
        1.125 + 0.031 * j,
        -4.528,
        0.105,
        0.143,
        0.105,
        0xe9d8b9,
        'paint',
        'shade',
        Math.PI,
      )
  }
  // 窓の斜め前から見える仕切りと長椅子。
  for (const x of [2.13, 10.42]) {
    add(x, 0.218, -2.422, 0.433, 0.417, 4.511, stain, 'wood')
    add(x, 0.449, -2.422, 0.47, 0.089, 4.486, 0x86623e)
    add(
      x + (x > 6 ? 0.191 : -0.191),
      0.727,
      -2.422,
      0.108,
      0.536,
      4.493,
      0x825337,
    )
  }
  for (let j = 0; j < 8; j++) {
    add(1.933, 2.135, -0.8 - j * 0.669, 0.065, 2.026, 0.038, stain, 'wood')
  }
  add(1.935, 2.186, -3.06, 0.036, 0.041, 5.935, 0xffca82, 'light')
  add(1.943, 1.097, -3.06, 0.031, 0.074, 5.86, stain)
  coffeeMenu(f)
}

function windows(f: Face) {
  const { add } = f
  for (let i = 0; i <= 3; i++) {
    const x = 2.09 + i * 2.85
    add(x, 1.711, -0.084, 0.529, 3.422, 0.223, 0xc7b291, 'wood')
    for (let j = -2; j <= 2; j++) {
      add(x + 0.121 * j, 1.71, 0.055, 0.021, 3.42, 0.051, 0x251d1c, 'wood')
    }
    for (const y of [0.849, 1.266, 2.153, 3.034])
      add(x, y, 0.056, 0.516, 0.022, 0.062, stain)
    if (i === 3) continue
    const mid = x + 1.425
    for (const h of [0.137, 1.117, 2.087, 3.223]) {
      add(mid, h, -0.016, 2.341, 0.057, 0.112, 0xe7dfce)
      add(mid, h - 0.029, 0.042, 2.339, 0.008, 0.014, steel)
    }
    add(mid, 0.069, -0.009, 2.364, 0.132, 0.174, steel)
    add(mid, 3.317, -0.031, 2.339, 0.136, 0.113, 0xc1a582, 'wood')
    for (const s of [-1, 1]) {
      add(mid + s * 1.154, 1.728, 0.019, 0.038, 3.214, 0.103, stain)
      add(mid + s * 1.124, 1.667, 0.044, 0.021, 3.093, 0.045, 0xddd4c2)
    }
  }
}

export function cafe(
  scene: T.Object3D,
  f: Face,
  box: Box,
  cube: T.IUniform,
  trim: ReturnType<typeof trimBatch>['add'],
) {
  entrance(f)
  passage(f)
  counter(f)
  seating(f)
  windows(f)
  cafePrints(f)
  windowGlass(scene, cube)
  for (const edge of jambs) trim(-edge, 7.49, 24.701, 0.077, 2.98, 0.231)
  trim(
    -(jambs[0] + jambs[1]) / 2,
    8.98,
    24.72,
    jambs[1] - jambs[0] + 0.077,
    0.07,
    0.25,
  )
  trim(-6.32, 6.084, 24.756, 8.65, 0.115, 0.226)
  const canopy = surface(0xd2a972, 'soffit')
  box(-4.08, 9.561, 24.357, 13.62, 0.143, 1.209, canopy)
  box(-4.08, 9.492, 23.76, 13.62, 0.027, 0.049, 0xaf855e)
  for (const s of [-1, 1]) {
    box(-0.121 + 0.239 * s, 9.49, 24.162, 0.011, 0.008, 0.49, 0x85684b)
    box(-0.121, 9.49, 24.162 + 0.24 * s, 0.49, 0.008, 0.011, 0x85684b)
  }
  box(-4.08, 9.935, 23.817, 13.62, 0.64, 0.12, canopy)
  box(-4.08, 10.248, 23.769, 13.62, 0.028, 0.079, surface(0xffda84, 'opal'))
  box(-4.08, 10.387, 23.881, 13.62, 0.201, 0.19, 0xbda980)
  for (let i = 0; i < 9; i++) {
    const x = 1.89 - i * 1.53
    box(x, 9.49, 24.242, 0.157, 0.017, 0.157, 0x635241, 0, 0, 'post')
    box(
      x,
      9.478,
      24.242,
      0.13,
      0.016,
      0.13,
      surface(0xfff6ed, 'opal'),
      0,
      0,
      'post',
    )
    box(x - 0.712, 9.932, 23.751, 0.009, 0.613, 0.014, 0x866b49)
  }
  for (const x of [-8.9, -1.45, 1.14]) {
    box(x, 10.452, 21.87, 0.067, 0.094, 3.876, 0xa49e8e)
    box(x, 10.403, 21.87, 0.024, 0.007, 3.85, 0x5a4940)
  }
}
