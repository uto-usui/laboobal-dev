import { color, rgb, smooth, timeOfDay } from './palette.ts'
import type { View } from './view.ts'
import { railHeight, type Route } from './route.ts'

export const MAX_CARS = 4
const BODY_GAP = 0.55
const ROOF_HEIGHT = 7.32
export const BODY_CENTER = 4.1
export const BODY_HEIGHT = 6.15
export const BODY_WIDTH = 3.65

export const face = {
  slanted: 0,
  flat: 1,
  round: 2,
  wedge: 3,
  leaning: 4,
} as const

type TrainDesign = {
  name: string
  cars: number
  carLength: number
  spacing?: number
  face: (typeof face)[keyof typeof face]
  body: number
  accent: number
  accentFloor: number
  roof: number
  windows: readonly [count: number, halfWidth: number, radius: number]
  stripe: number
  pantographs: number
  compactPantographs?: number
  roofGear?: 'vents' | 'coolers'
}

const designs: readonly TrainDesign[] = [
  {
    name: '朱帯の電車',
    cars: 3,
    carLength: 20,
    spacing: 20.1,
    face: face.slanted,
    body: 0xf3eee2,
    accent: 0xd8553f,
    accentFloor: 0xb5473a,
    roof: 0x8e9aa3,
    windows: [5, 0.069, 0.021],
    stripe: 0,
    pantographs: 0b010,
  },
  {
    name: '緑の気動車',
    cars: 2,
    carLength: 18,
    face: face.flat,
    body: 0xf1ebdd,
    accent: 0x2f6b55,
    accentFloor: 0x2a5547,
    roof: 0x8a8f7a,
    windows: [3, 0.122, 0.022],
    stripe: 1,
    pantographs: 0,
    roofGear: 'vents',
  },
  {
    name: '黄色の単行',
    cars: 1,
    carLength: 22,
    face: face.round,
    body: 0xf3eee2,
    accent: 0xe0b95b,
    accentFloor: 0xb9a66a,
    roof: 0xb9b6ad,
    windows: [6, 0.057, 0.03],
    stripe: 1,
    pantographs: 0b1,
  },
  {
    name: '白い特急',
    cars: 4,
    carLength: 20,
    face: face.wedge,
    body: 0xf6f4ef,
    accent: 0x8e3b4e,
    accentFloor: 0x743546,
    roof: 0xc9cdd0,
    windows: [1, 0.451, 0.017],
    stripe: 2,
    pantographs: 0b0110,
    compactPantographs: 0b11,
  },
  {
    name: '藤色の通勤車',
    cars: 3,
    carLength: 20,
    face: face.leaning,
    body: 0xe6e9e8,
    accent: 0x6a4c93,
    accentFloor: 0x5a447a,
    roof: 0x7c8790,
    windows: [8, 0.04, 0.012],
    stripe: 0,
    pantographs: 0b101,
    compactPantographs: 0b11,
    roofGear: 'coolers',
  },
]

export const trains = designs.map((model) => ({
  ...model,
  spacing: model.spacing ?? model.carLength,
  bodyLength: model.carLength - BODY_GAP,
  paint: new Float32Array([
    ...rgb(model.accent),
    ...rgb(model.accentFloor),
    ...rgb(model.roof),
  ]),
  design: new Float32Array([...model.windows, model.stripe]),
}))

export type Train = (typeof trains)[number]

// 列車と同じ黄が屋根や置き物にあるときは、昼の壁に使う明灰色へ逃がす。
export function accentSafeTint(tint: number, train: number) {
  return train === 2 && tint === trains[2].accent ? color.walls[2] : tint
}

export function trainIndex(value: string | null) {
  return value && /^[1-5]$/.test(value) ? Number(value) - 1 : 0
}

export const carCount = (train: Train, width: number, preview = false) =>
  width < 520 && !preview ? Math.min(2, train.cars) : train.cars

export const carOffset = (train: Train, count: number, car: number) =>
  (car - (count - 1) * 0.5) * train.spacing

export const halfLength = (train: Train, count: number) =>
  carOffset(train, count, count - 1) + train.bodyLength * 0.5

const trainFloors = [
  [timeOfDay.dusk, 0xe9dcc8],
  [timeOfDay.evening, 0xcfc8c8],
  [timeOfDay.night, 0xb9b4b8],
] as const

const floors = trainFloors.map(([, hex]) => rgb(hex))

export function bodyFloor(phase: number, out: Float32Array) {
  const { dusk, evening, night, morning } = timeOfDay
  const at = phase < evening ? 0 : 1
  const blend =
    at === 0
      ? smooth((phase - 0.635) / (evening - 0.635))
      : smooth((phase - evening) / (night - evening))
  const weight =
    phase > night || phase < morning
      ? 1 - smooth(((phase + 1 - night) % 1) / (1 + morning - night))
      : smooth((phase - 0.43) / (dusk - 0.43))
  for (let channel = 0; channel < 3; channel++)
    out[channel] =
      (floors[at][channel] * (1 - blend) + floors[at + 1][channel] * blend) *
      weight
}

export function trainEdge(
  view: View,
  route: Route,
  s: number,
  train: Train,
  count: number,
  side: 1 | -1,
) {
  const center = s + side * carOffset(train, count, count - 1)
  const yaw = route.heading(center)
  const pitch = route.pitch(center) * (1 - route.opening(center))
  const end = side * train.bodyLength * 0.5
  const x = center + end * Math.cos(yaw) * Math.cos(pitch)
  const y = railHeight(route, center) + end * Math.sin(pitch)
  const z = route.curve(center) + end * Math.sin(yaw) * Math.cos(pitch)
  const dx = Math.sin(yaw) * BODY_WIDTH * 0.5
  const dz = Math.cos(yaw) * BODY_WIDTH * 0.5
  // Pitch can move the top of the body's bounding box towards the edge.
  const overhang = side * 3.3 * Math.abs(Math.sin(pitch))
  return (
    side *
    Math.max(
      side * view.screenX(x - dx + overhang, y + ROOF_HEIGHT, z + dz),
      side * view.screenX(x + dx + overhang, y + ROOF_HEIGHT, z - dz),
      side * view.screenX(x - dx + overhang, y, z + dz),
      side * view.screenX(x + dx + overhang, y, z - dz),
    )
  )
}

export function trainHome(
  view: View,
  route: Route,
  s: number,
  lag: number,
  train: Train,
  count: number,
  opening = 0,
) {
  const middle = view.screenX(
    s,
    railHeight(route, s) + BODY_CENTER,
    route.curve(s),
  )
  let center = s + ((0.46 - middle) * view.span - lag) * (1 - opening)
  for (let i = 0; i < 2; i++)
    center -=
      Math.max(0, trainEdge(view, route, center, train, count, 1) - 0.619) *
      view.span *
      1.06
  return center
}
