import type { Models } from './models'

const white = 0xfff4d6,
  ink = 0x385969,
  wood = 0xb97546,
  honey = 0xf0aa41,
  teal = 0x388e89
export const shopColors = {
  cafe: teal,
  cycle: 0x428385,
  fruit: 0xe49436,
  flowers: 0xd96761,
  home: ink,
  fish: 0x4175a6,
}
export function sign(
  { place }: Models,
  x: number,
  y: number,
  z: number,
  type: keyof typeof shopColors,
) {
  const c = shopColors[type]
  place('box', ink, x - 0.33, y + 0.74, z, 0.91, 0.087, 0.1)
  place('tube', ink, x, y + 0.53, z, 0.084, 0.44, 0.084)
  place('tube', ink, x, y, z, 1.06, 0.14, 1.06, Math.PI / 2)
  place('tube', white, x, y, z + 0.083, 0.93, 0.045, 0.93, Math.PI / 2)
  z += 0.124
  if (type === 'cafe') {
    place('bevel', 0x884c32, x - 0.039, y - 0.045, z, 0.418, 0.238, 0.053)
    place('rim', 0x884c32, x + 0.19, y - 0.022, z, 0.178, 0.178, 0.62)
    place('box', 0x884c32, x, y - 0.211, z, 0.54, 0.04, 0.046)
    for (const t of [-1, 1])
      place(
        'box',
        0x884c32,
        x + t * 0.09,
        y + 0.193,
        z,
        0.042,
        0.138,
        0.046,
        0,
        0,
        -0.31,
      )
  } else if (type === 'fish') {
    place('egg', c, x + 0.05, y, z, 0.48, 0.295, 0.059)
    place('point', c, x - 0.22, y, z, 0.32, 0.24, 0.05, 0, 0, -Math.PI / 2)
    place('egg', white, x + 0.15, y + 0.04, z + 0.04, 0.072, 0.072, 0.04)
  } else if (type === 'flowers') {
    for (let k = 0; k < 5; k++) {
      const a = (k * 2 * Math.PI) / 5
      place(
        'egg',
        c,
        x + 0.186 * Math.sin(a),
        y + 0.186 * Math.cos(a),
        z,
        0.227,
        0.227,
        0.078,
      )
    }
    place('egg', honey, x, y, z + 0.029, 0.24, 0.24, 0.08)
  } else if (type === 'cycle') {
    for (const t of [-1, 1])
      place('rim', c, x + 0.208 * t, y - 0.074, z, 0.293, 0.293, 0.7)
    place('box', c, x - 0.04, y + 0.026, z, 0.046, 0.41, 0.058, 0, 0, -1.02)
    place('box', c, x + 0.18, y + 0.044, z, 0.046, 0.29, 0.058, 0, 0, 0.29)
  } else {
    place('egg', c, x, y - 0.057, z, 0.49, 0.43, 0.07)
    place(
      'leaf',
      0x429772,
      x + 0.09,
      y + 0.188,
      z,
      0.27,
      0.15,
      0.08,
      0,
      0,
      0.48,
    )
  }
}

export function bicycle(
  { place, contact }: Models,
  x: number,
  z: number,
  c = teal,
) {
  contact(x, z, 2.08, 0.45, 0.035)
  for (const s of [-1, 1]) {
    place('spoke', 0x283f4b, x + s * 0.69, 0.46, z, 0.94, 0.94, 1.78)
    place('spoke', white, x + s * 0.69, 0.46, z, 0.77, 0.77, 0.77)
    place('tube', ink, x + s * 0.69, 0.46, z, 0.138, 0.14, 0.138, Math.PI / 2)
  }
  for (const [u, y, w, h] of [
    [-0.39, 0.44, 0.61, -0.05],
    [-0.49, 0.74, 0.68, 0.95],
    [-0.19, 0.74, 0.66, -1.22],
    [0.095, 1.01, 0.79, 0],
    [0.22, 0.72, 0.81, 0.76],
    [0.56, 0.86, 0.92, -1.3],
  ])
    place('tube', c, x + u, y, z, 0.09, w, 0.09, 0, 0, h - Math.PI / 2)
  place('tube', ink, x + 0.45, 1.29, z, 0.1, 0.51, 0.1, Math.PI / 2)
  place('bevel', wood, x + 0.79, 1.15, z, 0.41, 0.35, 0.45)
  place('bevel', 0x713e34, x - 0.34, 1.079, z, 0.4, 0.117, 0.22)
}
export function pot(
  { place, contact }: Models,
  x: number,
  y: number,
  z: number,
  c: number,
  s = 1,
) {
  contact(x, z, s * 0.96, s * 0.9, y + 0.028)
  place('cone', 0xca7248, x, y + 0.31 * s, z, s * 0.86, s * 0.62, s * 0.86)
  place('tube', 0xe58a5a, x, y + 0.56 * s, z, s * 0.84, s * 0.16, s * 0.84)
  place('leaf', 0x459f66, x, y + 0.89 * s, z, 0.96 * s, 0.98 * s, 0.98 * s)
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + 0.36
    place(
      'leaf',
      0x80b454,
      x + s * 0.27 * Math.sin(a),
      y + s * 0.91,
      z + s * 0.27 * Math.cos(a),
      s * 0.54,
      s * 0.51,
      s * 0.51,
    )
    place(
      'egg',
      k === 1 ? white : c,
      x + s * 0.287 * Math.sin(a),
      y + s * (1.21 + 0.13 * Math.cos(a)),
      z + s * 0.29 * Math.cos(a),
      s * 0.3,
      s * 0.29,
      s * 0.3,
    )
  }
}
export function produce(
  { place }: Models,
  x: number,
  y: number,
  z: number,
  c: number,
) {
  place('bevel', 0x9e5f38, x, y + 0.26, z, 1.17, 0.49, 0.87)
  for (const s of [-1, 1]) {
    place('box', 0xd89957, x, y + 0.27 + s * 0.11, z + 0.43, 1.19, 0.19, 0.061)
    place('box', 0xf3b96e, x + s * 0.49, y + 0.28, z + 0.47, 0.105, 0.56, 0.06)
    for (let k = -1; k <= 1; k++)
      place('leaf', c, x + k * 0.371, y + 0.56, z + s * 0.18, 0.406, 0.4, 0.41)
    place('leaf', c, x + s * 0.18, y + 0.78, z, 0.41, 0.37, 0.39)
  }
}
export function lamp({ place, contact }: Models) {
  contact(0, 0, 0.82, 0.77)
  place('tube', ink, 0, 0.36, 0, 0.31, 0.72, 0.31)
  place('tube', 0x274655, 0, 1.99, 0, 0.14, 3.27, 0.14)
  place('tube', honey, 0, 3.42, 0, 0.29, 0.113, 0.29)
  place('cone', ink, 0, 3.57, 0, 0.57, 0.19, 0.57)
  place('glow', 0xffd27a, 0, 3.92, 0, 0.58, 0.64, 0.58)
  place('halo', 0xffa24a, 0, 0.03, 0, 6.4, 1, 6.4)
  place('point', teal, 0, 4.36, 0, 0.91, 0.37, 0.91)
  place('egg', honey, 0, 4.52, 0, 0.15, 0.17, 0.15)
}
export function market(m: Models, variant: number) {
  const { place, contact } = m
  const c = [0xe55e48, teal, honey][variant]
  contact(0, 0, 4.4, 2.98)
  place('bevel', wood, 0, 0.49, 0, 3.82, 0.951, 1.81)
  place('bevel', 0xf0be7a, 0, 0.95, 0, 4, 0.13, 1.98)
  for (let k = -3; k <= 3; k++)
    place('box', 0xd48a50, k * 0.515, 0.46, 0.91, 0.485, 0.76, 0.041)
  for (const s of [-1, 1]) {
    for (const t of [-1, 1])
      place('tube', 0x774332, s * 1.81, 1.81, t * 0.67, 0.111, 1.69, 0.111)
    for (let k = -4; k <= 4; k++) {
      const cloth = k % 2 ? white : c
      place('box', cloth, k * 0.48, 2.76, s * 0.66, 0.48, 0.14, 1.49, s * 0.42)
      place('cloth', cloth, k * 0.48, 2.31, s * 1.335, 0.48, 0.36, 1)
    }
  }
  place('tube', wood, 0, 3.06, 0, 0.13, 4.47, 0.13, 0, 0, Math.PI / 2)
  if (variant === 1) {
    place('box', 0xafddd8, 0, 1.16, 0.29, 3.68, 0.28, 1.26)
    for (let k = -2; k <= 2; k++) {
      place('egg', 0x558dae, k * 0.62, 1.38, 0.33, 0.39, 0.32, 0.99, 0, 0.23)
      place('leaf', ink, k * 0.62 - 0.11, 1.37, -0.19, 0.42, 0.16, 0.29)
    }
  } else
    for (let k = -1; k <= 1; k++) {
      if (variant === 2) pot(m, k * 1.16, 1, 0.49, k ? 0xf38e9f : white, 0.84)
      else produce(m, k * 1.25, 0.99, 0.49, [0xea6044, honey, 0x99bd43][k + 1])
    }
}

export function fishTray({ place }: Models) {
  place('bevel', wood, 0, 0.33, 0, 2.31, 0.65, 0.88)
  place('bevel', 0xb9ebe8, 0, 0.67, 0, 2.4, 0.27, 0.95)
  for (let n = -1; n <= 1; n++) {
    place('egg', 0x5183a7, n * 0.65, 0.9, 0.07, 0.41, 0.24, 0.76, 0, 0.39)
    place('leaf', ink, n * 0.65 - 0.15, 0.89, -0.33, 0.34, 0.14, 0.22)
    place('egg', ink, n * 0.65 + 0.09, 1, 0.25, 0.075, 0.075, 0.075)
  }
}

export function threshold(
  { place }: Models,
  x: number,
  z: number,
  entering: boolean,
) {
  place(
    'slab',
    0x2c8079,
    x,
    0.044,
    z,
    entering ? 1.5 : 1.89,
    0.05,
    entering ? 1.04 : 1.2,
  )
  for (const s of [-1, 1])
    place(
      'box',
      white,
      x + s * 0.2,
      0.08,
      z,
      0.56,
      0.036,
      0.115,
      0,
      s * (entering ? -0.632 : 0.632),
    )
}
