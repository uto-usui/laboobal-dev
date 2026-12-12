import { clamp } from '../../shared/math'
export type Solid = {
  x: number
  z: number
  w: number
  d: number
  r: number
  top: number
  angle: number
}
export const circle = (x: number, z: number, r: number, top = 8): Solid => ({
  x,
  z,
  r,
  top,
  w: 0,
  d: 0,
  angle: 0,
})
export const box = (
  x: number,
  z: number,
  w: number,
  d: number,
  top = 8,
  angle = 0,
): Solid => ({ x, z, w, d, top, r: 0, angle })

// 斜めの壁は人を建物の座標に移してから、壁までの最短の向きを求める。
export function gap(s: Solid, x: number, z: number) {
  const c = Math.cos(s.angle),
    a = Math.sin(s.angle)
  const u = (x - s.x) * c - (z - s.z) * a,
    v = (x - s.x) * a + (z - s.z) * c
  const du = u - clamp(u, -s.w, s.w),
    dv = v - clamp(v, -s.d, s.d)
  return { x: du * c + dv * a, z: dv * c - du * a }
}
export function distance(s: Solid, x: number, z: number) {
  const g = gap(s, x, z)
  return Math.hypot(g.x, g.z) - s.r
}
