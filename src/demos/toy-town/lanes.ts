import { clamp, lerp } from '../../shared/math'

export const size = 36
export const half = size / 2

export function seed(i: number, j: number, salt = 0) {
  let n =
    Math.imul(i, 0x49ab97) ^
    Math.imul(j, 0x294167) ^
    Math.imul(salt + 53, 0x16a5f)
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  return (n ^ (n >>> 16)) >>> 0
}

export const unit = (i: number, j: number, salt: number) =>
  seed(i, j, salt) / 4294967296
const bend = (t: number) => t * t * (3 - 2 * t)
const mod = (x: number, k: number) => ((x % k) + k) % k

// 往路でも復路でも同じ候補を選べるよう、未生成の隣町も含めて優先順位を比べる。
export function selected(
  i: number,
  j: number,
  salt: number,
  gap: number,
  chance: number,
) {
  const priority = (a: number, b: number) => {
    if (!a && !b) return 0
    if (salt === 128 && b % 8 === 0 && (a - 5) % 12 === 0) return 0.000000001
    return unit(a, b, salt)
  }
  const rank = priority(i, j)
  if (rank >= chance) return false
  for (let x = -Math.floor(gap); x <= gap; x++)
    for (let z = -Math.floor(gap); z <= gap; z++) {
      if (x * x + z * z > gap * gap) continue
      if (priority(i + x, j + z) < rank) return false
    }
  return true
}

export type Point = { x: number; z: number }
export type Lane = { points: Point[]; width: number }

const east = (i: number, j: number) => (unit(i, j, 2) - 0.5) * 14
const north = (i: number, j: number) => (unit(i, j, 5) - 0.5) * 16
const bank = (i: number, j: number) => (unit(i, j, 9) - 0.5) * 6

export function layout(i: number, j: number) {
  const first = !i && !j
  const canal = mod(i - 1, 6) === 0
  const n = seed(i, j)
  const crossing = mod(Math.floor(i / 6) + j, 3)
  const eastBand = Math.floor((i + 1) / 3)
  const northBand = Math.floor((j + 1) / 3)
  // 東西・南北のどちらへ歩いても、隣の地区では建物の密度が変わる。
  const district = mod(
    2 * eastBand + 3 * northBand + 4 + (seed(eastBand, northBand, 33) % 2),
    5,
  )
  const middle = first ? -2.9 : unit(i, j, 4) * 10 - 5
  const west = east(i, j),
    right = east(i + 1, j)
  const x1 = north(i, j),
    x2 = north(i, j + 1)
  const u = canal ? -9 : first ? 1.8 : unit(i, j, 6) * 18 - 9
  const v = canal ? 9 : first ? -1.3 : unit(i, j, 7) * 18 - 9
  const bankA = bank(i, j),
    bankB = bank(i, j + 1)
  const bridge = lerp(bankA, bankB, bend((middle + half) / size))
  // 橋の両側は水平にし、水路にかかる部分に曲がり角を作らない。
  const span = canal ? 8 : first ? 6 : 1
  const row = (x: number) =>
    lerp(
      middle,
      x < 0 ? west : right,
      bend(clamp((Math.abs(x) - span) / (half - span), 0, 1)),
    )
  const lanes: Lane[] = []
  function lane(steps: number, width: number, point: (t: number) => Point) {
    lanes.push({
      width,
      points: Array.from({ length: steps + 1 }, (_, k) => point(k / steps)),
    })
  }
  lane(18, 3.25, (t) => ({ x: t * size - half, z: row(t * size - half) }))
  for (const s of [-1, 1]) {
    const start = s === -1 ? x1 : x2,
      end = s === -1 ? u : v
    if (canal) {
      // 水路は街区を縦に貫く。南北の散歩道も岸の曲線を共有する。
      lane(12, 1.96, (t) => ({
        x: lerp(bankA, bankB, bend(t)) + s * 6.1,
        z: t * size - half,
      }))
    } else
      lane(9, 1.95 + (seed(i, j + (s === 1 ? 1 : 0), 54) % 4) * 0.26, (t) => ({
        x: lerp(start, end, bend(t)),
        z: lerp(s * half, row(end), t),
      }))
  }
  if (!canal && n % 3 === 1) {
    const start = lanes[1].points[4]
    lane(5, 1.6, (t) => ({
      x: start.x + t * (start.x < 0 ? 9 : -9),
      z: start.z - 2 * bend(t),
    }))
  }
  return {
    i,
    j,
    first,
    canal,
    crossing,
    n,
    district,
    middle,
    bridge,
    bankA,
    bankB,
    lanes,
  }
}
export type Layout = ReturnType<typeof layout>

export function shore(b: Layout, z: number) {
  return lerp(b.bankA, b.bankB, bend(clamp((z + half) / size, 0, 1)))
}

export function closest(b: Layout, x: number, z: number) {
  let space = Infinity,
    angle = 0
  for (const path of b.lanes) {
    for (let k = 1; k < path.points.length; k++) {
      const a = path.points[k - 1],
        c = path.points[k]
      const dx = c.x - a.x,
        dz = c.z - a.z
      const t = clamp(
        ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz),
        0,
        1,
      )
      const gap =
        Math.hypot(x - a.x - t * dx, z - a.z - t * dz) - path.width / 2
      if (gap < space) {
        space = gap
        angle = -Math.atan2(dz, dx)
      }
    }
  }
  return { space, angle }
}

// 5×5 の候補点は最大 0.9 ずつずらす。同じ輪郭と屋根になる最短距離は 4×7.2−1.8。
export function houseCode(x: number, z: number) {
  const base = mod(x, 4) + 4 * mod(z, 4)
  const band = mod(Math.floor(x / 4), 4) + 4 * mod(Math.floor(z / 4), 4)
  const silhouette = base < 8 && seed(x, z, 31) % 2 ? base + 16 : base
  return {
    form: silhouette % 6,
    roof: Math.floor(silhouette / 6),
    trim: band + (seed(x, z, 71) % 2) * 16,
  }
}
