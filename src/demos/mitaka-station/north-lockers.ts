import type { Box } from './boxes'
import { height, northBank } from './layout'
import { surface } from './finishes'
import type { Face } from './store-materials'
import type { Prints } from './west-print'

const trim = surface(0xbab4aa, 'metal')
const white = surface(0xe9e8df, 'stucco')
const ink = 0x1a2330

// 90度の曲がり角を赤の上に黒い縁と黄色の矢印で示す。
function marker({ add }: Face, x: number, z: number, turn: boolean) {
  add(x, 0.009, z, 0.696, 0.009, 0.684, 0xc7243f)
  for (const [y, width, color] of [
    [0.015, 0.141, 0x241c21],
    [0.019, 0.101, 0xffda2c],
  ]) {
    if (turn) {
      add(x + 0.132, y, z + 0.052, width, 0.003, 0.286, color)
      add(x, y, z - 0.058, 0.384, 0.003, width, color)
    } else add(x, y, z + 0.035, width, 0.003, 0.414, color)
    for (const s of [-1, 1])
      add(
        x + (turn ? -0.134 : s * 0.087),
        y + 0.0003,
        z + (turn ? -0.058 + s * 0.09 : -0.121),
        width,
        0.003,
        0.278,
        color,
        'paint',
        'slab',
        0,
        0,
        s * 0.785,
      )
  }
}

export function northLockers(box: Box, floor: Face, prints: Prints) {
  const { x, z, w, d } = northBank
  const front = z + d / 2
  const label = prints.face(x, front, 1)
  const unit = w / 9
  const porcelain = surface(0xe0e2e0, 'enamel')
  box(x, height + 1.006, z, w, 1.988, d - 0.042, 0x505053)
  box(x, height + 0.056, front - 0.016, w, 0.107, 0.072, 0x201f23)
  // 色の四角を扉の枠で切る。画面を付ける列だけ上下に大きい区画を残す。
  const squares = [
    [-0.254, 0.162, 0.83, 0xe6d932],
    [0.284, 0.37, 0.876, 0xf58d21],
    [0.573, 0.709, 0.741, 0xd02e34],
    [0.951, 1.078, 0.713, 0x874190],
    [1.36, 1.337, 0.603, 0x226da6],
  ]
  for (let i = 0; i < 9; i++) {
    const u = unit * (i - 4),
      left = u - unit / 2 + 0.004,
      right = u + unit / 2 - 0.004
    const seams =
      i === 3
        ? [0.106, 0.704, 1.764, 2.008]
        : i % 3 === 0
          ? [0.106, 0.79, 1.399, 1.722, 2.008]
          : [0.106, 0.704, 1.09, 1.392, 1.703, 2.008]
    for (let j = 1; j < seams.length; j++) {
      const bottom = seams[j - 1] + 0.004,
        top = seams[j] - 0.004
      box(
        x + u,
        height + (top + bottom) / 2,
        front,
        unit - 0.008,
        top - bottom,
        0.039,
        porcelain,
      )
      for (const [k, [a, b, size, color]] of squares.entries()) {
        const l = Math.max(left, a),
          r = Math.min(right, a + size)
        const hi = Math.min(top, b + size),
          lo = Math.max(bottom, b)
        if (l < r && lo < hi)
          box(
            x + (l + r) / 2,
            height + (lo + hi) / 2,
            front + 0.021 + k * 0.0016,
            r - l,
            hi - lo,
            0.0015,
            surface(color, 'safety'),
          )
      }
      if (i === 3 && j === 2) continue
      const latch = x + u + unit * 0.347
      box(latch, height + top - 0.113, front + 0.039, 0.047, 0.158, 0.018, ink)
      box(
        latch - 0.068,
        height + top - 0.054,
        front + 0.033,
        0.064,
        0.034,
        0.006,
        0xf5f3db,
      )
      box(
        latch - 0.068,
        height + top - 0.054,
        front + 0.037,
        0.043,
        0.01,
        0.003,
        0x524942,
      )
      box(
        latch,
        height + top - 0.064,
        front + 0.05,
        0.031,
        0.023,
        0.006,
        surface((i + j) % 4 ? 0x85e6bb : 0xe9a656, 'opal'),
      )
    }
  }
  const terminal = x - unit
  box(terminal, height + 1.428, front + 0.039, 0.281, 0.264, 0.036, trim)
  box(terminal, height + 1.436, front + 0.066, 0.233, 0.197, 0.021, ink)
  label('screen', -unit, 1.438, 0.079, 0.197, 0.15, 1.29)
  for (let j = 0; j < 3; j++)
    box(
      terminal,
      height + 1.197 - 0.119 * j,
      front + 0.047,
      0.177,
      0.044,
      0.03,
      ink,
    )
  for (const i of [0, 2, 3, 6, 8]) {
    for (let j = 0; j < (i === 8 ? 3 : 1); j++)
      label(
        'notice',
        (i - 4) * unit,
        1.881 - j * 0.303,
        0.036,
        0.323,
        0.186,
        0.93,
      )
  }
  // 北の外壁の窓は夜のように暗く写り、斜材の手前に継ぎ板とボルトが並ぶ。
  const pane = surface(0x162736, 'glass')
  const cx = x - 1.053
  box(cx, 8.04, -24.65, 6.51, 2.48, 0.057, pane)
  for (let i = -3; i <= 3; i++) {
    box(cx + i * 1.054, 8.04, -24.59, 0.051, 2.504, 0.066, trim)
    box(cx, 7.98 + i * 0.346, -24.615, 6.49, 0.023, 0.034, 0x334753)
  }
  for (const sign of [-1, 1]) {
    const a = 0.331 * sign
    box(cx, 8.039, -24.508, 6.78, 0.131, 0.081, white, a)
    for (const side of [-1, 1])
      for (let i = 1; i <= 7; i++) {
        const at = side * (0.269 + i * 0.051)
        box(
          cx + at,
          8.039 + at * Math.tan(a),
          -24.441,
          0.023,
          0.023,
          0.027,
          0x665e54,
          0,
          0,
          'pipe',
        )
      }
  }
  box(cx, 8.039, -24.461, 0.253, 0.511, 0.045, white)
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++)
      box(
        cx + s * 0.083,
        7.867 + i * 0.113,
        -24.423,
        0.031,
        0.031,
        0.027,
        trim,
        0,
        0,
        'pipe',
      )
  for (const i of [-1, 0, 1]) {
    const center = cx + i * 2.769
    box(center, 9.783, -24.345, 2.733, 0.952, 0.186, surface(0x845338, 'wood'))
    box(center, 10.365, -24.345, 0.059, 0.236, 0.057, trim)

    prints.face(center, -24.246, 1)(
      (['ad0', 'ad1', 'ad2'] as const)[i + 1],
      0,
      3.783,
      0,
      2.621,
      0.835,
      i === 1 ? 1.16 : 1.36,
    )
  }
  // 窓の端から直角に折れる広告。手前からは小口だけが見える。
  const end = -0.13
  for (const [i, center] of [-22.846, -20.19].entries()) {
    box(end, 9.783, center, 0.158, 0.951, 2.639, surface(0x784633, 'wood'))
    box(end, 10.365, center, 0.063, 0.236, 0.062, trim)
    prints.face(end - 0.081, center, 1)(
      i ? 'ad1' : 'ad2',
      0,
      3.783,
      0,
      2.547,
      0.835,
      1.41,
      0,
      0,
      -Math.PI / 2,
    )
  }
  const screen = x + w / 2 + 1.068
  box(screen, 7.037, -24.538, 1.804, 2.074, 0.277, 0x132038)
  box(screen, 6.053, -24.392, 1.766, 0.082, 0.019, 0x266848)
  const display = prints.face(screen, -24.387, 1)
  display('screen', 0, 1.505, 0, 1.578, 0.869, 1.16)
  floor.glass(screen, 1.505, -24.378, 1.58, 0.872)
  for (let j = 0; j < 3; j++)
    display(
      (['flyer1', 'flyer2', 'flyer3'] as const)[j],
      0.139 + 0.225 * j,
      0.843,
      0,
      0.192,
      0.258,
    )
  // 自立札とチラシの段。紙の内容も同じ架空の掲示から取る。
  const rack = x - w / 2 - 0.327
  // 窓の前は背板のない線材の棚。左右に細い紙を差し、下の脚の間から幅木が見える。
  const wire = surface(0xf5f1eb, 'metal')
  for (const side of [-1, 1]) {
    const u = rack + side * 0.126
    box(u, 6.74, -24.209, 0.011, 1.48, 0.012, wire)
    box(u, 6.74, -24.305, 0.012, 1.485, 0.012, wire, 0, 0.133)
    box(u, 6.015, -24.284, 0.013, 0.014, 0.272, wire)
  }
  for (const y of [0.023, 0.129, 0.318, 1.479])
    box(rack, height + y, -24.209, 0.262, 0.011, 0.011, wire)
  const pocket = prints.face(rack, -24.186, 1)
  const papers = [
    'flyer0',
    'flyer2',
    'flyer2',
    'flyer3',
    'flyer3',
    'flyer1',
    'flyer0',
  ] as const
  for (const [i, key] of papers.entries()) {
    const y = height + 0.342 + i * 0.158
    for (const side of [-1, 1]) {
      const u = side * 0.059
      const h = 0.148 + 0.005 * side * Math.sin(i * 5)
      box(rack + u, y + h / 2, -24.197, 0.11, h, 0.018, white)
      pocket(key, u, y - height + h / 2, 0, 0.11, h, 1.06, 0, 0, 0, [0, 0.805])
    }
    box(rack, y, -24.183, 0.254, 0.011, 0.058, ink)
    box(rack, y + 0.043, -24.153, 0.252, 0.008, 0.009, wire)
    for (const j of [-1, 0, 1])
      box(
        rack + 0.122 * j,
        y + 0.049,
        -24.155,
        0.009,
        0.122,
        0.009,
        j === 0 ? ink : wire,
      )
  }
  const way = rack - 1.184
  box(way, 6.61, -24.244, 0.852, 1.028, 0.083, 0xf5f2ec)
  for (const s of [-1, 1])
    box(way + 0.37 * s, 6.072, -24.24, 0.039, 0.115, 0.44, trim)
  prints.face(way, -24.188, 1)('path2', 0, 0.884, 0, 0.822, 0.366)
  for (let i = 0; i < 6; i++)
    box(
      way - 0.3 + i * 0.121,
      6.244 + 0.072 * i,
      -24.181,
      0.119,
      0.134,
      0.011,
      i % 2 ? ink : 0xe5792b,
      -0.49,
    )
  for (const j of [0, 1]) marker(floor, -7.596, -20.68 - j * 0.765, false)
  for (const j of [0, 1]) marker(floor, -7.596 - j * 0.945, -22.212, true)
  for (const j of [-1, 0, 1]) {
    const u = cx + j * 2.76
    box(u, 10.39, -21.97, 0.061, 0.118, 5.264, trim)
    for (const k of [0, 1])
      box(
        u + 0.24,
        10.408,
        -23.246 + k * 1.98,
        0.158,
        0.029,
        0.158,
        surface(0xffeee5, 'opal'),
        0,
        0,
        'post',
      )
  }
}
