import type { Models } from './models'
import type { House } from './district'

import { sign, shopColors, pot } from './storefront'
const cream = 0xfff0d0,
  glass = 0x385969
const walls = [0xffebc7, 0xf6ca9e, 0xffdfa7, 0xf7e6d5]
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
    place('bevel', stripe, x + w * k, y - 0.34, z + 1, w, 0.29, 0.15)
  }
}

function tiles({ place }: Pick<Models, 'place'>, b: House, c: number) {
  const { height: h, width: w, depth: d } = b
  const ridge = b.roof === 1
  for (const s of [-1, 1]) {
    const tilt = 0.44 * s
    const length = (ridge ? w : d) + 0.28
    const width = (ridge ? d : w) * 2 + (b.joined && !ridge ? 0 : 0.43)
    if (s > 0)
      place(
        'gable',
        walls[Math.floor(b.trim / 4) % 4],
        0,
        h + length * 0.225,
        0,
        2 * length - 0.56,
        length * 0.45,
        (ridge ? d : w) * 2 - 0.01,
        0,
        ridge ? 0 : Math.PI / 2,
      )
    // 斜面の下まで壁を延ばし、棟と軒に厚みを持たせる。
    for (let k = 0; k < 4; k++) {
      const y = h + length * (0.41 - 0.111 * k)
      const a = ((k + 0.5) * length * s) / 4
      place(
        'box',
        c,
        ridge ? a : 0,
        y,
        ridge ? 0 : a,
        ridge ? length * 0.3 : width,
        0.18,
        ridge ? width : length * 0.3,
        ridge ? 0 : tilt,
        0,
        ridge ? -tilt : 0,
      )
    }
  }
  place(
    'tube',
    0xb15539,
    0,
    h + (ridge ? w : d) * 0.46 + 0.14,
    0,
    0.26,
    (ridge ? d : w) * 2 + 0.57,
    0.26,
    ridge ? Math.PI / 2 : 0,
    0,
    ridge ? 0 : Math.PI / 2,
  )
}

function roof({ place }: Models, b: House, c: number) {
  const { width: w, height: h, depth: d } = b
  if (b.roof < 2) tiles({ place }, b, c)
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
          'leaf',
          k === 1 ? 0x83b05c : 0x4b936a,
          -1.08 + 0.52 * k,
          h + 0.76,
          -0.95,
          0.89,
          0.83,
          0.83,
        )
    } else {
      place('box', 0xeac19a, 0.36, h + 0.42, 0.36, 1.49, 0.36, 1.13)
      place('box', glass, 0.36, h + 0.63, 0.36, 1.31, 0.065, 0.95)
      place('box', cream, 0.36, h + 0.67, 0.36, 0.09, 0.071, 0.98)
    }
  }
  if (b.n % 3 === 0 || b.roof === 0) {
    place('box', 0xc67850, -w * 0.58, h + 0.61, -0.79, 0.61, 1.46, 0.58)
    place('box', cream, -w * 0.58, h + 1.37, -0.79, 0.8, 0.17, 0.76)
    place('box', glass, -w * 0.58, h + 1.47, -0.79, 0.47, 0.05, 0.44)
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
      'box',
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
}
function back(m: Models, b: House, color: number) {
  const { place } = m
  const w = b.width,
    d = -b.depth
  const variant = b.n % 4
  if (variant === 0 || variant === 1) {
    place('box', cream, -0.44 * w, 1.03, d, 1.06, 2.06, 0.116)
    place('box', color, -0.44 * w, 0.99, d - 0.046, 0.93, 1.98, 0.11)
    place('box', glass, -0.44 * w, 1.49, d - 0.109, 0.67, 0.63, 0.034)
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
        'box',
        [0xf8f1d4, color, 0xf1b650][k + 1],
        k * 0.45 * w,
        2.06,
        d - 0.59,
        w * 0.35,
        0.88,
        0.057,
        -0.055,
      )
  } else if (variant === 3) {
    place('bevel', 0xb26543, 0, 0.78, d - 0.113, 1.81, 0.29, 0.33)
    for (let i = -1; i <= 1; i++)
      place(
        'leaf',
        i ? 0x449669 : 0x86bb59,
        i * 0.56,
        1.04,
        d - 0.132,
        0.68,
        0.58,
        0.49,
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
  const wall = walls[Math.floor(b.trim / 4) % 4]
  const tile = b.cafe ? 0xd97550 : roofs[(district + (b.n >>> 7)) % 4]
  place('box', wall, 0, h / 2, 0, 2 * w, h, d * 2)
  place('box', color, 0, 0.16, 0, 2 * w, 0.32, 2 * d + 0.035)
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
    'box',
    b.room ? 0xffdc80 : glass,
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
      windowPane(m, x, y, d, 0, color, w > 1.83 && b.trim % 3 !== 1)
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
    place('box', glass, 0.61, 1.32, d + 0.19, viewWidth, 1.51, 0.058)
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
    place('slab', 0x287867, x, 0.034, d + 0.89, 1.31, 0.04, 0.81)
    place('slab', 0xf6c359, x, 0.056, d + 0.89, 1.15, 0.025, 0.65)
    place('box', 0x394a4c, x + 0.74, 1.81, d + 0.14, 0.17, 0.41, 0.21)
    place('egg', 0xffdf65, x + 0.74, 1.86, d + 0.23, 0.268, 0.35, 0.31)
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
