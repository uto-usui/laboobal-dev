import { entrance, type Entrance } from './rooms'
import { circle, box, type Solid } from './fixtures'
import {
  half,
  nearby,
  size,
  type Building,
  type Point,
  type Item,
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
import { groundFor } from './pavement'
export function plan(i: number, j: number) {
  const fixtures: Solid[] = [],
    houses: House[] = [],
    trees: Tree[] = [],
    toys: Toy[] = [],
    items: Item[] = []
  const doors: Entrance[] = []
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
  const areas = nearby(i, j)
  const ground = groundFor(areas, originX, originZ)
  for (const area of areas) {
    for (const house of area.houses) {
      const p = local(house.p)
      if (!owns(p)) continue
      const localHouse = { ...house, p }
      houses.push(localHouse)
      const door = entrance(localHouse)
      if (door) doors.push(door)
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
          if (['fruit', 'flowers', 'cycle'].includes(o.kind))
            fixtures.push(box(x, z, 1.15, 0.411, 1.1, a))
          else if (o.kind === 'bench') {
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
            fixtures.push(
              circle(
                x,
                z,
                o.r,
                o.kind === 'bollard'
                  ? 0.86
                  : o.kind === 'planter'
                    ? 1.12
                    : o.kind === 'lamp'
                      ? 5
                      : 2,
              ),
            )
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
    doors,
    trees,
    toys,
    items,
    ground,
    parks,
    ball,
    xBall,
    zBall,
    animal,
    population,
  }
}
export type Block = ReturnType<typeof plan> & { x: number; z: number }
