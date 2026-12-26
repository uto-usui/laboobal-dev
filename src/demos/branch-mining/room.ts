/** 始まりの部屋に置くものと、その光。d は、0 m の岩の面から手前へ測った長さ（m） */
import * as THREE from 'three'
import type { MineRecord } from './record'
import { hash, ORES, OUTSIDE, STONES, stoneAt } from './mine'
import type { Block } from './rubble'

/** 角材。長さは回す前の y の向き */
export interface Beam {
  at: THREE.Vector3Tuple
  size: THREE.Vector3Tuple
  turn: THREE.Vector3Tuple
  seed: number
}

/** 道をまたぐ木枠。柱 2 本と、上に渡した 1 本。half は道の真ん中から柱の真ん中まで、tall は柱の高さ */
export const frameBeams = (d: number, half: number, tall: number): Beam[] => [
  {
    at: [-half, tall / 2, d],
    size: [0.24, tall, 0.24],
    turn: [0, 0.05, 0.02],
    seed: 0.13,
  },
  {
    at: [half, tall / 2, d],
    size: [0.25, tall, 0.23],
    turn: [0, Math.PI - 0.04, -0.02],
    seed: 0.57,
  },
  {
    at: [0.03, tall + 0.12, d],
    size: [0.27, half * 2 + 0.75, 0.27],
    turn: [0, 0, Math.PI / 2 + 0.012],
    seed: 0.81,
  },
]

const BENCH = { x: 1.5, d: 1.95 }
export const BEAMS: Beam[] = [
  ...frameBeams(0.24, 1.17, 2.02),
  ...frameBeams(OUTSIDE - 0.2, 0.93, 1.78),
  {
    at: [BENCH.x, 0.42, BENCH.d],
    size: [0.36, 1.35, 0.1],
    turn: [Math.PI / 2, 0, 0.05],
    seed: 0.37,
  },
]

const HEARTH = { x: -1.12, d: 1.08, r: 0.42 }

/** 角材を囲む箱 */
export const BEAM_BOXES: Block[] = BEAMS.map(({ at, size, turn }) => {
  const e = new THREE.Matrix4().makeRotationFromEuler(
    new THREE.Euler(...turn),
  ).elements
  const half = [0, 1, 2].map(
    (i) => size.reduce((sum, s, k) => sum + Math.abs(e[k * 4 + i]) * s, 0) / 2,
  )
  return { at: new THREE.Vector3(...at), half: new THREE.Vector3(...half) }
})
/** 炉。石を積んだ山の大きさ */
export const HEARTH_BOX: Block = {
  at: new THREE.Vector3(HEARTH.x, 0.12, HEARTH.d),
  half: new THREE.Vector3(0.24, 0.16, 0.24),
}

/** 炉を囲む石と、腰かけの足。床の石と同じ形で描く */
export interface RoomStone {
  x: number
  y: number
  d: number
  size: number
  turn: THREE.Euler
  seed: number
  kind: number
  shade: number
  warmth: number
}
export const roomStones = (seed: number): RoomStone[] => {
  const stone = (i: number, x: number, y: number, d: number, size: number) => {
    const r = (n: number) => hash(33, i, n)
    return {
      x,
      y,
      d,
      size,
      turn: new THREE.Euler(r(5) * 6, r(6) * 6, r(10) * 6),
      seed: r(4),
      // すぐ横の壁と同じ種類にする
      kind: stoneAt(seed, Math.sign(x) * 2.5, 0.5 + (i % 2), -1 - (i % 4)),
      shade: r(8),
      warmth: r(11),
    }
  }
  const AROUND = 10
  return [
    ...Array.from({ length: AROUND }, (_, i) => {
      const r = (n: number) => hash(33, i, n)
      const angle = ((i + (r(7) - 0.5) * 0.3) / AROUND) * Math.PI * 2
      return stone(
        i,
        HEARTH.x + Math.cos(angle) * HEARTH.r,
        0.07 + r(9) * 0.03,
        HEARTH.d + Math.sin(angle) * HEARTH.r,
        0.27 + r(1) * 0.1,
      )
    }),
    stone(AROUND, BENCH.x, 0.17, BENCH.d - 0.42, 0.38),
    stone(AROUND + 1, BENCH.x, 0.17, BENCH.d + 0.42, 0.38),
  ]
}

/** 炉に積む段。はじめの 3 つは、囲む石に隠れない高さに置く */
const LAYERS = [
  { n: 3, r: 0.09, y: 0.12 },
  { n: 9, r: 0.23, y: 0.06 },
  { n: 10, r: 0.17, y: 0.15 },
  { n: 8, r: 0.11, y: 0.23 },
  { n: 5, r: 0.06, y: 0.31 },
  { n: 1, r: 0, y: 0.37 },
]
const PILE = LAYERS.reduce((sum, { n }) => sum + n, 0)

export interface HearthGem {
  at: THREE.Vector3Tuple
  /** 先の向き */
  lean: THREE.Vector3
  size: number
  seed: number
  color: string
}
const totalOf = (found: MineRecord['found']) =>
  ORES.reduce((sum, { id }) => sum + (found[id] ?? 0), 0)

/** 炉に積んだ石。種類は混ぜて並べる。積み切れないときは、割合を保って減らす */
export const hearthGems = (found: MineRecord['found']): HearthGem[] => {
  const total = totalOf(found)
  let before = 0
  let taken = 0
  const picked = ORES.flatMap(({ id, color }, kind) => {
    before += found[id] ?? 0
    const upTo = total > PILE ? Math.round((before / total) * PILE) : before
    const length = upTo - taken
    taken = upTo
    return Array.from({ length }, (_, i) => ({
      color,
      order: hash(91, kind, i, 3),
    }))
  }).sort((a, b) => a.order - b.order)
  const spots = LAYERS.flatMap(({ n, r, y }) =>
    Array.from({ length: n }, (_, k) => ({
      r,
      y,
      angle: (k / n) * Math.PI * 2 + y * 9,
    })),
  )
  return picked.map(({ color }, i) => {
    const { r, y, angle } = spots[i]
    const lean = 0.4 + hash(92, i, 6) * 0.7
    const x = Math.cos(angle)
    const d = Math.sin(angle)
    return {
      at: [HEARTH.x + x * r, y, HEARTH.d + d * r],
      lean: new THREE.Vector3(x * lean, 1, d * lean).normalize(),
      size: 0.8 + hash(92, i, 4) * 0.5,
      seed: hash(92, i, 5),
      color,
    }
  })
}

/** 夕方、夜、明け方、昼。空の下、中、上、遠い山、近い山の色と、部屋へ入る光の色と強さ */
const HOURS = [
  {
    sky: ['#f9bf8e', '#cea2a6', '#656f99', '#bf9995', '#4d454d'],
    light: '#edc7a0',
    power: 7,
  },
  {
    sky: ['#596c8b', '#455576', '#242f4b', '#45556f', '#1d222f'],
    light: '#8fa3c8',
    power: 2.6,
  },
  {
    sky: ['#f7dfc5', '#ceced7', '#869ebc', '#c5bcbc', '#555961'],
    light: '#e8c8b4',
    power: 7,
  },
  {
    sky: ['#dde6ea', '#b5cbdd', '#81a6c5', '#b1c2cb', '#596965'],
    light: '#d8e0e4',
    power: 9,
  },
]
/** 外の時刻が次へ移る長さ（m） */
const HOUR_EVERY = 100

/** 外の色。掘った長さで決まる */
export const outdoors = (dug: number) => {
  const hour = (dug / HOUR_EVERY) % HOURS.length
  const i = Math.floor(hour)
  const from = HOURS[i]
  const to = HOURS[(i + 1) % HOURS.length]
  const t = hour - i
  const mix = (a: string, b: string) =>
    new THREE.Color(a).lerp(new THREE.Color(b), t)
  return {
    sky: from.sky.map((color, k) => mix(color, to.sky[k])),
    light: mix(from.light, to.light).multiplyScalar(
      THREE.MathUtils.lerp(from.power, to.power, t),
    ),
    /** 星の見え方 */
    night: Math.max(0, 1 - Math.abs(hour - 1)),
  }
}

/** 部屋の光。順番は roomLights と同じ。岩 1 つを照らせる 4 つを使い切る */
export const ROOM_LIGHTS: {
  at: THREE.Vector3Tuple
  /** にじみの高さと大きさと強さ */
  halo?: { y: number; size: number; power: number }
}[] = [
  // 柱に掛けたランプ
  { at: [1.17, 1.52, 0.62], halo: { y: 1.52, size: 1, power: 0.16 } },
  // 炉
  {
    at: [HEARTH.x + 0.1, 0.95, HEARTH.d + 0.15],
    halo: { y: 0.2, size: 1.3, power: 0.1 },
  },
  // 部屋全体の弱い光。なくすと、ランプが斜めに当たる天井に黒いまだらが出る
  { at: [0, 1.65, 2.2] },
  // 外の光
  { at: [-0.3, 2.4, OUTSIDE + 2.2] },
]

const lumaOf = ({ r, g, b }: THREE.Color) => r * 0.2 + g * 0.7 + b * 0.1

/** 壁の石が暗いほど光を強める倍率。どの石の部屋も、同じくらいの明るさに見せる */
export const roomGain = (seed: number) => {
  let sum = 0
  let n = 0
  for (let row = -4; row < 0; row++)
    for (const x of [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]) {
      const y = Math.abs(x) > 2 ? 0.5 + (row & 1) : Math.abs(x) > 1 ? 2.5 : -0.5
      sum += lumaOf(new THREE.Color(STONES[stoneAt(seed, x, y, row)].color))
      n++
    }
  return THREE.MathUtils.clamp(0.24 / (sum / n), 0.7, 2.6)
}

export const roomLights = (
  found: MineRecord['found'],
  outside: THREE.Color,
) => {
  const total = totalOf(found)
  // はじめの数個で目に見えて明るくなり、あとはゆっくり近づく
  const full = 1 - Math.exp(-total / 14)
  const embers = new THREE.Color(0, 0, 0)
  for (const { id, color } of ORES)
    embers.add(
      new THREE.Color(color).multiplyScalar((found[id] ?? 0) / (total || 1)),
    )
  embers
    .lerp(new THREE.Color('#ffd9b8'), 0.7)
    .multiplyScalar(total ? 0.3 + full * 1.15 : 0)
  return [
    new THREE.Color('#ffa75c'),
    embers,
    new THREE.Color('#ffe4cc').multiplyScalar(0.62 + full * 0.12),
    outside,
  ]
}
