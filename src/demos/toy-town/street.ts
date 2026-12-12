import type { Vector2 } from 'three'
import { clamp, damp } from '../../shared/math'
import type { Models } from './models'
import { shop } from './shops'
import { park, tree, planter, postbox } from './garden'
import { fixtures, hasPost } from './fixtures'
import { toys, drawToy } from './toys'
import { neighbor, drawNeighbor } from './neighbors'

export const heading = Math.atan(0.5)
export const elevation = Math.PI / 4
export const size = 14

const shops = [
  'bread',
  'flowers',
  'books',
  'coffee',
  'donut',
  'ice',
  'market',
  'fountain',
  'carousel',
] as const
export type Kind = (typeof shops)[number]
const palettes = [
  [0xff5243, 0x00b89b, 0xffa718, 0x4184d7],
  [0x1fb9bf, 0x3579e2, 0x98cb45, 0xff997c],
  [0xffae22, 0xfc7244, 0xf35a85, 0x6b75bb],
  [0xc58be7, 0x7e84f1, 0xff87ac, 0x1dbf8a],
]
const paving = [0xffdcad, 0xffd8bc, 0xffe6b4, 0xffdfce]

function seed(i: number, j: number) {
  let n = Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ 0x2a452bc3
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  return (n ^ (n >>> 16)) >>> 0
}

// 交差点の四隅を決め、あとは区画ごとの種と、少し広い範囲で共有する配色で変化をつける。
export function plan(i: number, j: number) {
  const n = seed(i, j)
  const district = seed(Math.floor(i / 4), Math.floor(j / 4)) % 4
  const first = i === -1 && j === -1
  let kind: Kind = shops[n % shops.length]
  if (first) kind = 'bread'
  if (i === 0 && j === -1) kind = 'fountain'
  if (i === -1 && j === 0) kind = 'donut'
  if (i === 0 && j === 0) kind = 'coffee'
  if (i === 1 && j === -1) kind = 'flowers'
  if (i === 1 && j === 0) kind = 'market'
  if (i === -1 && j === -2) kind = 'books'
  if (i === 0 && j === -2) kind = 'ice'
  if (i === -2 && j === -1) kind = 'carousel'
  const accent = first ? 0xff503e : palettes[district][(n >>> 6) % 4]
  const round = kind === 'donut' || kind === 'ice'
  const garden = kind === 'fountain' || kind === 'carousel'
  const height = {
    bread: 3.25,
    books: 5.45,
    flowers: 3.2,
    coffee: 4.6,
    ice: 3.25,
    donut: 2.85,
    market: 2.45,
    carousel: 2.3,
    fountain: 1.65,
  }[kind]
  const width = kind === 'books' ? 1.95 : kind === 'market' ? 2.1 : 2.9
  return {
    i,
    j,
    n,
    kind,
    accent,
    round,
    garden,
    height,
    width,
    district,
    fixtures: fixtures(kind, n, width),
    toys: toys(i, j, n),
    animal: garden || first || n % 4 === 1 ? neighbor(!garden, n) : undefined,
    active: false,
    spin: 0,
    burst: 0,
    jet: 0,
    turn: 0,
    scale: 1,
    treeX: garden ? -3.45 : 3.94,
    treeZ: garden ? -2.9 : 2.87,
  }
}
export type Block = ReturnType<typeof plan> & { x: number; z: number }

function roof(block: Block, p: Vector2) {
  const x = block.x - p.x
  const z = block.z - p.y
  const w = block.width + 0.4
  const near = Math.max(
    (x - w) / Math.sin(heading),
    (z - 3.2) / Math.cos(heading),
  )
  const far = Math.min(
    (x + w) / Math.sin(heading),
    (z + 3.15) / Math.cos(heading),
  )
  // カメラ側の外壁沿いを歩くときは、足元にかすめるだけで屋根を下げない。
  if (near > far || far < 0.65) return 1
  return clamp(
    (0.73 + Math.max(0, near) * Math.tan(elevation)) / (block.height + 1.65),
    0.14,
    1,
  )
}

function ground({ place, at }: Models, b: Block) {
  at(b.x, 0, b.z)
  place('slab', 0xe89b74, 0, -0.11, 0, 11.24, 0.16, 11.24)
  place('slab', 0xfff2d8, 0, -0.045, 0, 11.18, 0.075, 11.18)
  place(
    'slab',
    b.garden ? 0x9bd96b : paving[b.district],
    0,
    -0.017,
    0,
    10.62,
    0.034,
    10.62,
  )
  // 交差点の二辺に横断歩道を置き、残りは石畳を見せる。
  for (let i = -1; i <= 1; i++) {
    place('box', 0xfff9e3, -7 + 0.81 * i, -0.059, 4.13, 0.49, 0.018, 1.37)
    place('box', 0xfff9e3, 4.13, -0.059, -7 + 0.81 * i, 1.37, 0.018, 0.49)
    place(
      'box',
      0xffd8ab,
      -7 + 0.8 * i,
      -0.063,
      -7,
      0.53,
      0.01,
      0.53,
      0,
      Math.PI / 4,
    )
  }
  for (let i = -3; i <= 3; i++) {
    place('box', 0xf5c1a1, i * 1.4, -0.005, 5.43, 0.038, 0.009, 0.26)
    place('box', 0xf5c1a1, 5.43, -0.005, i * 1.4, 0.26, 0.009, 0.038)
  }
  if (b.garden) {
    place('tube', 0xffdfae, 0, 0.005, 0, 7.75, 0.015, 7.75)
    for (let i = 0; i < 3; i++) {
      place('slab', 0xffedc6, -4.08 - i * 0.49, 0.01, 0, 0.41, 0.026, 1.36)
      place('slab', 0xffedc6, 0, 0.01, 4.08 + i * 0.49, 1.36, 0.026, 0.41)
    }
  } else {
    for (let i = 0; i < 12; i++) {
      const x = ((b.n >> (i % 4)) & 1) + 2.5 * Math.floor(i / 4) - 3.1
      const z = 3.33 + (i % 4) * 0.47
      place('box', i % 3 ? 0xffebc1 : 0xfbc496, x, 0.008, z, 0.79, 0.012, 0.36)
    }
  }
}

export function drawBlock(
  m: Models,
  b: Block,
  p: Vector2,
  dt: number,
  reduced: boolean,
  time: number,
) {
  ground(m, b)
  drawNeighbor(m, b, time, reduced)
  for (const toy of b.toys) drawToy(m, b, toy)
  tree(m, b, p, b.treeX, b.treeZ, b.garden ? 1.2 : 0.9)
  if (b.garden) {
    park(m, b, p)
    return
  }
  tree(m, b, p, -3.93, -2.51, 1.14)
  if (hasPost(b.kind, b.n)) postbox(m, b.x - 3.83, b.z + 3.95)
  planter(m, b.x + 2.52, b.z + 3.2, b.accent)
  const height = roof(b, p)
  b.scale = reduced ? height : damp(b.scale, height, 18, dt)
  m.at(b.x, 0, b.z)
  m.contact(0, 0, b.width * 2.9, 7.5)
  m.at(b.x, 0, b.z, 0, b.scale)
  shop(m, b)
}
