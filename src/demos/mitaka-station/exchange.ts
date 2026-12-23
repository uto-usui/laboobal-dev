import { clamp, lerp } from '../../shared/math'
import { routeHeight, eastStair, height, run, westStair } from './layout'
import { period, type service } from './traffic'

type Point = [x: number, y: number, z: number]
interface Rider {
  x: number
  y: number
  z: number
  speed: number
  direction: number
}

// 4・5号車は快速の2階建てと各停で乗降口が異なる。
export function boardingDoors(track: number) {
  return [
    -67.75,
    -56.75,
    -32.25,
    -16.75,
    -3.25,
    3.25,
    16.75,
    track < 3 ? 23.25 : 22.68,
    track < 3 ? 47.75 : 42.68,
    67.75,
  ]
}

// 車内から階段を上がり、反対側から下りて次の列車に乗る。向かい合う乗客は扉の左右に分ける。
export function ride(
  track: number,
  center: number,
  door: number,
  parity: number,
  index: number,
) {
  const s = track % 2 ? 1 : -1
  const facing = s > 0 ? 0 : Math.PI
  const west = door < 0
  const first = west ? westStair : eastStair
  const last = west ? eastStair : westStair
  const dir = west ? -1 : 1
  const a = first + dir * run,
    b = last - dir * run
  const pace = ((track * 17 + index * 7) % 13) / 13
  const aisle = center + s * (2.6 + pace * 0.79)
  // 西階段は右側通行。上りは南側、下りは中央手すりの北側を通る。
  const lane =
    center +
    (west && center !== 19 ? 0.37 + 0.91 * pace : s * (0.38 + 0.92 * pace))
  const other =
    center +
    (!west && center !== 19 ? -1.48 + 0.57 * pace : s * (1.36 - pace * 0.91))
  const waitX = door - dir * 0.78
  const waitZ = center + 4.07 * s
  const path: Point[] = [
    [door, 0, center + s * 7.14],
    [door, 0, center + s * 4.17],
    [door + dir * 0.47, 0, aisle],
    [a + dir * 1.26, 0, aisle],
    [a + dir * 1.26, 0, lane],
    [a, 0, lane],
    [first, height, lane],
    [first - dir * 1.54, height, lane],
    [last + dir * 1.54, height, other],
    [last, height, other],
    [b, 0, other],
    [b - dir * 1.26, 0, other],
    [b - dir * 1.26, 0, aisle],
    [waitX - dir * 0.64, 0, aisle],
    [waitX, 0, waitZ],
    [door, 0, center + s * 5.01],
    [door, 0, center + s * 7.14],
  ]
  let total = 0
  const lengths = path.map(([x, y, z], i) => {
    if (i) {
      const [px, py, pz] = path[i - 1]
      total += Math.hypot(x - px, y - py, z - pz)
    }
    return total
  })
  const queue = lengths.at(-3)!
  const exits = 1.65 + pace * 1.45
  const enters = period + 5.5 + pace * 3
  const speed = Math.max(1.11 + pace * 0.47, queue / (period - 14 - exits))

  return (p: Rider, state: ReturnType<typeof service>) => {
    // 時刻を基準にすると、タブへ戻ったときや低いフレームレートでも扉を通る瞬間がずれない。
    const t =
      state.phase +
      state.dwell +
      (Math.abs(state.trip % 2) === parity ? 0 : period)
    const onboard = t <= exits || t >= enters + (total - queue) / 1.24
    if (onboard) {
      p.x = door + state.x
      p.y = 0
      p.z = path[0][2]
      p.speed = 0
      p.direction = facing + Math.PI
      return
    }
    const distance =
      t < enters
        ? Math.min(queue, (t - exits) * speed)
        : Math.min(total, queue + (t - enters) * 1.24)
    let i = 1
    while (i < path.length - 1 && lengths[i] < distance) i++
    const from = path[i - 1],
      to = path[i]
    const f = clamp(
      (distance - lengths[i - 1]) / (lengths[i] - lengths[i - 1]),
      0,
      1,
    )
    p.x = lerp(from[0], to[0], f)
    p.z = lerp(from[2], to[2], f)
    p.y = routeHeight(p.x, p.z, lerp(from[1], to[1], f))
    p.speed = distance === queue ? 0 : t < enters ? speed : 1.24
    p.direction = p.speed
      ? Math.atan2(to[0] - from[0], to[2] - from[2])
      : facing
    const next = path[i + 1]
    if (next && p.speed) {
      const turn = Math.atan2(next[0] - to[0], next[2] - to[2]) - p.direction
      const amount = 1 - clamp((lengths[i] - distance) / 0.39, 0, 1)
      p.direction += Math.atan2(Math.sin(turn), Math.cos(turn)) * amount
    }
  }
}
