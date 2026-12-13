import type { Models } from './models'
import type { House } from './district'

import { sign, shopColors } from './storefront'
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
    const width = (ridge ? d : w) * 2 + 0.43
    if (s > 0)
      place(
        'gable',
        walls[Math.floor(b.trim / 4) % 4],
        0,
        h + length * 0.225,
        0,
        2 * length - 0.56,
        length * 0.45,
        width - 0.44,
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

export function shop(m: Models, b: House, district: number, cafe: boolean) {
  const { place } = m
  const { width: w, depth: d, height: h, form } = b
  const color =
    b.shop !== 'home'
      ? shopColors[b.shop]
      : trim[(b.trim + district + (b.n % 3)) % 4]
  const wall = walls[Math.floor(b.trim / 4) % 4]
  const tile = cafe ? 0xd97550 : roofs[(district + (b.n >>> 7)) % 4]
  place(b.joined ? 'box' : 'bevel', wall, 0, h / 2, 0, 2 * w, h, d * 2)
  place('box', color, 0, 0.16, 0, 2 * w + 0.04, 0.32, 2 * d + 0.04)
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
  place('box', color, -w + 0.85, 1, d + 0.072, 1.02, 1.96, 0.072)
  place('box', cream, -w + 0.85, 1.98, d + 0.118, 1.13, 0.06, 0.061)
  place('bevel', cream, -w + 0.85, 0.08, d + 0.19, 1.32, 0.16, 0.51)
  place('box', glass, -w + 0.85, 1.54, d + 0.117, 0.78, 0.61, 0.03)
  place('egg', 0xeeb04a, -w + 1.15, 0.92, d + 0.15, 0.11, 0.11, 0.11)
  const count = w < 2.68 ? 2 : 3
  const floors = h > 6 ? 3 : h > 4 ? 2 : 1
  place('box', cream, 0, h - 0.061, 0, 2 * w + 0.07, 0.127, 2 * d + 0.15)
  for (let row = 0; row < floors; row++) {
    const y = row === 0 ? 1.38 : 1.87 + 2.11 * row
    if (row) place('box', cream, 0, y - 0.98, 0, 2 * w, 0.097, 2 * d + 0.09)
    for (let i = 0; i < count; i++) {
      if (row === 0 && (i === 0 || b.shop !== 'home')) continue
      const x = ((i - (count - 1) / 2) * 2 * w) / (count + 0.4)
      place('box', cream, x, y, d, 1.085, 1.34, 0.105)
      place('box', glass, x, y, d + 0.069, 0.93, 1.221, 0.079)
      place('box', cream, x, y + 0.11, d + 0.116, 0.93, 0.059, 0.05)
      place('box', cream, x, y - 0.64, d + 0.05, 1.05, 0.13, 0.19)
      if (b.trim % 3 !== 1)
        place('box', cream, x, y, d + 0.116, 0.062, 1.22, 0.05)
      if (w > 1.83 && b.trim % 3 !== 1)
        for (const s of [-1, 1])
          place('box', color, x + s * 0.662, y, d + 0.034, 0.24, 1.21, 0.07)
    }
    for (const z of [-0.73, 0.73]) {
      place('box', glass, w, y, z, 0.09, 1.18, 0.84)
      place('box', cream, w + 0.052, y + 0.15, z, 0.04, 0.049, 0.86)
      place('box', cream, w + 0.052, y, z, 0.04, 1.18, 0.056)
      place('box', cream, w + 0.06, y - 0.62, z, 0.19, 0.11, 1.06)
    }
    for (const s of [-1, 1]) {
      const u = s * w * 0.49
      place('box', cream, u, y, -d, 1.06, 1.28, 0.113)
      place('box', glass, u, y, -d - 0.06, 0.93, 1.15, 0.091)
      place('box', cream, u, y + 0.126, -d - 0.11, 0.95, 0.05, 0.05)
      place('box', cream, u, y, -d - 0.11, 0.05, 1.16, 0.05)
      place('box', cream, u, y - 0.603, -d - 0.09, 1.09, 0.116, 0.226)
      place('box', glass, -w, y, s * 0.73, 0.11, 1.19, 0.84)
      place('box', cream, -w - 0.06, y + 0.11, s * 0.73, 0.05, 0.056, 0.86)
      place('box', cream, -w - 0.06, y, s * 0.73, 0.05, 1.19, 0.05)
    }
  }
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
    awning(m, 0, d + 0.08, 2.7, (2 * w - 0.16) / 9, color)
    sign(m, w - 0.31, 2.25, d + 1.2, b.shop)
  } else if (form === 1 || form === 3) {
    awning(m, -w + 0.88, d, 2.48, 1.57 / 9, color)
  }
  if (b.quaySide) place('box', color, 0, 3.06, d + 0.11, 2 * w, 0.16, 0.39)
  roof(m, b, tile)
}
