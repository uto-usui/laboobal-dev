import type { Vector2 } from 'three'
import { clamp, damp } from '../../shared/math'
import type { Models } from './models'
import type { Block, House } from './district'
import { shop } from './shops'
import { tree, postbox, bench, park } from './garden'
import { paths, parasol, landmark, roadside } from './harbor'
import { drawToy } from './toys'
import { drawNeighbor } from './neighbors'

export type { Block } from './district'
export { size } from './lanes'
export const heading = Math.atan(0.5)
export const elevation = Math.PI / 4

function roof(home: House, x: number, z: number) {
  const depth = x * Math.sin(heading) + z * Math.cos(heading)
  const across = Math.abs(x * Math.cos(heading) - z * Math.sin(heading))
  const width =
    Math.abs(Math.cos(home.angle - heading)) * home.width +
    Math.abs(Math.sin(home.angle - heading)) * home.depth
  if (depth < 0.8 || across > width + 0.2) return 1
  return clamp((depth - 1.4) / (home.height + 0.77), 0.18, 1)
}

export function drawBlock(
  m: Models,
  b: Block,
  p: Vector2,
  dt: number,
  reduced: boolean,
  time: number,
) {
  const { at, place } = m
  const dx = b.x - p.x,
    dz = b.z - p.y
  paths(m, b)
  for (const home of b.houses) {
    const x = dx + home.x,
      z = dz + home.z
    if (Math.abs(x) > 24 || Math.abs(z) > 25) continue
    const h = roof(home, x, z)
    home.scale = reduced ? h : damp(home.scale, h, 18, dt)
    at(b.x + home.x, 0, b.z + home.z, home.angle, home.scale)
    m.contact(0, 0, home.width * 3, home.depth * 3, 0.027 / home.scale)
    shop(m, home, b.district, b.first && home === b.houses[0])
  }
  for (const t of b.trees) {
    if (Math.abs(dx + t.x) > 22 || Math.abs(dz + t.z) > 24) continue
    m.at(b.x + t.x, 0, b.z + t.z)
    const lawn = b.district === 1 || b.district === 2 || b.garden
    const w = lawn ? 3.33 + t.kind * 0.44 : 1.48
    place(
      lawn ? 'tube' : 'slab',
      lawn ? 0xafd67e : 0xabc17c,
      0,
      -0.031,
      0,
      w,
      0.058,
      w * 0.97,
    )
    if (b.district === 1 && t.kind === 0) {
      for (let k = 0; k < 5; k++) {
        const a = k * 1.26
        place(
          'leaf',
          k % 2 ? 0xf78030 : 0xffb529,
          Math.sin(a) * 1.04,
          t.h - 1.21 + 0.38 * Math.cos(2 * a),
          Math.cos(a) * 1.04,
          0.36,
          0.39,
          0.36,
        )
      }
    }
    if (lawn && t.kind !== 1) {
      for (let k = 0; k < 4; k++) {
        const a = k * 1.21
        place(
          'leaf',
          k % 2 ? 0x7bab53 : 0x66b177,
          Math.sin(a) * 1.21,
          0.16,
          Math.cos(a) * 1.16,
          0.53,
          0.46,
          0.64,
        )
        if (k % 2)
          place(
            'leaf',
            b.district === 1 ? 0xffea8b : 0xffefdd,
            Math.sin(a) * 1.21,
            0.38,
            Math.cos(a) * 1.16,
            0.2,
            0.18,
            0.2,
          )
      }
    }
    tree(m, b, p, t)
  }
  if (b.garden) park(m, b)
  else if (b.showFeature) {
    if (b.kind === 'terrace') parasol(m, b.x + b.px, b.z + b.pz, 0x378e91)
    else landmark(m, b)
  }
  if (b.spot >= 0) roadside(m, b)
  if (b.post) postbox(m, b.x + b.postX, b.z + b.postZ)
  if (b.bench) {
    at(b.x + b.px, 0, b.z + b.pz + 3.1)
    bench(m)
  }
  if (b.landing) {
    at(b.x - 10.56, 0, b.z - 5.94, Math.PI / 2)
    m.contact(0, 0, 2.81, 1.08, 0.018)
    bench(m)
  }
  if (b.first) parasol(m, b.x - 7.88, b.z - 4.21, 0xea6048)
  for (const toy of b.toys) drawToy(m, b, toy)
  drawNeighbor(m, b, time, reduced)
}
