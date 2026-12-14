import { clamp } from '../../shared/math'
import { beltSpeed, pitch } from './belt'
import { along, escalator, type Ramp } from './layout'
import type { Walker } from './movement'

// くし板を越える一歩で乗る段を決める。途中で描画が飛んでも段と同じ時計から位置を引く。
export function board(r: Ramp, time: number, p: Walker) {
  const depth = escalator.distance(along(r, p.x))
  const start = depth - 0.34
  const index = Math.round((start + time * beltSpeed) / pitch)
  return { r, time, index, depth, z: p.z }
}
export type Ride = ReturnType<typeof board>

export function carry(p: Walker, ride: Ride, time: number) {
  const { r, index } = ride
  const step = index * pitch - time * beltSpeed
  const initial = index * pitch - ride.time * beltSpeed
  const t = clamp((time - ride.time) / 0.54, 0, 1)
  const ease = t * (2 - t)
  // 上端の平らな区間で足を前に出し始め、降り口を一歩あけてから操作に戻す。
  const exit = clamp((0.74 - step) / 0.64, 0, 1)
  const s = step + (ride.depth - initial) * (1 - ease) - 0.85 * exit * exit
  const pos = escalator.floor(s)
  p.x = r.top + r.sign * pos.x
  p.z = r.z + (ride.z - r.z) * (1 - ease)
  p.y = pos.y
  const done = s <= -0.6
  p.ramp = done ? undefined : r
  return { done, step, walking: t < 1 || exit > 0 }
}
