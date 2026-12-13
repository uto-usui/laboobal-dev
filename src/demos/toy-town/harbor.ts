import type { Models } from './models'
import type { Item } from './lanes'
import { postbox, bench } from './garden'

import { lamp, market, pot, bicycle, produce, fishTray } from './storefront'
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
  if (b.kind === 'planter') pot(m, 0, 0.019, 0, 0xff8a62, 0.86)
  if (b.kind === 'parasol') parasol(m, x, z, 0xea6048)
  if (b.kind === 'bench') {
    m.contact(0, 0, 2.78, 1.12)
    bench(m)
  }
  if (b.kind === 'bollard') {
    m.place('tube', 0x405058, 0, 0.42, 0, 0.33, 0.84, 0.33)
    m.place('tube', 0xffbc4e, 0, 0.64, 0, 0.346, 0.126, 0.346)
  }
  if (b.kind === 'wall') {
    m.place('bevel', 0xd1a375, 0, 0.41, 0, 3.6, 0.82, 0.44)
    m.place('bevel', white, 0, 0.86, 0, 3.68, 0.12, 0.51)
  }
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
  if (b.kind === 'stall') market(m, b.variant ?? 0)
  if (b.kind === 'lamp') lamp(m)
  if (b.kind === 'cycle') bicycle(m, 0, 0)
  if (b.kind === 'fish') fishTray(m)
  if (b.kind === 'fruit') {
    const y = b.variant ? 0.66 : 0
    if (b.variant) {
      m.place('bevel', 0x46867f, 0, 0.56, 0, 2.54, 0.23, 1.06)
      for (const side of [-1, 1]) {
        m.place('box', 0x7e5844, 1.46, 0.56, side * 0.34, 0.84, 0.11, 0.11)
        for (const end of [-1, 1]) {
          m.place(
            'spoke',
            0x405356,
            end * 0.76,
            0.37,
            side * 0.49,
            0.75,
            0.75,
            1.72,
          )
          m.place(
            'tube',
            0xc38754,
            end * 0.76,
            0.37,
            side * 0.49,
            0.67,
            0.092,
            0.67,
            Math.PI / 2,
          )
        }
      }
    }
    produce(m, -0.62, y, 0, 0xf9ab2f)
    produce(m, 0.62, y, 0, 0xb4c944)
  }
  if (b.kind === 'flowers') {
    pot(m, -0.82, 0, 0, 0xed7463, 0.87)
    pot(m, 0, 0, 0, 0xffedcc, 1.13)
    pot(m, 0.82, 0, 0, 0xf5ae38, 0.83)
  }
}
