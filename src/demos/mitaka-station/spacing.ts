import { clamp, damp } from '../../shared/math'
import {
  blocks,
  height,
  halfWidth,
  inside,
  nearestIsland,
  ramps,
  along,
  rampSpan,
  openingLength,
} from './layout'
import type { Walker } from './movement'
import type { Passenger } from './passengers'

// 駅の座標で求めた回避量を保持し、列車の到着に合わせた経路や時刻は進めたままにする。
export function spacing(people: Passenger[]) {
  const points = people.map((p) => ({
    p,
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    dx: 0,
    dz: 0,
  }))
  type Point = (typeof points)[number]
  const active: Point[] = []
  let initialized = false
  function push(a: Point, dx: number, dz: number, player: Walker) {
    if (!a.p.speed) return
    const x = a.x + dx,
      z = a.z + dz,
      y = a.p.y
    if (y === 0 && Math.abs(z - nearestIsland(z)) > halfWidth - 0.4) return
    if (y === height && x < -26) return
    if (
      Math.abs(player.y - y) < 0.65 &&
      Math.hypot(x - player.x, z - player.z) < 0.72
    )
      return
    for (const r of ramps) {
      if (Math.abs(z - r.z) > r.width / 2 + 0.28) continue
      const limit = y === height ? openingLength(r) : rampSpan(r)
      const s = along(r, x)
      if (s > 0 && s < limit) return
    }
    if (
      blocks.some(
        (b) => b.bottom <= y && b.bottom + b.h > y && inside(b, x, z, 0.29),
      )
    )
      return
    a.x = x
    a.z = z
    a.dx += dx
    a.dz += dz
  }
  return (dt: number, player: Walker) => {
    // 動きを減らした状態でカメラだけを回しても、乗客同士は動かさない。
    if (!dt && initialized) return
    initialized = true
    active.length = 0
    const retain = Math.exp(-2.6 * dt)
    for (const a of points) {
      const p = a.p
      a.vx = Math.sin(p.direction) * p.speed
      a.vz = Math.cos(p.direction) * p.speed
      // 階段では段から外れず、列車との間では扉の位置を優先する。
      if (
        p.ramp ||
        (p.y !== height && p.y !== 0) ||
        (p.y === 0 && Math.abs(p.z - nearestIsland(p.z)) > halfWidth - 0.44)
      ) {
        a.dx = a.dz = 0
        continue
      }
      a.dx = (p.spaceX ?? 0) * retain
      a.dz = (p.spaceZ ?? 0) * retain
      a.x = p.x + (p.offsetX ?? 0) + a.dx
      a.z = p.z + (p.offsetZ ?? 0) + a.dz
      active.push(a)
    }
    active.sort((a, b) => a.x - b.x)
    // すれ違う直前に左右を入れ替えないよう、少し先の相対位置でよける側を決める。
    for (let pass = 0; pass < 3; pass++) {
      for (const [i, a] of active.entries()) {
        for (let j = i + 1; j < active.length; j++) {
          const b = active[j]
          const x = a.x - b.x,
            z = a.z - b.z
          if (x < -4.5) break
          if (
            a.p.y !== b.p.y ||
            Math.abs(z) > 4.5 ||
            (!a.p.speed && !b.p.speed)
          )
            continue
          const vx = a.vx - b.vx,
            vz = a.vz - b.vz
          const t = pass
            ? 0
            : clamp(
                -(x * vx + z * vz) / Math.max(0.01, vx * vx + vz * vz),
                0,
                0.74,
              )
          let nx = x + t * vx,
            nz = z + t * vz
          const gap = pass ? 0.74 : 0.88
          if (nx * nx + nz * nz >= gap * gap) continue
          const distance = Math.hypot(nx, nz)
          if (distance < 0.001) {
            const speed = Math.hypot(vx, vz)
            nx = speed ? vz / speed : 1
            nz = speed ? -vx / speed : 0
          } else {
            nx /= distance
            nz /= distance
          }
          const amount =
            (gap - distance) * (t ? Math.min(1, dt / Math.max(dt, t)) : 1)
          const weight = !a.p.speed ? 0 : !b.p.speed ? 1 : 0.5
          push(a, nx * amount * weight, nz * amount * weight, player)
          push(
            b,
            -nx * amount * (1 - weight),
            -nz * amount * (1 - weight),
            player,
          )
        }
      }
    }
    for (const { p, dx, dz, vx, vz } of points) {
      const lastX = p.spaceX ?? 0,
        lastZ = p.spaceZ ?? 0
      const x = dx - lastX,
        z = dz - lastZ
      // 階段や乗車口で回避をやめるときも、経路へ一度で飛び戻らない。
      const mix = dt
        ? Math.min(1, (1.15 * dt) / Math.max(0.001, Math.hypot(x, z)))
        : 1
      p.spaceX = lastX + mix * x
      p.spaceZ = lastZ + mix * z
      if (dt) {
        const angle =
          Math.atan2(vx + (mix * x) / dt, vz + (mix * z) / dt) - p.direction
        p.spaceTurn = damp(
          p.spaceTurn ?? 0,
          p.speed
            ? clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -0.74, 0.74)
            : 0,
          10,
          dt,
        )
      }
    }
  }
}
