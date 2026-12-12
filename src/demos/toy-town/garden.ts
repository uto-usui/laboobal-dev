import type { Vector2 } from 'three'
import type { Models } from './models'
import type { Block, Tree } from './district'

export function tree(m: Models, b: Block, p: Vector2, t: Tree) {
  const x = b.x + t.x,
    z = b.z + t.z
  const depth = (x - p.x) * 0.447 + (z - p.y) * 0.894
  const side = Math.abs((x - p.x) * 0.894 - (z - p.y) * 0.447)
  const sway = Math.sin(t.shake * 11) * t.shake * 0.21
  const height = t.h * (t.kind === 1 ? 1.29 : 1)
  const width = t.kind === 0 ? 2.56 : t.kind === 1 ? 1.57 : 3.43
  const length = t.kind === 1 ? height * 0.8 : t.kind === 0 ? 2.63 : 1.68
  const hidden = side < width / 2 + 0.38 && depth > 0 && depth < height + 0.35
  m.at(x, 0, z)
  m.contact(0, 0, 1.96, 1.64, 0.025)
  m.place(
    'tube',
    0x915c40,
    0,
    (height - length / 2) / 2,
    0,
    0.33,
    height - length / 2,
    0.33,
  )
  m.place(
    hidden ? 'canopy' : 'leaf',
    [0x6eb764, 0x318867, 0x419774][t.kind],
    sway,
    height - length / 2,
    0,
    width,
    length,
    width,
    0,
    0.4,
    -sway * 0.61,
  )
  if (t.shake > 0) {
    for (let k = 0; k < 3; k++) {
      const u = 1 - t.shake
      m.place(
        'leaf',
        k ? 0x92b94e : 0xf2973a,
        Math.sin(k * 2 + u * 3),
        0.1 + (height - length * 0.65) * (1 - u * u),
        Math.cos(k * 2) + u,
        0.2 * t.shake + 0.07,
        0.07,
        0.26,
        0,
        u * 7,
        k + u * 5,
      )
    }
  }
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

export function bench({ place }: Models) {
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

export function park(m: Models, b: Block) {
  const x = b.x + b.px,
    z = b.z + b.pz
  m.at(x, 0, z)
  m.place('tube', 0xffe1b2, 0, -0.011, 0, 8.64, 0.042, 8.64)
  m.at(x, 0, z - 3.11)
  m.contact(0, 0, 2.68, 1.11, 0.029)
  bench(m)
  m.at(x, 0, z, b.turn)
  m.contact(0, 0, 4.83, 4.83, 0.024)
  if (b.kind === 'fountain') fountain(m, b.jet, b.burst)
  else spinner(m)
}
