import type { Models } from './models'
import type { Item } from './lanes'
import { postbox, bench } from './garden'

const white = 0xfff3d5
export function parasol(m: Models, x: number, z: number, c: number) {
  m.at(x, 0, z)
  m.contact(0, 0, 2, 2)
  m.place('tube', 0x784740, 0, 1, 0, 0.1, 2, 0.1)
  m.place('tube', white, 0, 0.86, 0, 1.43, 0.14, 1.43)
  for (const s of [-1, 1]) {
    m.place('tube', 0x9b5b39, 0.78 * s, 0.33, 0.55, 0.18, 0.68, 0.18)
    m.place('tube', 0xd38445, 0.78 * s, 0.64, 0.55, 0.6, 0.13, 0.6)
  }
  for (let i = 0; i < 6; i++)
    m.place(
      'panel',
      i % 2 ? c : white,
      0,
      2.22,
      0,
      3.25,
      1.18,
      3.25,
      0,
      (i * Math.PI) / 3,
    )
  m.place('tube', 0x995342, 0, 2.85, 0, 0.11, 0.23, 0.11)
}

export function landmark(m: Models, b: Item, x: number, z: number) {
  m.at(x, 0, z, b.angle)
  if (b.kind === 'post') postbox(m, x, z)
  if (b.kind === 'parasol') parasol(m, x, z, 0xea6048)
  if (b.kind === 'bench') {
    m.contact(0, 0, 2.78, 1.12)
    bench(m)
  }
  if (b.kind === 'bollard') {
    m.place('tube', 0x405058, 0, 0.42, 0, 0.33, 0.84, 0.33)
    m.place('tube', 0xffbc4e, 0, 0.78, 0, 0.34, 0.12, 0.34)
  }
  if (b.kind === 'wall') m.place('bevel', 0xd1a375, 0, 0.41, 0, 3.6, 0.82, 0.44)
  if (b.kind === 'step')
    for (let k = 0; k < 3; k++)
      m.place(
        'box',
        0xebc598,
        0,
        0.145 * (3 - k),
        (k - 1) * 0.48,
        3.04,
        0.29 * (3 - k),
        0.48,
      )
  if (b.kind === 'deck') {
    m.place('box', 0xb17850, 0, 0.63, 0, 2.95, 1.26, 1.91)
    m.place('bevel', 0xce6048, 0, 1.34, 0, 3.08, 0.14, 2.06)
  }
  if (b.kind === 'stall') {
    m.place('bevel', 0xb37849, 0, 0.56, 0, 4.2, 1.1, 2.91)
    for (const s of [-1, 1])
      m.place('tube', 0x834533, s * 1.88, 1.63, 0, 0.16, 1.96, 0.16)
    for (let i = -4; i <= 4; i++)
      m.place(
        'box',
        i % 2 ? 0xe15c43 : white,
        i * 0.52,
        2.61,
        0,
        0.52,
        0.2,
        3.28,
        0.18,
      )
    for (let i = -2; i <= 2; i++)
      for (const s of [-1, 0, 1])
        m.place(
          'leaf',
          [0xfa6848, 0xffb133, 0x90be46][s + 1],
          i * 0.76,
          1.23,
          s * 0.8,
          0.7,
          0.72,
          0.7,
        )
  }
}
