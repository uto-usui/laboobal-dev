import {
  along,
  blocks,
  elevation,
  hall,
  halfLength,
  halfWidth,
  height,
  inside,
  nearestIsland,
  radius,
  ramps,
  run,
  type Ramp,
} from './layout'

export interface Walker {
  x: number
  y: number
  z: number
  ramp?: Ramp
}

function step(p: Walker, x: number, z: number) {
  if (p.ramp) {
    const r = p.ramp
    if (Math.abs(z - r.z) > r.width / 2 - radius) return
    const s = along(r, x)
    if (s <= 0 || s >= run) {
      p.y = s <= 0 ? height : 0
      p.ramp = undefined
    } else p.y = elevation(s)
  } else {
    const up = p.y === height
    // 手すりの横から斜面へ乗り移らないよう、入口の線を横切ったときだけ階を離れる。
    let entering: Ramp | undefined
    for (const r of ramps) {
      const dz = Math.abs(z - r.z)
      if (dz >= r.width / 2 + radius) continue
      const to = up ? along(r, x) : run - along(r, x)
      if (to <= -radius || to >= run + radius) continue
      const from = up ? along(r, p.x) : run - along(r, p.x)
      if (dz > r.width / 2 - radius || from > 0) return
      if (to > 0) {
        if (up && r.belt) return
        entering = r
      }
    }
    if (up) {
      if (
        Math.abs(z) > hall.south - radius ||
        x < hall.west + radius ||
        (x > hall.east - radius &&
          !ramps.some(
            (r) =>
              r.top === hall.east && Math.abs(z - r.z) <= r.width / 2 - radius,
          ))
      )
        return
    } else if (
      Math.abs(x) > halfLength(nearestIsland(p.z)) - radius ||
      Math.abs(z - nearestIsland(p.z)) > halfWidth - radius
    )
      return
    for (const b of blocks) {
      if (b.bottom <= p.y && b.bottom + b.h > p.y && inside(b, x, z, radius))
        return
    }
    if (entering) {
      p.ramp = entering
      p.y = elevation(along(entering, x))
    }
  }
  p.x = x
  p.z = z
}

export interface Obstacle {
  x: number
  y: number
  z: number
}
export function move(
  p: Walker,
  dx: number,
  dz: number,
  waiting: Obstacle[] = [],
) {
  // 軸を分けると壁沿いの動きが残る。低いフレームレートで手すりを飛び越えないように刻む。
  if (p.ramp?.belt && dx * p.ramp.sign > 0) dx = 0
  const n = Math.ceil(Math.hypot(dx, dz) / 0.06)
  for (let i = 0; i < n; i++) {
    let sx = dx / n,
      sz = dz / n
    // 待っている人へ向かう分だけを取り除き、横をすり抜ける方向は残す。
    for (const q of waiting) {
      if (Math.abs(q.y - p.y) > 0.55) continue
      const x = p.x - q.x,
        z = p.z - q.z
      const dot = x * sx + z * sz
      if (dot >= 0 || (x + sx) ** 2 + (z + sz) ** 2 > 0.6 ** 2) continue
      const factor = dot / (x * x + z * z)
      sx -= x * factor
      sz -= z * factor
    }
    if (sx) step(p, p.x + sx, p.z)
    if (sz) step(p, p.x, p.z + sz)
  }
}
