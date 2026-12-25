import { distance, type Solid } from './fixtures'
import type { Point } from './lanes'

export type Obstacle = Point & {
  r: number
  /** 近くを通る重み。どいてくれる相手は軽くし、大回りさせない。 */
  weight?: number
}
/** 動いている相手。速さは毎秒。 */
export type Passer = Obstacle & {
  vx: number
  vz: number
  /** 相手のほうが待つので、よけなくてよい。 */
  waits?: boolean
}
/** その場所を歩く重み。入れないところは Infinity。 */
export type Cost = (x: number, z: number) => number

const cell = 0.25
const id = (i: number, j: number) => (i + 32768) * 65536 + j + 32768
/** 人の中心から物の縁までに空ける幅。 */
export const room = 0.5

type Box = { x0: number; x1: number; z0: number; z1: number }
export type Land = {
  solids: Solid[]
  walks: Point[][]
  crossings: { p: Point; a: number; d: number }[]
  /** 住人が行き来する帯。 */
  lanes: Solid[]
}

const within = (b: Box, x: number, z: number) =>
  x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1

/** 街区ごとの物を、街全体の座標での歩きやすさに直す。店の人や遊ぶ人は含まない。 */
export function terrain(
  size: number,
  land: (i: number, j: number) => Land,
  inside: (poly: Point[], p: Point) => boolean,
  shore: (x: number, z: number) => boolean,
) {
  const known = new Map<number, number>()
  const blocks = new Map<string, ReturnType<typeof index>>()
  function index(i: number, j: number) {
    const { solids, walks, crossings, lanes } = land(i, j)
    return {
      solids: solids.map((s) => {
        const reach = Math.hypot(s.w, s.d) + s.r + 1
        return {
          s,
          x0: s.x - reach,
          x1: s.x + reach,
          z0: s.z - reach,
          z1: s.z + reach,
        }
      }),
      walks: walks.map((poly) => {
        const xs = poly.map((p) => p.x),
          zs = poly.map((p) => p.z)
        return {
          poly,
          x0: Math.min(...xs),
          x1: Math.max(...xs),
          z0: Math.min(...zs),
          z1: Math.max(...zs),
        }
      }),
      crossings,
      lanes,
    }
  }
  function measure(x: number, z: number) {
    if (shore(x, z)) return Infinity
    const bi = Math.round(x / size),
      bj = Math.round(z / size)
    let near = 1
    let road = 9
    let busy = 0
    for (let i = bi - 1; i <= bi + 1; i++)
      for (let j = bj - 1; j <= bj + 1; j++) {
        const key = `${i},${j}`
        let b = blocks.get(key)
        if (!b) {
          b = index(i, j)
          blocks.set(key, b)
        }
        const u = x - i * size,
          v = z - j * size
        for (const o of b.solids) {
          if (!within(o, u, v)) continue
          const d = distance(o.s, u, v)
          if (d < room) return Infinity
          near = Math.min(near, d)
        }
        if (
          road > 1 &&
          b.walks.some((w) => within(w, u, v) && inside(w.poly, { x: u, z: v }))
        )
          road = 1
        if (b.lanes.some((l) => distance(l, u, v) < 0.8)) busy = 2.5
        for (const { p, a, d } of b.crossings) {
          const dx = u - p.x,
            dz = v - p.z
          if (
            Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) < 0.8 &&
            Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) < d / 2
          )
            road = 1
        }
      }
    return road + busy + (1 - near) * 3
  }
  return (x: number, z: number) => {
    const i = Math.round(x / cell),
      j = Math.round(z / cell)
    const key = id(i, j)
    let c = known.get(key)
    if (c === undefined) {
      c = measure(i * cell, j * cell)
      // 遠くの店まで歩いても、調べた格子を増やし続けない。
      if (known.size > 60000) known.clear()
      known.set(key, c)
    }
    return c
  }
}

const directions = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
]

type Node = { i: number; j: number; g: number; f: number; from?: Node }

/** 二点を結ぶ道。歩道を選び、車道はなるべくまっすぐ渡る。 */
export function route(
  from: Point,
  to: Point,
  cost: Cost,
  people: Obstacle[] = [],
): Point[] {
  const weigh = (x: number, z: number) => {
    let c = cost(x, z)
    // 店先や改札のすぐ前から歩き出すときは、物との間が狭くても通す。
    if (c === Infinity) {
      if (
        Math.hypot(x - from.x, z - from.z) > 0.8 &&
        Math.hypot(x - to.x, z - to.z) > 0.8
      )
        return c
      c = 12
    }
    for (const p of people)
      if (Math.hypot(x - p.x, z - p.z) < p.r) c += p.weight ?? 25
    return c
  }
  const ti = Math.round(to.x / cell),
    tj = Math.round(to.z / cell)
  const guess = (i: number, j: number) => {
    const a = Math.abs(i - ti),
      b = Math.abs(j - tj)
    return Math.max(a, b) + 0.414 * Math.min(a, b)
  }
  const heap: Node[] = []
  const push = (n: Node) => {
    let k = heap.push(n) - 1
    while (k) {
      const up = (k - 1) >> 1
      if (heap[up].f <= n.f) break
      heap[k] = heap[up]
      heap[(k = up)] = n
    }
  }
  const pop = () => {
    const top = heap[0],
      n = heap.pop()!
    if (!heap.length) return top
    let k = 0
    for (;;) {
      let next = 2 * k + 1
      if (next >= heap.length) break
      if (heap[next + 1]?.f < heap[next].f) next++
      if (heap[next].f >= n.f) break
      heap[k] = heap[next]
      k = next
    }
    heap[k] = n
    return top
  }
  const best = new Map<number, number>()
  const i0 = Math.round(from.x / cell),
    j0 = Math.round(from.z / cell)
  push({ i: i0, j: j0, g: 0, f: guess(i0, j0) })
  let goal: Node | undefined
  for (let n = 0; heap.length && n < 60000; n++) {
    const a = pop()
    if (a.i === ti && a.j === tj) {
      goal = a
      break
    }
    if (a.g > (best.get(id(a.i, a.j)) ?? Infinity)) continue
    for (const [di, dj] of directions) {
      const i = a.i + di,
        j = a.j + dj
      const c = weigh(i * cell, j * cell)
      if (c === Infinity) continue
      const g = a.g + c * Math.hypot(di, dj),
        key = id(i, j)
      if (g >= (best.get(key) ?? Infinity)) continue
      // 斜めに角をかすめると、道を直線にまとめるときの累積コストが無限大になる。
      if (
        di &&
        dj &&
        (weigh(a.i * cell, j * cell) === Infinity ||
          weigh(i * cell, a.j * cell) === Infinity)
      )
        continue
      best.set(key, g)
      push({ i, j, g, f: g + guess(i, j), from: a })
    }
  }
  // 道が見つからなくても、話は止めない。
  if (!goal) return [from, to]
  const cells: Point[] = [to]
  for (let n = goal.from; n?.from; n = n.from)
    cells.unshift({ x: n.i * cell, z: n.j * cell })
  cells.unshift(from)

  // 重みが増えない範囲で、格子の折れをまっすぐにつなぐ。
  const line = (a: Point, b: Point) => {
    const len = Math.hypot(b.x - a.x, b.z - a.z),
      n = Math.max(1, Math.ceil(len / 0.12))
    let sum = 0
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n
      sum += weigh(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)
    }
    return (sum / n) * len
  }
  const total = [0]
  for (let k = 1; k < cells.length; k++)
    total.push(total[k - 1] + line(cells[k - 1], cells[k]))
  const corners = [from]
  for (let k = 0; k < cells.length - 1; ) {
    let next = cells.length - 1
    while (
      next > k + 1 &&
      line(cells[k], cells[next]) > (total[next] - total[k]) * 1.01 + 0.02
    )
      next--
    corners.push(cells[next])
    k = next
  }
  return soften(corners, (x, z) => weigh(x, z) !== Infinity)
}

function soften(points: Point[], open: (x: number, z: number) => boolean) {
  const out = [points[0]]
  for (let k = 1; k < points.length - 1; k++) {
    const p = points[k]
    const cut = (q: Point) => {
      const t = Math.min(0.45, 0.7 / Math.hypot(q.x - p.x, q.z - p.z))
      return { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t }
    }
    const a = cut(points[k - 1]),
      b = cut(points[k + 1])
    const bend: Point[] = []
    for (let n = 0; n <= 6; n++) {
      const t = n / 6,
        u = 1 - t
      bend.push({
        x: u * u * a.x + 2 * u * t * p.x + t * t * b.x,
        z: u * u * a.z + 2 * u * t * p.z + t * t * b.z,
      })
    }
    // 内側を回ると物に近づきすぎる角は、丸めずに通る。
    out.push(...(bend.every((q) => open(q.x, q.z)) ? bend : [p]))
  }
  out.push(points.at(-1)!)
  return out
}
