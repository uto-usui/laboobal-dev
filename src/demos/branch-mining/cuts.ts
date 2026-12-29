/** 岩をいくつに、どう割るかを決める。見えている面を多角形として分け、小さすぎる形ととがった形を避ける */
import * as THREE from 'three'

/** n の向きに d まで残す面。swell だけ浅くうねる。まっすぐな平面で切ると、包丁で切ったように見える */
export interface Cut {
  n: THREE.Vector3
  d: number
  swell: number
  phase: number
}

/** 溝の幅の半分（m） */
const GROOVE = 0.011
/** 割れ口のうねりの深さ（m） */
const SWELL = 0.02
/** 大きさを測る深さ。手前の半分の真ん中（m） */
const MIDDLE = 0.27

/** 2、3、4、5 つに割れる割合。石の番号は mine.ts の STONES と同じ */
const COUNTS = [
  // 砂岩: 細かめ
  [0.05, 0.4, 0.34, 0.21],
  // 安山岩
  [0.25, 0.4, 0.25, 0.1],
  // 花崗岩と玄武岩: 大きく割れる
  [0.48, 0.47, 0.05, 0],
  [0.48, 0.47, 0.05, 0],
  // 凝灰岩: 細かめ
  [0.05, 0.4, 0.34, 0.21],
  // 粘板岩
  [0.25, 0.42, 0.26, 0.07],
] as const
const SLATE = 5
/** 粘板岩の層の向き。look.ts の模様と同じ */
const LAYER = new THREE.Vector3(0.42, 0.74, 0.52)

/** いちばん小さいかたまりの広さ（岩の面を 1 とする）、いちばん薄い所（m）、いちばんとがった角（ラジアン） */
const SMALL = 0.1
const THIN = 0.27
const SHARP = 0.8
/** 条件に合う割り方を探す回数 */
const TRIES = 12

type Point = readonly [number, number]
interface Part {
  cuts: Cut[]
  face: Point[]
}

/** 角の丸い四角 */
const FACE = Array.from({ length: 20 }, (_, i): Point => {
  const a = ((i + 0.5) / 20) * Math.PI * 2
  const [x, y] = [Math.cos(a), Math.sin(a)]
  const r = 0.59 / (x ** 4 + y ** 4) ** 0.25
  return [x * r, y * r]
})

const along = (angle: number, [x, y]: Point) =>
  Math.cos(angle) * x + Math.sin(angle) * y
const areaOf = (face: Point[]) =>
  face.reduce((sum, [x, y], i) => {
    const [u, v] = face[(i + 1) % face.length]
    return sum + (x * v - u * y) / 2
  }, 0)
const extent = (face: Point[], angle: number) => {
  const all = face.map((p) => along(angle, p))
  return Math.max(...all) - Math.min(...all)
}
const ANGLES = Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 12)
/** いちばん長い向き */
const longest = (face: Point[]) =>
  ANGLES.reduce((a, b) => (extent(face, b) > extent(face, a) ? b : a))

/** angle の向きに c まで残す */
const clip = (face: Point[], angle: number, c: number) =>
  face.flatMap((p, i): Point[] => {
    const q = face[(i + 1) % face.length]
    const [a, b] = [along(angle, p) - c, along(angle, q) - c]
    const kept = a <= 0 ? [p] : []
    if (a <= 0 === b <= 0) return kept
    const t = a / (a - b)
    return [...kept, [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]]
  })

/** 1 以上なら、どのかたまりも小さすぎず、薄すぎず、とがりすぎない */
const quality = (parts: Part[]) =>
  Math.min(
    ...parts.map(({ face }) => {
      const corners = face.map((p, i) => {
        const [a, b] = [face.at(i - 1)!, face[(i + 1) % face.length]]
        const u = Math.atan2(a[1] - p[1], a[0] - p[0])
        const v = Math.atan2(b[1] - p[1], b[0] - p[0])
        return Math.abs(Math.PI - Math.abs(Math.PI - Math.abs(u - v)))
      })
      return Math.min(
        areaOf(face) / areaOf(FACE) / SMALL,
        Math.min(...ANGLES.map((a) => extent(face, a))) / THIN,
        Math.min(...corners) / SHARP,
      )
    }),
  )

const flip = ({ n, d, swell, phase }: Cut): Cut => ({
  n: n.clone().negate(),
  d: -d,
  swell: -swell,
  phase,
})

/**
 * かたまりごとに、囲む面を返す。towards は、手前（+z）を岩の見えている側へ向ける回転。
 * order は打つ順番。割れる数が続けて同じになりにくいように使う
 */
export const planCuts = (
  towards: THREE.Quaternion,
  stone: number,
  order: number,
  rand: (n: number) => number,
): Cut[][] => {
  let used = 0
  const next = () => rand(used++)
  const between = (a: number, b: number) => a + (b - a) * next()

  const cutAt = (angle: number, c: number, tilt: number): Cut => {
    const n = new THREE.Vector3(Math.cos(angle), Math.sin(angle), tilt)
    const length = n.length()
    return {
      n: n.divideScalar(length),
      d: (c + tilt * MIDDLE) / length,
      swell: SWELL,
      phase: next() * 6,
    }
  }
  const split = (
    { cuts, face }: Part,
    angle: number,
    c: number,
    cut: Cut,
  ): Part[] => [
    { cuts: [...cuts, cut], face: clip(face, angle, c) },
    { cuts: [...cuts, flip(cut)], face: clip(face, angle + Math.PI, -c) },
  ]
  /** 広さが share と残りになる所で 2 つに分ける */
  const divide = (
    part: Part,
    angle: number,
    share: number,
    tilt = between(-0.15, 0.15),
  ) => {
    let [low, high] = [-1, 1]
    for (let i = 0; i < 12; i++) {
      const c = (low + high) / 2
      if (areaOf(clip(part.face, angle, c)) < share * areaOf(part.face)) low = c
      else high = c
    }
    return split(part, angle, low, cutAt(angle, low, tilt))
  }
  /** 1 点から 3 方向へ割る */
  const burst = (part: Part): Part[] => {
    const at: Point = [between(-0.16, 0.16), between(-0.16, 0.16)]
    const lean = [between(-0.2, 0.2), between(-0.2, 0.2)]
    const first = next() * Math.PI * 2
    const second = first + between(1.7, 2.5)
    const rays = [first, second, second + between(1.7, 2.5)].map((ray) => {
      const angle = ray - Math.PI / 2
      const c = along(angle, at)
      // 3 枚が同じ 1 本の線で出会う傾き
      const tilt = -along(angle, [lean[0], lean[1]])
      return { angle, c, cut: cutAt(angle, c, tilt) }
    })
    return rays.map((ray, i) => {
      const end = rays[(i + 1) % 3]
      const [half] = split(part, ray.angle, ray.c, ray.cut)
      return split(half, end.angle, end.c, end.cut)[1]
    })
  }

  const layer = LAYER.clone().applyQuaternion(towards.clone().conjugate())
  const bed = Math.atan2(layer.y, layer.x)
  // 層のとおりに奥へ傾けると、割れ目が手前の板に隠れて見えない
  const steep = (layer.z / Math.hypot(layer.x, layer.y)) * 0.25

  const attempt = (count: number): Part[] => {
    let parts: Part[] = [{ cuts: [], face: FACE }]
    /** 広いものから、長い向きを短くするように割る */
    const breakLargest = () => {
      parts.sort((a, b) => areaOf(b.face) - areaOf(a.face))
      const i = parts.length > 1 && next() < 0.3 ? 1 : 0
      const angle = longest(parts[i].face) + between(-0.35, 0.35)
      const share = between(0.28, 0.5)
      parts.splice(
        i,
        1,
        ...divide(parts[i], angle, next() < 0.5 ? share : 1 - share),
      )
    }
    /** 四隅のどれかを欠く */
    const chip = () => {
      const corner = (Math.floor(next() * 4) + 0.5) * (Math.PI / 2)
      const angle = corner + between(-0.3, 0.3)
      parts = divide(parts[0], angle, 1 - between(0.13, 0.24))
    }

    const style = next()
    if (stone === SLATE) {
      if (count > 2 && style < 0.3) chip()
      const sheets = count > 2 && next() < 0.7 ? 3 : 2
      for (let left = sheets; left > 1 && parts.length < count; left--) {
        const share = (1 / left) * between(0.75, 1.2)
        const angle = bed + between(-0.07, 0.07)
        const [sheet, rest] = divide(parts[0], angle, share, steep)
        parts = [rest, ...parts.slice(1), sheet]
      }
    } else if (count > 2 && style < 0.3) parts = burst(parts[0])
    else if (style < (count > 2 ? 0.65 : 0.45)) chip()
    else {
      const angle = Math.floor(next() * 4) * (Math.PI / 2) + between(-0.5, 0.5)
      parts = divide(parts[0], angle, between(0.26, 0.48))
    }
    while (parts.length < count) breakLargest()
    return parts
  }

  // 黄金比ずつ進めると、近い値が続かない。混ざった石の間でも続かないよう、3 つに割れる範囲の真ん中をそろえる
  const shares = COUNTS[stone]
  const shift = shares[0] + shares[1] / 2
  let rest = (order * 0.618034 + next() * 0.1 + shift) % 1
  const found = shares.findIndex((share) => (rest -= share) < 0)
  const count = (found < 0 ? 1 : found) + 2
  let best = attempt(count)
  for (let i = 1; i < TRIES && quality(best) < 1; i++) {
    const other = attempt(count)
    if (quality(other) > quality(best)) best = other
  }

  // 奥の半分は見えないので作らない
  const back: Cut = {
    n: new THREE.Vector3(0, 0, -1),
    d: 0,
    swell: SWELL,
    phase: next() * 6,
  }
  return best.map(({ cuts }) =>
    [...cuts, back].map((cut) => ({
      ...cut,
      n: cut.n.clone().applyQuaternion(towards),
      d: cut.d - GROOVE,
    })),
  )
}
