import type { Vector2 } from 'three'
import type { Passage } from './rooms'
import type { Models } from './models'
import type { Block } from './district'
import { drawGround } from './pavement'
import { shop } from './shops'
import { tree, park } from './garden'
import { landmark } from './harbor'
import { drawToy } from './toys'
import { drawCat } from './cat'
import { drawNeighbor } from './neighbors'
import { drawResidents } from './residents'

export type { Block } from './district'
export { size } from './lanes'
export const heading = Math.atan(0.5)
export const elevation = Math.PI / 4

export function drawBlock(
  m: Models,
  b: Block,
  p: Vector2,
  reduced: boolean,
  time: number,
  passage?: Passage,
) {
  drawGround(m, b.ground, b.x, b.z, p.x, p.y)
  for (const home of b.houses) {
    const x = b.x + home.p.x,
      z = b.z + home.p.z
    if (Math.abs(x - p.x) > 24 || Math.abs(z - p.y) > 25) continue
    m.at(x, 0, z, home.angle)
    m.contact(0, 0, home.width * 3, home.depth * 3)
    const opening =
      !reduced && passage?.room?.door.seed === home.n ? passage.progress : 0
    shop(m, home, Math.abs(b.i + b.j) % 4, opening)
  }
  for (const t of b.trees) {
    if (Math.abs(b.x + t.x - p.x) < 23 && Math.abs(b.z + t.z - p.y) < 24)
      tree(m, b, t)
  }
  for (const item of b.items) {
    m.detailLayer(
      item.kind === 'lamp' || item.kind === 'post' || item.kind === 'bollard',
    )
    landmark(m, item, b.x + item.p.x, b.z + item.p.z)
  }
  m.detailLayer(false)
  for (const area of b.parks) park(m, b, area)
  m.detailLayer(true)
  for (const toy of b.toys) drawToy(m, b, toy)
  drawNeighbor(m, b, time, reduced)
  if (b.cat) drawCat(m, b.cat, b.x, b.z, reduced)
  drawResidents(m, b)
  m.detailLayer(false)
}
