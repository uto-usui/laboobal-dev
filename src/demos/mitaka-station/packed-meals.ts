import type { Face } from './store-materials'
import { stock } from './merchandise'
import type { Print } from './west-print'

const stickers = [
  'sticker0',
  'sticker1',
  'sticker2',
  'sticker3',
  'sticker4',
] as const

// 同じパックの台、惣菜、ふたとラベルを一緒に回す。高さは卓上から積んだ一段の底。
function pack(
  { add }: Face,
  put: Print,
  x: number,
  y: number,
  z: number,
  angle: number,
  dish: number,
  rand: () => number,
) {
  const bento = dish === 3
  const w = bento ? 0.255 : 0.23,
    d = 0.178
  const c = Math.cos(angle),
    s = Math.sin(angle)
  function place(u: number, v: number) {
    return { x: x + u * c + v * s, z: z + v * c - u * s }
  }
  const white = dish === 2
  add(
    x,
    y,
    z,
    w,
    0.018,
    d,
    white ? 0xf6f2e5 : 0x211916,
    'paint',
    'dish',
    0,
    0,
    angle,
  )
  add(
    x,
    y + 0.017,
    z,
    w + 0.002,
    0.041,
    d + 0.002,
    0xffffff,
    'paint',
    'lid',
    0,
    0,
    angle,
  )
  if (dish === 0) {
    for (let i = 0; i < 9; i++) {
      const q = place(
        ((i % 3) - 1) * 0.058 + (rand() - 0.5) * 0.013,
        (Math.floor(i / 3) - 1) * 0.043 + (rand() - 0.5) * 0.008,
      )
      add(
        q.x,
        y + 0.031,
        q.z,
        0.054 + 0.014 * rand(),
        0.035 + 0.006 * rand(),
        0.047,
        [0xb7732b, 0x98501b, 0xbb762c, 0x7b421d][i % 4],
        'crust',
        'crisp',
        rand() * 0.43,
        rand() * 0.4,
        rand() * 3,
      )
    }
  } else if (dish === 2) {
    for (let i = 0; i < 4; i++) {
      const q = place(0, (i - 1.5) * 0.035)
      add(
        q.x,
        y + 0.026,
        q.z,
        0.187,
        0.004,
        0.004,
        0xbc8749,
        'wood',
        'slab',
        0,
        0,
        angle,
      )
      for (let j = 0; j < 2; j++) {
        const a = place(j * 0.077 - 0.055, (i - 1.5) * 0.035)
        add(
          a.x,
          y + 0.028,
          a.z,
          0.078 + 0.008 * rand(),
          0.032 + 0.004 * rand(),
          0.034 + 0.003 * rand(),
          j ? 0x9c5326 : 0x743611,
          'glaze',
          'mince',
          0,
          0.13 * rand(),
          angle + 0.08 * rand(),
        )
      }
    }
  } else {
    if (bento) {
      const rice = place(0.055, 0)
      add(
        rice.x,
        y + 0.022,
        rice.z,
        0.092,
        0.023,
        0.126,
        0xffe9be,
        'crust',
        'slice',
        0,
        0,
        angle,
      )
      for (let j = 0; j < 18; j++) {
        const q = place(0.034 + 0.031 * rand(), (rand() - 0.5) * 0.094)
        add(
          q.x,
          y + 0.034,
          q.z,
          0.003,
          0.001,
          0.005,
          0x3f2e1f,
          'paint',
          'slab',
          0,
          0,
          rand() * 3,
        )
      }
    }
    const n = bento ? 4 : 7
    for (let i = 0; i < n; i++) {
      // 端の二切れは肉の丸みに沿って短くなり、皮は片側だけに残る。
      const run = Math.sin(((i + 0.35) * Math.PI) / n)
      const len = 0.078 + run * 0.046 + 0.008 * rand()
      const turn = angle + 0.114 + 0.16 * (rand() - 0.5)
      const q = place(-0.086 + 0.028 * i, (rand() - 0.5) * 0.016)
      const tip = place(-0.09 + 0.028 * i, (rand() - 0.5) * 0.009)
      add(
        q.x,
        y + 0.027,
        q.z,
        0.038,
        0.032,
        len,
        i % 3 ? 0x793110 : 0x532008,
        'glaze',
        'slice',
        0,
        -0.34,
        turn,
      )
      add(
        tip.x,
        y + 0.041,
        tip.z,
        0.026,
        0.012,
        len * 0.93,
        i % 2 ? 0x8d4015 : 0x9f511c,
        'glaze',
        'mince',
        0.019,
        -0.28,
        turn,
      )
    }
  }
  // シールの上半分はふたに、価格とバーコードは手前の傾斜した面に沿わせる。
  const u = 0.044 + 0.014 * (rand() - 0.5)
  const top = place(u, 0.053)
  put(
    stickers[dish],
    top.x,
    y + 0.059,
    top.z,
    0.073,
    0.047,
    1.3,
    0,
    -Math.PI / 2,
    angle,
    [0, 0.45],
  )
  const face = place(u, 0.084)
  put(
    stickers[dish],
    face.x,
    y + 0.034,
    face.z,
    0.073,
    0.052,
    1.21,
    0,
    -0.29,
    angle,
    [0.45, 1],
  )
  const seal = place(-0.061, -0.03)
  add(seal.x, y + 0.059, seal.z, 0.025, 0.001, 0.025, 0xd59b27, 'paint', 'drum')
}

export function packedMeals(f: Face, put: Print) {
  const rand = stock(3304)
  // 前列は奥の切り身や白いシールが見える高さに抑える。
  for (const [i, [kind, front, back]] of [
    [1, 2, 3],
    [0, 2, 2],
    [3, 2, 2],
    [2, 2, 3],
    [1, 2, 3],
  ].entries()) {
    const center = (i - 2) * 0.284
    for (const [row, n] of [front, back].entries()) {
      const bias = 0.083 * (rand() - 0.5)
      for (let j = 0; j < n; j++) {
        pack(
          f,
          put,
          center + 0.016 * (rand() - 0.5),
          0.805 + j * 0.0595,
          (row ? -0.099 : 0.095) + 0.008 * (rand() - 0.5),
          bias + 0.05 * (rand() - 0.5),
          kind,
          rand,
        )
      }
    }
    if (kind === 2 || kind === 3) {
      const x = center - 0.088
      f.add(x, 0.882, 0.204, 0.087, 0.155, 0.013, 0x241e1b)
      put(kind === 2 ? 'price3' : 'price4', x, 0.882, 0.213, 0.075, 0.144)
    }
  }
}
