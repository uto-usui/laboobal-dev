import type { Vector2 } from 'three'
import { clamp } from '../../shared/math'
import type { Models } from './models'
import type { Block } from './street'

export function tree(
  m: Models,
  b: Block,
  p: Vector2,
  x: number,
  z: number,
  s: number,
) {
  const { at, place, contact } = m
  const dx = b.x + x - p.x
  const dz = b.z + z - p.y
  const depth = dx * 0.447 + dz * 0.894
  const side = Math.abs(dx * 0.894 - dz * 0.447)
  // 木の後ろに回ったときだけ樹冠を小さくし、赤い帽子が見えるようにする。
  const k = clamp(
    Math.max((side - s * 0.82) * 2, (depth - 2.3 * s) * 1.6, -depth * 2),
    0.14,
    1,
  )
  at(b.x + x, 0, b.z + z)
  contact(0, 0, 1.75 * s, 1.6 * s, 0.019)
  const t = k * s
  place('tube', 0x995737, 0, 0.84 * t, 0, 0.36 * s, 1.68 * t, 0.36 * s)
  const green = (b.n >> 5) % 2 ? 0x37bd83 : 0x67c658
  place('leaf', green, 0, 2.26 * t, 0, 2.37 * t, 2.69 * t, 2.37 * t, 0.32, 0.16)
  place(
    'leaf',
    0x45b673,
    -0.62 * t,
    1.91 * t,
    0.25 * t,
    1.58 * t,
    1.59 * t,
    1.41 * t,
  )
  place(
    'leaf',
    0x8dd64d,
    0.52 * t,
    2.07 * t,
    0.41 * t,
    1.44 * t,
    1.81 * t,
    1.55 * t,
  )
  if (b.n % 3)
    for (const [u, v, w] of [
      [0.22, 2.31, 1.06],
      [-0.46, 2.87, 0.65],
      [1, 2.57, 0.37],
    ])
      place('leaf', 0xff9b18, u * t, v * t, w * t, 0.36 * t, 0.37 * t, 0.35 * t)
}

export function postbox(m: Models, x: number, z: number) {
  m.at(x, 0, z)
  m.contact(0, 0, 1, 1)
  m.place('tube', 0x554960, 0, 0.55, 0, 0.25, 1.1, 0.25)
  m.place('tube', 0xfa3927, 0, 1.25, 0, 0.86, 1.05, 0.86)
  m.place('egg', 0xff5242, 0, 1.76, 0, 0.98, 0.45, 0.98)
  m.place('box', 0x4c3142, 0, 1.46, 0.421, 0.48, 0.095, 0.06)
  m.place('box', 0xffedcc, 0, 1.21, 0.431, 0.32, 0.19, 0.04)
}

export function planter(m: Models, x: number, z: number, c: number) {
  m.at(x, 0, z)
  m.contact(0, 0, 1.1, 1.1)
  m.place('tube', 0xd96c48, 0, 0.25, 0, 0.72, 0.5, 0.72)
  m.place('tube', 0xf69a75, 0, 0.49, 0, 0.83, 0.16, 0.83)
  m.place('leaf', 0x37ac70, 0, 0.74, 0, 1, 0.75, 1)
  for (let i = -1; i <= 1; i++)
    m.place(
      'leaf',
      i ? c : 0xffefb2,
      i * 0.29,
      1 - Math.abs(i) * 0.09,
      0.13 - i * 0.1,
      0.38,
      0.38,
      0.38,
    )
}

function bench({ place }: Models) {
  for (const s of [-1, 1]) {
    place('box', 0x414158, s * 1.01, 0.33, 0, 0.16, 0.61, 0.83)
    place('box', 0x414158, s * 1.01, 0.9, -0.32, 0.12, 0.93, 0.14)
  }
  for (let i = -1; i <= 1; i++)
    place('bevel', 0xf39b3e, 0, 0.61, i * 0.31, 2.94, 0.14, 0.275)
  place('bevel', 0xf18a38, 0, 1.18, -0.39, 2.94, 0.44, 0.16)
}

function fountain({ place }: Models, jet: number, burst: number) {
  place('tube', 0x59aaa9, 0, 0.29, 0, 4.12, 0.56, 4.12)
  place('tube', 0xfff4da, 0, 0.59, 0, 4.3, 0.23, 4.3)
  place('tube', 0x4bcced, 0, 0.7, 0, 3.8, 0.06, 3.8)
  place('tube', 0xffedc0, 0, 1, 0, 0.63, 0.65, 0.63)
  place('cone', 0xfffbda, 0, 1.45, 0, 1.78, 0.42, 1.78)
  place('tube', 0x40cde8, 0, 1.67, 0, 1.54, 0.06, 1.54)
  place('egg', 0x93edff, 0, 1.82 + jet * 0.48, 0, 0.42, 0.55 + jet, 0.42)
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    const x = Math.cos(a),
      z = Math.sin(a)
    place(
      'egg',
      0x93e7ff,
      x * 0.99,
      1.23,
      z * 0.99,
      0.15,
      1.03,
      0.15,
      -z * 0.48,
      0,
      x * 0.48,
    )
    place('egg', 0xb7f6ff, x * 1.24, 0.75, z * 1.24, 0.47, 0.12, 0.47)
    if (burst > 0) {
      const t = (2.4 - burst) * 1.24 - i * 0.12
      if (t < 0 || t > 2) continue
      const u = t % 1
      place(
        'egg',
        0xabf7ff,
        x * 1.45 * u,
        2.09 + 6.7 * u - 8.0 * u * u,
        z * 1.45 * u,
        0.22,
        0.35,
        0.22,
      )
    }
  }
}

function spinner({ place }: Models) {
  place('tube', 0x2ca6b9, 0, 0.27, 0, 3.9, 0.4, 3.9)
  place('tube', 0xffcb32, 0, 0.52, 0, 3.78, 0.1, 3.78)
  place('tube', 0xf15152, 0, 1.08, 0, 0.23, 1.34, 0.23)
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2
    place(
      'tube',
      0xf15452,
      1.38 * Math.sin(a),
      1,
      1.38 * Math.cos(a),
      0.12,
      1,
      0.12,
    )
    place(
      'box',
      0xf15452,
      0.69 * Math.sin(a),
      1.44,
      0.69 * Math.cos(a),
      0.12,
      0.13,
      1.48,
      0,
      a,
    )
  }
}

export function park(m: Models, b: Block, p: Vector2) {
  tree(m, b, p, 3.57, 2.94, 1.08)
  tree(m, b, p, 2.87, -3.68, 0.87)
  m.at(b.x, 0, b.z - 3.11)
  m.contact(0, 0, 2.68, 1.11, 0.024)
  bench(m)
  for (let k = -2; k <= 2; k++) {
    m.at(b.x - 3.42 + k * 0.47, 0, b.z + 3.41 + 0.23 * (k % 2))
    m.place('leaf', 0x42b971, 0, 0.32, 0, 0.92, 0.75, 0.95)
    m.place(
      'leaf',
      k % 2 ? 0xfffaec : 0xff8272,
      0,
      0.61,
      0.18,
      0.35,
      0.35,
      0.35,
    )
  }
  m.at(b.x, 0, b.z, b.turn)
  m.contact(0, 0, 4.83, 4.83, 0.021)
  if (b.kind === 'fountain') fountain(m, b.jet, b.burst)
  else spinner(m)
}
