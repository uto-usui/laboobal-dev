type RGB = [number, number, number]

export const rgb = (hex: number): RGB => [
  (hex >> 16) / 255,
  ((hex >> 8) & 255) / 255,
  (hex & 255) / 255,
]

// 空の上、地平線、霞、光、影、中ほどの色、地平線の細い帯。
const times = {
  morning: [
    0xbfd8e6, 0xf3e9d8, 0xe9eee8, 0xfff1dc, 0x7c8fa6, 0xe3e4e0, 0xf3e9d8,
  ],
  day: [0x8fbedd, 0xcfe3ec, 0xdce8ea, 0xfffbf2, 0x6f86a0, 0xbcd9e8, 0xcfe3ec],
  dusk: [0x6f86b4, 0xf7d6a6, 0xf0c9a8, 0xffc98f, 0x6b5e8c, 0xf2b78f, 0xf7d6a6],
  evening: [
    0x27365e, 0x8e8fb8, 0x5a648f, 0x9fb0e0, 0x2a3157, 0x626a9a, 0xe7a98e,
  ],
  night: [0x101a33, 0x2b3a5e, 0x1e2a47, 0xa9bde6, 0x0c1226, 0x233454, 0x2b3a5e],
}

export const color = {
  grass: 0xa9c48a,
  grassShade: 0x93b078,
  field: 0xc9cf8e,
  rice: 0x9cc47a,
  trees: [0x5e8f6b, 0x7fae74, 0xa3c27c, 0x4f7d6a],
  sea: [0x9cc3be, 0x6fa9ae, 0xf4fbf7],
  nightSea: [0x2d4162, 0x263e60],
  sand: 0xeadbb8,
  road: 0xb9b6ad,
  walls: [0xf1ebdd, 0xe4d6c3, 0xd9dedd],
  roofs: [0xc9705a, 0x5f7c8a, 0x8a8f7a, 0xe0b95b],
  ballast: 0xa79f92,
  rail: 0x6e6a66,
  train: [0xf3eee2, 0xd8553f, 0x8e9aa3, 0x3d5568, 0xffd9a0],
  window: 0xffd9a0,
  streetlight: 0xffe9c4,
  nightGround: 0x1b2740,
  timber: 0x8d7560,
  wheels: 0x444952,
}

// 山は手前から奥へ。塗りの順は車体、帯、草地の明暗、道床。
const hillColors = {
  morning: [0x92a8a1, 0xb0bfb5, 0xcad3c9],
  day: [0x7fa08a, 0x9db5a8, 0xbfcfcb],
  dusk: [0x8e86a0, 0xb49ca6, 0xd9b3a6],
  evening: [0x4b517a, 0x5c628b, 0x6f739c],
  night: [0x1c2744, 0x232f52, 0x2b3a5e],
}
const paintColors = {
  morning: [
    color.train[0],
    color.train[1],
    color.grass,
    color.grassShade,
    color.ballast,
  ],
  day: [
    color.train[0],
    color.train[1],
    color.grass,
    color.grassShade,
    color.ballast,
  ],
  dusk: [0xe9dcc8, color.train[1], 0x9eac70, 0x8fa05e, 0x9a8c84],
  evening: [0xd4c6bb, 0xc04d3c, 0x526956, 0x44584e, 0x77717b],
  night: [0xb9b4b8, 0xb5473a, 0x375152, 0x2a4248, 0x5d6370],
}

export const DAY_DISTANCE = 10_800
export const timeOfDay = {
  morning: 0.04,
  day: 0.19,
  dusk: 0.54,
  evening: 0.705,
  night: 0.83,
}
type TimeName = keyof typeof times

// 距離を一周とするため、停まった絵も同じ場所なら同じ光になる。
// 夜明けは宵の色を借りた薄明をはさみ、夜から朝まで約 1 分かけて移る。
const clock = [
  [0, 'evening', 2, -0.9, 0.1, 0.55, 0.22],
  [0.04, 'morning', 12, -0.9, 0.1, 0, 0.84],
  [0.19, 'day', 56, -0.28, -0.35, 0, 1],
  [0.43, 'day', 42, 0.52, 0.18, 0, 0.94],
  [0.54, 'dusk', 12, 0.84, 0.54, 0, 0.8],
  [0.635, 'dusk', 12, 0.9, 0.44, 0.12, 0.68],
  [0.705, 'evening', 12, 0.9, 0.44, 0.82, 0.21],
  [0.83, 'night', 26, 0.88, 0.44, 1, 0],
  [0.94, 'night', 18, 0.9, 0.34, 0.75, 0],
  [1, 'evening', 2, -0.9, 0.1, 0.55, 0.22],
] as const satisfies readonly (readonly [
  number,
  TimeName,
  number,
  number,
  number,
  number,
  number,
])[]

const clockColors = clock.map((key) => times[key[1]].flatMap(rgb))
const clockHills = clock.map((key) => hillColors[key[1]].flatMap(rgb))
const clockPaint = clock.map((key) => paintColors[key[1]].flatMap(rgb))
export const glColor = (hex: number) => {
  const [r, g, b] = rgb(hex)
  return `vec3(${r.toFixed(5)}, ${g.toFixed(5)}, ${b.toFixed(5)})`
}

export const smooth = (t: number) => {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

export const wrap = (n: number, period: number) =>
  ((n % period) + period) % period
const mix = (a: number, b: number, t: number) => a + (b - a) * t

export function lightAt(
  phase: number,
  sky: Float32Array,
  sun: Float32Array,
  hills: Float32Array,
  paint: Float32Array,
) {
  let i = 1
  while (i < clock.length - 1 && phase > clock[i][0]) i++
  const before = clock[i - 1]
  const after = clock[i]
  const t = smooth((phase - before[0]) / (after[0] - before[0]))
  for (let j = 0; j < sky.length; j++)
    sky[j] = mix(clockColors[i - 1][j], clockColors[i][j], t)
  for (let j = 0; j < hills.length; j++)
    hills[j] = mix(clockHills[i - 1][j], clockHills[i][j], t)
  for (let j = 0; j < paint.length; j++)
    paint[j] = mix(clockPaint[i - 1][j], clockPaint[i][j], t)

  const elevation = (mix(before[2], after[2], t) * Math.PI) / 180
  const z = mix(before[3], after[3], t)
  const x = mix(before[4], after[4], t)
  const length = Math.hypot(x, z)
  sun[0] = (x / length) * Math.cos(elevation)
  sun[1] = Math.sin(elevation)
  sun[2] = (z / length) * Math.cos(elevation)
  sun[3] = mix(before[5], after[5], t)
  sun[4] = mix(before[6], after[6], t)
}
