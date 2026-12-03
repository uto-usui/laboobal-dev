import { DAY_DISTANCE, smooth, timeOfDay, wrap } from './palette.ts'
import { hash } from './route.ts'

export const weatherOptions = {
  自動: 0,
  晴れ: 1,
  薄い雲: 2,
  朝霧: 3,
  にわか雨: 4,
} as const
export type WeatherChoice = (typeof weatherOptions)[keyof typeof weatherOptions]

export const WEATHER_DISTANCE = 14_317
const WEATHER_OFFSET = 9800
const PREVIEW_SHIFT = WEATHER_DISTANCE - 1920

const halfShower = (seed: number, block: number) =>
  700 + 290 * hash(seed, block, 224)

const bowLength = (seed: number, block: number) =>
  450 + 540 * hash(seed, block, 225)

const CLEARING = 210

export function rainbowPreviewStart(seed: number) {
  return (
    weatherEdge(seed, 1, false) -
    PREVIEW_SHIFT +
    halfShower(seed, 1) +
    CLEARING +
    bowLength(seed, 1) * 0.45
  )
}

export function rainbowLight(sun: Float32Array) {
  // uSun.y は高度の sine。宵の月と、42° を超える太陽は使わない。
  return smooth((sun[4] - 0.25) / 0.24) * smooth((0.66913 - sun[1]) / 0.055)
}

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
  preview = false,
  ignoreRainbowChance = false,
) {
  // 薄雲、朝霧、雨、雨雲、虹、光の向きの移り方と行き先。
  out[2] = out[3] = out[4] = out[5] = out[6] = 0
  if (choice) {
    out[0] = Number(choice === 2)
    out[1] =
      choice === 3
        ? morningLight(phase ?? wrap(timeOfDay.dusk + s / DAY_DISTANCE, 1))
        : 0
    if (choice === 4)
      out[0] = out[2] = out[3] = smooth((Math.abs(s) - 300) / 600)
    return
  }
  const day = timeOfDay.dusk + s / DAY_DISTANCE
  const number = Math.floor(day + 0.22)
  const fog = dawn(seed, number, day - number) * introClear(s)
  out[1] = fog * (phase === undefined ? 1 : morningLight(phase))
  out[0] = cloudAt(seed, s) * (1 - out[1])

  const shift = preview ? PREVIEW_SHIFT : WEATHER_DISTANCE * hash(seed, 0, 214)
  const block = Math.round((s + shift) / WEATHER_DISTANCE)
  const center = weatherEdge(seed, block, false) - shift
  // 出だしをまたぐ雨は一回分見送る。両向きに巻き戻しても同じ天気になる。
  if (Math.abs(center) < 2700 && !preview) return
  const half = halfShower(seed, block)
  const age = s - center
  const before = age + half
  const after = age - half
  const building = smooth((before + 960) / 960) * introClear(s)
  const cover = building * (1 - smooth((after + 300) / 960))
  out[2] = smooth(before / 180) * (1 - smooth((after + 215) / 215))
  out[3] = cover
  out[0] += (1 - out[0]) * cover
  out[1] *= 1 - cover

  if (
    !(preview && block === 1) &&
    !ignoreRainbowChance &&
    hash(seed, block, 226) >= 0.5
  )
    return
  const length = bowLength(seed, block)
  const bow = (after - CLEARING) / length
  out[4] = smooth(bow / 0.37) * smooth((1 - bow) / 0.58)
  if (building === 0) return
  // 雨雲の下で光の向きがゆっくり変わり、切れ間が開いている間は保つ。
  out[5] = building * (1 - smooth((after - CLEARING - length) / 890))
  const side = hash(seed, block, 227)
  out[6] = (side < 0.5 ? -1 : 1) * (2.43 + 0.13 * side)
}
