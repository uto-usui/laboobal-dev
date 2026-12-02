export const BASE_INFLOW = 21
export const MAX_INFLOW = 700
// 上限を広げても、もとの水量域で川筋の流れを保つ。
export const FLOOD_REFERENCE_INFLOW = 300
export const INFLOW_RISE_PER_SECOND = 90
export const FAST_WATER_STEPS_PER_SECOND = 300
export const QUIET_WATER_STEPS_PER_SECOND = 75
export const FAST_WATER_SECONDS = 5

// 比較用の岩の位置と、流量を固定して測った動き始めの水量。xOffset は川筋の中心からの横方向の距離。
export const rockSizes = [
  { diameter: 0.5, discharge: 69, z: 16.5, xOffset: 4 },
  { diameter: 1, discharge: 88, z: -0.5, xOffset: 0.25 },
  { diameter: 2, discharge: 128, z: -7, xOffset: 0 },
  { diameter: 4, discharge: 154, z: -23, xOffset: 0.5 },
  { diameter: 8, discharge: 260, z: -35, xOffset: 2.5 },
] as const

const inflowRange = MAX_INFLOW - BASE_INFLOW
const sliderCurve = 1.6
export const inflowPosition = (discharge: number) =>
  ((discharge - BASE_INFLOW) / inflowRange) ** (1 / sliderCurve)
export const inflowAt = (position: number) =>
  BASE_INFLOW + inflowRange * position ** sliderCurve

export const movableRockDiameter = (discharge: number) => {
  for (let i = 0; i < rockSizes.length; i++) {
    const next = rockSizes[i]
    if (discharge > next.discharge) continue
    if (i === 0) return discharge < next.discharge ? 0 : next.diameter
    const previous = rockSizes[i - 1]
    const fraction =
      (discharge - previous.discharge) / (next.discharge - previous.discharge)
    return previous.diameter + fraction * (next.diameter - previous.diameter)
  }
  return rockSizes[rockSizes.length - 1].diameter
}

export const largestRock = rockSizes[rockSizes.length - 1]
