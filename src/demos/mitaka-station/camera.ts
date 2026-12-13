import type { PerspectiveCamera } from 'three'
import { clamp, damp } from '../../shared/math'
import {
  along,
  blocks,
  elevation,
  hall,
  height,
  inside,
  nearestIsland,
  ramps,
  run,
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
  if (y < 4 && Math.abs(z - nearestIsland(z)) > 5.6) return true
  for (const r of ramps) {
    const s = along(r, x)
    if (s < 0 || s > run || Math.abs(z - r.z) > r.width / 2 + 0.06) continue
    if (Math.abs(z - r.z) > r.width / 2 - 0.12 && y < height + 1.26) return true
    if (s > run - 0.2 && y > height - 0.55 && y < height + 1.25) return true
    return y < elevation(s) + 0.2
  }
  return (
    x > hall.west &&
    x < hall.east &&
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
    slope = reduce ? targetSlope : damp(slope, targetSlope, 6, dt)
    const angle = clamp(pitch + slope, -0.45, 0.92)
    const side = Math.min(0.45, camera.aspect * 0.4)
    const back = Math.cos(angle) * 3
    const vx = -dx * back - dz * side
    const vz = -dz * back + dx * side
    const vy = 3 * Math.sin(angle)
    const base = p.y + 1.24
    let limit = p.ramp ? 2.75 : 3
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
    camera.rotation.set(-angle, -yaw - Math.PI / 2, 0, 'YXZ')
    return distance
  }
}
