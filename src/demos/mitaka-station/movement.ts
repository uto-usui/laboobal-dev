import { treadWidth } from './belt'
import { clamp, damp } from '../../shared/math'
import {
  along,
  blocks,
  centerRail,
  railOpening,
  rampHeight,
  hall,
  eastLimit,
  halfLength,
  halfWidth,
  height,
  inside,
  nearestIsland,
  openingLength,
  radius,
  ramps,
  rampSpan,
  type Ramp,
} from './layout'

export interface Walker {
  x: number
  y: number
  z: number
  ramp?: Ramp
}

const clearance = (r: Ramp) => (r.belt ? treadWidth : r.width) / 2 - radius

function hitsRail(r: Ramp, s: number, z: number) {
  const rail = centerRail(r)
  // 先端は階段の両端で床に折り返す。踊り場では上下の手すりの間を横切れる。
  return (
    rail !== undefined &&
    Math.abs(z - rail) < radius + 0.025 &&
    s > -0.26 - radius &&
    s < rampSpan(r) + 0.26 + radius &&
    Math.abs(s - rampSpan(r) / 2) > railOpening / 2 - radius - 0.025
  )
}

function step(p: Walker, x: number, z: number) {
  if (p.ramp) {
    const r = p.ramp
    if (Math.abs(z - r.z) > clearance(r)) return
    const s = along(r, x)
    if (hitsRail(r, s, z)) return
    if (s <= 0 || s >= rampSpan(r)) {
      p.y = s <= 0 ? height : 0
      p.ramp = undefined
    } else p.y = rampHeight(r, s)
  } else {
    const up = p.y === height
    // 手すりの横から斜面へ乗り移らないよう、入口の線を横切ったときだけ階を離れる。
    let entering: Ramp | undefined
    for (const r of ramps) {
      const dz = Math.abs(z - r.z)
      if (dz >= r.width / 2 + radius) continue
      const at = along(r, x)
      if ((!up || at < openingLength(r)) && hitsRail(r, at, z)) return
      const to = up ? at : rampSpan(r) - at
      if (to <= -radius || to >= (up ? openingLength(r) : rampSpan(r)) + radius)
        continue
      const from = up ? along(r, p.x) : rampSpan(r) - along(r, p.x)
      if (dz > clearance(r) || from > 0) return
      if (to > 0) {
        if (up && r.belt) return
        entering = r
      }
    }
    if (up) {
      if (
        Math.abs(z) > hall.south - radius ||
        x < hall.west + radius ||
        (x > eastLimit(z) - radius &&
          !ramps.some(
            (r) =>
              r.top === eastLimit(z) &&
              Math.abs(z - r.z) <= r.width / 2 - radius,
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
      p.y = rampHeight(entering, along(entering, x))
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
  avoidance?: { x: number; z: number }
  steering?: number
}

// 乗り降りの時刻は保ち、よける分だけを駅の座標で持つ。
// 相対速度に直交する方向に動けば、横切る主人公の行く手にも飛び出しにくい。
export function passBy(p: Passer, player: Walker, dt: number, vx = 0, vz = 0) {
  const { x, y, z } = p
  const center = nearestIsland(z)
  const free = y > 0 || Math.abs(z - center) < halfWidth - 0.46
  const rx = x - player.x,
    rz = z - player.z
  const distance = Math.hypot(rx, rz, player.y - y)
  const oldX = p.offsetX ?? 0,
    oldZ = p.offsetZ ?? 0
  const forwardX = Math.sin(p.direction) * p.speed
  const forwardZ = Math.cos(p.direction) * p.speed
  let targetX = 0,
    targetZ = 0
  if (
    free &&
    p.speed &&
    Math.abs(y - player.y) < 0.85 &&
    distance < 6 &&
    (y !== height || x > -26)
  ) {
    const ux = forwardX - vx,
      uz = forwardZ - vz
    const speed = Math.hypot(ux, uz)
    const until = -(ux * rx + uz * rz) / Math.max(0.01, speed * speed)
    const side = (rx * uz - rz * ux) / Math.max(0.1, speed)
    if (
      !p.avoidance &&
      speed > 0.1 &&
      Math.abs(side) < 0.91 &&
      until < 1.25 &&
      until > -0.16
    ) {
      const sign = Math.sign(side) || 1
      p.avoidance = { x: (sign * uz) / speed, z: (-sign * ux) / speed }
    }
    // 進路が交わった後も十分な距離ができるまで左右を決め直さない。
    if (p.avoidance && (distance < 1.52 || (until > 0 && until < 1.35))) {
      const { x: dx, z: dz } = p.avoidance
      const offset = clamp(0.9 - rx * dx - rz * dz, 0, 1.03)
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
                along(r, nx) <= rampSpan(r),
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
  }
  if (!targetX && !targetZ && distance > 1.52) p.avoidance = undefined
  const delta = Math.hypot(targetX - oldX, targetZ - oldZ)
  const mix = dt
    ? Math.min(1 - Math.exp(-6 * dt), (1.15 * dt) / Math.max(delta, 0.001))
    : 1
  p.offsetX = oldX + mix * (targetX - oldX)
  p.offsetZ = oldZ + mix * (targetZ - oldZ)
  // 経路の向きを書き換えると次フレームの予測が揺れるので、描画だけを進行方向に寄せる。
  if (dt) {
    const dx = forwardX + (p.offsetX - oldX) / dt,
      dz = forwardZ + (p.offsetZ - oldZ) / dt
    const angle = Math.atan2(dx, dz) - p.direction
    const turn = p.speed
      ? clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -0.88, 0.88)
      : 0
    p.steering = damp(p.steering ?? 0, turn, 10, dt)
  }
  return p.direction + (p.steering ?? 0)
}
