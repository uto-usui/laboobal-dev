import { posts } from './story-festival'
import { studio } from './story-studio'
import type { bicycle } from './storefront'
import type { Town } from './town'
import type { Models } from './models'
import type { View } from './street'
import type { Scene } from './story'
import type { Block, plan } from './district'
import type { contains, Point, waterfront } from './lanes'
import { room, terrain, type Obstacle } from './story-route'

export type Site = Point & {
  /** 台本の place の書き出し。 */
  name: string
  spots?: [number, number][]
  display?: Point
  /** 建物の中に隠れるところと、そこへまっすぐ入れる外側の点。x と z からの差で書く。 */
  inside?: { mouth: Point; hide: Point }
  /** 街の家並みを空けて建てる店。街に元からある店の前で話すなら要らない。 */
  shop?: {
    /** 立ち位置から建物の中心まで。 */
    z: number
    /** ぶつかる壁の中心と、奥行きの半分。 */
    wall: { z: number; d: number; x?: number; w?: number }
    extension?: boolean
    draw: (m: Models, x: number, z: number, bike: typeof bicycle) => void
  }
  /** 店の前に描く物のうち、歩く人がよけるもの。 */
  props?: Obstacle[]
}
export const station: Site = {
  name: '駅',
  x: -16.4,
  z: -3.28,
  // 改札の左の列を通る。
  inside: { mouth: { x: -1.63, z: -0.62 }, hide: { x: -1.63, z: -3.5 } },
  props: [
    { x: -2.12, z: -1.5, r: 0.85 },
    { x: -1.14, z: -1.5, r: 0.85 },
    { x: -0.16, z: -1.5, r: 0.85 },
    { x: 1.72, z: -1.08, r: 1 },
  ],
  shop: {
    z: -3.6,
    wall: { z: -3.6, d: 2.12 },
    draw(m, x, z, bike) {
      apron(m)
      depot(m)
      m.at(x + 1.72, 0, z + 2.52, -0.12)
      m.stretch(0.79, 0.79, 0.79)
      bike(m, 0, 0)
    },
  },
}
export const archPosts = posts(station)
const photographer: Site = {
  name: '写真館',
  x: -10.42,
  z: -3.06,
  display: { x: -0.28, z: -1.65 },
  spots: [
    [-1.18, 0.12],
    [1.02, -0.08],
  ],
  inside: { mouth: { x: 1.84, z: -0.76 }, hide: { x: 1.84, z: -3.49 } },
  shop: {
    z: -2.05,
    wall: { x: 0.36, z: -2.05, w: 2.08, d: 0.54 },
    extension: true,
    draw: studio,
  },
}
const locations: Site[] = [
  photographer,
  station,
  {
    name: '印刷屋',
    x: 24.55,
    z: -3.28,
    shop: {
      z: -3.6,
      wall: { z: -3.6, d: 2.12 },
      draw(m) {
        apron(m)
        printing(m)
      },
    },
  },
  {
    name: 'クリーニング',
    inside: { mouth: { x: 1.84, z: 0.68 }, hide: { x: 1.84, z: 6 } },
    x: 25.42,
    z: 2.96,
    shop: {
      z: 3.6,
      wall: { z: 4.6, d: 3.12 },
      draw(m, x, z) {
        m.at(x, 0, z + 1.34)
        cleaners(m)
        m.at(x, 0, z)
        counter(m)
      },
    },
  },
]

export function locationsFor(scene: Pick<Scene, 'place'>) {
  const site = locations.find((s) => scene.place.startsWith(s.name))
  if (!site) throw new Error(`場所が決まっていない: ${scene.place}`)
  return site
}

export function streets(
  town: Pick<Town, 'blocks' | 'size' | 'origin'>,
  bike: typeof bicycle,
) {
  const seen = new WeakSet<object>()
  /** 土地に店の間口を空け、店の壁を足す。 */
  function clear(
    b: Pick<
      Block,
      'i' | 'j' | 'trees' | 'items' | 'fixtures' | 'population' | 'ground'
    >,
  ) {
    for (const site of locations) {
      const { shop } = site
      if (!shop) continue
      const x = site.x - b.i * town.size
      const top = site.z - b.j * town.size
      const z = top + shop.z
      const reach = town.size / 2 + 5
      if (Math.abs(x) > reach || Math.abs(z) > reach) continue
      // 写真館はカフェ隣の家に増築するので、左の玄関と元の壁を残す。
      if (!shop.extension) {
        const vacant = (point: Point) =>
          Math.abs(point.x - x) > 2.77 || Math.abs(point.z - z) > 4.35
        // 公園の向かいを歩く人はネリダの店の手前で折り返す。
        for (const a of b.population)
          if (a.role === 'shopper' && Math.abs(a.base.z - top) < 1)
            a.range = Math.min(
              a.range,
              Math.max(0, Math.abs(x - a.base.x) - 2.5),
            )
        // 店が後から建つので、敷石にかかる芝だけ描画用の控えを作り直す。
        b.ground.surfaces = b.ground.surfaces.map((s) =>
          s.kind === 2 && s.poly.some((p) => !vacant(p))
            ? { ...s, plant: vacant }
            : s,
        )
        b.trees = b.trees.filter(vacant)
        b.items = b.items.filter((o) => vacant(o.p))
        b.fixtures = b.fixtures.filter(vacant)
      }
      if (Math.abs(x) < town.size / 2 && Math.abs(z) < town.size / 2)
        b.fixtures.push({
          x: x + (shop.wall.x ?? 0),
          z: top + shop.wall.z,
          w: shop.wall.w ?? 2.48,
          d: shop.wall.d,
          r: 0,
          angle: 0,
          top: 6,
        })
    }
  }
  const decorated = new WeakSet<object>()
  function prepare(festival = false) {
    for (const b of town.blocks) {
      if (!seen.has(b.ground)) {
        seen.add(b.ground)
        clear(b)
      }
      if (festival && !decorated.has(b.ground)) {
        decorated.add(b.ground)
        for (const post of archPosts) {
          const x = post.x - b.i * town.size,
            z = post.z - b.j * town.size
          if (Math.abs(x) < town.size / 2 && Math.abs(z) < town.size / 2)
            b.fixtures.push({ x, z, r: post.r, w: 0, d: 0, angle: 0, top: 4 })
        }
      }
    }
  }
  function build(m: Models, view: View) {
    for (const site of locations) {
      const { shop } = site
      if (!shop) continue
      const x = site.x - town.origin.x * town.size
      const z = site.z - town.origin.y * town.size + shop.z
      if (!view.sees(x, z, 7, 9, 5)) continue
      m.at(x, 0, z)
      m.contact(0, 0, 5.1, 4.3)
      shop.draw(m, x, z, bike)
    }
  }
  return { prepare, clear, build }
}

/** 街のコードから受け取る関数。物語の側から読むと、初めの読み込みが分かれて増える。 */
export type Tools = {
  bicycle: typeof bicycle
  plan: typeof plan
  contains: typeof contains
  waterfront: typeof waterfront
}

/** 店の間口まで含めた、街全体の歩きやすさ。 */
export function footpaths(
  size: number,
  { plan, contains, waterfront }: Omit<Tools, 'bicycle'>,
  clear: ReturnType<typeof streets>['clear'],
) {
  return terrain(
    size,
    (i, j) => {
      const b = plan(i, j)
      clear(b)
      const still: Obstacle[] = [
        ...b.population.filter((a) => !a.range && a.role !== 'boat'),
        ...b.toys.filter((t) => t.kind !== 'mat'),
      ].map(({ x, z }) => ({ x, z, r: 0.3 }))
      return {
        solids: [
          ...b.fixtures,
          ...still.map((o) => ({ ...o, w: 0, d: 0, top: 2, angle: 0 })),
        ],
        walks: b.ground.surfaces.filter((s) => s.edge).map((s) => s.poly),
        lanes: b.population
          .filter((a) => a.range && a.role !== 'boat')
          .map((a) => ({
            x: a.base.x,
            z: a.base.z,
            w: a.range,
            d: 0.05,
            r: 0,
            top: 0,
            angle: a.angle,
          })),
        crossings: b.ground.details
          .filter((d) => d.kind === 'crossing')
          .map(({ p, a, w }) => ({ p, a, d: w })),
      }
    },
    contains,
    (x, z) => {
      const water = waterfront(x, z)
      return (
        Math.abs(water.offset) < 5 + room &&
        (!water.bridge || Math.abs(water.dz) > water.width - room)
      )
    },
  )
}

const cream = 0xffefd2,
  trim = 0x294959,
  brass = 0xffbd40,
  timber = 0xa96140

/** 店の前の敷石。 */
function apron({ place }: Models) {
  place('slab', 0xe7c49c, 0, 0.026, 2.19, 5.03, 0.055, 1.45)
  for (const x of [-1.68, -0.84, 0, 0.84, 1.68])
    place('box', 0xb89a7a, x, 0.056, 2.45, 0.019, 0.006, 0.86)
}

function depot({ place, slope }: Models) {
  place('wall', cream, 0, 1.72, -0.35, 4.94, 3.44, 3.29)
  place('gable', cream, 0, 4.03, -0.35, 4.94, 1.22, 3.3)
  for (const s of [-1, 1]) {
    slope(0x407f79, s * 1.31, 4.04, -0.33, 3.96, 2.99, 0.454, (s * Math.PI) / 2)
    place('tube', trim, s * 2.66, 3.37, -0.33, 0.13, 4, 0.13, Math.PI / 2)
    place('plank', timber, s * 2.35, 1.62, 1.31, 0.19, 3.24, 0.15)
  }
  place('tube', trim, 0, 4.74, -0.33, 0.28, 4.08, 0.28, Math.PI / 2)
  place('box', trim, 0, 3.34, 1.34, 4.94, 0.2, 0.21)
  place('tube', trim, 0, 3.9, 1.4, 0.97, 0.15, 0.97, Math.PI / 2)
  place('tube', cream, 0, 3.9, 1.49, 0.8, 0.05, 0.8, Math.PI / 2)
  place('box', trim, 0.09, 3.94, 1.525, 0.24, 0.049, 0.032, 0, 0, 0.44)
  place('box', trim, -0.06, 4.03, 1.53, 0.053, 0.32, 0.033, 0, 0, 0.45)
  // 左に二列の改札、右に駐輪場の窓口。
  place('box', 0x1d3446, -1.14, 1.35, 1.32, 2.24, 2.7, 0.074)
  place('box', 0xe8b580, -1.14, 0.03, 1.74, 2.34, 0.06, 0.98)
  for (const x of [-2.12, -1.14, -0.16]) {
    place('bevel', 0x55988c, x, 0.55, 1.81, 0.32, 1.08, 1.08)
    place('bevel', trim, x, 1.07, 1.81, 0.34, 0.16, 1.1)
    place('box', brass, x, 1.165, 2.1, 0.21, 0.026, 0.19)
    place('glow', 0x61ffc9, x, 0.81, 2.34, 0.14, 0.14, 0.054)
  }
  place('box', brass, -1.14, 2.42, 1.48, 1.8, 0.32, 0.14)
  for (const x of [-1.68, -1.36, -0.68])
    place('box', trim, x, 2.43, 1.56, 0.21, 0.15, 0.018)
  place('wall', 0xf6bf66, 1.24, 1.27, 1.65, 2.34, 2.54, 0.74)
  place('pane', 0x36627a, 1.25, 1.72, 2.035, 1.89, 1.26, 0.06)
  for (const x of [0.29, 1.22, 2.18])
    place('box', trim, x, 1.73, 2.09, 0.085, 1.29, 0.09)
  place('plank', timber, 1.25, 1.1, 2.16, 2.19, 0.14, 0.45)
  place('box', cream, 0.64, 1.79, 2.1, 0.45, 0.57, 0.02)
  for (let i = 0; i < 3; i++)
    place('box', trim, 0.64, 1.93 - i * 0.13, 2.12, 0.31, 0.052, 0.022)
  place('bevel', trim, 0, 3.15, 2.23, 5.27, 0.14, 2.25, 0.075)
  for (let i = -8; i <= 8; i++)
    place('box', 0x509893, i * 0.3, 3.24, 2.23, 0.27, 0.061, 2.25, 0.075)
  place('box', cream, 0, 3.04, 3.35, 5.27, 0.16, 0.08)
  for (const x of [-1.65, 1.6])
    place('sheen', 0xffefab, x, 3, 2.85, 0.89, 0.09, 0.21)
  for (const x of [-2.29, 2.29])
    place('pane', 0x426d74, x, 1.69, -0.5, 0.45, 1.25, 1.75)
}

function printing({ place }: Models) {
  place('wall', 0xec9a6a, 0, 2.31, 0, 4.94, 4.62, 3.98)
  place('slab', cream, 0, 4.62, 0, 5.24, 0.28, 4.23)
  place('slab', 0xa14e3b, 0, 4.77, 0, 4.94, 0.12, 3.98)
  place('bevel', cream, -1.27, 5, -0.93, 1.49, 0.49, 0.93)
  for (const x of [-1.56, -0.96])
    place('tube', trim, x, 5.25, -0.93, 0.48, 0.06, 0.48)
  for (const x of [-1.29, 1.29]) {
    place('plank', timber, x, 3.67, 2.02, 1.8, 1.29, 0.11)
    place('pane', 0x416071, x, 3.67, 2.1, 1.61, 1.12, 0.075)
    place('box', cream, x, 3.67, 2.16, 0.09, 1.12, 0.09)
    place('box', cream, x, 3.09, 2.19, 1.86, 0.13, 0.36)
    place('pane', 0x396578, 2.49, 3.67, x, 0.05, 1.11, 1.17)
  }
  place('box', trim, 0, 1.27, 2.025, 4.57, 2.54, 0.11)
  for (const x of [-2.22, -0.72, 2.22])
    place('plank', timber, x, 1.3, 2.13, 0.125, 2.61, 0.14)
  place('pane', 0x44818b, -1.46, 1.29, 2.12, 1.24, 2.4, 0.04)
  place('tube', brass, -1.06, 1.13, 2.18, 0.074, 0.46, 0.074)
  place('plank', timber, 0.76, 0.49, 2.13, 2.99, 0.97, 0.24)
  place('bevel', cream, 0.76, 1.02, 2.17, 3.07, 0.12, 0.49)
  const inks = [0x28aad4, 0xe64b7c, 0xffcb30, 0x243744]
  for (const [i, c] of inks.entries()) {
    const x = i * 0.58 - 0.1
    place('box', cream, x, 1.84, 2.11, 0.49, 0.68, 0.054)
    place('tube', c, x, 1.91, 2.155, 0.33, 0.03, 0.33, Math.PI / 2)
    place('box', c, x, 1.63, 2.16, 0.32, 0.051, 0.035)
    place('box', cream, x, 1.14, 2.26, 0.46, 0.12, 0.24)
    place('box', c, x, 1.21, 2.26, 0.46, 0.03, 0.24)
  }
  place('bevel', 0x214f63, 0, 2.75, 2.35, 5.09, 0.19, 0.95, 0.18)
  // 軒から突き出た三色の刷り見本。
  place('box', trim, 2.62, 3.85, 1.86, 1.12, 0.086, 0.1)
  place('bevel', cream, 2.91, 3.29, 1.86, 0.79, 1.03, 0.16)
  for (const [i, c] of inks.slice(0, 3).entries())
    place(
      'tube',
      c,
      2.78 + i * 0.13,
      3.46 - i * 0.17,
      1.96 + i * 0.02,
      0.35,
      0.053,
      0.35,
      Math.PI / 2,
    )
}

function cleaners({ place }: Models) {
  // 手前の店は低い受け渡し口を通り側に出して、向かいからも人の顔が見えるようにする。
  place('wall', 0x9cd4ce, 0, 1.56, 1.25, 4.93, 3.12, 2.92)
  place('slab', cream, 0, 3.13, 1.25, 5.19, 0.24, 3.18)
  place('slab', 0x3a9195, 0, 3.26, 1.25, 4.91, 0.12, 2.88)
  for (const x of [-1.16, 1.16]) {
    place('pane', 0x316475, x, 1.72, 2.73, 1.74, 1.51, 0.067)
    place('box', cream, x, 1.72, 2.78, 0.098, 1.52, 0.09)
    place('box', cream, x, 0.99, 2.81, 1.93, 0.15, 0.25)
  }
  place('pane', 0x477889, 2.48, 1.67, 1.29, 0.07, 1.29, 2.25)
  place('box', cream, 2.52, 1.67, 1.29, 0.08, 1.29, 0.1)
  place('box', trim, 0, 1.48, -0.23, 4.46, 2.88, 0.059)
  place('bevel', 0x296b82, 0, 3.39, 1.28, 2.8, 0.21, 1.73)
  place('rim', cream, 0, 3.52, 0.94, 0.35, 0.35, 0.35, Math.PI / 2)
  for (const s of [-1, 1])
    place(
      'tube',
      cream,
      s * 0.46,
      3.52,
      1.31,
      0.066,
      1.07,
      0.066,
      Math.PI / 2,
      0,
      -s * 1.16,
    )
  place('tube', cream, 0, 3.52, 1.54, 0.066, 1.93, 0.066, 0, 0, Math.PI / 2)
}

function counter({ place }: Models) {
  place('bevel', 0x37a5aa, -0.65, 0.51, -1.35, 3.44, 1.02, 1.52)
  place('plank', cream, -0.65, 1.04, -1.35, 3.66, 0.15, 1.64)
  place('box', 0x204354, 1.84, 1.31, 1.05, 1.21, 2.62, 0.13)
  for (const x of [1.2, 2.48])
    place('plank', trim, x, 1.33, 0.94, 0.1, 2.65, 0.19)
  place('slab', cream, 1.84, 0.023, -0.42, 1.28, 0.04, 3.13)
  for (let i = 0; i < 3; i++) {
    place(
      'bevel',
      i % 2 ? 0x8fc4e8 : cream,
      0.54,
      1.19 + i * 0.14,
      -1.29,
      0.91,
      0.14,
      0.64,
    )
  }
  place('tube', trim, -1.33, 2.2, -1.32, 0.067, 2.03, 0.067, 0, 0, Math.PI / 2)
  for (const s of [-1, 1])
    place('tube', trim, -1.33 + s, 1.12, -1.32, 0.074, 2.24, 0.074)
  for (const [i, c] of [0x6089b8, cream, 0xfcd380].entries()) {
    const x = -1.99 + i * 0.64
    place('spoke', trim, x, 2.16, -1.32, 0.18, 0.19, 0.22)
    place('bevel', c, x, 1.59, -1.32, 0.46, 0.84, 0.11)
    for (const s of [-1, 1])
      place(
        'box',
        c,
        x + s * 0.24,
        1.79,
        -1.32,
        0.23,
        0.35,
        0.13,
        0,
        0,
        s * 0.41,
      )
    place('box', 0xffffff, x, 1.94, -1.24, 0.15, 0.11, 0.022)
  }
}
