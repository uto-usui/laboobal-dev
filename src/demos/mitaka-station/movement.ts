import { clamp, damp } from '../../shared/math'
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
  openingLength,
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
      if (to <= -radius || to >= (up ? openingLength(r) : run) + radius)
        continue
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

interface Passer extends Obstacle {
  direction: number
  speed: number
  offsetX?: number
  offsetZ?: number
}

// 乗り降りの時刻と歩く経路を保つため、よける分だけを別に持つ。
// 曲がり角で前の進行方向の「右」が主人公の側を向いても、横移動を一緒に回さない。
export function passBy(p: Passer, player: Walker, dt: number) {
  const { x, y, z } = p
  const center = nearestIsland(z)
  const free = y > 0 || Math.abs(z - center) < halfWidth - 0.46
  const distance = Math.hypot(player.x - x, player.z - z, player.y - y)
  const oldX = p.offsetX ?? 0,
    oldZ = p.offsetZ ?? 0
  let targetX = 0,
    targetZ = 0
  if (free && p.speed && distance < 1.9 && (y !== height || x > -26)) {
    const dx = Math.cos(p.direction),
      dz = -Math.sin(p.direction)
    const side = (x - player.x) * dx + (z - player.z) * dz
    const previous = oldX * dx + oldZ * dz
    const sign =
      Math.sign(Math.abs(side) < 0.13 && previous ? previous : side) || 1
    const approach = clamp((1.9 - distance) / 1.13, 0, 1)
    const offset = sign * clamp(0.9 - side * sign, 0, 1.04) * approach
    const nx = x + dx * offset,
      nz = z + dz * offset
    const clear =
      y === height ||
      (y === 0
        ? Math.abs(nz - center) < halfWidth - 0.45
        : ramps.some(
            (r) =>
              Math.abs(nz - r.z) < r.width / 2 - 0.4 &&
              along(r, nx) >= 0 &&
              along(r, nx) <= run,
          ))
    if (
      clear &&
      !blocks.some(
        (b) => b.bottom <= y && b.bottom + b.h > y && inside(b, nx, nz, 0.35),
      )
    ) {
      targetX = dx * offset
      targetZ = dz * offset
    }
  }
  p.offsetX = free && dt ? damp(oldX, targetX, 12, dt) : targetX
  p.offsetZ = free && dt ? damp(oldZ, targetZ, 12, dt) : targetZ
}
