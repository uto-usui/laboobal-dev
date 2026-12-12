import { clamp } from '../../shared/math'
import type { Kind } from './street'

export type Solid = {
  x: number
  z: number
  w: number
  d: number
  r: number
  top: number
}
export const hasPost = (kind: Kind, n: number) =>
  kind === 'bread' || n % 4 === 2

// 円は幹や丸い店、長方形は壁やベンチ。top は上を通り抜けられる高さ。
export function fixtures(kind: Kind, n: number, width: number) {
  const solids: Solid[] = []
  function circle(x: number, z: number, r: number, top = 8) {
    solids.push({ x, z, r, top, w: 0, d: 0 })
  }
  function box(x: number, z: number, w: number, d: number, top = 8) {
    solids.push({ x, z, w, d, top, r: 0 })
  }
  if (kind === 'fountain' || kind === 'carousel') {
    circle(
      0,
      0,
      kind === 'fountain' ? 2.13 : 1.94,
      kind === 'fountain' ? 2.4 : 0.57,
    )
    if (kind === 'carousel') circle(0, 0, 0.16, 1.75)
    box(0, -3.11, 1.47, 0.46, 0.68)
    box(0, -3.5, 1.47, 0.1, 1.4)
    circle(-3.45, -2.9, 0.23)
    circle(3.57, 2.94, 0.22)
    circle(2.87, -3.68, 0.19)
    box(-3.42, 3.41, 1.31, 0.48, 0.79)
  } else {
    if (kind === 'donut' || kind === 'ice') circle(0, 0, 2.83)
    else box(0, 0, width, kind === 'market' ? 1.5 : 2.74)
    if (hasPost(kind, n)) circle(-3.83, 3.95, 0.46, 1.94)
    circle(2.52, 3.2, 0.42, 1.07)
    circle(3.94, 2.87, 0.2)
    circle(-3.93, -2.51, 0.22)
  }
  return solids
}

export function distance(s: Solid, x: number, z: number) {
  const dx = x - s.x,
    dz = z - s.z
  return Math.hypot(dx - clamp(dx, -s.w, s.w), dz - clamp(dz, -s.d, s.d)) - s.r
}
