/** 岩の形。平らな面の集まりで決め、描く形、当たり判定、割れたかたまりのどれも同じ面を見る */
import * as THREE from 'three'
import { hash } from './mine'

/** n の向きに d まで残す平面 */
export interface Plane {
  n: THREE.Vector3
  d: number
  /** 面ごとの明るさを決める番号。稜線の面取りは EDGE */
  id: number
}
const EDGE = -1

/** 多面体の面 1 枚。beside[i] は、points[i] から次の点までの辺で隣り合う面 */
export interface Side {
  plane: Plane
  points: THREE.Vector3[]
  beside: Plane[]
}

const CORNERS = [
  [-3, -3],
  [3, -3],
  [3, 3],
  [-3, 3],
]
const u = new THREE.Vector3()
const v = new THREE.Vector3()

/** 平面に囲まれた形の、面ごとの多角形。外から見て左回りに並べる */
export const sidesOf = (planes: readonly Plane[]) => {
  const sides: Side[] = []
  for (const plane of planes) {
    const { n, d } = plane
    u.set(n.y, n.z, n.x).cross(n).normalize()
    v.crossVectors(n, u)
    let points = CORNERS.map(([a, b]) =>
      n.clone().multiplyScalar(d).addScaledVector(u, a).addScaledVector(v, b),
    )
    let beside = CORNERS.map(() => plane)
    for (const other of planes) {
      if (other === plane) continue
      const over = points.map((p) => other.n.dot(p) - other.d)
      if (!over.some((h) => h > 0)) continue
      const kept: THREE.Vector3[] = []
      const along: Plane[] = []
      points.forEach((p, i) => {
        const next = (i + 1) % points.length
        const inside = over[i] <= 0
        if (inside) {
          kept.push(p)
          along.push(beside[i])
        }
        if (inside === over[next] <= 0) return
        kept.push(
          p.clone().lerp(points[next], over[i] / (over[i] - over[next])),
        )
        along.push(inside ? other : beside[i])
      })
      points = kept
      beside = along
      if (points.length < 3) break
    }
    if (points.length > 2) sides.push({ plane, points, beside })
  }
  return sides
}

/** 稜線を、幅 width の細い面で落とす */
export const bevel = (planes: readonly Plane[], width: number) => {
  const sides = sidesOf(planes)
  const cut = sides.map(({ plane }) => plane)
  const count = cut.length
  for (let i = 0; i < count; i++)
    sides[i].beside.forEach((other, k) => {
      if (cut.indexOf(other) <= i) return
      const { n } = cut[i]
      const half = n.angleTo(other.n) / 2
      const between = n.clone().add(other.n).normalize()
      cut.push({
        n: between,
        d: between.dot(sides[i].points[k]) - (width / 2) * Math.tan(half),
        id: EDGE,
      })
    })
  return sidesOf(cut)
}

/** 稜線の面取りの幅（m） */
export const BEVEL = 0.01

/** 描くための頂点の並び。面ごとに頂点を分け、面の中の明るさをそろえる */
export const verticesOf = (sides: readonly Side[]) => {
  const position: number[] = []
  const normal: number[] = []
  const face: number[] = []
  const index: number[] = []
  for (const { plane, points } of sides) {
    const first = face.length
    points.forEach((p, i) => {
      position.push(p.x, p.y, p.z)
      normal.push(plane.n.x, plane.n.y, plane.n.z)
      face.push(plane.id)
      if (i > 1) index.push(first, first + i - 1, first + i)
    })
  }
  return { position, normal, face, index }
}

const geometryOf = (sides: readonly Side[]) => {
  const { position, normal, face, index } = verticesOf(sides)
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    .setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
    .setAttribute('aFace', new THREE.Float32BufferAttribute(face, 1))
    .setIndex(index)
}

const AXES = [0, 1, 2].flatMap((axis) =>
  [-1, 1].map((sign) => new THREE.Vector3().setComponent(axis, sign)),
)

/** 壁と天井の岩の形の番号 */
export const WALL_SHAPES = [1, 2, 3]
/** 床の岩の形の番号。壁と同じ形だと、転がるかたまりが面の傾きに引っかかって残る */
export const FLOOR_SHAPE = 4

/** 1 辺がほぼ 1 の、いびつな多面体。どの向きから見ても、大きさの違う面が 3〜6 枚見える */
const planRock = (shape: number): Plane[] => {
  const rough = shape === FLOOR_SHAPE ? 0.25 : 1
  const planes: Plane[] = []
  const add = (n: THREE.Vector3, at: THREE.Vector3) => {
    n.normalize()
    planes.push({ n, d: n.dot(at), id: planes.length })
  }
  AXES.forEach((to, i) => {
    const r = (n: number) => hash(shape, i, n)
    const right = new THREE.Vector3(to.y, to.z, to.x)
    const over = new THREE.Vector3().crossVectors(to, right)
    // 正面を、少し傾いた広い面と、大きく傾いた狭い面に分ける
    const angle = r(1) * Math.PI * 2
    const way = right
      .multiplyScalar(Math.cos(angle))
      .addScaledVector(over, Math.sin(angle))
    const at = to
      .clone()
      .multiplyScalar(0.56)
      .addScaledVector(way, 0.02 + r(2) * 0.16)
    add(to.clone().addScaledVector(way, rough * (-0.07 - r(3) * 0.1)), at)
    add(to.clone().addScaledVector(way, rough * (0.27 + r(4) * 0.18)), at)
  })
  for (let i = 0; i < 8; i++) {
    const r = (n: number) => hash(shape, 10 + i, n)
    const corner = new THREE.Vector3(i & 1, (i >> 1) & 1, i >> 2)
      .multiplyScalar(2)
      .subScalar(1)
    const n = corner
      .clone()
      .multiply(new THREE.Vector3(0.35 + r(1), 0.35 + r(2), 0.35 + r(3)))
    add(n, corner.multiplyScalar(0.47 - rough * (0.08 - r(4) * 0.08)))
  }
  return planes
}

const rocks = new Map<number, Plane[]>()
/** 大きさ 1 の岩の面 */
export const rockPlanes = (shape: number) => {
  let planes = rocks.get(shape)
  if (!planes) {
    planes = planRock(shape)
    rocks.set(shape, planes)
  }
  return planes
}

/** 遠い岩は、面取りが 1 画素より細いので省く */
export const rockGeometry = (shape: number, far: boolean) =>
  geometryOf(far ? sidesOf(rockPlanes(shape)) : bevel(rockPlanes(shape), BEVEL))

/** 崩れたかけら。大きさ 1 で、中心から面までがほぼ 0.5 */
export const chipGeometry = () => {
  const CUTS = 15
  return geometryOf(
    sidesOf(
      Array.from({ length: CUTS }, (_, i) => {
        // 球の上にほぼ等間隔に散らした向き
        const y = 1 - (2 * i + 1) / CUTS
        const angle = i * 2.4 + Math.sin(i * 7.3) * 0.5
        const side = Math.sqrt(1 - y * y)
        return {
          n: new THREE.Vector3(
            Math.cos(angle) * side,
            y,
            Math.sin(angle) * side,
          ),
          d: 0.5 + Math.sin(i * 4.7) * 0.05,
          id: i,
        }
      }),
    ),
  )
}
