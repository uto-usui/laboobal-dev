import { Vector2, type Vector4 } from 'three'
import type { Passage } from './rooms'
import type { Cast, Models } from './models'
import type { Block } from './district'
import type { Town } from './town'
import { drawGround, groundPlane } from './pavement'
import { shop } from './shops'
import { tree, park } from './garden'
import { landmark } from './harbor'
import { drawToy } from './toys'
import { drawCat } from './cat'
import { drawNeighbor } from './neighbors'
import { drawResidents } from './residents'
import { drawGulls, drawMoorings, drawSmoke } from './harbor-life'

export type { Block } from './district'
export { size } from './lanes'
export const heading = Math.atan(0.5)
export const elevation = Math.PI / 4

const reach = 28
const lit = new Vector2()

/** 家、木、地面のように動かない物。見える範囲が変わったときだけ並べ直す。 */
export function scenery(
  m: Models,
  flood: (shore: { x: number; z: number }[]) => void,
) {
  const casts = new WeakMap<object, Cast>()
  const lamps: { x: number; y: number; z: number; w: number }[] = []
  let last = ''
  const near = (b: Block, x: number, z: number, p: Vector2) =>
    Math.abs(b.x + x - p.x) < reach && Math.abs(b.z + z - p.y) < reach
  const opening = (passage: Passage) =>
    passage.progress > 0 ? passage.room?.door.seed : undefined

  function settle(town: Town, p: Vector2, passage: Passage) {
    const open = opening(passage)
    let key = `${town.origin.x},${town.origin.y},${Math.round(p.x / 4)},${Math.round(p.y / 4)},${open}`
    for (const b of town.blocks)
      for (const t of b.trees) if (t.shake > 0) key += `,${b.x + t.x}`
    if (key === last) return
    last = key
    lamps.length = 0
    const keep = (id: object, b: Block, draw: () => void) => {
      let cast = casts.get(id)
      if (!cast) {
        cast = m.cast(draw)
        casts.set(id, cast)
      }
      m.stamp(cast, b.x, b.z)
    }
    m.settle(() => {
      flood(groundPlane(m, town.origin.x, town.origin.y))
      for (const b of town.blocks) {
        if (Math.max(Math.abs(b.x - p.x), Math.abs(b.z - p.y)) > reach + 24)
          continue
        keep(b.ground, b, () => drawGround(m, b.ground))
        for (const home of b.houses) {
          if (!near(b, home.p.x, home.p.z, p)) continue
          if (home.room)
            lamps.push({
              x:
                b.x +
                home.p.x +
                (1.6 - home.width) * Math.cos(home.angle) +
                (home.depth + 0.5) * Math.sin(home.angle),
              y: 1.86,
              z:
                b.z +
                home.p.z -
                (1.6 - home.width) * Math.sin(home.angle) +
                (home.depth + 0.5) * Math.cos(home.angle),
              w: 0.8,
            })
          if (home.n === open && home.room) continue
          keep(home, b, () => {
            m.at(home.p.x, 0, home.p.z, home.angle)
            shop(m, home, Math.abs(b.i + b.j) % 4)
          })
        }
        for (const t of b.trees)
          if (!t.shake && near(b, t.x, t.z, p)) keep(t, b, () => tree(m, t))
        for (const item of b.items) {
          if (!near(b, item.p.x, item.p.z, p)) continue
          if (item.kind === 'lamp')
            lamps.push({ x: b.x + item.p.x, y: 3.9, z: b.z + item.p.z, w: 1.5 })
          keep(item, b, () => {
            m.detailLayer(['lamp', 'post', 'bollard'].includes(item.kind))
            landmark(m, item, item.p.x, item.p.z)
            m.detailLayer(false)
          })
        }
      }
    })
  }

  return {
    settle,
    /** 人の近くの灯りから順に、材質へ渡せる数だけ選ぶ。外れる灯りは消える前に弱める。 */
    kindle(slots: Vector4[], p: Vector2) {
      const order = lamps
        .map((l) => ({ l, d: lit.set(l.x - p.x, l.z - p.y).length() }))
        .sort((a, b) => a.d - b.d)
      const edge = Math.min(24, order[slots.length - 1]?.d ?? 24)
      for (let i = 1; i < slots.length; i++) {
        const o = order[i - 1]
        if (!o) slots[i].w = 0
        else
          slots[i].set(
            o.l.x,
            o.l.y,
            o.l.z,
            o.l.w * Math.min(1, Math.max(0, (edge - o.d) / 3)),
          )
      }
    },
  }
}

/** 人、動物、倒れる物。毎フレーム置き直す。 */
export function drawLife(
  m: Models,
  town: Town,
  p: Vector2,
  reduced: boolean,
  passage: Passage,
) {
  for (const b of town.blocks) {
    if (Math.max(Math.abs(b.x - p.x), Math.abs(b.z - p.y)) > reach + 22)
      continue
    if (passage.progress > 0)
      for (const home of b.houses)
        if (home.room && home.n === passage.room?.door.seed) {
          m.at(b.x + home.p.x, 0, b.z + home.p.z, home.angle)
          shop(m, home, Math.abs(b.i + b.j) % 4, reduced ? 0 : passage.progress)
        }
    for (const t of b.trees) if (t.shake > 0) tree(m, t, b.x, b.z)
    for (const area of b.parks) park(m, b, area)
    if (Math.abs(p.x - b.x) < reach + 18)
      for (const home of b.houses)
        if (
          Math.hypot(b.x + home.p.x - p.x, b.z + home.p.z - p.y) < 22 &&
          !reduced
        )
          drawSmoke(m, b, home, town.time)
    drawMoorings(m, b, town.time)
    m.detailLayer(true)
    for (const toy of b.toys) drawToy(m, b, toy)
    drawNeighbor(m, b, town.time, reduced)
    if (b.cat) drawCat(m, b.cat, b.x, b.z, reduced)
    drawResidents(m, b)
    m.detailLayer(false)
  }
  if (!reduced) drawGulls(m, town.origin, p, town.time)
}
