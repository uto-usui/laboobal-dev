import type { Models } from './models'
import type { House } from './district'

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
  if (b.form === 4) {
    place('tube', cream, 0, h - 0.04, 0, 2 * w + 0.37, 0.26, 2 * w + 0.37)
    if (b.roof === 0)
      place('point', c, 0, h + 0.52, 0, 2 * w + 0.51, 1.12, 2 * w + 0.51)
    else if (b.roof === 1)
      place('egg', c, 0, h + 0.04, 0, 2 * w + 0.16, 2.29, 2 * w + 0.16)
    else if (b.roof === 2) {
      place('tube', c, 0, h + 0.26, 0, w * 2 + 0.22, 0.47, w * 2 + 0.22)
      place('tube', cream, 0, h + 0.63, 0, w * 1.39, 0.31, w * 1.39)
      place('tube', c, 0, h + 0.82, 0, w * 0.97, 0.21, w * 0.97)
    } else
      for (let i = 0; i < 6; i++)
        place(
          'panel',
          i % 2 ? cream : c,
          0,
          h + 0.12,
          0,
          w * 2 + 0.32,
          1.89,
          w * 2 + 0.32,
          0,
          (i * Math.PI) / 3,
        )
    place('egg', cream, 0, h + 1.05, 0, 0.24, 0.27, 0.24)
    return
  }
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
  const color = cafe ? 0x388e89 : trim[(b.trim + district) % 4]
  const wall = walls[Math.floor(b.trim / 4) % 4]
  const tile = cafe ? 0xd97550 : roofs[(district + (b.n >>> 7)) % 4]
  if (form === 4) {
    place('tube', wall, 0, h / 2, 0, w * 2, h, w * 2)
    for (let k = 0; k < 12; k++) {
      const a = ((k + 0.5) * Math.PI) / 6
      place(
        'box',
        glass,
        w * 0.967 * Math.sin(a),
        1.46,
        w * 0.967 * Math.cos(a),
        0.73,
        1.18,
        0.11,
        0,
        a,
      )
    }
    place('tube', color, 0, 0.46, 0, 2 * w + 0.08, 0.92, 2 * w + 0.08)
    place('tube', cream, 0, 0.94, 0, 2 * w + 0.34, 0.11, 2 * w + 0.34)
  } else {
    place(b.joined ? 'box' : 'bevel', wall, 0, h / 2, 0, 2 * w, h, d * 2)
    place('box', color, 0, 0.16, 0, 2 * w + 0.04, 0.32, 2 * d + 0.04)
    place('box', glass, -w + 0.85, 1.06, d, 1.03, 2.12, 0.11)
    place('box', color, -w + 0.85, 0.68, d + 0.06, 0.82, 1.24, 0.09)
    place('egg', 0xeeb04a, -w + 1.15, 0.92, d + 0.15, 0.11, 0.11, 0.11)
    const count = form === 1 ? 2 : 3
    for (let row = 0; row < (h > 4 ? 2 : 1); row++) {
      const y = row === 0 ? 1.38 : h - 0.89
      for (let i = 0; i < count; i++) {
        if (row === 0 && i === 0) continue
        const x = ((i - (count - 1) / 2) * (2 * w - 1.47)) / (count - 1)
        place('box', glass, x, y, d, 0.89, 1.22, 0.09)
        place('box', cream, x, y - 0.64, d + 0.05, 1.05, 0.13, 0.19)
        if (b.trim % 3 !== 1)
          place('box', wall, x, y, d + 0.06, 0.062, 1.22, 0.05)
        if (b.trim % 3 === 2)
          for (const s of [-1, 1])
            place('box', color, x + s * 0.53, y, d + 0.03, 0.14, 1.21, 0.07)
      }
      if (!b.joined)
        for (const z of [-0.73, 0.73]) {
          place('box', glass, w, y, z, 0.09, 1.18, 0.84)
          place('box', cream, w + 0.06, y - 0.62, z, 0.19, 0.11, 1.06)
        }
    }
    for (const s of [-1, 1]) {
      place('box', glass, s * w * 0.49, 1.54, -d, 0.86, 1.04, 0.1)
      place('box', cream, s * w * 0.49, 1.01, -d - 0.06, 1, 0.1, 0.16)
      if (!b.joined) place('box', glass, -w, 1.51, s * 0.78, 0.11, 1.21, 0.79)
    }
    if (b.quaySide)
      place('box', color, 0, h * 0.55, d + 0.14, 2 * w, 0.16, 0.51)
    if (cafe || form === 3 || b.marketFront)
      awning(m, 0, d, 2.51, (2 * w - 0.28) / 9, color)
    if (form === 5 && w >= 1.9) {
      place('bevel', color, 0.4, 1.17, d + 0.11, w * 1.3, 2.31, 0.17)
      for (const s of [-1, 1]) {
        place(
          'box',
          cream,
          0.4 + s * 0.63,
          1.18,
          d + 0.21,
          0.105,
          2.43,
          0.055,
          0,
          0,
          s * 0.52,
        )
        place('box', cream, 0.4 + s * 1.31, 1.16, d + 0.21, 0.117, 2.31, 0.055)
      }
    }
    if (form === 2) {
      for (const x of [-1.38, 1.38])
        place('tube', cream, x, 1.25, d + 0.52, 0.19, 2.5, 0.19)
      place('box', color, 0, 2.57, d + 0.38, 3.72, 0.15, 1.18, 0.17)
    }
    if (cafe) {
      place('box', glass, w + 0.49, 2.47, 1.37, 1.2, 0.105, 0.12)
      place('tube', cream, w + 0.88, 1.98, 1.37, 0.98, 0.14, 0.98, Math.PI / 2)
      place('rim', 0x995840, w + 0.88, 1.98, 1.46, 1.05, 1.05, 0.95)
      place('bevel', 0x995840, w + 0.83, 1.96, 1.47, 0.42, 0.27, 0.08)
      place('rim', 0x995840, w + 1.05, 1.97, 1.48, 0.22, 0.18, 0.7)
    }
  }
  roof(m, b, tile)
}
