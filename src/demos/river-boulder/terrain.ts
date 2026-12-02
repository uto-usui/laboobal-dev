import { clamp } from '../../shared/math'
import { createNoise } from '../../shared/noise'
import { rockSizes } from './discharge'

export const GRID_WIDTH = 256
export const GRID_LENGTH = 512
export const CELL_SIZE = 0.5
export const MODEL_WIDTH = GRID_WIDTH * CELL_SIZE
export const MODEL_LENGTH = GRID_LENGTH * CELL_SIZE
export const HALF_WIDTH = MODEL_WIDTH / 2
export const HALF_LENGTH = MODEL_LENGTH / 2
const ORIGINAL_LENGTH = 128
const REACH_OFFSET = (MODEL_LENGTH - ORIGINAL_LENGTH) / 2
export const BASE_Y = -9
const BED_GRADE = 3.9 / ORIGINAL_LENGTH
const GRADE_CHANGE = 0.88
export const OUTLET_GRADE = BED_GRADE * (1 - GRADE_CHANGE)
export const INLET_X = -6.5
export const INLET_RADIUS = 6.5
const RIVER_BENDS = [6, 3.5] as const
const DOWNSTREAM_BEND = {
  start: -33.5,
  end: -23.5,
  crest: -24,
  halfWave: 34,
  amplitude: 10.5,
  center: -3.5,
}
const LEDGE_BEND = [0.018, 0.14] as const
const BED_STEPS = [
  { z: -24, drop: 1.05 },
  { z: 16, drop: 1.25 },
  { z: 113, drop: 0.85 },
] as const

const riffles = [-28, -2, 25, 49, 73, 100]
const pools = [-17, 11.5, 37, 59, 87, 111]
const bell = (distance: number, width: number) =>
  Math.exp(-((distance / width) ** 2))
const riffleWeight = (z: number) =>
  Math.max(...riffles.map((center) => bell(z - center, 4.5)))
const poolWeight = (z: number) =>
  Math.max(...pools.map((center) => bell(z - center, 5.5)))

const smooth = (low: number, high: number, value: number) => {
  const t = clamp((value - low) / (high - low), 0, 1)
  return t * t * (3 - 2 * t)
}

// 元の瀬と淵は上流側へ移し、下流で谷が開くにつれて川幅が広がる。
const fan = (reach: number) => smooth(89, 153, reach)
const channelScale = (reach: number) => 1 + 1.65 * fan(reach)
const gravelReach = (z: number) => smooth(32, 62, z)
const lowChannelOffset = (z: number) => 6.5 * Math.sin((z - 47) / 21)
const bedLevel = (z: number) => {
  const distance = z + HALF_LENGTH
  const flatten = Math.max(0, distance - 160)
  const transition = 64
  const rise = Math.min(flatten, transition)
  const savedDrop = (rise * rise) / (2 * transition) + flatten - rise
  // 谷の中ほどから河原の入り口にかけて、川底の落差を広くとる。
  const upperRun = 1.6 * (smooth(-78, -41, z) - smooth(-41, 36, z))
  const lowerRun = 1.65 * (smooth(-40, 30, z) - smooth(64, 127, z))
  return (
    BED_GRADE * (ORIGINAL_LENGTH - distance + GRADE_CHANGE * savedDrop) +
    upperRun -
    lowerRun
  )
}

export const INLET_ROWS = 64
export const channelWeight = (x: number, z: number) => {
  const reach = z + REACH_OFFSET
  const wide = fan(reach)
  return (
    bell(
      x - riverCenter(z) - lowChannelOffset(z) * gravelReach(z),
      9 * channelScale(reach),
    ) *
    (1 + 0.71 * riffleWeight(reach) - 0.36 * poolWeight(reach)) *
    (1 - 0.72 * wide)
  )
}

export const inletWeight = (x: number, row: number) => {
  if (row >= INLET_ROWS) return 0
  const z = (row + 0.5) * CELL_SIZE - HALF_LENGTH
  const spread = Math.max(0, 1 - ((x - riverCenter(z)) / INLET_RADIUS) ** 2)
  return spread * (1 + 2.5 * (row / INLET_ROWS) ** 2)
}

const upstreamCenter = (z: number) => {
  const t = z / ORIGINAL_LENGTH + 0.5
  return (
    INLET_X +
    RIVER_BENDS[0] * Math.sin(t * Math.PI * 2) +
    RIVER_BENDS[1] * Math.sin(t * Math.PI)
  )
}

export const riverCenter = (worldZ: number) => {
  const z = worldZ + REACH_OFFSET
  const { start, end, crest, halfWave, amplitude, center } = DOWNSTREAM_BEND
  const upstream = upstreamCenter(z)
  const downstream =
    center + amplitude * Math.cos(((z - crest) / halfWave) * Math.PI)
  const t = clamp((z - start) / (end - start), 0, 1)
  const blend = t ** 3 * (t * (6 * t - 15) + 10)
  const original = upstream + (downstream - upstream) * blend
  const straight = 1.5 - 0.41 * z
  const entry = original + (straight - original) * smooth(-37, -23, z)
  const continued = center + 7.3 * Math.cos(((z - 54) / 48) * Math.PI)
  const exit = smooth(20, 41, z)
  return (entry + (continued - entry) * exit) * (1 - 0.8 * fan(z))
}

const gullies = [
  [-0.59, -0.03, 0.62, 1.45, 1.99],
  [-0.73, 0.14, 0.71, 1.45, 1.99],
]

export const riverBank = (z: number, side: number) => {
  const center = riverCenter(z)
  const turn = (riverCenter(z - 1) + riverCenter(z + 1) - 2 * center) * side
  const inner = smooth(0.003, 0.042, turn)
  const outer = smooth(0.003, 0.042, -turn)
  const reach = z + REACH_OFFSET
  const variation = Math.sin(reach * 0.13 + side * 1.7)
  return {
    inner,
    outer,
    toe:
      channelScale(reach) *
      (9.1 +
        3.5 * inner -
        0.65 * outer +
        0.85 * variation +
        2.7 * smooth(-32, -21, reach) * (1 - smooth(20, 29, reach))),
    variation,
  }
}

const channelFloor = (
  x: number,
  worldZ: number,
  inner: number,
  outer: number,
) => {
  const z = worldZ + REACH_OFFSET
  x /= channelScale(z)
  const distance = Math.abs(x)
  const straight = smooth(-30, -22, z) * (1 - smooth(20, 28, z))
  const fromFloor = Math.max(0, distance - (2.3 + straight * 0.65))
  const bank =
    0.05 * Math.min(fromFloor, 4.7) ** 2 +
    0.31 * Math.max(0, Math.min(distance, 12) - 7)
  const bend = smooth(DOWNSTREAM_BEND.start, -25, z)
  const bankShape =
    -0.8 * inner * bell(distance - 8.4, 2.65) -
    0.85 * outer * bell(distance - 4.6, 2.6) +
    0.48 * outer * smooth(5.4, 8, distance)
  let ledges = 0
  for (const step of BED_STEPS) {
    const run = z - step.z + LEDGE_BEND[0] * x * x + LEDGE_BEND[1] * x
    ledges += step.drop * smooth(-7, -1.2, run) * (1 - smooth(-0.7, 0.7, run))
  }
  return (
    -1.65 +
    bank +
    bend * bankShape +
    (0.24 * riffleWeight(z) - 0.4 * poolWeight(z)) *
      (1 - smooth(4.5, 10.5, distance)) +
    0.61 * (1 - smooth(-60, -29, z)) +
    ledges * (1 - smooth(8, 13, distance))
  )
}

const smoothHills = (height: Float32Array) => {
  const radius = 8
  const weights = Array.from({ length: radius * 2 + 1 }, (_, i) =>
    bell(i - radius, 5),
  )
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  const horizontal = new Float32Array(height.length)
  const smoothed = new Float32Array(height.length)
  for (let row = 0; row < GRID_LENGTH; row++) {
    for (let col = 0; col < GRID_WIDTH; col++) {
      let sum = 0
      for (let k = -radius; k <= radius; k++) {
        const x = clamp(col + k, 0, GRID_WIDTH - 1)
        sum += height[row * GRID_WIDTH + x] * weights[k + radius]
      }
      horizontal[row * GRID_WIDTH + col] = sum / total
    }
  }
  for (let row = 0; row < GRID_LENGTH; row++) {
    for (let col = 0; col < GRID_WIDTH; col++) {
      let sum = 0
      for (let k = -radius; k <= radius; k++) {
        const z = clamp(row + k, 0, GRID_LENGTH - 1)
        sum += horizontal[z * GRID_WIDTH + col] * weights[k + radius]
      }
      smoothed[row * GRID_WIDTH + col] = sum / total
    }
  }
  return smoothed
}

export const gridSample = (
  data: Float32Array,
  width: number,
  length: number,
  x: number,
  z: number,
  channel = 0,
  stride = 4,
) => {
  const u = clamp((x / MODEL_WIDTH + 0.5) * width - 0.5, 0, width - 1)
  const v = clamp((z / MODEL_LENGTH + 0.5) * length - 0.5, 0, length - 1)
  const left = Math.floor(u)
  const back = Math.floor(v)
  const right = Math.min(left + 1, width - 1)
  const front = Math.min(back + 1, length - 1)
  const read = (col: number, row: number) =>
    data[(row * width + col) * stride + channel]
  return (
    (read(left, back) * (1 - (u - left)) + read(right, back) * (u - left)) *
      (1 - (v - back)) +
    (read(left, front) * (1 - (u - left)) + read(right, front) * (u - left)) *
      (v - back)
  )
}

export const createTerrain = () => {
  const { noise2D } = createNoise(0.3842)
  const count = GRID_WIDTH * GRID_LENGTH
  const height = new Float32Array(count)
  const displayHeight = new Float32Array(count)
  const soilDistance = new Float32Array(count)
  const initialDepth = new Float32Array(count)
  let maxGround = 0
  const seats = rockSizes.map(({ z, diameter, xOffset }) => {
    const { inner, outer } = riverBank(z, xOffset < 0 ? -1 : 1)
    return {
      z,
      x: riverCenter(z) + xOffset,
      radius: diameter / 2,
      height: bedLevel(z) + channelFloor(xOffset, z, inner, outer),
    }
  })

  for (let row = 0; row < GRID_LENGTH; row++) {
    const z = (row + 0.5) * CELL_SIZE - HALF_LENGTH
    const reach = z + REACH_OFFSET
    const t = reach / ORIGINAL_LENGTH + 0.5
    const center = riverCenter(z)
    const ridgeCenter = upstreamCenter(reach)
    const wide = fan(reach)
    const gravel = gravelReach(z)
    const lowChannel = lowChannelOffset(z)
    const banks = [riverBank(z, -1), riverBank(z, 1)]
    const level = bedLevel(z)
    for (let col = 0; col < GRID_WIDTH; col++) {
      const i = row * GRID_WIDTH + col
      const x = (col + 0.5) * CELL_SIZE - HALF_WIDTH
      const offset = x - center
      const channel = Math.abs(offset)
      const side = offset < 0 ? -1 : 1
      const { inner, outer, toe, variation } = banks[side < 0 ? 0 : 1]
      const channelDistance = Math.abs(offset - lowChannel)
      // ふだんの水は低い川筋を通り、増水すると両側の砂利の面を越える。
      const fanFloor =
        -1.9 + 2.65 * smooth(3.3, 9.2, channelDistance) + 0.018 * channel
      const floor = channelFloor(offset, z, inner, outer)
      const bed =
        level +
        floor +
        (fanFloor - floor) * gravel +
        noise2D(x * 0.24, reach * 0.22) * 0.015
      const bar = inner * bell(channel - toe + 2.8, 2.7)
      const shelfHeight = level + 0.95 + 0.18 * variation
      let riverbed = bed + (shelfHeight - bed) * bar
      // 川底の小さな平坦面に岩を預けてから、流れを始める。
      for (const seat of seats) {
        const distance = Math.hypot(x - seat.x, z - seat.z)
        const blend =
          1 -
          smooth(0.45 + seat.radius * 0.35, 1.4 + seat.radius * 0.65, distance)
        riverbed += (seat.height - riverbed) * blend
      }
      const distance = channel - toe + noise2D(x * 0.13, reach * 0.14) * 1.1
      const rise = Math.max(0, distance)
      const ridgeRise = Math.max(
        0,
        Math.abs(x - ridgeCenter) - 9 + noise2D(x * 0.077, reach * 0.063) * 5,
      )
      const beyondBank = smooth(4, 23, rise)
      const ridgeHeight =
        12 + 3.9 * Math.cos(t * Math.PI * 3 + side * 1.8) + 1.4 * variation
      const bluff =
        (3.4 + 2.7 * outer + 1.35 * variation - 1.2 * inner) *
        smooth(0, 8 - 2.4 * outer + 1.8 * inner, rise)
      const hillside =
        (5.8 + 0.9 * variation + noise2D(x * 0.077, reach * 0.063) * 1.5) *
        smooth(1, 15 + 2 * inner - 1.5 * outer, rise)
      const roundedEnd =
        6 * (Math.max(0, Math.abs(z) - (HALF_LENGTH - 21)) / 21) ** 2
      const roundedEdge = 3.5 * clamp((ridgeRise - 37.5) / 16.5, 0, 1) ** 2
      const ridge =
        beyondBank *
        ((ridgeHeight - roundedEnd * smooth(22.5, 42.5, ridgeRise)) *
          smooth(0, 40, ridgeRise) -
          roundedEdge)
      let valleys = 0
      for (const mouth of gullies[side < 0 ? 0 : 1]) {
        const trace =
          mouth * HALF_WIDTH +
          side * ridgeRise * 0.3 +
          2.5 * Math.sin(ridgeRise / 11.5 + mouth * 3)
        const width = 2.9 + ridgeRise * 0.135
        valleys += Math.exp(-(((reach - trace) / width) ** 2))
      }
      const cuts =
        5.75 * valleys * beyondBank * (1 - 0.55 * smooth(32.5, 50.5, ridgeRise))
      const roughness =
        noise2D(x * 0.098, reach * 0.088) * 1.5 * smooth(0, 19, rise)
      const shelf = ridgeRise + noise2D(x * 0.073, reach * 0.091) * 4.6
      const lip =
        smooth(20.5, 26.0, shelf) *
        (1 - smooth(26.5, 34, shelf)) *
        smooth(0.32, 0.85, noise2D(x * 0.06, reach * 0.112))
      const foothills =
        1 -
        0.67 *
          Math.max(
            smooth(65, HALF_LENGTH, z),
            smooth(32, HALF_WIDTH, Math.abs(x)),
          ) *
          smooth(0, 11, rise)
      const ground =
        riverbed +
        foothills *
          (1 - 0.43 * wide) *
          (bluff + hillside + ridge - cuts + roughness + lip * 1.2 * beyondBank)
      height[i] = ground
      // 下流から見たときに手前になる斜面は、高い部分を低く描く。
      displayHeight[i] =
        ground -
        0.68 *
          Math.max(0, side) *
          smooth(0, 12, rise) *
          Math.max(0, ground - level - 1.6)
      soilDistance[i] = distance
      initialDepth[i] = Math.max(0, level - 0.38 - ground)
      maxGround = Math.max(maxGround, ground)
    }
  }

  const field = new Float32Array(count * 4)
  const cover = new Float32Array(count * 2)
  const slopeLook = new Float32Array(count * 4)
  const hills = smoothHills(displayHeight)
  for (let row = 0; row < GRID_LENGTH; row++) {
    const z = (row + 0.5) * CELL_SIZE - HALF_LENGTH
    const center = riverCenter(z)
    const lowCenter = center + lowChannelOffset(z) * gravelReach(z)
    const banks = [riverBank(z, -1), riverBank(z, 1)]
    for (let col = 0; col < GRID_WIDTH; col++) {
      const i = row * GRID_WIDTH + col
      const left = Math.max(col - 1, 0)
      const right = Math.min(col + 1, GRID_WIDTH - 1)
      const back = Math.max(row - 1, 0)
      const front = Math.min(row + 1, GRID_LENGTH - 1)
      const slope = Math.hypot(
        (height[row * GRID_WIDTH + right] - height[row * GRID_WIDTH + left]) /
          ((right - left) * CELL_SIZE),
        (height[front * GRID_WIDTH + col] - height[back * GRID_WIDTH + col]) /
          ((front - back) * CELL_SIZE),
      )
      const distance = soilDistance[i]
      const detail = noise2D(col * 0.075 + 3, row * 0.075)
      const x = (col + 0.5) * CELL_SIZE - HALF_WIDTH - center
      const { outer, toe } = banks[x < 0 ? 0 : 1]
      const bankDistance = Math.abs(x) - toe
      const dx =
        (hills[row * GRID_WIDTH + right] - hills[row * GRID_WIDTH + left]) /
        ((right - left) * CELL_SIZE)
      const dz =
        (hills[front * GRID_WIDTH + col] - hills[back * GRID_WIDTH + col]) /
        ((front - back) * CELL_SIZE)
      const bluff =
        smooth(0.15, 0.75, outer) *
        smooth(-0.5, 2.5, bankDistance) *
        (1 - smooth(5, 11, bankDistance))
      const ledge = BED_STEPS.some(
        (step) =>
          Math.abs(
            z +
              REACH_OFFSET -
              step.z +
              LEDGE_BEND[0] * x * x +
              LEDGE_BEND[1] * x,
          ) < 2.5,
      )
      const soil =
        ledge && Math.abs(x) < 9
          ? 0.16
          : 1 +
            (1 - smooth(0.51, 1.22, slope)) *
              (0.32 + 2.38 * smooth(-7, 7, distance) + 0.28 * detail)
      const vegetation = smooth(
        4.2,
        6.8,
        bankDistance + 0.65 * Math.sin(z * 0.19 + Math.sign(x) * 1.6),
      )
      field[i * 4] = height[i] - soil
      field[i * 4 + 1] = soil
      field[i * 4 + 2] = initialDepth[i]
      cover[i * 2] = vegetation
      cover[i * 2 + 1] = lowCenter
      // 数 m の凹凸を描画で丸める。川底と、流れや岩が参照する高さはそのまま使う。
      slopeLook[i * 4] = (hills[i] - height[i]) * smooth(0.5, 9, bankDistance)
      slopeLook[i * 4 + 1] = bluff
      slopeLook[i * 4 + 2] = dx
      slopeLook[i * 4 + 3] = dz
    }
  }

  return { field, cover, height, maxGround, slopeLook }
}
