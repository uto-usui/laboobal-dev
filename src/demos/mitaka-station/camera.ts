import type { PerspectiveCamera } from 'three'
import { clamp, damp } from '../../shared/math'
import {
  along,
  blocks,
  rampHeight,
  hasLanding,
  westEnclosure,
  hall,
  eastLimit,
  height,
  halfWidth,
  nearestIsland,
  openingLength,
  inside,
  ramps,
  rampSpan,
} from './layout'
import type { Walker } from './movement'

function obstructed(x: number, y: number, z: number) {
  if (y < 0.14 || y > height + 4.3) return true
  for (const b of blocks) {
    if (
      y > b.bottom - 0.15 &&
      y < b.bottom + b.h + 0.15 &&
      inside(b, x, z, 0.15)
    )
      return true
  }
  if ((x > 38.4 || x < -35.9) && y > 4.0) return true
  for (const r of ramps) {
    const s = along(r, x)
    if (s < 0 || s > rampSpan(r) || Math.abs(z - r.z) > r.width / 2 + 0.06)
      continue
    if (hasLanding(r)) {
      const { length, thickness, lintel, beamAt, beamDepth } = westEnclosure
      if (
        s < length + 0.12 &&
        y < height &&
        Math.abs(z - r.z) > (r.width - thickness) / 2 - 0.09
      )
        return true
      if (
        Math.abs(s - beamAt) < beamDepth / 2 + 0.15 &&
        y > lintel - 0.12 &&
        y < height
      )
        return true
    }
    const end = openingLength(r)
    if (s > end - 0.2 && y > height - 0.55 && y < height + 1.25) return true
    const rail = Math.abs(z - r.z) > r.width / 2 - 0.12
    if (
      rail &&
      (y < rampHeight(r, s) + 1.12 ||
        (!r.belt && y > height - 0.51 && y < height + 1.21))
    )
      return true
    return y < rampHeight(r, s) + 0.2
  }
  return (
    x > hall.west &&
    x < eastLimit(z) &&
    Math.abs(z) < hall.south &&
    y > height - 0.55 &&
    y < height + 0.16
  )
}

export function follow(camera: PerspectiveCamera) {
  let distance = 3
  let slope = 0
  return (
    p: Walker,
    yaw: number,
    pitch: number,
    dt: number,
    reduce: boolean,
  ) => {
    const dx = Math.cos(yaw)
    const dz = Math.sin(yaw)
    const targetSlope = p.ramp ? dx * p.ramp.sign * 0.32 : 0
    slope = reduce ? 0 : damp(slope, targetSlope, 6, dt)
    // 案内板の下にいる間は、カメラを板の下端より低く保つ。
    const maximum = Math.asin(
      clamp((1.09 + Math.min(p.y, height - p.y)) / 3, 0, 1),
    )
    let angle = clamp(pitch + slope, -0.45, Math.min(0.92, maximum))
    // 手すりの上を通るときはカメラを少し持ち上げる。横を向く操作は制限しない。
    if (p.ramp) {
      const s = along(p.ramp, p.x)
      const mid = clamp(Math.min(s, rampSpan(p.ramp) - s) / 1.6, 0, 1)
      const rise = Math.atan(dx * p.ramp.sign * 0.5)
      const towards = clamp(
        Math.abs(p.z - p.ramp.z) + Math.abs(dz) * 2.8 - p.ramp.width / 2 + 0.7,
        0,
        1,
      )
      angle += Math.max(0, rise - angle) * towards * mid
    }
    const side = Math.min(0.45, camera.aspect * 0.4)
    const back = Math.cos(angle) * 3
    let vx = -dx * back - dz * side
    let vz = -dz * back + dx * side
    let viewYaw = yaw
    let vy = 3 * Math.sin(angle)
    // 線路に出る手前でホームに沿わせる。真横を向くときは左右が急に反転しないよう上に逃がす。
    if (p.y < 0.05 && !p.ramp) {
      const local = p.z - nearestIsland(p.z)
      const edge = halfWidth + 0.08
      if (Math.abs(local + vz) > edge) {
        vz = clamp(local + vz, -edge, edge) - local
        const span = Math.sqrt(Math.max(0, back * back + side * side - vz * vz))
        const ratio = Math.abs(vx) / Math.max(span, 0.001)
        vx *= 0.14 + 0.86 * ratio
        const clearance = 1.09 + 1.53 * clamp(Math.abs(local) - 3.63, 0, 1)
        vy = Math.min(
          clearance,
          Math.sqrt(Math.max(0, 9 + side * side - vx * vx - vz * vz)),
        )
        angle = Math.atan2(vy, Math.hypot(vx, vz))
        viewYaw = Math.atan2(-vz, -vx) + Math.atan2(side, back)
      }
    }
    const base = p.y + 1.24
    let limit = p.ramp && !reduce ? 2.75 : 3
    for (let i = 1; i <= 36; i++) {
      if (
        obstructed(
          p.x + (vx * i) / 36,
          base + (vy * i) / 36,
          p.z + (vz * i) / 36,
        )
      ) {
        limit = Math.min(limit, (i - 1) / 12)
        break
      }
    }
    distance = reduce ? limit : Math.min(limit, damp(distance, limit, 7, dt))
    camera.position.set(
      p.x + (vx * distance) / 3,
      base + (vy * distance) / 3,
      p.z + (vz * distance) / 3,
    )
    camera.rotation.set(-angle, -viewYaw - Math.PI / 2, 0, 'YXZ')
    return distance
  }
}
