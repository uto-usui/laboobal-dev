import type { Models } from './models'
import type { Block } from './district'
import { half, shore } from './lanes'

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

function boat(m: Models, x: number, z: number) {
  m.at(x, 0.1, z, 0.18)
  m.place('egg', 0x276c78, 0, 0.12, 0, 2.61, 0.91, 5.78)
  m.place('egg', white, 0, 0.34, 0, 2.53, 0.68, 5.51)
  m.place('egg', 0xb76b38, 0, 0.51, 0, 2.16, 0.44, 4.9)
  for (const k of [-1, 0, 1])
    m.place('box', 0xffbe76, 0, 0.73, k * 1.17, 1.91, 0.12, 0.31)
  m.place('ring', 0xe65a37, 0.43, 0.88, 1.03, 0.9, 0.9, 0.64, Math.PI / 2)
}

export function water(m: Models, b: Block) {
  // 水路と岸を同じ折れ線で描く。木橋だけは岸の上まで延ばす。
  for (let k = 0; k < 18; k++) {
    const z = k * 2 - half
    const a = shore(b, z),
      c = shore(b, z + 2)
    const angle = Math.atan2(c - a, 2)
    const len = Math.hypot(2, c - a) + 0.11
    m.at(b.x + (a + c) / 2, 0, b.z + z + 1, angle)
    m.place('box', 0x5ac9c8, 0, 0.005, 0, 8, 0.026, len + 0.29)
    for (const s of [-1, 1]) {
      m.place('box', 0xd99b6e, s * 3.92, 0.057, 0, 0.44, 0.12, len)
      m.place('box', white, s * 4, 0.125, 0, 0.38, 0.07, len)
    }
    const offset = ((b.n >> k) & 7) - 3.5
    m.place(
      'box',
      0xb0e9d6,
      offset * 0.69,
      0.031,
      0,
      0.068,
      0.01,
      0.61 + (k % 3) * 0.32,
    )
  }
  m.at(b.x + b.bridge, 0, b.z + b.middle)
  const steel = b.crossing === 1
  const stone = b.crossing === 2
  const base = steel ? 0x367876 : stone ? 0xc38971 : 0x985f41
  m.place('box', base, 0, 0.047, 0, 9.8, 0.14, 3.62)
  for (let k = -10; k <= 10; k++)
    m.place(
      'box',
      steel ? 0x93c9b8 : stone ? 0xffd8a3 : k % 3 ? 0xe5ac75 : 0xe3a069,
      0.46 * k,
      0.133,
      0,
      0.435,
      0.092,
      3.49,
    )
  for (let k = -4; k <= 4; k += 2)
    for (const s of [-1, 1]) {
      m.place('tube', 0x405058, k, 0.48, 1.73 * s, 0.22, 1, 0.22)
      m.place('tube', 0xffbe42, k, 0.82, 1.73 * s, 0.23, 0.14, 0.23)
    }
  if (steel || stone) {
    for (const s of [-1, 1]) {
      if (steel) {
        m.place('box', base, 0, 1, 1.74 * s, 8.19, 0.12, 0.14)
        for (let k = -3; k <= 3; k += 2)
          for (const d of [-1, 1])
            m.place(
              'box',
              base,
              k,
              0.62,
              1.74 * s,
              2.05,
              0.09,
              0.092,
              0,
              0,
              d * 0.34,
            )
      } else {
        m.place('box', base, 0, 0.49, 1.74 * s, 8.14, 0.61, 0.32)
        m.place('box', white, 0, 0.81, 1.74 * s, 8.22, 0.12, 0.39)
      }
    }
  }
  if (b.landing) {
    for (const z of [-11, -7, -3, 1]) {
      const x = shore(b, z) - 4.17
      m.at(b.x + x, 0, b.z + z)
      m.place('tube', 0x405058, 0, 0.43, 0, 0.28, 0.86, 0.28)
      m.place('tube', 0xffbc4e, 0, 0.77, 0, 0.31, 0.13, 0.31)
      if (z === 1) continue
      for (const s of [-1, 1]) {
        const slope = (shore(b, z + 4) - shore(b, z)) / 4
        const dx = (2 + s) * slope
        m.place(
          'tube',
          0x9e6742,
          dx,
          0.54,
          2 + s,
          0.064,
          Math.hypot(2, 2 * slope, 0.3) + 0.025,
          0.064,
          Math.PI / 2 + s * -0.15,
          0,
          -Math.atan(slope),
        )
      }
    }
  }
  if (b.beach) {
    const z = b.middle > 0 ? -9 : 9
    boat(m, b.x + shore(b, z) - 1.03, b.z + z)
  }
}

export function paths(m: Models, b: Block) {
  m.at(b.x, 0, b.z)
  for (const { points, width } of b.lanes) {
    for (let k = 1; k < points.length; k++) {
      const { x, z } = points[k - 1],
        next = points[k]
      const dx = next.x - x,
        dz = next.z - z
      const angle = -Math.atan2(dz, dx)
      const length = Math.hypot(dx, dz)
      for (const side of [-1, 1]) {
        const d = side * (width / 2 + 0.126)
        m.place(
          'box',
          0xfff1d4,
          x + dx / 2 + d * Math.sin(angle),
          -0.06,
          z + dz / 2 + d * Math.cos(angle),
          length + 0.48,
          0.044,
          0.25,
          0,
          angle,
        )
      }
      const level = width === 3.25 ? -0.037 : -0.048
      const road =
        width === 3.25
          ? 0xd9c4af
          : [0xdfb69c, 0xe6d3a5, 0xcabfa1, 0xdfba9b, 0xd9baa0][b.district]
      m.place(
        'box',
        road,
        x + dx / 2,
        level,
        z + dz / 2,
        length + 0.14,
        0.048,
        width,
        0,
        angle,
      )
      m.place('tube', 0xfff1d4, x, -0.06, z, width + 0.5, 0.044, width + 0.5)
      m.place('tube', road, x, level, z, width, 0.048, width)
    }
  }
  for (let i = 0; i < 24; i++) {
    const x = ((b.n >> i) & 31) - 15.5,
      z = ((b.n >> ((i + 12) % 24)) & 31) - 15.5
    m.place(
      'box',
      i % 2 ? 0xf6d8ae : 0xffebbf,
      x,
      -0.052,
      z,
      0.68,
      0.013,
      0.33,
      0,
      (i % 4) * 0.38,
    )
  }
  // 街区の端に直線が出ないよう、芝生は大きさの異なる円を重ねる。
  if (b.district === 1 || b.district === 2) {
    for (const t of b.trees) {
      const r = t.kind === 1 ? 6.8 : 9.2
      m.place(
        'tube',
        b.district === 1 ? 0xc8dc8a : 0xbeda97,
        t.x,
        -0.061,
        t.z,
        r,
        0.025,
        r * 0.89,
      )
    }
  }
  if (b.canal) water(m, b)
}

export function landmark(m: Models, b: Block) {
  const x = b.x + b.px,
    z = b.z + b.pz
  m.at(x, 0, z)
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
  if (b.kind === 'tower') {
    m.place('bevel', white, 0, 3.53, 0, 3.26, 7.06, 3.12)
    m.place('tube', 0x428e84, 0, 6.28, 0, 3.5, 0.28, 3.5)
    m.place('point', 0xd97550, 0, 8, 0, 5.28, 2.42, 5.28, 0, 0.32)
    m.place('tube', 0x395664, 0, 5.22, 1.61, 1.92, 0.25, 1.92, Math.PI / 2)
    m.place('tube', white, 0, 5.22, 1.77, 1.67, 0.12, 1.67, Math.PI / 2)
    m.place('box', 0x395664, -0.21, 5.22, 1.86, 0.52, 0.09, 0.05)
    m.place('box', 0x395664, 0, 5.54, 1.86, 0.09, 0.68, 0.05)
  }
}

// 道端の花壇、荷車、物干しなどは小さなまとまりで置き、通りに余白を残す。
export function roadside(m: Models, b: Block) {
  const { place } = m
  m.at(b.x + b.spotX, 0, b.z + b.spotZ)
  m.contact(0, 0, 3.4, 1.65, 0.015)
  const wood = 0xa96748,
    blue = 0x337c92,
    red = 0xeb5c42
  if (b.spot === 0 || b.spot === 1 || b.spot === 8) {
    const wagon = b.spot === 8
    if (wagon) {
      for (const x of [-0.95, 0.95])
        for (const s of [-1, 1])
          place(
            'tube',
            0x4a4b50,
            x,
            0.36,
            s * 0.52,
            0.69,
            0.19,
            0.69,
            Math.PI / 2,
          )
    }
    place(
      'bevel',
      wagon ? blue : wood,
      0,
      wagon ? 0.8 : 0.38,
      0,
      2.97,
      0.68,
      1.12,
    )
    for (let k = -2; k <= 2; k++) {
      const y = (wagon ? 1.3 : 0.84) + 0.13 * Math.cos(k * 3)
      place(
        'leaf',
        b.spot === 0 ? 0x5aab60 : wagon ? 0xfeac38 : 0x74b97b,
        k * 0.5,
        y,
        0,
        0.8,
        0.83,
        0.87,
      )
      if (!wagon)
        place(
          'leaf',
          b.spot ? white : red,
          k * 0.5,
          y + 0.34,
          0.21,
          0.34,
          0.31,
          0.34,
        )
    }
  } else if (b.spot === 2 || b.spot === 3) {
    for (let i = -1; i < 2; i++) {
      const x = i * 0.97
      if (b.spot === 2) {
        place('tube', wood, x, 0.61, 0, 0.91, 1.22, 0.91)
        for (const y of [0.21, 1])
          place('tube', 0x4b5861, x, y, 0, 0.95, 0.11, 0.95)
      } else {
        place('bevel', i ? 0xc48752 : 0xb77239, x, 0.5, 0, 0.93, 1, 0.96)
        place('box', 0xf2b97d, x, 0.5, 0.49, 0.12, 1.11, 0.06, 0, 0, 0.71)
      }
    }
    place(
      'ring',
      b.spot === 2 ? red : 0xf1bc50,
      0.36,
      1.51,
      0.18,
      1,
      1,
      0.65,
      -0.54,
    )
  } else if (b.spot === 4 || b.spot === 5) {
    const clothes = b.spot === 5
    for (const x of [-1.52, 1.52])
      place('tube', wood, x, 1.33, 0, 0.13, 2.66, 0.13)
    place('tube', 0x564436, 0, 2.43, 0, 0.067, 3.12, 0.067, 0, 0, Math.PI / 2)
    for (let i = 0; i < 5; i++) {
      const c = [red, white, blue, 0xffba4b, white][i]
      if (clothes)
        place('box', c, (i - 2) * 0.57, 1.97, 0, 0.49, 0.94, 0.06, 0.07)
      else place('point', c, (i - 2) * 0.57, 2.07, 0, 0.54, 0.72, 0.05, Math.PI)
    }
  } else {
    for (const s of [-1, 1]) {
      place('box', wood, 1.18 * s, 0.74, 0, 0.16, 1.48, 0.22)
      place(
        'box',
        b.spot === 6 ? white : blue,
        0,
        1 + s * 0.24,
        0,
        3.03,
        0.21,
        0.14,
      )
    }
    if (b.spot === 6) place('ring', red, 0.47, 1.12, 0.17, 1.06, 1.06, 0.72)
    else
      for (let i = -1; i <= 1; i++)
        place('leaf', 0x65a565, i * 0.81, 0.4, 0.24, 0.96, 0.94, 0.92)
  }
}
