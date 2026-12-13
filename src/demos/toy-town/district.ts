import { circle, box, type Solid } from './fixtures'
import {
  basis,
  half,
  mix,
  nearby,
  size,
  type Building,
  type Point,
  type Polygon,
  type Item,
  type Rank,
} from './lanes'
import { neighbor } from './neighbors'
import { toy, type Toy } from './toys'
import { residents } from './residents'

export type House = Building
export type Tree = {
  x: number
  z: number
  h: number
  kind: number
  shake: number
  hit: boolean
}
type Surface = { poly: Polygon; color: number; y: number }
const paving: Record<Rank, number> = {
  main: 0xd3bdaa,
  street: 0xe4c7aa,
  lane: 0xe8cfb7,
  quay: 0xe7c4a6,
}

export function plan(i: number, j: number) {
  const fixtures: Solid[] = [],
    houses: House[] = [],
    trees: Tree[] = [],
    toys: Toy[] = [],
    items: Item[] = [],
    surfaces: Surface[] = []
  const population: ReturnType<typeof residents> = []
  const originX = i * size,
    originZ = j * size
  const local = (p: Point) => ({ x: p.x - originX, z: p.z - originZ })
  const owns = ({ x, z }: Point) =>
    x >= -half && x < half && z >= -half && z < half
  const parks: {
    px: number
    pz: number
    kind: string
    active: boolean
    spin: number
    burst: number
    jet: number
    turn: number
  }[] = []
  let ball = false,
    xBall = 0,
    zBall = 0
  let animal: ReturnType<typeof neighbor> | undefined
  for (const area of nearby(i, j)) {
    // 区画をまたぐ道は短く区切って各枠の担当を一つに決める。
    for (const road of area.roads) {
      const { a, b, w, rank, bridge } = road
      const f = basis(local(a), local(b))
      const pieces = Math.ceil(f.len / 9)
      for (let n = 0; n < pieces; n++) {
        const start = (n * f.len) / pieces,
          end = ((n + 1) * f.len) / pieces
        if (!owns(f.at((start + end) / 2, 0))) continue
        const strip = (s: number, t: number) => [
          f.at(start, s),
          f.at(end, s),
          f.at(end, t),
          f.at(start, t),
        ]
        surfaces.push({
          poly: strip(-w / 2, w / 2),
          color: bridge ? 0xd89961 : paving[rank],
          y: bridge
            ? 0.06
            : rank === 'main'
              ? -0.012
              : rank === 'lane'
                ? -0.024
                : -0.018,
        })
        if (bridge) {
          for (let k = 0; k < 9; k++) {
            const x = start + ((k + 0.5) * (end - start)) / 9
            const a = x - 0.019,
              b = x + 0.019
            surfaces.push({
              poly: [
                f.at(a, -w / 2),
                f.at(b, -w / 2),
                f.at(b, w / 2),
                f.at(a, w / 2),
              ],
              color: 0x9c6446,
              y: 0.065,
            })
          }
        }
      }
    }
    for (const site of area.lots) {
      const poly = site.poly.map(local)
      if (!owns(mix(poly[0], poly[2], 0.5))) continue
      const color =
        site.use === 'market'
          ? 0xf1c391
          : site.use === 'home'
            ? area.blocks[0].hill
              ? 0xc8db99
              : 0xf4d6ad
            : 0xbad77d
      surfaces.push({ poly, color, y: -0.007 })
    }
    for (const bay of area.areas) {
      const poly = bay.poly.map(local)
      if (owns(mix(poly[0], poly[2], 0.5)))
        surfaces.push({ poly, color: 0x57bfc0, y: 0.006 })
    }
    for (const house of area.houses) {
      const p = local(house.p)
      if (!owns(p)) continue
      houses.push({ ...house, p })
      fixtures.push(box(p.x, p.z, house.width, house.depth, 10, house.angle))
    }
    for (const o of area.items) {
      const p = local(o.p)
      if (!owns(p)) continue
      const { x, z } = p
      const a = o.angle
      switch (o.kind) {
        case 'ball':
          ball = true
          xBall = x
          zBall = z
          break
        case 'tree':
          trees.push({
            x,
            z,
            h: 3.7,
            kind: Math.abs(area.i + area.j) % 3,
            shake: 0,
            hit: false,
          })
          fixtures.push(circle(x, z, 0.21))
          break
        case 'mat':
        case 'cone':
        case 'parcel':
        case 'pin':
        case 'sign':
          toys.push(toy(o.kind, x, z))
          break
        case 'fountain':
        case 'carousel':
          parks.push({
            px: x,
            pz: z,
            kind: o.kind,
            active: false,
            spin: 0,
            burst: 0,
            jet: 0,
            turn: 0,
          })
          fixtures.push(circle(x, z, o.r, o.kind === 'carousel' ? 0.57 : 2.4))
          if (o.kind === 'carousel') fixtures.push(circle(x, z, 0.16, 1.75))
          break
        default:
          items.push({ ...o, p })
          if (o.kind === 'bench') {
            fixtures.push(
              box(x, z, 1.47, 0.46, 0.68, a),
              box(
                x - 0.4 * Math.sin(a),
                z - 0.4 * Math.cos(a),
                1.47,
                0.1,
                1.4,
                a,
              ),
            )
          } else if (o.kind === 'deck')
            fixtures.push(box(x, z, 1.54, 1.03, 1.41, a))
          else if (o.kind === 'stall')
            fixtures.push(box(x, z, 2.1, 1.56, 3.3, a))
          else if (o.kind === 'wall')
            fixtures.push(box(x, z, 1.8, 0.22, 0.82, a))
          else if (o.kind === 'step') {
            for (let k = 0; k < 3; k++)
              fixtures.push(
                box(
                  x + (k - 1) * 0.48 * Math.sin(a),
                  z + (k - 1) * 0.48 * Math.cos(a),
                  1.52,
                  0.24,
                  0.29 * (3 - k),
                  a,
                ),
              )
          } else
            fixtures.push(circle(x, z, o.r, o.kind === 'bollard' ? 0.86 : 2))
      }
    }
    for (const person of residents(area)) {
      const p = local(person.base)
      if (!owns(p)) continue
      if (person.role === 'dog' || person.role === 'bird') {
        if (!animal) {
          animal = neighbor(person.role === 'dog', person.seed, person.water)
          animal.homeX = p.x
          animal.homeZ = p.z
        }
      } else population.push({ ...person, base: p, x: p.x, z: p.z })
    }
  }
  return {
    i,
    j,
    fixtures,
    houses,
    trees,
    toys,
    items,
    surfaces,
    parks,
    ball,
    xBall,
    zBall,
    animal,
    population,
  }
}
export type Block = ReturnType<typeof plan> & { x: number; z: number }
