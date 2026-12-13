import { type Face, gold, steel } from './store-materials'

const baseColors = {
  pastry: 0xf3e7d6,
  potato: 0x272224,
  donut: 0x915026,
  sweets: 0xe2e4dc,
  tart: 0x4d9f91,
  roll: 0xf5f2e6,
  puff: 0xe1bc82,
  rice: 0xccac78,
  sushi: 0x201b1b,
  chicken: 0x9f7248,
  bento: 0x693422,
  salad: 0x412923,
}
type Food = keyof typeof baseColors

function tray(
  { add }: Face,
  kind: Food,
  x: number,
  y: number,
  z: number,
  w: number,
  index: number,
) {
  const sweet = [
    'donut',
    'tart',
    'puff',
    'sweets',
    'potato',
    'pastry',
  ].includes(kind)
  const trayColor = sweet || kind === 'salad' ? 0xf3e6cc : 0x302627
  add(x, y, z, w, 0.021, 0.257, trayColor)
  for (const s of [-1, 1])
    add(x + s * (w / 2 - 0.005), y + 0.018, z, 0.01, 0.037, 0.25, trayColor)
  // 前列から何個か売れ、奥から補充した分は手前と並びが少しずれる。
  const count = Math.max(2, Math.floor(w / (kind === 'bento' ? 0.145 : 0.103)))
  const sell = (index * 17 + Math.floor((x + 12) * 13)) % 7
  for (let k = 0; k < count * 2; k++) {
    if (k >= count && (k + sell) % 9 < 2) continue
    const seed = index * 3 + k
    const u =
        x +
        w * (((k % count) + 0.5) / count - 0.5) +
        0.009 * Math.sin(seed * 7),
      v = z + (k < count ? -0.057 : 0.057) + 0.006 * Math.cos(seed * 41)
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
      case 'bento':
      case 'chicken':
      case 'salad': {
        const colors =
          kind === 'salad'
            ? [0x39722c, 0x85ac29, 0xb8321e, 0xe3b962, 0xffecbc]
            : [0xe7cd9b, 0x722f14, 0xbd5823, 0x697e31, 0xcc7027]
        const portion = 3 + ((seed + sell) % 4)
        if (kind === 'bento')
          add(u, y + 0.021, v, 0.123, 0.018, 0.11, 0x632b21, 'paint')
        for (let j = 0; j < portion; j++) {
          const a = seed + 2.4 * j
          add(
            u + 0.034 * Math.cos(a),
            y + 0.031 + 0.009 * j,
            v + 0.037 * Math.sin(a),
            0.065 + 0.018 * Math.sin(seed + j),
            0.021 + 0.01 * (j % 3),
            0.071 + 0.02 * Math.cos(seed + j),
            kind === 'bento' && k % count < 2
              ? 0xf3d9a9
              : colors[(index + ((seed + j) % 3)) % 5],
            'food',
            'globe',
            a,
            0.69 * Math.sin(a),
          )
        }
        break
      }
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
      case 'puff':
      case 'potato':
        add(
          u,
          y + 0.057,
          v,
          0.11,
          0.093,
          0.099,
          kind === 'puff' ? 0xd38834 : 0xe9aa43,
          'food',
          'globe',
        )
        add(
          u,
          y + 0.092,
          v,
          0.076,
          0.023,
          0.064,
          kind === 'puff' ? 0xf7dbab : 0xb85819,
          'food',
          'globe',
        )
        break
    }
  }
  // 価格や品名は資料から読めないので、カードの縁、印字の濃淡と留め具を描く。
  const tag = x + 0.034 * Math.cos(index * 3.27)
  const size = index % 3 === 0 ? 0.161 : 0.124
  const color =
    kind === 'bento' ? 0x891b1b : kind === 'chicken' ? 0x462519 : 0xb26132
  add(
    tag,
    y + 0.04,
    z + 0.137,
    size,
    0.077,
    0.008,
    0xfff5d6,
    'paint',
    'slab',
    -0.22,
  )
  add(tag, y + 0.072, z + 0.135, size, 0.011, 0.005, color)
  add(tag + size * 0.21, y + 0.021, z + 0.148, size * 0.38, 0.014, 0.005, color)
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 5; i++)
      add(
        tag + size * (i / 6 - 0.34),
        y + 0.054 - j * 0.012,
        z + 0.141 + j * 0.003,
        0.009 + 0.006 * Math.cos(i * index + j),
        0.006,
        0.003,
        0x524135,
      )
  }
  add(tag, y + 0.002, z + 0.137, 0.049, 0.015, 0.025, steel)
}

export function counter(face: Face, kind: Food, x: number, w: number) {
  const { add, glass } = face
  const base = baseColors[kind]
  const flat = kind === 'bento' || kind === 'chicken'
  const round = kind === 'sushi' || kind === 'salad'
  const frame = kind === 'roll' ? gold : kind === 'sushi' ? 0x332c29 : steel
  const trim = kind === 'rice' || kind === 'bento' ? 0xffc469 : 0xfff4d9
  const bottom = flat ? 0.59 : 0.44
  const top = flat ? 1.01 : round ? 1.29 : 1.19
  add(x, 0.083, -0.47, w - 0.04, 0.158, 0.72, 0x282526)
  add(x, 0.122, -0.08, w - 0.05, 0.031, 0.05, trim, 'light')
  add(x, (bottom + 0.15) / 2, -0.45, w, bottom - 0.15, 0.798, base, 'wood')
  if (kind === 'pastry') add(x, 0.324, -0.045, w, 0.127, 0.016, 0x991934)
  if (kind === 'potato' || kind === 'salad')
    for (let i = 0; i < 7; i++)
      add(x, 0.18 + 0.036 * i, -0.04, w, 0.014, 0.021, 0x211d1c)
  add(x, bottom, -0.441, w, 0.054, 0.83, frame)
  const levels = flat
    ? 2
    : round || kind === 'sweets' || kind === 'tart'
      ? 3
      : 2
  const n = Math.max(2, Math.round(w / 0.405))
  for (let j = 0; j < levels; j++) {
    const y = bottom + 0.036 + j * (flat ? 0.15 : levels === 2 ? 0.327 : 0.248)
    const v = flat ? -0.183 - j * 0.326 : -0.194 - j * 0.079
    add(
      x,
      y,
      -0.416 - j * 0.04,
      w - 0.016,
      0.023,
      0.719 - j * 0.08,
      flat ? base : steel,
    )
    if (j > 0)
      add(x, y - 0.019, v + 0.1, w - 0.016, 0.023, 0.039, trim, 'light')
    for (let i = 0; i < n; i++)
      tray(
        face,
        kind,
        x + w * ((i + 0.5) / n - 0.5),
        y + 0.019,
        v,
        w / n - 0.026,
        i + j * n,
      )
  }
  if (flat) return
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
  { add }: Face,
  w: number,
  depth: number,
  cold = false,
  variant = 0,
) {
  const color = cold ? 0x433b33 : 0xc18a54
  const rows = cold ? 5 : 2 + (variant % 3)
  const n = Math.floor(w / 0.136)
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
    for (let i = 0; i < n; i++) {
      const k = j * 3 + Math.floor(i / (2 + ((j + variant) % 3))) + variant
      if ((i * 13 + variant + j * 3) % 17 === 5) continue
      const h = 0.11 + 0.029 * (k % 6)
      const x = w * ((i + 0.5) / n - 0.5)
      const color = [
        0x91342a, 0xb78336, 0x365962, 0xd5b773, 0x838348, 0xe3d4ab, 0x51342c,
      ][k % 7]
      add(
        x,
        y + 0.025 + h / 2,
        depth + 0.056,
        0.123,
        h,
        0.176,
        color,
        'food',
        k % 3 ? 'slab' : 'drum',
      )
      if (k % 3 === 0) {
        add(
          x,
          y + 0.043 + h,
          depth + 0.056,
          0.069,
          0.038,
          0.069,
          0xe5c799,
          'paint',
          'drum',
        )
      }
      add(
        x,
        y + 0.025 + h * 0.59,
        depth + (k % 3 ? 0.148 : 0.143),
        0.098,
        k % 2 ? 0.072 : 0.042,
        0.005,
        k % 4 ? 0xf6e9cc : 0xe7bc69,
      )
      add(x, y + 0.025 + h * 0.66, depth + 0.152, 0.073, 0.016, 0.004, color)
    }
  }
}
