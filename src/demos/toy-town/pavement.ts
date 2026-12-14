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

type Surface = { poly: Polygon; color: number; y: number; edge: boolean }
type Detail = {
  p: Point
  a: number
  kind:
    | 'coping'
    | 'seam'
    | 'grate'
    | 'manhole'
    | 'crossing'
    | 'bridge'
    | 'wave'
    | 'stone'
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
  const patch = (poly: Polygon, color: number, y: number, edge = false) =>
    surfaces.push({ poly, color, y, edge })
  const mark = (kind: Detail['kind'], p: Point, a: number, w = 0, d = 0) => {
    if (owns(p)) details.push({ kind, p, a, w, d })
  }
  function sidewalk(poly: Polygon) {
    if (!owns(mix(poly[0], poly[2], 0.5))) return
    patch(round(poly, 1.04), curb, 0, true)
    patch(round(inset(poly, [0.26, 0.26, 0.26, 0.26]), 0.81), 0xf4d6aa, 0.009)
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
        patch(round(poly, 0.55, square), 0xafd377, 0.017)
      } else if (site.use === 'park' || site.use === 'play') {
        patch(round(poly, 0.87), 0xb5d581, 0.017)
      }
      if (plaza) {
        patch(round(poly, 0.51), 0xe0b98f, 0.016)
        const a = basis(poly[0], poly[1])
        const cols = Math.floor(a.len / 1.15),
          rows = Math.floor(length(poly[0], poly[3]) / 0.91)
        for (let i = 0; i < cols; i++)
          for (let j = 0; j < rows; j++)
            details.push({
              kind: 'stone',
              p: a.at(
                ((i + 0.5) * a.len) / cols,
                ((j + 0.5) * length(poly[0], poly[3])) / rows,
              ),
              a: a.angle,
              w: a.len / cols - 0.016,
              d: length(poly[0], poly[3]) / rows - 0.014,
            })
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
      }
      for (let k = 0; k < 13; k++) {
        const v = (k + 0.5) / 13
        const p = mix(
          mix(a, b, v),
          mix(d, c, v),
          0.51 + 0.42 * Math.sin(37 * area.j + k * 79.5),
        )
        mark('wave', p, 0, 0.059, 0.49 + (k % 4) * 0.24)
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
  m.place('box', 0x59c2ba, 0, -2.51, 0, 130, 0.52, 130)
  const near = shoreX(0)
  if (Math.abs(near) > 58) {
    m.patch(
      [pt(-50, -50), pt(50, -50), pt(50, 50), pt(-50, 50)],
      0,
      0,
      roadY,
      0xcbb9ac,
    )
    return
  }
  for (let i = 1; i < zs.length; i++) {
    const a = zs[i - 1],
      b = zs[i]
    for (const s of [-1, 1]) {
      const p = pt(shoreX(a) + s * 5, a),
        q = pt(shoreX(b) + s * 5, b)
      const poly = [p, pt(s * 65, a), pt(s * 65, b), q]
      if (s < 0) poly.reverse()
      m.patch(poly, 0, 0, roadY, 0xcbb9ac)
      m.skirt(poly, 0, 0, roadY, -2.29, 0xbc946c)
      const f = basis(p, q)
      m.at((p.x + q.x) / 2, 0, (a + b) / 2, f.angle)
      m.place('box', 0xc3926d, 0, -1.24, 0, f.len + 0.012, 2.115, 0.13)
    }
  }
}

function bridge(m: Models, w: number, d: number) {
  const h = w / 2
  m.place('box', 0x985e42, 0, -0.42, 0, w + 1.48, 0.42, d)
  for (let n = 0; n < 24; n++)
    m.place(
      'box',
      n % 3 ? 0xe0ac79 : 0xd99c6e,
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

export function drawGround(
  m: Models,
  ground: Ground,
  x: number,
  z: number,
  px: number,
  pz: number,
) {
  for (const s of ground.surfaces) {
    m.patch(s.poly, x, z, s.y, s.color)
    if (s.edge) m.skirt(s.poly, x, z, 0, roadY - 0.01, 0xc3a185)
  }
  for (const d of ground.details) {
    const a = d.p.x + x,
      b = d.p.z + z
    if (Math.abs(a - px) > 23 || Math.abs(b - pz) > 24) continue
    m.at(a, 0, b, d.a)
    switch (d.kind) {
      case 'bridge':
        bridge(m, d.w, d.d)
        break
      case 'coping':
        m.place('box', curb, 0, -0.05, 0, d.w, 0.106, d.d)
        break
      case 'wave':
        m.place('box', 0xa8eada, 0, -2.23, 0, d.w, 0.012, d.d)
        break
      case 'seam':
        m.place('box', 0xdec2a1, 0, 0.002, 0, d.w, 0.008, d.d)
        break
      case 'manhole':
        m.place('tube', 0x98877b, 0, -0.162, 0, 0.76, 0.016, 0.76)
        m.place('spoke', 0xb9a695, 0, -0.149, 0, 0.68, 0.68, 0.61, Math.PI / 2)
        for (const i of [-1, 0, 1])
          m.place('box', 0x6f615c, i * 0.14, -0.144, 0, 0.042, 0.018, 0.32)
        break
      case 'crossing':
        for (let i = -2; i <= 2; i++)
          m.place('box', 0xffedd4, 0, -0.164, (d.w * i) / 6, 1.58, 0.007, 0.36)
        break
      case 'grate':
        m.place('box', 0x928585, 0, -0.16, 0, 0.79, 0.012, 0.32)
        for (let i = -2; i <= 2; i++)
          m.place('box', 0x625861, i * 0.126, -0.152, 0, 0.055, 0.009, 0.22)
        break
      case 'stone':
        m.place(
          'box',
          Math.sin(d.p.x * 31 + d.p.z * 55) > 0.45 ? 0xf3d1a6 : 0xf0c99f,
          0,
          0.02,
          0,
          d.w,
          0.012,
          d.d,
        )
        break
    }
  }
}
