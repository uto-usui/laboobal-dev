import type { Models } from './models'
import type { House } from './district'

import { sign, shopColors, pot, threshold } from './storefront'
const cream = 0xfff0d0,
  glass = 0x385969
// 通りの一軒ごとに色を変え、帰り道の目印にする。
const walls = [
  0xfff0d6, 0xf3b48a, 0xf8d585, 0xf0e6dc, 0xa9ccd4, 0xeaa79b, 0xb9d0a6,
]
const paint = (b: House) => walls[(b.n >>> 9) % walls.length]
const trim = [0x368d83, 0xe37252, 0x587996, 0xe7a63a]
const roofs = [0xd97550, 0xc56b4b, 0x699992, 0xb65e46]

function awning(
  { place }: Models,
  x: number,
  z: number,
  y: number,
  w: number,
  c: number,
) {
  for (let k = -4; k <= 4; k++) {
    const stripe = k % 2 ? cream : c
    place('box', stripe, x + w * k, y, z + 0.5, w, 0.12, 1.14, 0.39)
    // 日よけの垂れは布なので、風で揺れる。
    place('cloth', stripe, x + w * k, y - 0.4, z + 1.03, w, 0.36, 1)
  }
}

function tiles({ place, slope }: Models, b: House, c: number) {
  const { height: h, width: w, depth: d } = b
  const ridge = b.roof === 1
  const length = (ridge ? w : d) + 0.28
  const width = (ridge ? d : w) * 2 + (b.joined && !ridge ? 0 : 0.43)
  // 斜面の下まで壁を延ばし、棟と軒に厚みを持たせる。
  place(
    'gable',
    paint(b),
    0,
    h + length * 0.225,
    0,
    2 * length - 0.56,
    length * 0.45,
    (ridge ? d : w) * 2 - 0.01,
    0,
    ridge ? 0 : Math.PI / 2,
  )
  for (const s of [-1, 1]) {
    const a = (length * s) / 2
    slope(
      c,
      ridge ? a : 0,
      h + length * 0.243,
      ridge ? 0 : a,
      width,
      length * 1.17,
      0.418,
      ridge ? (s * Math.PI) / 2 : s < 0 ? Math.PI : 0,
    )
    // 軒の先の雨どい。
    place(
      'tube',
      0xfff0d0,
      ridge ? a * 2.09 : 0,
      h - 0.04,
      ridge ? 0 : a * 2.09,
      0.13,
      width,
      0.13,
      ridge ? Math.PI / 2 : 0,
      0,
      ridge ? 0 : Math.PI / 2,
    )
  }
  place(
    'tube',
    0xb15539,
    0,
    h + (ridge ? w : d) * 0.46 + 0.1,
    0,
    0.36,
    (ridge ? d : w) * 2 + 0.57,
    0.36,
    ridge ? Math.PI / 2 : 0,
    0,
    ridge ? 0 : Math.PI / 2,
  )
}

/** 煙突のある家。煙は street.ts が毎フレーム足す。 */
export const chimney = (b: House) => b.n % 3 === 0 || b.roof === 0
/** 軒から煙突の先までの高さ。大きな屋根でも棟の近くまで出す。 */
export function stack(b: House) {
  if (b.roof > 1) return 1.5
  const run = (b.roof ? b.width : b.depth) + 0.28
  const down = b.roof ? b.width * 0.58 : 0.79
  return Math.max(1.5, (run - down) * 0.47 + 0.8)
}

function roof(m: Models, b: House, c: number) {
  const { place } = m
  const { width: w, height: h, depth: d } = b
  if (b.roof < 2) tiles(m, b, c)
  else {
    place('slab', cream, 0, h, 0, w * 2 + 0.24, 0.28, d * 2 + 0.26)
    place('slab', c, 0, h + 0.14, 0, w * 2 - 0.06, 0.08, d * 2 - 0.05)
    place(
      'slab',
      b.roof === 2 ? 0xe4ab83 : 0xb3c08d,
      0,
      h + 0.2,
      0,
      w * 2 - 0.45,
      0.09,
      d * 2 - 0.45,
    )
    if (b.roof === 3) {
      place('bevel', 0xb66a45, -0.52, h + 0.42, -0.95, 1.76, 0.36, 0.62)
      for (let k = 0; k < 3; k++)
        place(
          'bush',
          k === 1 ? 0x83b05c : 0x4b936a,
          -1.08 + 0.52 * k,
          h + 0.76,
          -0.95,
          0.95,
          0.83,
          0.9,
        )
    } else {
      place('box', 0xeac19a, 0.36, h + 0.42, 0.36, 1.49, 0.36, 1.13)
      place('pane', glass, 0.36, h + 0.63, 0.36, 1.31, 0.065, 0.95)
      place('box', cream, 0.36, h + 0.67, 0.36, 0.09, 0.071, 0.98)
    }
  }
  if (chimney(b)) {
    const top = h + stack(b)
    place(
      'box',
      0xc67850,
      -w * 0.58,
      (h + top) / 2 - 0.1,
      -0.79,
      0.61,
      top - h,
      0.58,
    )
    place('box', cream, -w * 0.58, top - 0.13, -0.79, 0.8, 0.17, 0.76)
    place('box', glass, -w * 0.58, top - 0.03, -0.79, 0.47, 0.05, 0.44)
  }
}

// 同じ形の窓を正面、背面、両側面の壁面に沿わせる。隣家と接する壁には付けない。
function windowPane(
  { place }: Models,
  x: number,
  y: number,
  z: number,
  angle: number,
  color: number,
  shutters: boolean,
  planted = false,
) {
  const pane = (
    c: number,
    u: number,
    v: number,
    offset: number,
    w: number,
    h: number,
    d: number,
  ) => {
    place(
      c === glass ? 'pane' : 'box',
      c,
      x + u * Math.cos(angle) + offset * Math.sin(angle),
      y + v,
      z - u * Math.sin(angle) + offset * Math.cos(angle),
      w,
      h,
      d,
      0,
      angle,
    )
  }
  pane(cream, 0, 0, 0, 1.06, 1.34, 0.084)
  pane(glass, 0, 0, 0.042, 0.93, 1.2, 0.05)
  pane(cream, 0, 0.13, 0.064, 0.96, 0.057, 0.026)
  pane(cream, 0, 0, 0.064, 0.055, 1.21, 0.026)
  pane(cream, 0, -0.645, 0.033, 1.13, 0.114, 0.17)
  if (shutters)
    for (const s of [-1, 1]) pane(color, s * 0.64, 0, 0.007, 0.181, 1.21, 0.064)
  else if (planted)
    // 窓辺の植え込み。
    for (let k = 0; k < 8; k++) {
      if (!k) pane(0xb96f49, 0, -0.76, 0.14, 1.1, 0.23, 0.27)
      const u = (k % 4) * 0.27 - 0.4,
        flower = k > 3
      place(
        flower ? 'bloom' : 'tuft',
        flower ? [0xf0705f, 0xffd35c, 0xfff2e2, 0xf0705f][k % 4] : 0x74b05a,
        x +
          (u + (flower ? 0.09 : 0)) * Math.cos(angle) +
          0.15 * Math.sin(angle),
        y - 0.68,
        z -
          (u + (flower ? 0.09 : 0)) * Math.sin(angle) +
          0.15 * Math.cos(angle),
        flower ? 0.25 : 0.4,
        flower ? 0.4 : 0.36,
        flower ? 0.25 : 0.34,
        0,
        k,
      )
    }
}
function back(m: Models, b: House, color: number) {
  const { place } = m
  const w = b.width,
    d = -b.depth
  const variant = b.n % 4
  if (variant === 0 || variant === 1) {
    place('box', cream, -0.44 * w, 1.03, d, 1.06, 2.06, 0.116)
    place('box', color, -0.44 * w, 0.99, d - 0.046, 0.93, 1.98, 0.11)
    place('pane', glass, -0.44 * w, 1.49, d - 0.109, 0.67, 0.63, 0.034)
    place(
      'egg',
      0xe4a344,
      -0.44 * w + 0.33,
      0.92,
      d - 0.131,
      0.097,
      0.097,
      0.097,
    )
    if (b.rear > 1.3) pot(m, w * 0.53, 0, d - 0.46, 0xffaa7b, 0.86)
  } else {
    windowPane(m, -0.45 * w, 1.43, d, Math.PI, color, false)
  }
  windowPane(m, w * 0.45, 1.43, d, Math.PI, color, false)
  if (variant === 2 && b.rear > 0.62) {
    for (const s of [-1, 1])
      place('box', 0x795443, s * w * 0.72, 2.48, d - 0.29, 0.085, 0.087, 0.66)
    place('box', 0x694737, 0, 2.48, d - 0.57, w * 1.46, 0.042, 0.042)
    for (let k = -1; k <= 1; k++)
      place(
        'cloth',
        [0xf8f1d4, color, 0xf1b650][k + 1],
        k * 0.45 * w,
        2.03,
        d - 0.59,
        w * 0.35,
        0.92,
        1,
      )
  } else if (variant === 3) {
    place('bevel', 0xb26543, 0, 0.78, d - 0.113, 1.81, 0.29, 0.33)
    for (let i = -1; i <= 1; i++)
      place(
        'bush',
        i ? 0x449669 : 0x86bb59,
        i * 0.56,
        1.04,
        d - 0.132,
        0.74,
        0.62,
        0.5,
      )
  }
}

export function shop(m: Models, b: House, district: number, opening = 0) {
  const { place } = m
  const { width: w, depth: d, height: h, form } = b
  const color =
    b.shop !== 'home'
      ? shopColors[b.shop]
      : trim[(b.trim + district + (b.n % 3)) % 4]
  const tile = b.cafe ? 0xd97550 : roofs[(district + (b.n >>> 7)) % 4]
  // 帯を壁にかぶせると側面が同じ深さになる。帯の上から軒までを壁にする。
  const base = 0.32
  place('wall', paint(b), 0, (h + base) / 2, 0, 2 * w, h - base, d * 2)
  place('box', color, 0, base / 2, 0, 2 * w, base, 2 * d + 0.035)
  place('box', cream, -w + 0.85, 1.014, d, 1.2, 2.04, 0.1)
  place('tube', cream, -w + 0.85, 1.98, d, 1.2, 0.12, 1.2, Math.PI / 2)
  place(
    'tube',
    glass,
    -w + 0.85,
    1.98,
    d + 0.073,
    1.02,
    0.056,
    1.02,
    Math.PI / 2,
  )
  // 扉と小窓、取っ手を左の蝶番を中心に一緒に開く。
  const turn = -Math.min(1, opening * 4) * 1.38
  const sin = Math.sin(turn),
    cos = Math.cos(turn)
  const hinge = -w + 0.34
  if (opening) place('box', glass, -w + 0.85, 1, d + 0.055, 1.02, 1.96, 0.029)
  place(
    'box',
    color,
    hinge + 0.51 * cos,
    1,
    d + 0.082 - 0.51 * sin,
    1.02,
    1.96,
    0.072,
    0,
    turn,
  )
  place('box', cream, -w + 0.85, 1.98, d + 0.118, 1.13, 0.06, 0.061)
  place('bevel', cream, -w + 0.85, 0.08, d + 0.19, 1.32, 0.16, 0.51)
  place(
    b.room ? 'glow' : 'pane',
    b.room ? 0xffc764 : glass,
    hinge + 0.51 * cos + 0.05 * sin,
    1.54,
    d + 0.082 - 0.51 * sin + 0.05 * cos,
    0.78,
    0.61,
    0.035,
    0,
    turn,
  )
  place(
    'egg',
    0xeeb04a,
    hinge + 0.81 * cos + 0.08 * sin,
    0.92,
    d + 0.082 - 0.81 * sin + 0.08 * cos,
    0.11,
    0.11,
    0.11,
  )
  const count = w < 2.68 ? 2 : 3
  const floors = h > 6 ? 3 : h > 4 ? 2 : 1
  place('box', cream, 0, h - 0.061, 0, 2 * w + 0.07, 0.127, 2 * d + 0.15)
  for (let row = 0; row < floors; row++) {
    const y = row === 0 ? 1.38 : 1.87 + 2.11 * row
    for (let i = 0; i < count; i++) {
      if (!row && (!i || b.shop !== 'home')) continue
      const x = ((i - (count - 1) / 2) * 2 * w) / (count + 0.4)
      windowPane(
        m,
        x,
        y,
        d,
        0,
        color,
        w > 1.83 && b.trim % 3 !== 1,
        b.n % 2 === 0,
      )
    }
    for (const s of [-1, 1]) {
      if (row) windowPane(m, s * w * 0.45, y, -d, Math.PI, color, false)
      if (!(b.sides & (s === 1 ? 2 : 1))) continue
      if (d < 1.48) windowPane(m, s * w, y, 0, (s * Math.PI) / 2, color, false)
      else
        for (const t of [-1, 1])
          windowPane(m, s * w, y, t * d * 0.45, (s * Math.PI) / 2, color, false)
    }
  }
  back(m, b, color)
  if (b.shop !== 'home') {
    const viewWidth = Math.max(1, 2 * w - 2.07)
    place('box', color, 0.61, 1.19, d + 0.128, viewWidth + 0.21, 2.24, 0.109)
    place('pane', glass, 0.61, 1.32, d + 0.19, viewWidth, 1.51, 0.058)
    for (const s of [-1, 1])
      place(
        'box',
        cream,
        0.61 + viewWidth * s * 0.16,
        1.32,
        d + 0.224,
        0.062,
        1.53,
        0.054,
      )
    place('box', cream, 0.61, 0.54, d + 0.241, viewWidth + 0.13, 0.115, 0.32)
    awning(m, 0, d + 0.08, 2.7, (2 * w - 0.49) / 9, color)
    place('box', glass, w - 0.94, 2.99, d + 0.59, 0.1, 0.091, 1.24)
    sign(m, w - 0.61, 2.25, d + 1.2, b.shop)
  } else if (form === 1 || form === 3) {
    awning(m, -w + 0.85, d, 2.61, 1.31 / 9, color)
  }
  if (b.room) {
    const x = -w + 0.85
    threshold(m, x, d + 0.89, true)
    place('box', 0x394a4c, x + 0.74, 1.81, d + 0.14, 0.17, 0.41, 0.21)
    place('glow', 0xffcf62, x + 0.74, 1.86, d + 0.23, 0.268, 0.35, 0.31)
    place('halo', 0xffa24a, x + 0.5, 0.03, d + 0.9, 4, 1, 4)
    place('point', 0x355750, x + 0.74, 2.08, d + 0.22, 0.39, 0.23, 0.39)
    if (b.room === 'warehouse' && !opening) {
      for (const s of [-1, 1])
        place(
          'box',
          cream,
          x,
          0.64,
          d + 0.132,
          0.075,
          1.33,
          0.04,
          0,
          0,
          s * 0.62,
        )
    }
  }
  roof(m, b, tile)
}
