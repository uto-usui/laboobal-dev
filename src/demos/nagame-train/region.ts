import { smooth } from './palette.ts'
import { hash, REGION_DISTANCE } from './route.ts'

const BORDER = 1050
const FIRST_BORDER = -2500

export function regionalBias(seed: number, s: number, lane: number) {
  // 出だしから見える範囲を、今の配分を使う最初の章に含める。
  const chapter =
    s >= FIRST_BORDER - BORDER && s < REGION_DISTANCE - BORDER
      ? 0
      : Math.floor((s + BORDER) / REGION_DISTANCE)
  const center = chapter === 0 ? FIRST_BORDER : chapter * REGION_DISTANCE
  const blend = smooth((s - center + BORDER) / (2 * BORDER))
  const previous = chapter === 1 ? 0 : 2 * hash(seed, chapter - 1, lane) - 1
  const next = chapter === 0 ? 0 : 2 * hash(seed, chapter, lane) - 1
  return previous + (next - previous) * blend
}

export function roofIndex(key: number, bias: number) {
  return key < 1 / 12
    ? 3
    : key < 0.19 + 0.075 * bias
      ? 0
      : key < 0.65 + 0.13 * bias
        ? 1
        : 2
}

export function houseType(key: number, bias: number) {
  return key < 0.25 + 0.12 * bias
    ? 0
    : key < 0.5 + 0.17 * bias
      ? 1
      : key < 0.75 + 0.1 * bias
        ? 2
        : 3
}
