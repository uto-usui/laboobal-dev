import type { Models } from './models'
import type { Block, Tree } from './district'

const canopies = ['round', 'cypress', 'pine'] as const
export function tree(m: Models, t: Tree, ox = 0, oz = 0) {
  const x = ox + t.x,
    z = oz + t.z
  // 同じ種類でも、背と向きを一本ずつ変える。
  const own = Math.abs(Math.sin(t.x * 3.1 + t.z * 5.7))
  const sway = Math.sin(t.shake * 11) * t.shake * 0.21
  const height = t.h * [1, 1.36, 1.24][t.kind] * (0.92 + own * 0.2)
  const width = [2.85, 1.5, 3.7][t.kind] * (0.94 + own * 0.14)
  const length = [2.5, height * 0.86, 1.72][t.kind]
  const crown = height - length * 0.42
  m.at(x, 0, z, own * 6)
  m.contact(0, 0, 0.8, 0.8, 0.03)
  m.detailLayer(true)
  const bark = [0x8d5a40, 0x7c4c3a, 0x9a5f45][t.kind]
  m.place('tube', bark, 0, crown / 2, 0, 0.26, crown, 0.26)
  m.place('cone', bark, 0, 0.12, 0, 0.62, 0.3, 0.62, Math.PI)
  if (t.kind === 2)
    for (const s of [-1, 1])
      m.place(
        'tube',
        bark,
        s * 0.38,
        crown - 0.42,
        0,
        0.13,
        1.16,
        0.13,
        0,
        0,
        -s * 0.76,
      )
  m.detailLayer(false)
  m.place(
    canopies[t.kind],
    [
      own > 0.5 ? 0x7fae4e : 0x8fb556,
      own > 0.5 ? 0x3f8060 : 0x4a8a5c,
      own > 0.5 ? 0x4c9468 : 0x5a9c66,
    ][t.kind],
    sway,
    crown,
    0,
    width,
    length,
    width,
    0,
    0,
    -sway * 0.61,
  )
  if (!t.kind)
    for (let k = 0; k < 9; k++) {
      // 葉の外側に散らした実。
      const a = k * 2.4 + own * 5,
        h = 0.36 - k * 0.09,
        r = 0.8 * Math.sqrt(Math.max(0, 0.25 - h * h * 0.9))
      m.place(
        'egg',
        k % 3 ? 0xffc93e : 0xf6a63a,
        sway + Math.cos(a) * r * width,
        crown + h * length,
        Math.sin(a) * r * width,
        0.25,
        0.29,
        0.25,
      )
    }
  if (t.shake > 0) {
    for (let k = 0; k < 9; k++) {
      const u = 1 - t.shake,
        fall = Math.min(1, u * (0.9 + (k % 4) * 0.2))
      const a = k * 2.1 + u * 2.4
      m.place(
        'leaf',
        [0x9cc052, 0xf2a93a, 0x5b9c56][k % 3],
        Math.sin(a) * (0.5 + 0.3 * (k % 3)) + u * 0.7,
        0.06 + (height - length * 0.7) * (1 - fall * fall),
        Math.cos(a) * (0.5 + 0.25 * (k % 4)),
        0.2 * Math.min(1, t.shake * 4),
        0.03,
        0.12,
        u * 5 + k,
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
  place('pool', 0x5fc4d0, 0, 0.7, 0, 3.8, 0.06, 3.8)
  place('tube', 0xffedc0, 0, 1, 0, 0.63, 0.65, 0.63)
  place('cone', 0xfffbda, 0, 1.45, 0, 1.78, 0.42, 1.78)
  place('pool', 0x5fc4d0, 0, 1.67, 0, 1.54, 0.06, 1.54)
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

export function park(m: Models, b: Block, area: Block['parks'][number]) {
  const x = b.x + area.px,
    z = b.z + area.pz
  m.at(x, 0, z)
  m.at(x, 0, z, area.turn)
  m.contact(0, 0, 4.83, 4.83, 0.024)
  if (area.kind === 'fountain') fountain(m, area.jet, area.burst)
  else spinner(m)
}
