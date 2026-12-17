import { assortment, stock, ticket } from './merchandise'
import { type Face, gold, steel } from './store-materials'

const baseColors = {
  pastry: 0xf3e7d6,
  potato: 0x272224,
  donut: 0x915026,
  sweets: 0xe2e4dc,
  tart: 0x4d9f91,
  roll: 0xf5f2e6,
  rice: 0xccac78,
  sushi: 0x201b1b,
}
type Food = keyof typeof baseColors

function tray(
  face: Face,
  kind: Food,
  x: number,
  y: number,
  z: number,
  w: number,
  index: number,
) {
  const { add } = face
  const rand = stock(
    baseColors[kind] + index * 257 + Math.floor(197 * x + 59 * y),
  )
  const sweet = ['donut', 'tart', 'sweets', 'potato', 'pastry'].includes(kind)
  const trayColor = sweet ? 0xf3e6cc : 0x302627
  add(x, y, z, w, 0.021, 0.257, trayColor)
  for (const s of [-1, 1])
    add(x + s * (w / 2 - 0.005), y + 0.018, z, 0.01, 0.037, 0.25, trayColor)
  // 前列から何個か売れ、奥から補充した分は手前と並びが少しずれる。
  const count = Math.max(2, Math.floor(w / 0.103))
  const left = rand() * 0.87
  const remaining = rand() > 0.81 ? 0.33 : rand() > 0.48 ? 0.76 : 0.97
  // 料理を移す前と同じ順で残りの棚の乱数を使う。
  rand()
  const menu = Math.floor(rand() * 5)
  for (let k = 0; k < count * 2; k++) {
    if (
      k > 0 &&
      (rand() > remaining ||
        (k >= count && Math.abs((k % count) / count - left) < 0.12))
    )
      continue
    const seed = index * 3 + k + menu
    const u =
        x + w * (((k % count) + 0.5) / count - 0.5) + 0.015 * (rand() - 0.5),
      v = z + (k < count ? -0.057 : 0.057) + 0.021 * (rand() - 0.5)
    const tint = [0xed9e3d, 0x823829, 0xffe3a2, 0xde8091, 0x986538][index % 5]
    switch (kind) {
      case 'donut':
        add(u, y + 0.04, v, 0.1, 0.105, 0.1, 0xbf6529, 'food', 'ring')
        add(u, y + 0.052, v, 0.102, 0.092, 0.102, tint, 'food', 'ring')
        break
      case 'tart':
      case 'sweets':
        add(u, y + 0.036, v, 0.098, 0.043, 0.098, 0xc5772b, 'food', 'drum')
        add(
          u,
          y + 0.059,
          v,
          0.09,
          0.061,
          0.09,
          kind === 'tart' ? 0xffe3ac : tint,
          'food',
          'globe',
        )
        add(
          u - 0.012,
          y + 0.095,
          v,
          0.034,
          0.044,
          0.034,
          [0xbe1f25, 0xe68e1a, 0x7e8628, 0x604375][index % 4],
          'food',
          'globe',
        )
        break
      case 'roll':
        add(u, y + 0.044, v, 0.086, 0.065, 0.086, 0x161e18, 'food', 'drum')
        add(u, y + 0.079, v, 0.076, 0.006, 0.076, 0xf6e8cb, 'food', 'drum')
        add(
          u,
          y + 0.084,
          v,
          0.043,
          0.005,
          0.044,
          seed % 2 ? 0xea7926 : 0x798236,
          'food',
          'drum',
        )
        break
      case 'rice':
        add(u, y + 0.077, v, 0.106, 0.133, 0.084, 0xfff2d8, 'food', 'globe')
        add(u, y + 0.052, v, 0.084, 0.082, 0.085, 0x20251b)
        break
      case 'sushi':
        add(u, y + 0.039, v, 0.095, 0.052, 0.062, 0xf4eacc, 'food', 'globe')
        add(
          u,
          y + 0.056,
          v,
          0.108,
          0.025,
          0.058,
          [0xc84430, 0xf18b52, 0xffcd54, 0xf7dabc][seed % 4],
          'food',
          'globe',
          0,
          0.12,
        )
        break
      case 'pastry':
        for (let j = -2; j <= 2; j++)
          add(
            u + 0.021 * j,
            y + 0.046 - 0.004 * Math.abs(j),
            v + 0.007 * j * j,
            0.034,
            0.061 - 0.012 * Math.abs(j),
            0.09 - 0.018 * Math.abs(j),
            j % 2 ? 0xbd5919 : 0xe38b26,
            'food',
            'globe',
            0,
            -0.28 * j,
          )
        break
      case 'potato':
        add(u, y + 0.057, v, 0.11, 0.093, 0.099, 0xe9aa43, 'food', 'globe')
        add(u, y + 0.092, v, 0.076, 0.023, 0.064, 0xb85819, 'food', 'globe')
        break
    }
  }
  if (rand() > 0.15) ticket(face, x, y, z + 0.132, 0x9a5028, rand)
}

export function counter(face: Face, kind: Food, x: number, w: number) {
  const { add, glass } = face
  const base = baseColors[kind]
  const round = kind === 'sushi'
  const frame = kind === 'roll' ? gold : kind === 'sushi' ? 0x332c29 : steel
  const trim = kind === 'rice' ? 0xffc469 : 0xfff4d9
  const bottom = 0.44
  const top = round ? 1.29 : 1.19
  add(x, 0.083, -0.47, w - 0.04, 0.158, 0.72, 0x282526)
  add(x, 0.122, -0.08, w - 0.05, 0.031, 0.05, trim, 'light')
  add(x, (bottom + 0.15) / 2, -0.45, w, bottom - 0.15, 0.798, base, 'wood')
  if (kind === 'pastry') add(x, 0.324, -0.045, w, 0.127, 0.016, 0x991934)
  if (kind === 'potato')
    for (let i = 0; i < 7; i++)
      add(x, 0.18 + 0.036 * i, -0.04, w, 0.014, 0.021, 0x211d1c)
  add(x, bottom, -0.441, w, 0.054, 0.83, frame)
  const levels = round || kind === 'sweets' || kind === 'tart' ? 3 : 2
  const rand = stock(base * 109 + Math.floor(x * 127 + w * 73))
  for (let j = 0; j < levels; j++) {
    const y = bottom + 0.036 + j * (levels === 2 ? 0.327 : 0.248)
    const v = -0.194 - j * 0.079
    add(x, y, -0.416 - j * 0.04, w - 0.016, 0.023, 0.719 - j * 0.08, steel)
    if (j > 0)
      add(x, y - 0.019, v + 0.1, w - 0.016, 0.023, 0.039, trim, 'light')
    // 同じ段のトレーも料理によって幅が違う。最後に半端な隙間が残らないように割り振る。
    const n = Math.max(2, Math.round(w / (0.39 + 0.094 * (rand() - 0.5))))
    const widths = Array.from({ length: n }, () => 0.72 + 0.58 * rand())
    const total = widths.reduce((sum, value) => sum + value, 0)
    let left = x - w / 2
    for (let i = 0; i < n; i++) {
      const span = (widths[i] * w) / total
      tray(
        face,
        kind,
        left + span / 2,
        y + 0.019,
        v - 0.026 * rand(),
        span - 0.025,
        i + j * 31,
      )
      left += span
    }
  }
  // 分割した円弧の一片ずつにガラスと縦枠を載せる。
  const sections = Math.ceil(w / (round ? 0.84 : 1.43))
  function segment(y: number, z: number, h: number, angle: number) {
    for (let i = 0; i <= sections; i++)
      add(
        x + w * (i / sections - 0.5),
        y,
        z,
        0.024,
        h + 0.004,
        0.024,
        frame,
        'paint',
        'slab',
        angle,
      )
    glass(x, y, z, w, h, angle)
  }
  add(
    x,
    (bottom + top) / 2,
    -0.82,
    w,
    0.94 * (top - bottom),
    0.026,
    kind === 'sushi' ? 0x3a3737 : 0xaba7a1,
  )
  const bend = round ? 0.353 : 0
  const slope = kind === 'roll' ? 0.25 : round ? 0 : 0.082
  const rise = top - bottom - bend
  segment(
    bottom + rise / 2,
    -0.037 - slope / 2,
    Math.hypot(rise, slope),
    -Math.atan2(slope, rise),
  )
  if (round) {
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) * Math.PI) / 16
      segment(
        top - bend + bend * Math.sin(a),
        -0.037 - bend + bend * Math.cos(a),
        (bend * Math.PI) / 16,
        -a,
      )
    }
  }
  const end = -0.037 - slope - bend
  add(x, top, end, w + 0.023, 0.033, 0.044, frame)
  add(x, top - 0.028, end - 0.018, w, 0.016, 0.034, trim, 'light')
  glass(x, top, (-0.84 + end) / 2, w, 0.84 + end, -Math.PI / 2)
  for (const side of [-1, 1])
    add(
      x + side * (w / 2 - 0.013),
      top,
      (-0.84 + end) / 2,
      0.028,
      0.031,
      0.84 + end,
      frame,
    )
}

export function shelves(
  face: Face,
  w: number,
  depth: number,
  cold = false,
  variant = 0,
) {
  const { add } = face
  const color = cold ? 0x433b33 : 0xc18a54
  const rows = cold ? 5 : 2 + (variant % 3)
  add(
    0,
    cold ? 1.12 : 0.15 + rows * 0.168,
    depth - 0.25,
    w,
    cold ? 2.24 : 0.3 + rows * 0.336,
    0.093,
    color,
    'wood',
  )
  for (let j = 0; j < rows; j++) {
    const y = 0.219 + j * (cold ? 0.381 : 0.338)
    add(0, y, depth, w, 0.045, 0.512, cold ? steel : 0xd29f65)
    add(0, y + 0.034, depth + 0.243, w, 0.033, 0.042, 0xefcc95)
    if (cold)
      add(0, y + 0.317, depth + 0.17, w, 0.015, 0.029, 0xfffbe5, 'light')
    assortment(face, w, y + 0.025, depth, variant, cold)
  }
}
