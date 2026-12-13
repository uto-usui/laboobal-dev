import { Vector2 } from 'three'
import { clamp } from '../../shared/math'
import { box, circle, distance, gap, type Solid } from './fixtures'
import type { RoomKind, Building } from './lanes'
import type { Play } from './sound'
import type { Walker } from './walker'
import type { Town } from './town'

export type Entrance = {
  kind: RoomKind
  shop: Building['shop']
  seed: number
  x: number
  z: number
  angle: number
}

export function entrance(b: Building): Entrance | undefined {
  if (!b.room) return
  const s = Math.sin(b.angle),
    c = Math.cos(b.angle)
  const side = -b.width + 0.85
  return {
    kind: b.room,
    shop: b.shop,
    seed: b.n,
    angle: b.angle,
    x: b.p.x + side * c + b.depth * s,
    z: b.p.z - side * s + b.depth * c,
  }
}

type Furnishing =
  | 'counter'
  | 'table'
  | 'seat'
  | 'shelf'
  | 'plant'
  | 'lamp'
  | 'mat'
  | 'clerk'
  | 'box'
  | 'bed'
  | 'fruit'
  | 'flowers'
  | 'cycle'
  | 'sofa'
  | 'desk'
  | 'barrel'
  | 'bar'
export type Piece = {
  kind: Furnishing
  x: number
  z: number
  a: number
  color: number
  w: number
  d: number
  h: number
}
export const width = 6.4,
  depth = 5.3
export const extra = 8.6
export const exitMat = { center: depth - 0.51, length: 1.2 }

const zero = new Vector2()
export class Room {
  furniture: Piece[] = []
  solids: Solid[] = []
  lit = new Set<Piece>()
  wobble = 0
  seat?: Piece
  active?: Piece
  left = false
  right = false
  private local = new Vector2()
  readonly door: Entrance
  constructor(door: Entrance) {
    this.door = door
    const { kind, seed, shop } = door
    this.right =
      kind === 'house' ||
      (kind === 'shop' && seed % 2 === 0) ||
      (kind === 'warehouse' && seed % 3 !== 0)
    this.left = kind === 'warehouse' && seed % 3 === 2
    const mirror = seed % 2 ? 1 : -1
    const shade = [0xd87550, 0x448d7e, 0x6e90b0, 0xe0a535][(seed >>> 4) % 4]
    const add = (
      type: Furnishing,
      x: number,
      z: number,
      w: number,
      d: number,
      h: number,
      a = 0,
      color = shade,
    ) => {
      this.furniture.push({ kind: type, x, z, a, color, w, d, h })
      if (h > 0)
        this.solids.push(
          type === 'seat' ||
            type === 'plant' ||
            type === 'clerk' ||
            type === 'lamp' ||
            type === 'barrel'
            ? circle(x, z, type === 'clerk' ? 0.62 : w / 2, h)
            : box(x, z, w / 2, d / 2, h, a),
        )
    }
    // 家具の配置は建物の種と用途だけで決める。扉の正面と隣室への通路は空ける。
    if (kind === 'cafe') {
      add('bar', -0.42, -2.38, 6.76, 1.24, 1.12)
      add('clerk', 0.2, -3.63, 0.84, 0.8, 2, 0, 0x388e89)
      add('shelf', -2.5, -4.74, 4.54, 0.72, 2.72)
      add('table', -3.32, 1.45, 1.93, 1.41, 0.89)
      add('table', 3.44, 1.23, 1.94, 1.39, 0.89)
      for (const x of [-3.32, 3.44]) {
        add('seat', x, 2.75, 0.79, 0.73, 0.58, Math.PI)
        add('seat', x, 0.015, 0.79, 0.73, 0.58)
      }
      add('plant', 5.34, -3.57, 1.42, 1.42, 1.66)
      add('lamp', -5.51, 3.84, 0.65, 0.65, 2.71)
      add('mat', 0, 0.18, 2.59, 5.2, 0)
    } else if (kind === 'shop') {
      add('counter', -1, -2.58, 5.84, 1.16, 1.12)
      add('clerk', -0.76, -3.87, 0.82, 0.8, 2, 0, 0xe5aa3c)
      add('shelf', -5.76, -1.1, 4.68, 0.91, 2.51, Math.PI / 2)
      add('shelf', 2.85, -4.68, 4.44, 0.91, 2.51)
      const goods = shop === 'flowers' || shop === 'cycle' ? shop : 'fruit'
      for (const x of [-2.91, 3.12])
        add(goods, x, 1.32, 2.64, 1.12, 1.31, 0, x < 0 ? 0xe27756 : 0xedb844)
      add('plant', 5.41, 4.13, 1.12, 1.12, 1.51)
      add('mat', 0, 3.72, 2.6, 1.26, 0)
    } else if (kind === 'house') {
      add('mat', -1, -0.75, 6.52, 4.92, 0, 0, 0xc68359)
      add('sofa', -1.57, -2.41, 4.27, 1.45, 0.85)
      add('table', -1.43, -0.24, 2.45, 1.34, 0.72)
      add('shelf', -5.76, -2.25, 3.7, 0.89, 2.73, Math.PI / 2)
      add('desk', 3.27, -4.21, 3.15, 1.21, 0.87)
      add('clerk', 3.5, -2.97, 0.81, 0.8, 2, -0.6)
      add('lamp', 2.19, 1.63, 0.71, 0.71, 2.68)
      add('plant', -5.24, 3.88, 1.32, 1.32, 1.51)
      add('seat', -3.24, 2.13, 0.79, 0.74, 0.55, Math.PI)
    } else {
      add('desk', -0.6, -4.06, 5.4, 1.31, 1.05)
      add('clerk', -0.42, -2.63, 0.86, 0.8, 2, 0.42, 0xcb7747)
      for (let i = 0; i < 3; i++)
        for (let k = 0; k <= i; k++)
          add(
            'box',
            mirror * (2.16 + i * 1.35),
            2.97 - k * 1.38,
            1.26,
            1.26,
            0.74 + 0.55 * i,
          )
      add('barrel', -4.41 * mirror, -3.82, 1.42, 1.42, 1.62)
      add('barrel', -5.04 * mirror, -1.95, 1.31, 1.31, 1.44)
      add('lamp', -2.91 * mirror, 1.78, 0.65, 0.65, 2.43)
    }
    if (this.right) {
      const center = width + extra / 2
      add('shelf', center, -4.62, 4.81, 0.82, 2.44)
      if (kind === 'house') {
        add('mat', center, 0.33, 3.82, 5.69, 0)
        add('bed', center + 2.21, 1.06, 2.43, 4.1, 0.85)
        add('lamp', center - 1.76, -2.9, 0.79, 0.79, 2.61)
        add('desk', center - 1.05, 3.83, 3.3, 1.19, 0.85, Math.PI)
      } else {
        for (let i = 0; i < 3; i++)
          add(
            'box',
            center + 2.34,
            i * 1.55 - 1.88,
            1.36,
            1.34,
            0.86 + i * 0.32,
          )
        add('desk', center, 3.44, 3.67, 1.51, 0.97)
      }
    }
    if (this.left)
      for (let i = 0; i < 3; i++) {
        add('barrel', -width - extra + 1.5, -2 + i * 1.84, 1.52, 1.52, 1.51)
        add('box', -width - 3.37, -3.06 + i * 3.08, 1.37, 1.37, 1.28)
      }
  }

  get minX() {
    return -width - (this.left ? extra : 0)
  }
  get maxX() {
    return width + (this.right ? extra : 0)
  }
  toLocal(p: Vector2) {
    return this.local.copy(p).rotateAround(zero, this.door.angle)
  }
  toWorld(p: Vector2) {
    return p.rotateAround(zero, -this.door.angle)
  }
  floor(p: Vector2, feet: number) {
    const q = this.toLocal(p)
    let top = 0
    for (const obj of this.solids)
      if (obj.top <= feet + 0.001 && distance(obj, q.x, q.y) < 0.38)
        top = Math.max(top, obj.top)
    return top
  }
  update(player: Walker, goal: Vector2, dt: number, play: Play) {
    const q = this.toLocal(player.position)
    q.x = clamp(q.x, this.minX + 0.44, this.maxX - 0.44)
    q.y = clamp(q.y, -depth + 0.44, depth - 0.38)
    for (const s of [-1, 1]) {
      if (s < 0 ? !this.left : !this.right) continue
      if (Math.abs(q.x - s * width) < 0.46 && Math.abs(q.y) > 1.08)
        q.x = s * width + (q.x >= s * width ? 0.46 : -0.46)
    }
    for (const obstacle of this.solids) {
      if (player.height >= obstacle.top - 0.001) continue
      const diff = gap(obstacle, q.x, q.y)
      const d = Math.hypot(diff.x, diff.z)
      const r = 0.48 + obstacle.r
      if (d > 0 && d < r) {
        q.x += diff.x * (r / d - 1)
        q.y += diff.z * (r / d - 1)
      }
    }
    const near = this.furniture.find((o) => {
      if (o.kind === 'lamp' || o.kind === 'seat')
        return Math.hypot(o.x - q.x, o.z - q.y) < 1.19
      if (o.kind === 'shelf') {
        const dx = q.x - o.x,
          dz = q.y - o.z
        return (
          Math.abs(dx * Math.cos(o.a) - dz * Math.sin(o.a)) < o.w / 2 &&
          Math.abs(dx * Math.sin(o.a) + dz * Math.cos(o.a)) < 1.14
        )
      }
      return false
    })
    if (near !== this.active) {
      this.active = near
      if (near?.kind === 'lamp') {
        if (!this.lit.delete(near)) this.lit.add(near)
        play('bell')
      }
      if (near?.kind === 'shelf') {
        this.wobble = player.reduced ? 0 : 1
        play('fall')
      }
    }
    if (goal.lengthSq() || !player.landed) this.seat = undefined
    else if (near?.kind === 'seat' && !this.seat && player.height === 0) {
      this.seat = near
      player.angle = near.a + this.door.angle
    }
    this.wobble = Math.max(0, this.wobble - dt * 1.6)
    player.position.copy(this.toWorld(q))
  }
}

export class Passage {
  inside = false
  progress = 0
  room?: Room
  locked?: Entrance
  boundary = new Vector2()
  facing = new Vector2()
  get transitioning() {
    return this.inside ? this.progress < 1 : this.progress > 0
  }

  advance(dt: number, reduced: boolean) {
    this.progress = clamp(
      this.progress + ((this.inside ? 1 : -1) * dt) / (reduced ? 0.12 : 0.48),
      0,
      1,
    )
  }

  cross(town: Town, player: Walker, goal: Vector2) {
    const p = player.position
    if (this.inside) {
      const room = this.room!
      const q = room.toLocal(p)
      if (
        player.height > 0.2 ||
        q.y < exitMat.center - exitMat.length / 2 ||
        Math.abs(q.x) > 0.87 ||
        goal.dot(this.facing) < Math.max(0.18, goal.length() * 0.54)
      )
        return false
      this.inside = false
      this.locked = room.door
      p.copy(this.boundary).addScaledVector(this.facing, 0.97)
      player.angle = room.door.angle
      return true
    }
    if (this.locked && p.distanceTo(this.boundary) > 1.27)
      this.locked = undefined
    if (!goal.lengthSq() || player.height > 0.2 || this.locked) return false
    for (const b of town.blocks)
      for (const door of b.doors) {
        const dx = p.x - b.x - door.x,
          dz = p.y - b.z - door.z
        if (Math.abs(dx) > 3 || Math.abs(dz) > 3) continue
        const s = Math.sin(door.angle),
          c = Math.cos(door.angle)
        const forward = goal.x * s + goal.y * c
        const offset = dx * c - dz * s,
          away = dx * s + dz * c
        if (
          Math.abs(offset) > 0.57 ||
          away < 0 ||
          away > 0.81 ||
          forward > -0.18 ||
          -forward < goal.length() * 0.54
        )
          continue
        this.boundary.set(b.x + door.x, b.z + door.z)
        this.facing.set(s, c)
        this.room = new Room(door)
        this.inside = true
        p.set(0, depth - 0.89)
        this.room.toWorld(p)
        player.angle = door.angle + Math.PI
        return true
      }
    return false
  }
}
