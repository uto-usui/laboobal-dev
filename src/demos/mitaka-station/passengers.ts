import { damp } from '../../shared/math'
import { board, carry, type Ride } from './rider'
import {
  eastStair,
  gateLane,
  routeHeight,
  height,
  islands,
  run,
  westStair,
  ramps,
  rampSpan,
  type Ramp,
} from './layout'
import { boardingDoors, ride } from './exchange'
import type { service } from './traffic'

type Point = [x: number, z: number, y?: number]
export interface Passenger {
  ramp?: Ramp
  beltRoute?: { r: Ramp; clock: number; ride?: Ride; walking: boolean }
  route: Point[]
  x: number
  y: number
  z: number
  index: number
  distance: number
  direction: number
  speed: number
  offsetX?: number
  offsetZ?: number
  spaceX?: number
  spaceZ?: number
  spaceTurn?: number
  sheet?: 18 | 33 | 35
  phone: boolean
  companion?: 'speak' | 'listen'
  stop?: { track: number; exchange: ReturnType<typeof ride> }
}

export function passengers() {
  const people: Passenger[] = []
  function add(
    route: Point[],
    at: number,
    speed: number,
    direction = 0,
    phone = false,
  ) {
    const p = {
      route,
      x: 0,
      y: 0,
      z: 0,
      index: 0,
      distance: 0,
      direction,
      speed,
      phone,
    }
    if (route.length > 1) advance(p, at, 1)
    else [p.x, p.z, p.y = height] = route[0]
    people.push(p)
  }
  // 人の通る2列だけ、改札の外の通路まで経路を延ばす。
  const gate = gateLane
  for (const s of [-1, 1]) {
    const loop: Point[] = [
      [-33, -gate],
      [-23, -gate],
      [-9, -5],
      [-3, -5],
      [-2.5, 4.4],
      [-10, 5],
      [-23, gate],
      [-33, gate],
    ]
    // 入場と退場は別のレーン。改札を抜けてから歩く列を分ける。
    const route =
      s === 1
        ? loop
        : loop.map(([x, z]) => [x, x <= -23 ? z : z * 1.32] as Point)
    // 主改札前を南北に横切る人が先に通れるよう、2列の出発点をずらす。
    const start = s === 1 ? 2.4 : 9
    for (let i = 0; i < 5; i++) add(route, start + i * 13, 1.33)
  }
  const across: Point[] = [
    [-2, -21],
    [-3, 18],
    [-0.3, 22],
    [2, 17],
    [2, -20],
    [0, -22],
  ]
  for (let i = 0; i < 11; i++)
    add(across, i * 8.21, i === 4 ? 2.85 : 1.06 + i * 0.039)
  const perimeter: Point[] = [
    [-23, -15.7],
    [-5, -15.7],
    [-4, 15.8],
    [-24, 15.8],
    [-24, 7],
  ]
  for (let i = 0; i < 9; i++) add(perimeter, i * 11.5, 1.15 + i * 0.04)
  for (const center of islands) {
    const lane = center - 0.75
    const climbing = center === 19 ? lane : center + 0.71
    const journey: Point[] = [
      [eastStair, lane],
      [eastStair + run, lane, 0],
      [20.7, lane, 0],
      [20.7, center - 3, 0],
      [-21.3, center - 3, 0],
      [-21.3, climbing, 0],
      [westStair - run, climbing, 0],
      [westStair, climbing],
      [westStair + 1.21, climbing],
    ]
    for (let i = 0; i < 7; i++) add(journey, i * 13.4, 1.15 + 0.086 * (i % 3))
    for (const s of [-1, 1]) {
      const flow: Point[] = [
        [-85, center + s * 2.9, 0],
        [88, center + s * 2.9, 0],
        [88, center + s * 3.65, 0],
        [-85, center + s * 3.65, 0],
      ]
      for (let i = 0; i < 7; i++)
        add(flow, 6 + i * 47.63 + s * 4, 1.13 + i * 0.047)
      const track = (2 - islands.indexOf(center)) * 2 + (s === 1 ? 1 : 2)
      for (const [index, door] of boardingDoors(track).entries()) {
        for (const parity of [0, 1]) {
          add([[door, center + 4 * s, 0]], 0, 0, s === 1 ? 0 : Math.PI)
          people[people.length - 1].stop = {
            track,
            exchange: ride(track, center, door, parity, index),
          }
        }
      }
    }
  }
  add([[5.6, -9]], 0, 0, Math.PI / 2, true)
  add([[4.7, 9]], 0, 0, 0.4)
  people[people.length - 1].companion = 'speak'
  add([[5.07, 9.93]], 0, 0, 3.6)
  people[people.length - 1].companion = 'listen'
  add([[-15.2, -8.5]], 0, 0, -Math.PI / 2, true)
  // ホームから上り、エレベーターを回って売り場の通路を抜け、階段で戻る。
  for (const [i, r] of ramps.filter((r) => r.belt).entries()) {
    const { top, z, sign } = r
    const end = top + sign * rampSpan(r)
    const aisle = z < 0 ? -10.3 : 4
    const lane = z === 19 ? z - 3 : z + 3
    const stair = sign > 0 ? eastStair : westStair
    const hallPath: Point[] =
      sign > 0
        ? [
            [24.9, z],
            [24.9, z + (z === 19 ? -2.61 : 2)],
            [21.32, z + (z === 19 ? -2.61 : 2)],
            [21.32, aisle],
            [3.4, aisle],
            [3.4, z],
          ]
        : [
            [-22, 19],
            [-21, 16],
            [-6, 16],
            [-6, 19],
          ]
    add(
      [
        [end, z, 0],
        [top - sign * 0.6, z],
        ...hallPath,
        [stair, z + 0.56],
        [stair + sign * run, z + 0.56, 0],
        [stair + sign * (run + 1), z + 0.56, 0],
        [stair + sign * (run + 1), lane, 0],
        [end + sign * 1.05, lane, 0],
        [end + sign * 1.05, z, 0],
      ],
      0,
      1.29,
    )
    const p = people[people.length - 1]
    const ride = board(r, -(3 + i * 6), p)
    p.direction = (-sign * Math.PI) / 2
    p.beltRoute = { r, clock: 0, ride, walking: false }
    carry(p, ride, 0)
  }
  // 既存の番号、歩行位相、服の抽選順を保つため追加分は最後に置く。
  // 18 番が入る北側の列で、隣の列と並ばないように、先頭から 5 m 先を同じ速さで歩かせる。
  people[0].sheet = 18
  add(people[0].route, 9 + 5, people[0].speed)
  people[people.length - 1].sheet = 35
  // 南の入口と広場の間を行き来する。ヒールの短い歩幅に合わせて角を小刻みに回る。
  add(
    [
      [0.18, 19.9],
      [0.18, 5.3],
      [0.45, 4.48],
      [1.08, 3.83],
      [1.86, 3.6],
      [2.62, 3.83],
      [3.22, 4.48],
      [3.49, 5.3],
      [3.49, 19.9],
      [3.22, 20.72],
      [2.62, 21.35],
      [1.86, 21.58],
      [1.08, 21.35],
      [0.45, 20.72],
    ],
    3.1,
    1.15,
  )
  people[people.length - 1].sheet = 33
  return people
}

function advance(p: Passenger, travel: number, dt: number) {
  const path = p.route
  p.distance += travel
  for (;;) {
    const [x, z, y = height] = path[p.index]
    const [tx, tz, ty = height] = path[(p.index + 1) % path.length]
    const length = Math.hypot(tx - x, tz - z, ty - y)
    if (p.distance >= length) {
      p.index = (p.index + 1) % path.length
      p.distance -= length
      continue
    }
    const t = p.distance / length
    p.x = x + t * (tx - x)
    p.z = z + t * (tz - z)
    p.y = routeHeight(p.x, p.z, y + t * (ty - y))
    const turn = Math.atan2(tx - x, tz - z) - p.direction
    p.direction += damp(0, Math.atan2(Math.sin(turn), Math.cos(turn)), 9, dt)
    return
  }
}

export function walk(
  p: Passenger,
  dt: number,
  timetable: ReturnType<typeof service>[],
  time?: number,
  player?: { x: number; y: number; z: number },
) {
  const route = p.beltRoute
  if (route) {
    route.clock = time ?? route.clock + dt
    if (!p.index) {
      if (
        !route.ride &&
        player &&
        Math.hypot(p.x - player.x, p.z - player.z, p.y - player.y) < 1.15
      )
        return
      const ride = (route.ride ??= board(route.r, route.clock, p))
      const { walking, done } = carry(p, ride, route.clock)
      route.walking = walking
      p.direction = (-route.r.sign * Math.PI) / 2
      if (done) {
        route.ride = undefined
        p.index = 1
        p.distance =
          Math.abs(p.x - route.r.top) - Math.abs(p.route[1][0] - route.r.top)
      }
      return
    }
  }
  if (p.stop) p.stop.exchange(p, timetable[p.stop.track - 1])
  else if (p.speed && dt) advance(p, dt * p.speed, dt)
}
