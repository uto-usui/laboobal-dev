import type { Vector2 } from 'three'
import { clamp, damp } from '../../shared/math'
import type { Models } from './models'

export const heading = Math.atan(0.5)
export const elevation = Math.PI / 4

export const size = 14
const white = 0xfff5dc
const dark = 0x344964
const glass = 0x477494
const colors = [0xff6054, 0x29baa6, 0xffb62f, 0x5686ec, 0xe577ad]

export function plan(i: number, j: number) {
  let n = Math.imul(i, 73856093) ^ Math.imul(j, 19349663)
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  n = (n ^ (n >>> 16)) >>> 0
  const bakery = i === -1 && j === -1
  const park = !bakery && ((i === 0 && j === -1) || n % 5 === 2)
  return {
    i,
    j,
    park,
    accent: bakery ? colors[0] : colors[(n >>> 4) % colors.length],
    height: bakery ? 3.3 : 2.7 + (n % 4) * 0.48,
    bakery: bakery || n % 3 === 1,
    scale: 1,
  }
}
export type Block = ReturnType<typeof plan> & { x: number; z: number }

// 目の高さからカメラへ伸びる線が壁を通る手前で、建物を低くする。
function roof(block: Block, p: Vector2) {
  const x = block.x - p.x
  const z = block.z - p.y
  const near = Math.max(
    (x - 3.3) / Math.sin(heading),
    (z - 3.15) / Math.cos(heading),
  )
  const far = Math.min(
    (x + 3.3) / Math.sin(heading),
    (z + 3.15) / Math.cos(heading),
  )
  if (near > far || far < 0) return 1
  return clamp(
    (0.28 + Math.max(0, near) * Math.tan(elevation)) / (block.height + 1.45),
    0.08,
    1,
  )
}

function shop(m: Models, b: Block) {
  const { place, at } = m
  const { height: h, accent: c } = b
  at(b.x, 0, b.z, 0, b.scale)
  place('box', b.bakery ? 0xffda85 : 0xffefcd, 0, h / 2, 0, 5.8, h, 5.35)
  place('box', c, 0, h, 0, 6.09, 0.33, 5.64)
  place('box', white, 0, h + 0.19, 0, 5.78, 0.09, 5.33)
  place('box', dark, -1.65, 1.08, 2.68, 1.29, 2.16, 0.09)
  place('box', glass, -1.65, 1.32, 2.74, 1.07, 1.43, 0.05)
  place('egg', 0xffba27, -1.2, 0.96, 2.8, 0.14, 0.14, 0.14)
  for (let i = 0; i < 3; i++) {
    place('box', glass, -0.37 + i * 1.09, 1.35, 2.7, 0.97, 1.36, 0.08)
    place('box', glass, 2.92, 1.39, i * 1.46 - 1.46, 0.08, 1.43, 1.2)
  }
  place('box', c, 0.73, 0.62, 2.78, 3.39, 0.18, 0.34)
  for (let i = -5; i <= 5; i++) {
    const stripe = i % 2 ? c : white
    place('box', stripe, i * 0.48, 2.39, 3.04, 0.48, 0.135, 1, 0.35)
    place('box', stripe, i * 0.48, 2.137, 3.493, 0.48, 0.23, 0.11)
  }
  if (b.bakery) {
    place('egg', 0xc46221, 0, h + 0.67, 1.44, 3.12, 1.28, 1.38, 0, 0.13, 0.18)
    for (let i = -1; i <= 1; i++)
      place(
        'egg',
        0xffda89,
        i * 0.64,
        h + 1.286 + i * 0.121 - Math.abs(i) * 0.06,
        1.48,
        0.2,
        0.17,
        0.72,
        0,
        0.42,
        0.19,
      )
  }
}

function tree({ place, contact }: Models, x: number, z: number, s: number) {
  contact(x, z, 1.4 * s, 1.35 * s)
  place('tube', 0xa06145, x, 0.81 * s, z, 0.29 * s, 1.63 * s, 0.29 * s)
  place(
    'leaf',
    0x3eb783,
    x,
    2.05 * s,
    z,
    2.21 * s,
    2.48 * s,
    2.13 * s,
    0.38,
    0.18,
  )
}

export function drawBlock(
  m: Models,
  b: Block,
  p: Vector2,
  dt: number,
  reduced: boolean,
) {
  const { place, at } = m
  at(b.x, 0, b.z)
  place('box', 0xf7dbb0, 0, -0.105, 0, 9.6, 0.21, 9.6)
  for (let i = -2; i <= 2; i++) {
    place('box', white, -7 + 0.74 * i, -0.058, 3.94, 0.43, 0.015, 1.24)
    place('box', white, 3.94, -0.058, -7 + 0.74 * i, 1.24, 0.015, 0.43)
  }
  for (let i = -1; i <= 1; i++) {
    place('box', white, -7, -0.058, i * 1.55 - 0.62, 0.08, 0.015, 0.85)
    place('box', white, i * 1.55 - 0.62, -0.058, -7, 0.85, 0.015, 0.08)
  }
  if (b.park) {
    place('box', 0x9bd881, 0, 0.02, 0, 7.77, 0.06, 7.77)
    tree(m, -1, -1, 1.33)
    tree(m, 2, 1, 0.93)
    tree(m, -2.57, 2, 1.04)
  } else {
    tree(m, 3.83, 3, 0.74)
    const height = roof(b, p)
    b.scale = reduced ? height : damp(b.scale, height, 18, dt)
    shop(m, b)
  }
}
