import type { Route } from './route.ts'
import { type Train, carOffset } from './trains.ts'

export const CRUISE = 15
export const ACCELERATION = 0.5
export const DWELL = 12
export const STOP_NOSE = 32
const RAMP = 3
const FLAT = CRUISE / ACCELERATION - RAMP
export const STOP_RUN = FLAT + 2 * RAMP
export const STOP_DISTANCE = (CRUISE * STOP_RUN) / 2
export const STOP_FRAMING = 570
export const STOP_LEAD = STOP_DISTANCE + 66
export const STOP_TAIL = STOP_DISTANCE + 75
export const STOP_POSITION = 12 - STOP_NOSE

// カメラの原点を保ったまま、停車時の鼻先をホームの前寄りに合わせる。
export const stopPoint = (focus: number) => focus + STOP_POSITION
export const stopNose = (focus: number) => stopPoint(focus) + STOP_NOSE

export function noseOffset(
  route: Route,
  center: number,
  model: Train,
  count: number,
) {
  const car = carOffset(model, count, count - 1)
  const at = center + car
  return (
    car +
    (model.bodyLength / 2) *
      Math.cos(route.heading(at)) *
      Math.cos(route.pitch(at) * (1 - route.opening(at)))
  )
}

export function stoppedTrainCenter(
  route: Route,
  nose: number,
  model: Train,
  count: number,
) {
  let center = nose - noseOffset(route, nose, model, count)
  for (let i = 0; i < 3; i++)
    center = nose - noseOffset(route, center, model, count)
  return center
}

export const opposingNose = (focus: number, seconds: number) =>
  focus + CRUISE * (5 - seconds)

export function stopFraming(s: number, point: number) {
  // 停車前後は先頭を s に合わせ、編成ごとの補正は巡航中に済ませる。
  const f = Math.min(
    1,
    Math.max(
      0,
      (Math.abs(s - point) - STOP_DISTANCE) / (STOP_FRAMING - STOP_DISTANCE),
    ),
  )
  return 1 - f ** 3 * (10 + f * (-15 + 6 * f))
}

// smoothstep の積分。加速度も加加速度も 0 から始まり、一定加速度へ連続につなぐ。
function rampSpeed(t: number) {
  const f = t / RAMP
  return ACCELERATION * RAMP * f ** 3 * (1 - 0.5 * f)
}

function rampDistance(t: number) {
  const f = t / RAMP
  return ACCELERATION * RAMP ** 2 * f ** 4 * (0.25 - 0.1 * f)
}

const RAMP_SPEED = rampSpeed(RAMP)
const RAMP_DISTANCE = rampDistance(RAMP)

function speed(t: number) {
  if (t < RAMP) return rampSpeed(t)
  if (t < STOP_RUN - RAMP) return RAMP_SPEED + ACCELERATION * (t - RAMP)
  return CRUISE - rampSpeed(Math.max(0, STOP_RUN - t))
}

function distance(t: number) {
  if (t < RAMP) return rampDistance(t)
  if (t < STOP_RUN - RAMP) {
    const flat = t - RAMP
    return RAMP_DISTANCE + RAMP_SPEED * flat + 0.5 * ACCELERATION * flat ** 2
  }
  return (
    STOP_DISTANCE +
    CRUISE * (t - STOP_RUN) +
    rampDistance(Math.max(0, STOP_RUN - t))
  )
}

export const stopSpeed = (t: number) =>
  t < 0 ? speed(-t) : speed(Math.max(0, t - DWELL))

export const stopDistance = (t: number) =>
  t < 0 ? -distance(-t) : distance(Math.max(0, t - DWELL))

export function stopTime(offset: number) {
  const x = Math.abs(offset)
  let t = STOP_RUN + (x - STOP_DISTANCE) / CRUISE
  if (x === 0) return 0
  if (x < STOP_DISTANCE) {
    let left = 0
    let right = STOP_RUN
    for (let i = 0; i < 40; i++) {
      const middle = (left + right) / 2
      if (distance(middle) < x) left = middle
      else right = middle
    }
    t = (left + right) / 2
  }
  return offset < 0 ? -t : DWELL + t
}

// 停止位置に着くと、s だけからは停車中の秒を引けない。
export class StationStop {
  private elapsed = NaN

  time(s: number, point: number) {
    return Number.isNaN(this.elapsed) ? stopTime(s - point) : this.elapsed
  }

  advance(s: number, point: number, dt: number) {
    this.elapsed = this.time(s, point) + dt
    return point + stopDistance(this.elapsed)
  }

  reset() {
    this.elapsed = NaN
  }
}
