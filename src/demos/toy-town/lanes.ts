// すべての座標は街全体で共通。原点を移す前に道と敷地を決める。
export type Point = { x: number; z: number }
export type Polygon = Point[]
export const pt = (x: number, z: number) => ({ x, z })
export const shift = (a: Point, e: Point, s: number) =>
  pt(a.x + s * e.x, a.z + s * e.z)
export const dot = (a: Point, b: Point) => a.x * b.x + a.z * b.z
export const delta = (a: Point, b: Point) => pt(b.x - a.x, b.z - a.z)
export const length = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z)
export const mix = (a: Point, b: Point, t: number) => shift(a, delta(a, b), t)
export function basis(a: Point, b: Point) {
  const len = length(a, b),
    u = pt((b.x - a.x) / len, (b.z - a.z) / len),
    v = pt(-u.z, u.x)
  return {
    u,
    v,
    len,
    angle: -Math.atan2(u.z, u.x),
    at: (x: number, z: number) => shift(shift(a, u, x), v, z),
  }
}
const mod = (n: number, k: number) => ((n % k) + k) % k
function hash(i: number, j: number, s = 0) {
  let h =
    Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(s + 41, 836129)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  return (h ^ (h >>> 16)) >>> 0
}
const score = (i: number, j: number, s: number) => hash(i, j, s) / 4294967296
export function clip(poly: Polygon, n: Point, offset: number) {
  const out: Polygon = []
  for (let k = 0; k < poly.length; k++) {
    const p = poly[k],
      q = poly[(k + 1) % poly.length]
    const a = dot(p, n) - offset,
      b = dot(q, n) - offset
    if (a >= 0) out.push(p)
    if (Math.sign(a) * Math.sign(b) < 0) out.push(mix(p, q, a / (a - b)))
  }
  return out
}
export function inset(poly: Polygon, margins: number[]) {
  return poly.reduce((out, p, k) => {
    const { v } = basis(p, poly[(k + 1) % poly.length])
    return clip(out, v, dot(v, p) + margins[k])
  }, poly)
}
export function contains(poly: Polygon, p: Point, clearance = 0) {
  return poly.every(
    (a, k) =>
      dot(delta(a, p), basis(a, poly[(k + 1) % poly.length]).v) >=
      clearance - 1e-6,
  )
}
export function rect(p: Point, angle: number, w: number, d: number) {
  const u = pt(Math.cos(angle), -Math.sin(angle)),
    v = pt(-u.z, u.x)
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([x, z]) => shift(shift(p, u, w * x), v, d * z))
}

// 岸と丘の中心線を世界座標で評価。水際は岸、斜面では高さの等しい帯をたどる。
export const size = 36
export const half = size / 2
export const period = 246
const columns = [0, 44, 65, 120, 184]
const rows = [0, 25, 52, 76, 108]
const col = (i: number) => Math.floor(i / 5) * period + columns[mod(i, 5)]
const row = (j: number) => Math.floor(j / 5) * 132 + rows[mod(j, 5)]
export const canal = (i: number) => mod(i, 5) === 1
export const bankOffset = (z: number) =>
  8 * Math.sin(z / 48) + 2.8 * Math.sin(z / 22)
export const ridge = (x: number) =>
  9 * Math.max(0, 1 - Math.abs(mod(x, period) - 152) / 32)
export function terrain(x: number, z: number) {
  const rx = mod(x - 54.5 + period / 2, period) - period / 2
  const slope = ridge(x) / 12
  return {
    water: Math.abs(rx - bankOffset(z)) - 5,
    hill: slope * (1 + Math.sin((z - ridge(mod(x, period))) / 49)) * 0.5,
  }
}
export function node(i: number, j: number) {
  const x = col(i),
    z = row(j)
  const coast = canal(i) || canal(i - 1)
  return pt(coast ? x + bankOffset(z) : x, z)
}

export type Rank = 'main' | 'street' | 'lane' | 'quay'
export const breadth = { main: 4, street: 2.95, lane: 1.85, quay: 3.45 }
const walk = { main: 2.15, street: 1.85, lane: 1.26, quay: 2.2 }
export type Road = {
  a: Point
  b: Point
  rank: Rank
  w: number
  bridge: boolean
}
type District = {
  sidewalk: Polygon
  id: string
  poly: Polygon
  outer: Polygon
  hill: boolean
}
type Lot = {
  block: string
  poly: Polygon
  front: Point[]
  use: 'home' | 'park' | 'play' | 'market' | 'yard'
  corner: boolean
}
export type RoomKind = 'cafe' | 'shop' | 'house' | 'warehouse'
export type Building = {
  room?: RoomKind
  rear: number
  sides: number

  joined: boolean
  marketFront: boolean
  quaySide: boolean
  p: Point
  poly: Polygon
  angle: number
  front: Point
  width: number
  depth: number
  height: number
  n: number
  form: number
  roof: number
  trim: number
  cafe: boolean
  shop: 'cafe' | 'flowers' | 'cycle' | 'fruit' | 'fish' | 'home'
}
export function doorPosition(b: Building) {
  const s = Math.sin(b.angle),
    c = Math.cos(b.angle)
  return pt(
    b.p.x + (0.85 - b.width) * c + b.depth * s,
    b.p.z - (0.85 - b.width) * s + b.depth * c,
  )
}

export type Item = {
  variant?: number
  kind: string
  p: Point
  r: number
  angle: number
}
export type Area = { kind: string; poly: Polygon }
export type Plan = {
  i: number
  j: number
  roads: Road[]
  blocks: District[]
  lots: Lot[]
  houses: Building[]
  items: Item[]
  areas: Area[]
}

// 目印の候補の位置と順位だけを近所と比較する。周囲の建物は生成しない。
function winner(i: number, j: number, salt: number, radius: number) {
  const here = node(i, j)
  const rank = (x: number, z: number) =>
    x === 0 && z === 0 ? 0 : score(x, z, salt)
  const a = rank(i, j)
  for (let x = i - 4; x <= i + 4; x++)
    for (let z = j - 6; z <= j + 6; z++) {
      if (rank(x, z) < a && length(here, node(x, z)) < radius) return false
    }
  return true
}

export function generate(i: number, j: number): Plan {
  const out: Plan = {
    i,
    j,
    roads: [],
    blocks: [],
    lots: [],
    houses: [],
    items: [],
    areas: [],
  }
  const tl = node(i, j),
    tr = node(i + 1, j),
    br = node(i + 1, j + 1),
    bl = node(i, j + 1)
  const waterfront = canal(i)
  const uphill = terrain((tl.x + br.x) / 2, (tl.z + br.z) / 2).hill > 0
  const oldTown = mod(i, 5) === 4
  const marketRow = oldTown && mod(j, 4) === 1
  const rank = (k: number): Rank => (mod(k, 3) === 0 ? 'main' : 'street')
  const west: Rank = waterfront || canal(i - 1) ? 'quay' : 'street'
  const east: Rank = canal(i + 1) ? 'quay' : 'street'
  const road = (a: Point, b: Point, rank: Rank, bridge = false) => {
    out.roads.push({ a, b, rank, w: breadth[rank], bridge })
  }
  let hasCat = i === -1 && j === -1
  const item = (kind: string, p: Point, r: number, angle = 0, variant = 0) => {
    if (out.items.every((o) => length(o.p, p) > r + o.r + 0.03))
      out.items.push({ kind, p, r, angle, variant })
  }
  road(tl, bl, west)
  const hillside = mod(i, 5) === 3
  if (hillside) {
    const x = (tl.x + tr.x) / 2
    const crest = pt(x, tl.z + ridge(x))
    road(tl, crest, rank(j))
    road(crest, tr, rank(j))
  } else if (!waterfront || mod(j, 3) !== 1) road(tl, tr, rank(j), waterfront)
  if (waterfront) {
    const across = basis(tl, tr),
      along = basis(tl, bl)
    const water = [
      shift(tl, across.u, 5.5),
      shift(tr, across.u, -5.5),
      shift(br, across.u, -5.5),
      shift(bl, across.u, 5.5),
    ]
    out.areas.push({ kind: 'water', poly: water })
    for (const s of [0, 1]) {
      const f = s ? basis(tr, br) : along
      const sign = s ? 1 : -1
      for (let y = 6.5; y < f.len - 5; y += 6.5)
        item('bollard', f.at(y, sign * 4.64), 0.18)
      if (s === mod(j, 2)) {
        // 手前の岸では橋を渡る人の頭に灯りが重ならないよう、川沿いに引く。
        const westBridge = !s && mod(j, 3) !== 1
        item('lamp', f.at(westBridge ? 6.42 : 3.69, sign * 3.99), 0.21)
      }
      if (s !== mod(j, 2)) item('lamp', f.at(f.len - 3.32, sign * 4.05), 0.21)
      item('tree', f.at(s ? 6.68 : f.len - 6.79, sign * 2.86), 0.52)
      if (s === mod(j, 2))
        item('planter', f.at(f.len - 4.61, sign * 3.63), 0.38)
      if ((j + s) % 2 === 0)
        item(
          'bench',
          f.at(f.len * 0.54, sign * 3.39),
          0.89,
          f.angle + (s ? 0 : Math.PI),
        )
    }
    return out
  }
  // 岸と平行な一列分を先に取り、残りを旧市街の路地や丘の庭付き宅地に割る。
  const cuts: number[] = marketRow
    ? [0, 0.295, 0.705, 1]
    : oldTown
      ? mod(j, 2) === 0
        ? [0, 0.25, 0.51, 0.76, 1]
        : [0, 0.32, 0.66, 1]
      : uphill
        ? west === 'quay'
          ? [0, 0.25, 0.64, 1]
          : [0, 0.5, 1]
        : [0, 0.38, 0.69, 1]
  const slices = cuts.length - 1
  const cross = (a: Point, b: Point, k: number) => {
    if (hillside && k === 1) return pt((a.x + b.x) / 2, a.z + 9)
    if (west === 'quay' && k === 1) return mix(a, b, 13.5 / (b.x - a.x))
    if (east === 'quay' && k === slices - 1)
      return mix(a, b, 1 - 13.5 / (b.x - a.x))
    // 岸の位置が変わっても内陸の路地は曲げない。
    if (k > 0 && k < slices && (west === 'quay' || east === 'quay')) {
      const x = west === 'quay' ? b.x - 17.5 : a.x + 14.5
      return mix(a, b, (x - a.x) / (b.x - a.x))
    }
    return mix(a, b, cuts[k])
  }
  for (let k = 0; k < slices; k++) {
    const outer = [
      cross(tl, tr, k),
      cross(tl, tr, k + 1),
      cross(bl, br, k + 1),
      cross(bl, br, k),
    ]
    const sides: Rank[] = [
      rank(j),
      k === slices - 1 ? east : 'lane',
      rank(j + 1),
      k === 0 ? west : 'lane',
    ]
    // 路地は交差先の道路の縁で切り、相手の舗装を横切らない。
    if (k) {
      const f = basis(outer[0], outer[3])
      const entry = (a: Point, b: Point, edge: Rank) =>
        (breadth[edge] * 0.5) / Math.abs(dot(f.u, basis(a, b).v))
      road(
        f.at(entry(outer[0], outer[1], sides[0]), 0),
        f.at(f.len - entry(outer[3], outer[2], sides[2]), 0),
        'lane',
      )
    }
    const poly = inset(
      outer,
      sides.map((t) => breadth[t] / 2 + walk[t]),
    )
    const id = [i, j, k].join('/')
    const sidewalk = inset(
      outer,
      sides.map((t) => breadth[t] / 2),
    )
    out.blocks.push({ id, outer, poly, hill: uphill, sidewalk })
    // 広場を先に予約し、建物と同じ土地を二重に使わない。
    const quaySide = sides[1] === 'quay' || sides[3] === 'quay'
    const plaza = !quaySide && !marketRow && k === 0 && winner(i, j + 1, 24, 84)
    const play =
      !quaySide && !marketRow && k === 0 && !plaza && winner(i, j, 19, 112)
    const market = marketRow && k === 1
    if (plaza || play || market) {
      const park = plaza ? 'park' : play ? 'play' : 'market'
      out.lots.push({
        block: id,
        poly,
        front: [poly[0], poly[1]],
        use: park,
        corner: true,
      })
      const along = plaza ? basis(poly[3], poly[2]) : basis(poly[0], poly[1])
      const dir = plaza ? -1 : 1
      if (market) {
        item(
          'bench',
          along.at(along.len * 0.33, length(poly[0], poly[3]) - 1.46),
          1.52,
          along.angle + Math.PI,
        )
        item('tree', along.at(1.83, length(poly[0], poly[3]) - 1.73), 0.75)
        item('tree', along.at(along.len - 1.73, 1.64), 0.72)
        item('lamp', along.at(1.19, 1.14), 0.21)
        item(
          'bench',
          along.at(along.len - 0.86, along.len * 0.45),
          1.52,
          along.angle - Math.PI / 2,
        )
        item('tree', along.at(1.49, 8.6), 0.89)
        item(
          'tree',
          along.at(along.len * 0.74, length(poly[0], poly[3]) - 1.4),
          0.93,
        )
        item('planter', along.at(along.len - 0.85, 3.65), 0.37)
        const rack = along.at(along.len * 0.33, length(poly[0], poly[3]) - 0.43)
        item('cycle', shift(rack, along.u, 2.34), 0.34, along.angle)
        const fruit = along.at(along.len / 2 + 6.14, 4.6)
        item('fruit', fruit, 0.41, along.angle, 1)
      }
      if (plaza) {
        const fx = !i && j === -1 ? 3.94 : 5
        const p = along.at(fx, dir * 4.05)
        item('fountain', p, 2.13)
        item('bench', along.at(fx, dir * 7.74), 1.12, along.angle)
        for (const x of [1.33, along.len - 1.45])
          for (
            let t = !i && j === -1 ? 8.4 : 2.8;
            t < length(poly[0], poly[3]) - 1.8;
            t += 5.6
          ) {
            const q = along.at(x, dir * t)
            if (
              contains(poly, q, 1.17) &&
              out.items.every((o) => length(q, o.p) > o.r + 1.35)
            )
              item('tree', q, 0.91)
          }
      } else if (play) {
        item('mat', along.at(3, 2.65), 1)
        item('ball', along.at(5.1, 1.46), 0.42)
        item('carousel', along.at(6.2, 6.35), 1.96)
        const low = along.at(4.1, 10.65)
        if (contains(poly, low, 2)) item('deck', low, 1.63, along.angle)
        for (let n = 0; n < 3; n++) {
          const p = along.at(2.25 + n * 0.73, 6)
          if (contains(poly, p, 0.33)) item('pin', p, 0.27)
        }
      } else {
        for (const [x, z, variant] of [
          [along.len / 2 - 4.5, 4.44, 0],
          [along.len / 2 + 2.35, 4.44, 1],
          [along.len / 2 + 5.14, 10.98, 2],
          [along.len / 2 - 5.61, 11.93, 2],
        ]) {
          const p = along.at(x, z)
          if (contains(poly, p, 2.56)) {
            item(
              'stall',
              p,
              2.55,
              along.angle -
                (variant === 2
                  ? (Math.sign(x - along.len / 2) * Math.PI) / 2
                  : 0),
              variant,
            )
          }
        }
        // 搬入用の箱は左の屋台脇に寄せ、正面と広場の中央は空ける。
        for (const z of [4.02, 5.09])
          item('parcel', along.at(along.len / 2 - 7.74, z), 0.48, along.angle)
      }
    } else {
      // 宅地の背割り線を共通にし、両面を別々に間口で割る。
      const marketFront = marketRow && !market
      const across = quaySide || marketFront
      const border = across ? [poly[1], poly[2], poly[3], poly[0]] : poly
      const midLeft = mix(border[0], border[3], 0.5),
        midRight = mix(border[1], border[2], 0.5)
      const single = quaySide || marketFront
      const onRight = quaySide ? sides[1] === 'quay' : k === 0
      for (const side of single ? [onRight ? 0 : 1] : [0, 1]) {
        const [p, q, r, s] = side
          ? [
              border[3],
              border[2],
              single ? border[1] : midRight,
              single ? border[0] : midLeft,
            ]
          : [
              border[0],
              border[1],
              single ? border[2] : midRight,
              single ? border[3] : midLeft,
            ]
        const f = basis(p, q),
          dir = side ? -1 : 1
        const count = Math.max(
          1,
          quaySide
            ? Math.floor(f.len / 4.52)
            : Math.round(f.len / (uphill ? 9.35 : marketFront ? 5.33 : 5.16)),
        )
        const margins = Array.from({ length: count + 1 }, (_, n) => {
          if (!n || n === count) return n / count
          const variation = Math.min(0.51, (f.len / count - 3.92) / 2)
          return (
            n / count +
            ((score(i * 101 + k * 7 + n, j * 2 + side, 20) - 0.5) *
              2 *
              Math.max(0, variation)) /
              f.len
          )
        })
        const back = basis(s, r)
        const split = (n: number) => {
          const t = margins[n]
          if (!n || n === count) return mix(s, r, t)
          // 分筆線は表通りに垂直。端の区画だけが角地の斜辺を引き受ける。
          return back.at(
            (t * f.len - dot(delta(p, s), f.u)) / dot(back.u, f.u),
            0,
          )
        }
        let adjacent: Building | undefined
        let lastRight = -1
        for (let n = 0; n < count; n++) {
          const a = mix(p, q, margins[n]),
            b = mix(p, q, margins[n + 1])
          const lot = side
            ? [a, split(n), split(n + 1), b]
            : [a, b, split(n + 1), split(n)]
          const cafe =
            i === -1 &&
            j === -1 &&
            k === slices - 1 &&
            side === 1 &&
            n === count - 1
          out.lots.push({
            block: id,
            poly: lot,
            front: [a, b],
            use: 'home',
            corner: n === 0 || n === count - 1,
          })
          const pause = mod(k + side + 2 * i + j, count)
          const open =
            !cafe &&
            ((!quaySide &&
              !marketFront &&
              (uphill ? (n + pause) % 2 === 0 : count > 1 && n === pause)) ||
              (quaySide && count >= 4 && n === count - 1) ||
              (marketFront && count > 3 && n === 1))
          if (open) {
            out.lots.at(-1)!.use = 'yard'
            const middle = mix(a, b, 0.5)
            const plant = shift(middle, f.v, dir * 2.74)
            if (contains(lot, plant, 1.04)) item('tree', plant, 0.74)
            if (length(a, b) > 4.55) {
              const corner = shift(shift(a, f.u, 0.8), f.v, dir * 1.22)
              if (contains(lot, corner, 0.39)) item('planter', corner, 0.37)
            }
            const width = length(a, b)
            if (width > 4.6 && score(i + k, j + n, 431) > 0.32) {
              const m = shift(middle, f.v, dir * 0.46)
              if (contains(lot, m, 0.39)) {
                const seed = hash(i * 64 + k * 12 + n, j * 2 + side, 741)
                const cat = !hasCat && seed % 10 === 0
                item('wall', m, 0.37, f.angle, cat ? 1 + (seed % 3) : 0)
                if (cat) hasCat = true
              }
              const spot = shift(middle, f.v, -dir * 0.51)
              if (width > 5.5 && score(i * 31 + k, j * 7 + side, 418) > 0.62)
                item('cycle', spot, 0.35, f.angle)
            }
            continue
          }
          const frontage = length(a, b)
          const seed = hash(i * 64 + k * 12 + n, j * 2 + side)
          const end = n === 0 || n === count - 1
          let shop: Building['shop'] = 'home'
          if (cafe) shop = 'cafe'
          else if (quaySide && n === 0)
            shop = mod(j, 3) === 0 ? 'cycle' : 'fish'
          else if (marketFront && n === 0) shop = side ? 'flowers' : 'fruit'
          else if (!uphill && !marketFront && !quaySide && end) {
            if (seed % 7 === 1) shop = seed % 3 ? 'flowers' : 'fruit'
            else if (
              seed % 7 === 6 &&
              side &&
              n === count - 1 &&
              k === slices - 1
            )
              shop = 'flowers'
            else if (seed % 7 === 2 && side && frontage > 4.6)
              shop = seed % 3 === 1 ? 'cycle' : 'cafe'
          }
          const joined = quaySide || marketFront || oldTown
          const setback = cafe
            ? 4.28
            : uphill && !quaySide
              ? 2.05
              : shop !== 'home'
                ? 1.45
                : quaySide
                  ? 1.28
                  : 0.96
          const rear = (point: Point) =>
            dot(delta(point, s), back.v) / (dir * dot(f.v, back.v))
          let depth = Math.min(
            (quaySide ? 2.06 : uphill ? 1.78 : 1.61) + (seed % 11) * 0.074,
            (Math.min(rear(a), rear(b)) - setback - 0.24) / 2,
          )
          const angle = f.angle + (side ? 0 : Math.PI)
          const nominal = (f.len * (margins[n] + margins[n + 1])) / 2
          // 角地の斜辺に当たるときは、隣家との境を保ち、道路側の端だけを引く。
          const edge = (point: Point, inner: Point, minimum: boolean) => {
            const vec = delta(point, inner)
            const drift = (dot(vec, f.u) / dot(vec, f.v)) * dir
            return (
              dot(delta(p, point), f.u) +
              drift * (setback + (drift > 0 === minimum ? depth * 2 : 0))
            )
          }
          const leftEdge = () =>
            Math.max(f.len * margins[n], edge(a, split(n), true))
          const rightEdge = () =>
            Math.min(f.len * margins[n + 1], edge(b, split(n + 1), false))
          // 岸の角の敷地は奥を浅くして、道路に面する壁の並びを切らない。
          while (joined && depth > 1.32 && rightEdge() - leftEdge() < 3.18)
            depth -= 0.1
          const left = leftEdge()
          const right = rightEdge()
          const center = f.at((left + right) / 2, dir * (setback + depth))
          const width = joined
            ? (right - left) / 2
            : Math.min((right - left) / 2 - 0.46, uphill ? 3.18 : 3.05)
          if (width < 1.4 || depth < 1.12) continue
          const shape = rect(center, angle, width, depth)
          if (!shape.every((q) => contains(lot, q))) continue
          const reference = f.at(nominal, dir * (setback + depth))
          const band = Math.floor((across ? reference.z : reference.x) / 3.72)
          const line = (across ? i : j) * 2 + side
          // 24種類の組み合わせを保ちつつ、隣の間口では切妻と陸屋根を交互にする。
          const index = mod(band, 8) + mod(line, 3) * 8
          const style = Math.floor(index / 2) + (index % 2) * 12
          const height = cafe
            ? 3.16
            : quaySide
              ? n === 0 || n === 2
                ? 7.43
                : 5.31
              : marketFront
                ? end
                  ? 5.31
                  : 3.16
                : uphill
                  ? 3.16
                  : end
                    ? 5.31
                    : 3.16
          // 表が見える建物に候補を置く。実際に入れる扉は隣の街区と合わせて選ぶ。
          let room: RoomKind | undefined
          if (Math.cos(Math.atan(0.5) - angle) > 0.06) {
            if (shop === 'cafe') room = 'cafe'
            else if (shop !== 'home') {
              if (width > 1.92) room = 'shop'
            } else if (quaySide && n === 1) room = 'warehouse'
            else if (height === 3.16 || height === 7.43 || end) room = 'house'
          }
          const rearSpace = Math.min(rear(a), rear(b)) - setback - depth * 2
          const attached = joined && Math.abs(left - lastRight) < 0.001
          // 角地や庭を挟むところでは、列の途中でも側面に窓を付ける。
          if (attached && adjacent) adjacent.sides &= side ? 1 : 2
          lastRight = right
          adjacent = {
            room,
            rear: rearSpace,
            sides: attached ? (side ? 2 : 1) : 3,
            shop,
            joined,
            marketFront,
            quaySide,
            p: center,
            poly: shape,
            front: f.at((left + right) / 2, 0),
            width,
            depth,
            height,
            angle,
            n: seed,
            form: cafe ? 0 : [0, 1, 2, 3, 5, 6][style % 6],
            roof: cafe ? 0 : Math.floor(style / 6),
            trim:
              mod(Math.floor(band / 8), 4) +
              4 * mod(Math.floor(line / 3), 4) +
              16 * (seed % 2),
            cafe,
          }
          out.houses.push(adjacent)
          if (shop !== 'home' && shop !== 'cafe' && frontage > 3.7) {
            const spot = f.at(
              (left + right) / 2 - dir * Math.min(0.87, width - 1.22),
              dir * 0.62,
            )
            if (contains(lot, spot, 0.38)) item(shop, spot, 0.37, angle)
          }
          if (cafe) {
            // 通りからカフェの角を回ると、裏庭の塀の端に猫が見える。
            item(
              'wall',
              f.at(f.len - 1.38, -setback - 2 * depth - 3.55),
              0.37,
              angle,
              1,
            )
            item('parasol', f.at(f.len - 1.34, -1.16), 1.13, angle)
            item('post', f.at(f.len - 0.96, walk[sides[2]] - 0.47), 0.43, angle)
          }
        }
      }
    }
    if (uphill && !quaySide && !plaza && !play && !market) {
      const edge = basis(poly[3], poly[2])
      const p = edge.at(edge.len / 2, -0.95)
      if (
        contains(poly, p, 0.5) &&
        out.houses.every((h) => !h.room || length(h.front, p) > h.width + 1.55)
      )
        item('step', p, 0.45, edge.angle)
    }
    const front = basis(poly[3], poly[2])
    if (
      !quaySide &&
      !plaza &&
      !play &&
      !market &&
      k === 0 &&
      winner(i + 1, j + 1, 35, 64)
    )
      item('sign', front.at(1.19, walk[sides[2]] - 0.6), 0.23, front.angle)
    if (
      (quaySide || (marketRow && !market) || (i === 0 && j === 0 && k === 1)) &&
      front.len > 6
    )
      item('lamp', front.at(front.len - 1.18, walk[sides[2]] - 0.49), 0.21)
    for (let d = 3; d < front.len - 2.6; d += 6.3) {
      if (i === -1 && j === -1 && k === slices - 1 && d > front.len - 6.9)
        continue
      // カメラから見て並木の葉で矢印が隠れるときは、同じ歩道に沿ってずらす。
      for (const u of [d, d + 2.02, d - 1.89]) {
        if (u < 1 || u > front.len - 1) continue
        const p = front.at(u, walk[sides[2]] - 0.72)
        if (
          out.houses.some((h) => {
            if (!h.room) return false
            const v = delta(doorPosition(h), p)
            return v.z > 0 && v.z < 5 && Math.abs(v.x - v.z / 2) < 1.52
          })
        )
          continue
        item('tree', p, 0.52)
        break
      }
    }
  }
  return out
}

// 水際は平面図と同じ二つの節点を直線でつなぐ。橋の下では水の判定を使わない。
export function waterfront(x: number, z: number) {
  const i = 5 * Math.floor((x + 68.5) / period) + 1
  const base = 5 * Math.floor(z / 132)
  let j = base
  while (row(j + 1) <= z) j++
  const a = row(j),
    b = row(j + 1)
  const center =
    col(i) +
    10.5 +
    bankOffset(a) +
    ((bankOffset(b) - bankOffset(a)) * (z - a)) / (b - a)
  const near = z - a < b - z ? j : j + 1
  const bridge = mod(near, 3) !== 1
  const width = mod(near, 3) === 0 ? 2 : 1.475
  return { offset: x - center, bridge, width, dz: z - row(near) }
}

// 隣接する列は同じ平面図を参照する。遠くへ歩いたときにも古い図を残し続けない。
const plansByCell = new Map<string, Plan>()
export function nearby(i: number, j: number) {
  const x = i * size,
    z = j * size
  const plans: Plan[] = []
  const col0 = Math.floor(x / period) * 5
  const row0 = Math.floor(z / 132) * 5
  for (let a = col0 - 3; a <= col0 + 7; a++) {
    if (col(a) > x + half + 46 || col(a + 1) < x - half - 46) continue
    for (let b = row0 - 4; b <= row0 + 8; b++) {
      if (row(b) > z + half + 46 || row(b + 1) < z - half - 46) continue
      const key = `${a}/${b}`
      let area = plansByCell.get(key)
      if (!area) {
        area = generate(a, b)
        if (plansByCell.size === 64)
          plansByCell.delete(plansByCell.keys().next().value!)
        plansByCell.set(key, area)
      }
      plans.push(area)
    }
  }
  return plans
}
