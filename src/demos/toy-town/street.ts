import { Vector2, type Vector4 } from 'three'
import type { Passage } from './rooms'
import type { Cast, Models } from './models'
import type { Block } from './district'
import type { Town } from './town'
import { drawGround, groundPlane, lawn } from './pavement'
import { mix } from './lanes'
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

const lit = new Vector2()

/** 画面に入る範囲。街の座標を画面の横と奥行きに直して比べる。 */
export class View {
  center = new Vector2()
  private wide = 0
  private deep = 0
  resize(camera: { right: number; top: number }) {
    this.wide = camera.right
    this.deep = camera.top / Math.sin(elevation)
  }
  get key() {
    return `${this.wide},${this.deep},${Math.round(this.center.x / 4)},${Math.round(this.center.y / 4)}`
  }
  /** left は画面の左、front は手前へ広げる分。影は右へ伸び、背の高い物は下から頭だけ入る。 */
  sees(x: number, z: number, margin: number, left = 0, front = 0) {
    const u = x - this.center.x,
      v = z - this.center.y
    const across = u * Math.cos(heading) - v * Math.sin(heading)
    const depth = u * Math.sin(heading) + v * Math.cos(heading)
    return (
      across < this.wide + margin &&
      across > -this.wide - margin - left &&
      depth > -this.deep - margin &&
      depth < this.deep + margin + front
    )
  }
}

/** 家、木、地面のように動かない物。見える範囲が変わったときだけ並べ直す。 */
export function scenery(
  m: Models,
  flood: (shore: { x: number; z: number }[]) => void,
) {
  const casts = new WeakMap<object, Cast>()
  const lamps: { x: number; y: number; z: number; w: number }[] = []
  let last = ''
  const opening = (passage: Passage) =>
    passage.progress > 0 ? passage.room?.door.seed : undefined

  function settle(
    town: Town,
    view: View,
    passage: Passage,
    build?: (m: Models, view: View) => void,
  ) {
    const open = opening(passage)
    let key = `${town.origin.x},${town.origin.y},${view.key},${open},${!!build}`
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
      build?.(m, view)
      flood(groundPlane(m, town.origin.x, town.origin.y))
      for (const b of town.blocks) {
        if (!view.sees(b.x, b.z, 29)) continue
        keep(b.ground, b, () => drawGround(m, b.ground))
        for (const s of b.ground.surfaces)
          if (s.kind === 2) {
            const { x, z } = mix(s.poly[0], s.poly[s.poly.length >> 1], 0.5)
            if (view.sees(b.x + x, b.z + z, 10))
              keep(s, b, () => lawn(m, s.poly))
          }
        for (const home of b.houses) {
          if (!view.sees(b.x + home.p.x, b.z + home.p.z, 7, 9, 5)) continue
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
          if (!t.shake && view.sees(b.x + t.x, b.z + t.z, 4, 6, 3))
            keep(t, b, () => tree(m, t))
        for (const item of b.items) {
          if (!view.sees(b.x + item.p.x, b.z + item.p.z, 4.5, 4, 3)) continue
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
  view: View,
  reduced: boolean,
  passage: Passage,
) {
  for (const b of town.blocks) {
    if (!view.sees(b.x, b.z, 32)) continue
    const seen = (o: { x: number; z: number }, margin = 1.5) =>
      view.sees(b.x + o.x, b.z + o.z, margin, 2, 1.5)
    if (passage.progress > 0)
      for (const home of b.houses)
        if (home.room && home.n === passage.room?.door.seed) {
          m.at(b.x + home.p.x, 0, b.z + home.p.z, home.angle)
          shop(m, home, Math.abs(b.i + b.j) % 4, reduced ? 0 : passage.progress)
        }
    for (const t of b.trees) if (t.shake > 0) tree(m, t, b.x, b.z)
    for (const area of b.parks)
      if (view.sees(b.x + area.px, b.z + area.pz, 3, 2, 2)) park(m, b, area)
    if (!reduced)
      for (const home of b.houses)
        if (seen(home.p, 6)) drawSmoke(m, b, home, town.time)
    drawMoorings(m, b, town.time, seen)
    m.detailLayer(true)
    for (const toy of b.toys) if (seen(toy)) drawToy(m, b, toy)
    if (
      b.animal &&
      seen(
        { x: b.animal.homeX + b.animal.x, z: b.animal.homeZ + b.animal.z },
        3,
      )
    )
      drawNeighbor(m, b, town.time, reduced)
    if (b.cat && seen(b.cat)) drawCat(m, b.cat, b.x, b.z, reduced)
    drawResidents(m, b, town.time, seen)
    m.detailLayer(false)
  }
  // 人より手前を飛ぶので、人のあとに描く。
  m.detailLayer(true)
  if (!reduced) drawGulls(m, town.origin, view.center, town.time)
  m.detailLayer(false)
}
