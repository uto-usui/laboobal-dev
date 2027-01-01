import type { Models } from './models'
import {
  basis,
  contains,
  half,
  inset,
  length,
  mix,
  pt,
  size,
  waterfront,
  type Point,
  type Polygon,
  type Plan,
} from './lanes'

type Surface = {
  plant?: (p: Point) => boolean
  poly: Polygon
  color: number
  y: number
  edge: boolean
  /** 地面の模様。0 車道、1 歩道、2 芝、3 広場、4 石積みの岸、5 無地 */
  kind: number
}
type Detail = {
  p: Point
  a: number
  kind:
    | 'coping'
    | 'mooring'
    | 'seam'
    | 'grate'
    | 'manhole'
    | 'crossing'
    | 'bridge'
  w: number
  d: number
}
export type Ground = { surfaces: Surface[]; details: Detail[] }
const roadY = -0.17
const curb = 0xffe9c5

// 歩道の角を二次曲線で落とす。角度の違う岸の道にも同じ処理を使う。
function round(poly: Polygon, r: number, square?: boolean[]) {
  const out: Polygon = []
  for (let k = 0; k < poly.length; k++) {
    if (square?.[k]) {
      out.push(poly[k])
      continue
    }
    const p = poly[k],
      left = poly[(k + poly.length - 1) % poly.length],
      right = poly[(k + 1) % poly.length]
    const a = mix(p, left, Math.min(0.4, r / length(p, left))),
      b = mix(p, right, Math.min(0.4, r / length(p, right)))
    for (let n = 0; n <= 4; n++) {
      const t = n / 4
      out.push(mix(mix(a, p, t), mix(p, b, t), t))
    }
  }
  return out
}

export function groundFor(areas: Plan[], originX: number, originZ: number) {
  const surfaces: Surface[] = [],
    details: Detail[] = []
  const local = (p: Point) => pt(p.x - originX, p.z - originZ)
  const owns = ({ x, z }: Point) =>
    x >= -half && x < half && z >= -half && z < half
  const patch = (
    poly: Polygon,
    color: number,
    y: number,
    kind: number,
    edge = false,
  ) => surfaces.push({ poly, color, y, edge, kind })
  const mark = (kind: Detail['kind'], p: Point, a: number, w = 0, d = 0) => {
    if (owns(p)) details.push({ kind, p, a, w, d })
  }
  function sidewalk(poly: Polygon) {
    if (!owns(mix(poly[0], poly[2], 0.5))) return
    patch(round(poly, 1.04), curb, 0, 5, true)
    patch(
      round(inset(poly, [0.26, 0.26, 0.26, 0.26]), 0.81),
      0xefcfa2,
      0.009,
      1,
    )
    for (let k = 0; k < 4; k++) {
      const f = basis(poly[k], poly[(k + 1) % 4])
      const n = Math.floor((f.len - 2) / 1.49)
      for (let l = 0; l <= n; l++)
        details.push({
          kind: 'seam',
          a: f.angle,
          w: 0.026,
          d: 0.245,
          p: f.at(1.05 + ((f.len - 2.1) * l) / Math.max(1, n), 0.13),
        })
    }
  }
  for (const area of areas) {
    for (const b of area.blocks) sidewalk(b.sidewalk.map(local))
    for (const site of area.lots) {
      const poly = site.poly.map(local)
      if (!owns(mix(poly[0], poly[2], 0.5))) continue
      const garden = site.use === 'yard'
      const plaza = site.use === 'market'
      if (garden) {
        // 同じ街区の庭が接する頂点は、別の描画区画に分かれていても削らない。
        // 向かいの間口がずれると頂点が辺の途中に来るため、辺上も含めて調べる。
        const block = area.blocks.find((b) => b.id === site.block)!
        const square = site.poly.map(
          (p) =>
            contains(block.poly, p, 0.0001) ||
            area.lots.some(
              (other) =>
                other !== site &&
                other.block === site.block &&
                other.use === 'yard' &&
                contains(other.poly, p),
            ),
        )
        patch(round(poly, 0.55, square), 0xafd377, 0.017, 2)
      } else if (site.use === 'park' || site.use === 'play') {
        patch(round(poly, 0.87), 0xb5d581, 0.017, 2)
      }
      if (plaza) {
        patch(round(poly, 0.51), 0xe8bd92, 0.016, 3)
      }
    }
    for (const road of area.roads) {
      const f = basis(local(road.a), local(road.b))
      if (road.bridge) mark('bridge', f.at(f.len / 2, 0), f.angle, 10, road.w)
      if (!road.bridge && road.rank === 'main') {
        mark('crossing', f.at(4.37, 0), f.angle, road.w)
        mark('manhole', f.at(f.len - 6.49, 0.88), 0)
        mark('grate', f.at(f.len - 4.42, -road.w / 2 + 0.215), f.angle)
      }
    }
    for (const bay of area.areas) {
      const [a, b, c, d] = bay.poly.map(local)
      const high = area.j % 3 !== 1 && area.j % 3 !== -2
      const low = (area.j + 1) % 3 !== 1 && (area.j + 1) % 3 !== -2
      const halfRoad = (j: number) => (j % 3 === 0 ? 2 : 1.475)
      for (const s of [-1, 1]) {
        const from = s < 0 ? a : b,
          to = s < 0 ? d : c
        const z1 = from.z + (high ? halfRoad(area.j) : 0),
          z2 = to.z - (low ? halfRoad(area.j + 1) : 0)
        const side = (z: number, t: number) =>
          pt(mix(from, to, (z - from.z) / (to.z - from.z)).x + s * t, z)
        const block = [
          side(z1, 0.03),
          side(z1, 3.69),
          side(z2, 3.69),
          side(z2, 0.03),
        ]
        sidewalk(s < 0 ? block.reverse() : block)
        // 岸の笠石は橋台まで。橋面の下へ延ばすと床に斜めの線が出る。
        const coping = basis(side(z1, 0.05), side(z2, 0.05))
        mark(
          'coping',
          coping.at(coping.len / 2, 0),
          coping.angle,
          coping.len,
          0.22,
        )
        // つないだ舟は橋から離し、行き来する舟の通り道を空ける。
        const seed = Math.abs(Math.sin(area.i * 41 + area.j * 17 + s * 5)) * 9
        if (coping.len > 12 && seed % 1 > 0.3)
          mark(
            'mooring',
            coping.at(coping.len * (0.36 + 0.28 * (seed % 1)), s * 1.42),
            coping.angle,
            Math.floor(seed),
          )
      }
    }
  }
  return { surfaces, details }
}

// 世界座標の両岸を境に、車道を一枚の面で敷く。交差点で二つの帯がちらつかない。
export function groundPlane(m: Models, ox: number, oz: number) {
  const ze = oz * size,
    xe = ox * size
  const shoreX = (z: number) => -waterfront(xe, ze + z).offset
  const zs = [-50, 50]
  for (let n = -49; n < 50; n++) {
    const t = (((ze + n) % 132) + 132) % 132
    if (t === 0 || t === 25 || t === 52 || t === 76 || t === 108) zs.push(n)
  }
  zs.sort((a, b) => a - b)
  m.at(0, 0, 0)
  const near = shoreX(0)
  if (Math.abs(near) > 58) {
    m.patch(
      [pt(-50, -50), pt(50, -50), pt(50, 50), pt(-50, 50)],
      0,
      0,
      roadY,
      0xbdbdb4,
    )
    return []
  }
  for (let i = 1; i < zs.length; i++) {
    const a = zs[i - 1],
      b = zs[i]
    for (const s of [-1, 1]) {
      const p = pt(shoreX(a) + s * 5, a),
        q = pt(shoreX(b) + s * 5, b)
      const poly = [p, pt(s * 65, a), pt(s * 65, b), q]
      if (s < 0) poly.reverse()
      m.patch(poly, 0, 0, roadY, 0xbdbdb4)
      m.skirt(poly, 0, 0, roadY, -2.6, 0xd2ad84, 4)
    }
  }
  return zs.map((z) => pt(shoreX(z), z))
}

function bridge(m: Models, w: number, d: number) {
  const h = w / 2
  m.place('box', 0x985e42, 0, -0.42, 0, w + 1.48, 0.42, d)
  for (let n = 0; n < 24; n++)
    m.place(
      'plank',
      n % 3 ? 0xe0ac79 : 0xd08f62,
      ((n - 11.5) * (w + 1.48)) / 24,
      -0.232,
      0,
      (w + 1.48) / 24 - 0.012,
      0.134,
      d,
    )
  for (const s of [-1, 1]) {
    const z = s * (d * 0.5 + 0.035)
    m.place('arch', 0xd4aa80, 0, -1.51, z, w, 2.2, 0.42)
    m.place('box', curb, 0, -0.196, z, w + 0.4, 0.31, 0.41)
    // 上桟を支柱より薄くして、交差部では支柱の面を見せる。
    m.place('box', 0x388e89, 0, 0.84, z, w, 0.111, 0.13)
    m.place('box', 0x388e89, 0, 0.12, z, w, 0.109, 0.11)
    for (let k = 0; k < 5; k++)
      for (const u of [-1, 1])
        m.place(
          'box',
          0x388e89,
          (k - 2) * 2,
          0.48,
          z,
          2.04,
          0.082,
          0.093,
          0,
          0,
          u * 0.35,
        )
    for (let k = 0; k < 6; k++) {
      const x = k * 2 - h
      m.place('box', 0x2a6f69, x, 0.48, z, 0.15, 1.06, 0.15)
      m.place('bevel', 0xf0ac45, x, 1.025, z, 0.213, 0.11, 0.217)
    }
    for (const u of [-1, 1]) {
      const x = u * (h + 0.07)
      m.place('box', 0xe1bc94, x, -0.897, z, 0.72, 3.24, 0.72)
      m.place('bevel', 0xffebc9, x, 0.761, z, 0.83, 0.16, 0.85)
      m.place('box', 0xc39165, x, -1.74, z, 0.86, 0.28, 0.82)
    }
  }
}

// 芝の葉は、同じ場所にいつも同じ並びで生える。
export function lawn(m: Models, { poly, plant }: Surface) {
  const xs = poly.map((p) => p.x),
    zs = poly.map((p) => p.z)
  const step = 0.62
  m.at(0, 0, 0)
  for (let x = Math.min(...xs); x < Math.max(...xs); x += step)
    for (let z = Math.min(...zs); z < Math.max(...zs); z += step) {
      const a = Math.abs(Math.sin(x * 12.99 + z * 78.23) * 437.5) % 1,
        b = (a * 97.3) % 1
      const u = x + a * step,
        v = z + b * step
      const thick = Math.sin(u * 0.9) * Math.cos(v * 1.1) + a
      const p = pt(u, v)
      if (thick < 0.1 || (plant && !plant(p)) || !contains(poly, p, 0.18))
        continue
      const bloom = b > 0.88
      const s = bloom ? 0.19 + 0.08 * a : 0.42 + 0.3 * b
      m.place(
        bloom ? 'bloom' : 'tuft',
        bloom
          ? [0xffd35c, 0xf58f86, 0xfff4e4, 0xb7a2ea][Math.floor(a * 40) % 4]
          : 0x8fbe62,
        u,
        0.017,
        v,
        s,
        0.2 + 0.17 * a,
        s,
        0,
        a * 6,
      )
    }
}

export function drawGround(m: Models, ground: Ground) {
  for (const s of ground.surfaces) {
    m.patch(s.poly, 0, 0, s.y, s.color, s.kind)
    if (s.edge) m.skirt(s.poly, 0, 0, 0, roadY - 0.01, 0xc9a68a)
  }
  for (const d of ground.details) {
    m.at(d.p.x, 0, d.p.z, d.a)
    switch (d.kind) {
      case 'bridge':
        bridge(m, d.w, d.d)
        break
      case 'mooring':
        m.place('tube', 0x7a5140, 0, -0.95, -0.9, 0.24, 3.1, 0.24)
        m.place('tube', 0xf0e2c8, 0, 0.6, -0.9, 0.26, 0.1, 0.26)
        break
      case 'coping':
        m.place('box', curb, 0, -0.05, 0, d.w, 0.106, d.d)
        break
      case 'seam':
        m.place('mark', 0xcfae8e, 0, 0.002, 0, d.w, 0.008, d.d)
        break
      case 'manhole':
        m.place('tube', 0x98877b, 0, -0.162, 0, 0.76, 0.016, 0.76)
        m.place('spoke', 0xb9a695, 0, -0.149, 0, 0.68, 0.68, 0.61, Math.PI / 2)
        for (const i of [-1, 0, 1])
          m.place('box', 0x6f615c, i * 0.14, -0.144, 0, 0.042, 0.018, 0.32)
        break
      case 'crossing':
        for (let i = -2; i <= 2; i++)
          m.place('mark', 0xffedd4, 0, -0.164, (d.w * i) / 6, 1.58, 0.007, 0.36)
        break
      case 'grate':
        m.place('box', 0x928585, 0, -0.16, 0, 0.79, 0.012, 0.32)
        for (let i = -2; i <= 2; i++)
          m.place('box', 0x625861, i * 0.126, -0.152, 0, 0.055, 0.009, 0.22)
        break
    }
  }
}
