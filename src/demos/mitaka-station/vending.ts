import type { Box } from './boxes'
import { surface, type Coating } from './finishes'
import {
  eastDrinks,
  eastPost,
  westDrinks,
  platformPart,
  type Block,
} from './layout'

// 駅舎の白い壁に使うタイル目地の対象から、塗装面を外す。
const paint = 0xd2d4d2
const steel = surface(0xaeb2ae, 'metal')
const black = 0x22252b
const rubber = 0x10151a

// 正面から見て右を +x、手前を +z とする。幅広の区画は右の回収箱まで含む。
export function vendingPositions(b: Block) {
  if (b === eastDrinks)
    return [
      { x: b.x, z: b.z + 1, scale: 0.92, east: true, side: 1, bin: false },
      { x: b.x, z: b.z - 1.1, scale: 0.74, east: true, side: 1, bin: false },
    ]
  const side = b.z > 0 ? -1 : 1
  const bin = b.w >= 1.62
  return [
    {
      x: b.x - (bin ? 0.21 * side : 0),
      z: b.z,
      scale: 1,
      east: b === westDrinks || platformPart(b),
      side,
      bin,
    },
  ]
}

export const shelfX = -0.075
export const shelfY = 0.926
export const pitch = 0.28
export const productX = (i: number) => shelfX + (i - 4.5) * 0.091
export const openings = [1.18, 0.981]

export function vending(box: Box, b: Block) {
  if (b === eastDrinks) {
    const { x, z } = b
    const post = eastPost
    box(post.x, post.h / 2, z, post.w, post.h, post.d, 0xd1cdc1, 0, 0, 'post')
    box(
      post.x,
      0.44,
      z,
      post.w + 0.028,
      0.88,
      post.d + 0.028,
      0x947b68,
      0,
      0,
      'post',
    )
    box(x - 0.43, 0.932, z, 0.05, 1.79, 3.09, 0xbebbb6)
    box(x - 0.397, 0.122, z, 0.028, 0.073, 3.08, steel)
    // 2番線側の細い機体の隣。扉の縁と投入口の内側を別々に立ち上げる。
    const center = z - 0.444
    for (const side of [-1, 1]) {
      box(x, 0.028, center + side * 0.122, 0.879, 0.056, 0.116, black)
      box(
        x + 0.39,
        0.94,
        center + side * 0.186,
        0.034,
        1.68,
        0.018,
        surface(0xbfc4c1, 'metal'),
      )
    }
    box(x, 0.932, center, 0.767, 1.723, 0.39, steel)
    box(
      x + 0.384,
      0.94,
      center,
      0.019,
      1.665,
      0.356,
      surface(0xbfc4c1, 'metal'),
    )
    box(x + 0.399, 0.47, center, 0.009, 0.528, 0.012, 0xe5e4df)
    for (const [i, y] of [1.17, 1.049, 0.946].entries()) {
      const d = [0.115, 0.093, 0.076][i]
      box(
        x + 0.398,
        y,
        center,
        d + 0.017,
        0.013,
        d + 0.017,
        surface(0x869ba7, 'metal'),
        Math.PI / 2,
        0,
        'post',
      )
      box(x + 0.405, y, center, d, 0.009, d, rubber, Math.PI / 2, 0, 'post')
      box(
        x + 0.411,
        y + 0.006,
        center,
        d - 0.021,
        0.005,
        d - 0.021,
        0x05060a,
        Math.PI / 2,
        0,
        'post',
      )
    }
  }
  for (const pos of vendingPositions(b)) machine(box, b, pos)
}

function machine(
  box: Box,
  b: Block,
  { x, z, side, bin, scale, east }: ReturnType<typeof vendingPositions>[number],
) {
  // 本体の金具と展示窓を同じ軸で回す。東向きでは正面から見て右が北（-z）。
  const part: Box = (
    u,
    v,
    w,
    width,
    h,
    d,
    color,
    tilt = 0,
    cross = 0,
    shape,
  ) =>
    east
      ? box(
          x + w,
          b.bottom + v,
          z - u * scale,
          d,
          h,
          width * scale,
          color,
          -cross,
          tilt,
          shape,
        )
      : box(
          x + side * u,
          b.bottom + v,
          z + side * w,
          width,
          h,
          d,
          color,
          tilt * side,
          cross * side,
          shape,
        )
  function disc(
    u: number,
    v: number,
    w: number,
    diameter: number,
    depth: number,
    color: Coating,
  ) {
    part(u, v, w, diameter, depth, diameter, color, 0, Math.PI / 2, 'post')
  }
  function feet(u: number, span: number, depth: number) {
    for (const s of [-1, 1]) {
      const at = u + s * span
      part(at, 0.008, 0, 0.176, 0.016, depth * 2 + 0.19, black)
      for (const t of [-1, 1]) {
        part(at, 0.028, depth * t, 0.09, 0.024, 0.09, rubber, 0, 0, 'post')
        part(at, 0.062, depth * t, 0.046, 0.044, 0.046, steel, 0, 0, 'post')
        part(at, 0.079, depth * t, 0.071, 0.016, 0.071, black, 0, 0, 'post')
      }
    }
  }
  feet(0, 0.499, 0.35)
  part(0, 0.093, 0, 1.17, 0.024, 0.78, black)
  part(0, 0.945, -0.098, 1.18, 1.68, 0.604, paint)
  part(0, 0.945, 0.212, 1.182, 1.674, 0.018, 0x575d5c)
  part(0, 0.945, 0.245, 1.192, 1.68, 0.052, paint)
  part(0, 0.505, 0.32, 1.192, 0.8, 0.104, paint)
  part(0, 1.76, 0.321, 1.192, 0.05, 0.106, paint)
  part(-0.574, 1.32, 0.321, 0.044, 0.83, 0.106, paint)
  part(0.499, 1.32, 0.321, 0.194, 0.83, 0.106, paint)
  for (const s of [-1, 1]) {
    part(shelfX + s * 0.464, 1.32, 0.338, 0.026, 0.83, 0.098, steel)
    part(shelfX + s * 0.473, 1.32, 0.38, 0.013, 0.83, 0.033, paint)
    part(s * 0.593, 1.01, -0.097, 0.01, 1.43, 0.529, steel)
  }
  if (b.bottom === 0 && !east)
    part(shelfX, 1.789, 0.392, 0.866, 0.102, 0.033, black)
  for (let j = 0; j < 3; j++) {
    const y = shelfY + j * pitch
    part(shelfX, y, 0.335, 0.924, 0.057, 0.126, paint)
    part(shelfX, y - 0.027, 0.36, 0.924, 0.006, 0.072, steel)
    for (let i = 0; i < 10; i++) {
      const at = productX(i)
      disc(at, y, 0.402, 0.049, 0.011, steel)
      disc(at, y, 0.41, 0.04, 0.01, black)
      disc(at, y, 0.416, 0.031, 0.004, j === 0 && i === 1 ? 0x791d18 : 0x354354)
    }
  }

  // 操作部。硬貨返却レバーは投入口から左下へ延びている。
  part(0.46, 0.845, 0.389, 0.181, 0.094, 0.036, black, 0.2, 0, 'round')
  disc(0.506, 0.856, 0.417, 0.092, 0.046, black)
  disc(0.506, 0.856, 0.44, 0.068, 0.009, steel)
  disc(0.506, 0.856, 0.446, 0.045, 0.006, 0x666965)
  part(0.506, 0.856, 0.451, 0.006, 0.036, 0.004, rubber)
  disc(0.455, 0.836, 0.421, 0.038, 0.025, steel)
  part(0.427, 0.822, 0.437, 0.083, 0.017, 0.02, 0xeaae38, 0.42, 0, 'round')
  part(0.298, 0.797, 0.391, 0.126, 0.119, 0.035, steel)
  part(0.298, 0.805, 0.411, 0.113, 0.088, 0.011, black)
  part(0.298, 0.791, 0.423, 0.105, 0.021, 0.025, rubber)
  part(0.298, 0.778, 0.431, 0.097, 0.006, 0.012, 0x6edfa4)
  part(0.09, 0.861, 0.381, 0.15, 0.045, 0.015, black)
  part(0.09, 0.736, 0.396, 0.156, 0.173, 0.051, 0x242932, 0, 0, 'round')
  part(0.09, 0.782, 0.425, 0.13, 0.051, 0.014, 0x84f4f6)
  disc(0.09, 0.709, 0.427, 0.094, 0.017, 0x728080)
  disc(0.09, 0.709, 0.436, 0.082, 0.005, 0x222c38)
  disc(0.515, 1.025, 0.38, 0.04, 0.014, steel)
  part(0.496, 1.331, 0.379, 0.115, 0.089, 0.014, black)
  part(0.496, 1.331, 0.387, 0.098, 0.071, 0.005, 0x495356)
  part(0.515, 1.025, 0.388, 0.004, 0.018, 0.003, black)
  // 取り出し口の奥に傾いたフラップと下端の指掛け。
  part(-0.133, 0.461, 0.378, 0.669, 0.208, 0.012, steel)
  part(-0.133, 0.461, 0.386, 0.643, 0.19, 0.009, rubber)
  part(-0.133, 0.485, 0.399, 0.627, 0.125, 0.009, 0x68747a, 0, 0.105)
  part(-0.133, 0.423, 0.395, 0.627, 0.014, 0.026, steel)
  part(-0.133, 0.369, 0.402, 0.658, 0.019, 0.055, 0x343d46, 0, 0, 'round')
  part(0.467, 0.409, 0.383, 0.111, 0.103, 0.02, steel, 0, 0, 'round')
  part(0.467, 0.411, 0.397, 0.089, 0.074, 0.014, rubber)
  part(0.467, 0.374, 0.405, 0.082, 0.012, 0.014, 0xdd9e34)

  if (!bin) return
  feet(0.82, 0.101, 0.304)
  part(0.82, 0.94, 0, 0.4, 1.713, 0.728, black)
  part(0.82, 0.943, 0.369, 0.383, 1.68, 0.018, 0x292933)
  part(0.82, 0.103, 0.008, 0.406, 0.027, 0.749, steel)
  part(0.82, 0.443, 0.38, 0.149, 0.598, 0.013, 0x45474a, 0, 0, 'round')
  disc(0.663, 0.903, 0.384, 0.024, 0.012, steel)
  for (const [i, y] of openings.entries()) {
    const d = i === 0 ? 0.135 : 0.109
    disc(0.814, y, 0.381, d + 0.018, 0.009, steel)
    disc(0.814, y, 0.387, d, 0.007, rubber)
    disc(0.814, y + 0.006, 0.391, d - 0.019, 0.003, 0x070910)
  }
}

// 南壁の自販機の左にあるラック。上段は斜めの受け、下段には縦に仕切りがある。
export function leafletRack(box: Box, b: Block) {
  const { x, z, bottom } = b
  box(x, bottom + 0.052, z, 0.481, 0.085, 0.423, steel)
  box(x, bottom + 0.555, z + 0.196, 0.476, 1.069, 0.041, paint)
  box(x, bottom + 0.866, z - 0.068, 0.451, 0.331, 0.034, 0x584d43, 0.0, -0.43)
  for (const side of [-1, 1]) {
    box(x + side * 0.231, bottom + 0.475, z, 0.027, 0.912, 0.422, paint)
    box(
      x + side * 0.232,
      bottom + 0.961,
      z,
      0.029,
      0.401,
      0.183,
      paint,
      0,
      0.39,
    )
  }
  for (let i = 0; i < 9; i++) {
    const at = x - 0.19 + 0.0475 * i
    box(at, bottom + 0.391, z - 0.188, 0.012, 0.665, 0.023, paint)
    if (i >= 4)
      box(
        at + 0.014,
        bottom + 0.351,
        z - 0.111,
        0.034,
        0.45 + 0.072 * (i % 2),
        0.101,
        0xd9d3ca,
      )
  }
  for (const y of [0.119, 0.652, 0.726])
    box(x, bottom + y, z - 0.204, 0.472, 0.018, 0.024, steel)
  for (const k of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const at = x + k * 0.105,
        top = bottom + 0.787 + 0.097 * i
      box(
        at,
        top,
        z - 0.149 + 0.045 * i,
        0.187,
        0.185,
        0.023,
        [0x677b92, 0xa36c68, 0x425f72][(i + k + 2) % 3],
        0,
        0.41,
      )
      box(
        at,
        top + 0.031,
        z - 0.154 + 0.045 * i,
        0.134,
        0.017,
        0.022,
        0xf7ead4,
        0,
        0.41,
      )
      box(at, top - 0.041, z - 0.19 + 0.045 * i, 0.208, 0.032, 0.044, steel)
    }
}
