import { Vector2 } from 'three'
import type { Passage } from './rooms'
import { size } from './lanes'
import type { Town } from './town'

export const names = {
  shopper: '買い物中の人',
  chat: '立ち話の人',
  bench: 'ベンチの人',
  porter: '荷物を運ぶ人',
  cart: '荷車の人',
  child: '遊び場の子',
  boat: '舟の人',
  market: '市場の人',
  hill: '丘の住人',
  cafe: 'カフェの店員',
  fruit: '八百屋さん',
  flowers: '花屋さん',
  fish: '魚屋さん',
  cycle: '自転車屋さん',
  home: '家の人',
  warehouse: '倉庫の人',
  dog: '犬',
  cat: '猫',
  bird: '鳥',
  sign: '標識',
  post: 'ポスト',
  fountain: '噴水',
  shelf: '棚',
  lamp: 'ランプ',
  parcel: '木箱',
}
export type Topic = keyof typeof names
export type Target = {
  topic: Topic
  seed: number
  x: number
  z: number
  height: number
}
export type Pages = Record<'a' | 'b', Record<'first' | 'again', string[][]>>

// 通行人が移動したり原点がずれたりしても同じ人を見分けられるよう、出発位置を使う。
function hash(x: number, z: number, seed = 0) {
  let n =
    Math.imul(Math.round(x * 100), 73856093) ^
    Math.imul(Math.round(z * 100), 19349663) ^
    seed
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  return (n ^ (n >>> 16)) >>> 0
}

export function storybook() {
  const seen = new Map<string, number[]>()
  const last = new Map<string, number>()
  return ({ topic, seed }: Target, data: Pages) => {
    const id = topic + seed
    const voice = seed % 2 ? 'a' : 'b'
    const remaining = seen.get(id)
    const visit = remaining ? 'again' : 'first'
    const pool = data[voice][visit]
    const group = topic + voice + visit
    const start = (seed >>> 1) % pool.length
    let index: number
    if (!remaining) {
      index = start === last.get(group) ? (start + 1) % pool.length : start
      // どこまで歩いても記録を増やし続けない。
      if (seen.size >= 256) seen.delete(seen.keys().next().value!)
      seen.set(id, [])
    } else {
      if (!remaining.length) {
        for (let i = 0; i < pool.length; i++)
          remaining.push((start + i) % pool.length)
      }
      // 直前の相手と同じ話なら、未読の話がほかにもある間は順番だけ入れ替える。
      const skip = remaining.length > 1 && remaining[0] === last.get(group)
      index = remaining.splice(skip ? 1 : 0, 1)[0]
    }
    last.set(group, index)
    return pool[index]
  }
}

const local = new Vector2()
export function nearest(town: Town, passage: Passage, p: Vector2) {
  if (passage.transitioning) return
  let best: Target | undefined
  let score = Infinity
  const consider = (
    topic: Topic,
    seed: number,
    x: number,
    z: number,
    height: number,
    reach = 2.45,
  ) => {
    const dist = Math.hypot(p.x - x, p.y - z)
    if (dist > reach || dist / reach >= score) return
    score = dist / reach
    best = { topic, seed, x, z, height }
  }
  if (passage.inside) {
    const room = passage.room!
    for (const o of room.furniture) {
      if (o.kind !== 'clerk' && o.kind !== 'shelf' && o.kind !== 'lamp')
        continue
      const topic =
        o.kind === 'clerk'
          ? room.door.kind === 'warehouse'
            ? 'warehouse'
            : room.door.shop
          : o.kind
      const q = room.toWorld(local.set(o.x, o.z))
      consider(
        topic,
        hash(o.x, o.z, room.door.seed),
        q.x,
        q.y,
        o.h + 0.28,
        o.kind === 'clerk' ? 3.35 : 2.45,
      )
    }
  } else {
    for (const b of town.blocks) {
      if (Math.max(Math.abs(b.x - p.x), Math.abs(b.z - p.y)) > 31) continue
      const key = (x: number, z: number, seed = 0) =>
        hash(b.i * size + x, b.j * size + z, seed)
      for (const a of b.population) {
        const role = a.role === 'rest' ? 'bench' : a.role
        const boat = role === 'boat'
        consider(
          role,
          key(a.base.x, a.base.z, a.seed),
          b.x + a.x,
          b.z + a.z,
          boat ? 1.04 : role === 'child' ? 1.77 : 2.43,
          boat ? 7.4 : 2.45,
        )
      }
      const c = b.cat
      if (c) consider('cat', key(c.x, c.z), b.x + c.x, b.z + c.z, 2.08, 2.65)
      const a = b.animal
      if (a)
        consider(
          a.dog ? 'dog' : 'bird',
          key(a.homeX, a.homeZ),
          b.x + a.homeX + a.x,
          b.z + a.homeZ + a.z,
          a.dog ? 1.64 : 1.32 + a.flight * [2.1, 2.65, 3.42][a.species],
          2.97,
        )
      for (const o of b.items)
        if (o.kind === 'post')
          consider('post', key(o.p.x, o.p.z), b.x + o.p.x, b.z + o.p.z, 2)
      for (const t of b.toys)
        if (t.kind === 'sign' || t.kind === 'parcel')
          consider(
            t.kind,
            t.seed,
            b.x + t.x,
            b.z + t.z,
            t.kind === 'sign' ? 2.67 : 1.22,
          )
      for (const f of b.parks)
        if (f.kind === 'fountain')
          consider(
            'fountain',
            key(f.px, f.pz),
            b.x + f.px,
            b.z + f.pz,
            2.58,
            3.65,
          )
    }
  }
  return best
}
