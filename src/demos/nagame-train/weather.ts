import { DAY_DISTANCE, smooth, timeOfDay, wrap } from './palette.ts'
import { hash } from './route.ts'

export const weatherOptions = {
  自動: 0,
  晴れ: 1,
  薄い雲: 2,
  朝霧: 3,
} as const
export type WeatherChoice = (typeof weatherOptions)[keyof typeof weatherOptions]

export const WEATHER_DISTANCE = 12_731
const WEATHER_OFFSET = 8400

export function weatherEdge(seed: number, block: number, cloud: boolean) {
  return (
    block * WEATHER_DISTANCE +
    (cloud ? WEATHER_OFFSET : 0) +
    (hash(seed, block, cloud ? 211 : 210) - 0.5) * 820
  )
}

export function weatherTransition(seed: number, block: number, cloud: boolean) {
  return 900 + 90 * hash(seed, block, cloud ? 213 : 212)
}

// 朝は夜明け前から日が低い間。強い霧はその中央に残す。
function dawn(seed: number, day: number, phase: number) {
  const center = 0.045 + 0.023 * (hash(seed, day, 216) - 0.5)
  const length = 900 + 90 * hash(seed, day, 217)
  return 1 - smooth((Math.abs(phase - center) * DAY_DISTANCE - 65) / length)
}

export function cloudAt(seed: number, s: number) {
  const shifted = s + WEATHER_DISTANCE * hash(seed, 0, 214)
  const block = Math.floor(shifted / WEATHER_DISTANCE)
  const edge = weatherEdge(seed, block, true)
  const duration = weatherTransition(seed, block, true)
  const rise = smooth((shifted - edge) / duration + 0.5)
  const first = shifted > edge ? block + 1 : block
  const fall = weatherEdge(seed, first, false)
  const release = weatherTransition(seed, first, false)
  const cloud =
    shifted > edge
      ? rise * (1 - smooth((shifted - fall) / release + 0.5))
      : Math.max(rise, 1 - smooth((shifted - fall) / release + 0.5))
  return cloud * introClear(s)
}

function introClear(s: number) {
  return smooth((s - 300) / 975) + smooth((-s - 300) / 975)
}

export function morningLight(phase: number) {
  const near = wrap(phase + 0.15, 1) - 0.15
  return smooth((near + 0.06) / 0.072) * (1 - smooth((near - 0.06) / 0.1))
}

export function weatherAt(
  seed: number,
  s: number,
  phase: number | undefined,
  choice: WeatherChoice,
  out: Float32Array,
) {
  if (choice) {
    out[0] = Number(choice === 2)
    out[1] =
      choice === 3
        ? morningLight(phase ?? wrap(timeOfDay.dusk + s / DAY_DISTANCE, 1))
        : 0
    return
  }
  const day = timeOfDay.dusk + s / DAY_DISTANCE
  const number = Math.floor(day + 0.22)
  const fog = dawn(seed, number, day - number) * introClear(s)
  out[1] = fog * (phase === undefined ? 1 : morningLight(phase))
  out[0] = cloudAt(seed, s) * (1 - out[1])
}
