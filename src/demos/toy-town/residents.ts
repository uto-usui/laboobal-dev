import type { Vector2 } from 'three'
import { basis, canal, mix, type Plan, type Point } from './lanes'
import type { Models } from './models'
import type { Block } from './district'
import { damp } from '../../shared/math'
import { blink } from './walker'

type Role =
  | 'shopper'
  | 'market'
  | 'hill'
  | 'child'
  | 'porter'
  | 'chat'
  | 'rest'
  | 'cart'
  | 'boat'
  | 'dog'
  | 'bird'
export function residents(plan: Plan) {
  const { i, j } = plan
  const seed = Math.abs((Math.imul(i, 438791) ^ Math.imul(j + 2, 173881)) >>> 0)
  const water = canal(i)
  const people: {
    role: Role
    base: Point
    angle: number
    range: number
    seed: number
    water: boolean
    x: number
    z: number
    phase: number
    yielding: number
    greet: number
    face: number
  }[] = []
  function add(role: Role, p: Point, angle: number, range = 0) {
    const k = seed + people.length * 157
    people.push({
      role,
      base: p,
      angle,
      range,
      seed: k,
      water,
      x: p.x,
      z: p.z,
      phase: (k % 61) / 9,
      yielding: 0,
      greet: 0,
      face: angle,
    })
  }
  if (water) {
    const [a, b, c, d] = plan.areas[0].poly
    const f = basis(mix(a, b, 0.5), mix(d, c, 0.5))
    if ((j + 1) % 2 === 0 && (j + 1) % 4 === 0)
      add('boat', f.at(f.len * 0.62, 0), f.angle, Math.min(4, f.len * 0.2))
    if (j % 3 === 0) add('bird', f.at(6.5, 6.66), f.angle)
  }
  for (const o of plan.items) {
    if (o.kind === 'bench' && (!water || j % 2 === 0)) add('rest', o.p, o.angle)
    if (o.kind === 'carousel')
      add('child', { x: o.p.x - 2.84, z: o.p.z + 1.34 }, 1.1)
    if (o.kind === 'stall') {
      const face = o.angle
      const spot = {
        x: o.p.x + Math.sin(face) * 2.45,
        z: o.p.z + Math.cos(face) * 2.45,
      }
      if (o.variant !== 2)
        add('porter', spot, face, o.variant === 0 ? 0.49 : 1.19)
      if (o.variant === 2) add('market', spot, face + Math.PI, 1.31)
      else {
        const direction = o.variant === 1 ? 1 : -1
        add(
          'market',
          { x: spot.x + 2.05 * direction, z: spot.z + 0.42 },
          face + Math.PI,
          0.54,
        )
      }
    }
    if (o.kind === 'parasol') {
      add('chat', { x: o.p.x - 6.31, z: o.p.z + 0.59 }, 1.4)
      add('chat', { x: o.p.x - 4.89, z: o.p.z + 1.18 }, -1.88)
    }
  }
  const street = plan.roads.find((r) => r.rank === 'main' && !r.bridge)
  if (street) {
    const f = basis(street.a, street.b)
    if (i % 3 === 0)
      add('cart', f.at(f.len * 0.5, 0.56), f.angle, f.len * 0.5 - 2.1)
    if (i % 3 === 0 && j % 3 === 0) add('dog', f.at(5, -2.62), f.angle)
  }
  if (!water && plan.blocks[0].hill) {
    const r = plan.roads[1]
    const f = basis(r.a, r.b)
    add('hill', f.at(f.len * 0.6, r.w / 2 + 0.38), f.angle + Math.PI, 2.6)
  }
  if (!water && !plan.blocks[0].hill) {
    const road = plan.roads[1]
    const f = basis(road.a, road.b)
    // 歩道の両側とも、すれ違うときは玄関マットのある側を空けて車道側へよける。
    if (seed % 3 !== 1 || (i === -1 && j === 0))
      add(
        'shopper',
        f.at(f.len * 0.42, road.w / 2 + 0.41),
        f.angle + Math.PI,
        Math.min(8, f.len * 0.26),
      )
    if (seed % 5 === 0)
      add(
        'porter',
        f.at(f.len * 0.62, -road.w / 2 - 0.41),
        f.angle,
        Math.min(6, f.len * 0.26),
      )
  }
  if (!water && seed % 7 === 3) {
    const road = plan.roads[1]
    const f = basis(road.a, road.b)
    add('bird', f.at(f.len * 0.23, -road.w / 2 - 0.86), 0)
  }
  return people
}
export function animateResidents(
  b: Block,
  p: Vector2,
  dt: number,
  reduced: boolean,
) {
  let active = false
  if (reduced) return false
  for (const a of b.population) {
    const dx = p.x - b.x - a.x,
      dz = p.y - b.z - a.z
    if (Math.hypot(dx, dz) > 26) continue
    const seated = a.range === 0
    const speed =
      a.role === 'cart'
        ? 2.1
        : a.role === 'boat'
          ? 1.15
          : a.role === 'porter'
            ? 0.84
            : 1.26
    a.phase += (dt * speed) / Math.max(1, a.range)
    const close = Math.hypot(dx, dz) < (a.role === 'cart' ? 2.5 : 1.37)
    const aim = seated
      ? a.angle
      : a.angle + (Math.cos(a.phase) > 0 ? Math.PI / 2 : -Math.PI / 2)
    const facing = close && a.role !== 'boat' ? Math.atan2(dx, dz) : aim
    a.face += damp(
      0,
      Math.atan2(Math.sin(facing - a.face), Math.cos(facing - a.face)),
      6,
      dt,
    )
    a.yielding = damp(
      a.yielding,
      close && !seated && a.role !== 'boat' ? 0.72 : 0,
      7,
      dt,
    )
    // 近くに来た人へ手を振る。荷物を抱えた人は顔だけを向ける。
    a.greet = damp(a.greet, close && a.role !== 'porter' ? 1 : 0, 9, dt)
    const dist = Math.sin(a.phase) * a.range
    a.x = a.base.x + Math.cos(a.angle) * dist + Math.sin(a.angle) * a.yielding
    a.z = a.base.z - Math.sin(a.angle) * dist + Math.cos(a.angle) * a.yielding
    active = true
  }
  return active
}
export function drawResidents(
  m: Models,
  b: Block,
  time: number,
  seen: (p: { x: number; z: number }, margin: number) => boolean,
) {
  const { place, contact } = m
  for (const a of b.population) {
    if (!seen(a, a.role === 'boat' ? 3 : 1.5)) continue
    const x = b.x + a.x,
      z = b.z + a.z
    const sitting = a.role === 'rest' || a.role === 'boat'
    const walking = a.range > 0
    const step = walking ? Math.sin(Math.sin(a.phase) * a.range * 6.2) : 0
    const c = [0x468a89, 0xde8647, 0x4d6895, 0xac6177][a.seed % 4]
    const hair = [0x5c3432, 0x4c4043, 0xba6c32, 0x716966][(a.seed >>> 4) % 4]
    const skin = 0xffbc8a
    m.at(
      x,
      a.role === 'boat' ? -2.24 : a.role === 'cart' ? -0.17 : 0,
      z,
      a.face,
    )
    if (a.role === 'boat') {
      place('egg', 0x367571, 0, 0.2, 0, 2.31, 0.89, 4.41)
      place('egg', 0xffecc9, 0, 0.39, 0, 2.11, 0.72, 4.13)
      place('egg', 0xb9794e, 0, 0.55, 0, 1.82, 0.61, 3.81)
      for (const t of [-1, 0, 1])
        place('box', 0xffbf76, 0, 0.87, t, 1.58, 0.12, 0.26)
      place('ring', 0xe65a37, 0.23, 1.03, 1.1, 0.89, 0.9, 0.64, Math.PI / 2)
      m.at(x, -1.93, z, a.face)
    } else contact(0, 0, 1, 0.8)
    if (a.role === 'cart') {
      for (const s of [-1, 1])
        place(
          'tube',
          0x3a414b,
          s * 0.5,
          0.35,
          0.74,
          0.69,
          0.14,
          0.69,
          0,
          0,
          Math.PI / 2,
        )
      place('bevel', 0x438b83, 0, 0.69, 0.87, 1.03, 0.55, 0.88)
      place('box', 0xc58247, 0, 1.08, 0.85, 0.79, 0.39, 0.67)
    }
    const h =
      a.role === 'child' ? 0.74 : sitting ? 1 : 0.89 + (a.seed % 5) * 0.05
    m.stretch(1 + (a.seed % 3) * 0.09, h, 1)
    const bounce = sitting ? 0.29 : 0.055 * Math.abs(step)
    for (const side of [-1, 1]) {
      if (sitting)
        place(
          'tube',
          0x3d4860,
          side * 0.15,
          0.76,
          0.31,
          0.21,
          0.58,
          0.21,
          Math.PI / 2,
        )
      place(
        'tube',
        0x3d4860,
        side * 0.15,
        sitting ? 0.47 : 0.34,
        sitting ? 0.58 : side * step * 0.14,
        0.19,
        0.62,
        0.21,
        -side * step * 0.51,
      )
      place(
        'egg',
        0x533b39,
        side * 0.15,
        sitting ? 0.19 : 0.12,
        sitting ? 0.63 : side * step * 0.23 + 0.06,
        0.26,
        0.21,
        0.36,
      )
      const wave = side > 0 ? a.greet : 0
      place(
        'egg',
        skin,
        side * (0.385 + 0.13 * wave),
        0.84 + bounce + 0.36 * wave,
        a.role === 'porter' ? 0.35 : -side * step * 0.21 * (1 - wave),
        0.21,
        0.4,
        0.23,
        0,
        0,
        -wave * (0.5 + 0.38 * Math.sin(time * 11)),
      )
    }
    place('egg', c, 0, 0.92 + bounce, 0, 0.77, 0.89, 0.66)
    place('egg', hair, 0, 1.53 + bounce, -0.08, 0.97, 0.92, 0.94)
    place('egg', skin, 0, 1.48 + bounce, 0.092, 0.9, 0.79, 0.87)
    for (const s of [-1, 1]) {
      place(
        'egg',
        0x312435,
        0.16 * s,
        1.49 + bounce,
        0.49,
        0.072,
        0.112 * blink(time, a.seed % 11),
        0.054,
      )
      place(
        'egg',
        0xf0907a,
        0.27 * s,
        1.38 + bounce,
        0.44,
        0.15,
        0.09,
        0.07,
        0,
        s * 0.5,
      )
    }
    if (a.role === 'porter')
      place('box', 0xdc9152, 0, 0.89 + bounce, 0.46, 0.66, 0.54, 0.58)
    if (a.seed % 2) {
      place('tube', 0xffca63, 0, 1.84 + bounce, 0, 1.06, 0.09, 1.06)
      place('tube', 0xfee199, 0, 1.94 + bounce, 0, 0.72, 0.29, 0.72)
    } else
      place('bevel', 0xbc7044, -0.36, 0.78 + bounce, -0.16, 0.29, 0.43, 0.46)
  }
}
