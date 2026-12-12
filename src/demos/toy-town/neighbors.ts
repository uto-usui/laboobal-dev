import type { Vector2 } from 'three'
import { damp } from '../../shared/math'
import type { Block } from './street'
import type { Models } from './models'
import type { Play } from './sound'

export function neighbor(dog: boolean, n: number) {
  return {
    dog,
    x: dog ? -1.15 : -3.42,
    z: dog ? 4.48 : 1.51,
    phase: n % 5,
    near: false,
    turn: 0,
    flight: 0,
    pace: 0,
  }
}

export function visit(
  b: Block,
  p: Vector2,
  time: number,
  dt: number,
  reduced: boolean,
  play: Play,
) {
  const a = b.animal
  if (!a) return false
  const dx = p.x - b.x - a.x,
    dz = p.y - b.z - a.z
  const d = Math.hypot(dx, dz)
  const near = d < (a.near ? 3.1 : 2.45)
  if (near && !a.near) play(a.dog ? 'bark' : 'chirp')
  a.near = near
  if (reduced) return false
  // 犬は少し歩いては立ち止まる。何も動かない間は描き直しを休む。
  if (a.dog && !near && time % 9 > 6) return false
  const before = a.x
  if (a.dog) {
    const target = near
      ? dx > 0
        ? -1.91
        : 1.75
      : 1.84 * Math.sin(time * 0.91 + a.phase)
    a.x = damp(a.x, target, near ? 2 : 3, dt)
    a.pace += Math.abs(before - a.x) * 6
  } else {
    a.flight = damp(a.flight, near ? 1 : 0, near ? 6 : 2.8, dt)
    if (a.flight < 0.001) a.flight = 0
    a.z = 1.51 + 0.72 * a.flight
  }
  const angle = near
    ? Math.atan2(dx, dz)
    : a.dog
      ? Math.sign(a.x - before) * 1.48
      : 0.9
  const diff = Math.atan2(Math.sin(angle - a.turn), Math.cos(angle - a.turn))
  a.turn += damp(0, diff, 11, dt)
  return a.dog || a.flight > 0 || Math.abs(diff) > 0.002
}

export function drawNeighbor(
  m: Models,
  b: Block,
  time: number,
  reduced: boolean,
) {
  const a = b.animal
  if (!a) return
  const { at, place, contact } = m
  const x = b.x + a.x,
    z = b.z + a.z
  at(x, 0, z, a.turn)
  contact(0, 0, 0.91, 1.24, 0.023)
  const dark = 0x422d37
  const white = 0xfff7de
  if (a.dog) {
    const fur = 0xd5803b
    const step = reduced ? 0 : Math.sin(a.pace)
    place('egg', fur, 0, 0.54, 0, 0.66, 0.61, 1.02)
    place('tube', 0xf0452f, 0, 0.73, 0.31, 0.61, 0.16, 0.63)
    place('egg', fur, 0, 0.99, 0.36, 0.82, 0.77, 0.77)
    place('egg', white, 0, 0.9, 0.67, 0.51, 0.36, 0.32)
    place('egg', dark, 0, 0.98, 0.82, 0.16, 0.12, 0.13)
    for (const s of [-1, 1]) {
      place(
        'point',
        fur,
        0.26 * s,
        1.32,
        0.32,
        0.35,
        0.41,
        0.32,
        0,
        0,
        -s * 0.23,
      )
      place('egg', dark, 0.17 * s, 1.06, 0.69, 0.082, 0.12, 0.09)
      for (const t of [-1, 1])
        place(
          'bevel',
          white,
          s * 0.19,
          0.24 + Math.max(0, step * t * s) * 0.11,
          t * 0.28 + step * s * t * 0.12,
          0.19,
          0.45,
          0.21,
        )
    }
    const wag = reduced ? 0 : Math.sin(time * (a.near ? 19 : 6))
    place(
      'egg',
      white,
      wag * 0.16,
      0.73,
      -0.49,
      0.22,
      0.57,
      0.23,
      -0.62,
      0,
      -wag * 0.56,
    )
  } else {
    const f = a.flight
    at(x, 2.8 * f, z, a.turn)
    place('egg', white, 0, 0.28, 0, 0.57, 0.57, 0.75)
    place('egg', 0x5386c9, 0, 0.54, 0.17, 0.53, 0.49, 0.48)
    place('point', 0xffb225, 0, 0.49, 0.47, 0.23, 0.32, 0.26, Math.PI / 2)
    for (const s of [-1, 1]) {
      place('egg', dark, s * 0.14, 0.57, 0.35, 0.078, 0.082, 0.08)
      const flap = reduced ? 0 : Math.sin(time * 22) * f
      place(
        'egg',
        0x4477c6,
        (0.26 + 0.22 * f) * s,
        0.3 + 0.26 * flap,
        -0.07,
        0.21 + 0.64 * f,
        0.24,
        0.54,
        0,
        0,
        s * flap,
      )
    }
  }
}
