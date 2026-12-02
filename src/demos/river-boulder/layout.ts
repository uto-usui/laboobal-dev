import { inflowPosition, rockSizes } from './discharge'

export const ROCK_BUTTON_SIZE = 32
const buttonGap = 2

export const rockButtonCenters = (width: number) => {
  const half = ROCK_BUTTON_SIZE / 2
  const spacing = ROCK_BUTTON_SIZE + buttonGap
  const ticks = rockSizes.map(
    ({ discharge }) => width * inflowPosition(discharge),
  )
  // 両端から順に間隔を空けた結果の中間を取り、近い目盛りの左右にボタンを散らす。
  let left = half - spacing
  const fromLeft = ticks.map((tick, index) => {
    const limit = width - half - spacing * (ticks.length - 1 - index)
    left = Math.min(limit, Math.max(tick, left + spacing))
    return left
  })
  let right = width - half + spacing
  return ticks.reduceRight<number[]>((centers, tick, index) => {
    const limit = half + spacing * index
    right = Math.max(limit, Math.min(tick, right - spacing))
    centers[index] = (fromLeft[index] + right) / 2
    return centers
  }, [])
}
