/** 岩を太い溝で 4 つのかたまりに分ける。外側は割れる前の岩の面をそのまま使うので、別の石に入れ替わって見えない */
import * as THREE from 'three'
import { instanced } from './look'
import type { Rock } from './rubble'

export const PIECES = 4
/** 溝の幅の半分（m） */
const GROOVE = 0.011
/** 割れ口の縁を落とす幅（m）。岩の角よりずっと狭くして、割れたばかりの硬さを出す */
const EDGE = 0.014
/** 割れ口のうねりの深さ（m） */
const SWELL = 0.02
/** とがった角を丸め始める所と、いちばん遠い所。かたまりと同じ体積の球の半径を 1 とする。長い角は、転がるときに床へ刺さる */
const BLUNT = 1.08
const REACH = 1.34
/** 当たり判定の球を、同じ体積の球よりどれだけ大きくするか。角のぶん */
const SPARE = 1.02
/** かたまり 1 つの頂点の数の上限 */
const VERTICES = 4200

/** n の向きに d まで残す面。swell だけ浅くうねる。まっすぐな平面で切ると、包丁で切ったように見える */
interface Cut {
  n: THREE.Vector3
  d: number
  swell: number
  phase: number
}

const LONG = new THREE.Vector3(9, 7, -8)
const SHORT = new THREE.Vector3(-17, 15, 13)
/** 割れ口の面から外へ出ている長さ */
const over = ({ n, d, swell, phase }: Cut, p: THREE.Vector3) =>
  n.dot(p) -
  d -
  swell *
    (Math.sin(LONG.dot(p) + phase) + 0.4 * Math.sin(SHORT.dot(p) + phase * 2))

/**
 * 割れ目を決める。1 本目が岩を渡り、2 本目と 3 本目は 1 本目に突き当たって止まる。
 * towards は、手前（+z）を岩の見えている側へ向ける回転
 */
export const planCuts = (
  towards: THREE.Quaternion,
  rand: (n: number) => number,
): Cut[][] => {
  const lean = (n: number, spread: number) => (rand(n) - 0.5) * spread
  const cut = (angle: number, d: number, tilt: number): Cut => ({
    n: new THREE.Vector3(Math.cos(angle), Math.sin(angle), tilt).normalize(),
    d,
    swell: SWELL,
    phase: rand(11) * 6 + angle,
  })
  const flip = (cut: Cut): Cut => ({
    n: cut.n.clone().negate(),
    d: -cut.d,
    swell: -cut.swell,
    phase: cut.phase,
  })
  const first = (rand(2) < 0.5 ? 0 : Math.PI / 2) + lean(1, 0.9)
  const main = cut(first, lean(3, 0.16), lean(4, 0.3))
  const across = first + Math.PI / 2
  const one = cut(across + lean(5, 0.7), 0.05 + rand(6) * 0.1, lean(7, 0.3))
  const two = cut(across + lean(8, 0.7), -0.05 - rand(9) * 0.1, lean(10, 0.3))
  // 奥の半分は見えないので作らない
  const back: Cut = {
    n: new THREE.Vector3(0, 0, -1),
    d: 0,
    swell: SWELL,
    phase: rand(12) * 6,
  }
  return [
    [main, one, back],
    [main, flip(one), back],
    [flip(main), two, back],
    [flip(main), flip(two), back],
  ].map((cuts) =>
    cuts.map((cut) => ({
      ...cut,
      n: cut.n.clone().applyQuaternion(towards),
      d: cut.d - GROOVE,
    })),
  )
}

/** 描くためのかたまり。形は、割れる前の岩の真ん中から測る */
export interface Piece {
  mesh: THREE.InstancedMesh
  center: THREE.Vector3
  /** 当たり判定の球の半径（m） */
  radius: number
}

export const emptyPiece = (material: THREE.Material): Piece => {
  const geometry = new THREE.BufferGeometry()
  for (const [name, size] of [
    ['position', 3],
    ['normal', 3],
    ['aCut', 1],
  ] as const)
    geometry.setAttribute(
      name,
      new THREE.BufferAttribute(new Float32Array(VERTICES * size), size),
    )
  geometry.setAttribute(
    'aHeight',
    new THREE.InstancedBufferAttribute(new Float32Array(1), 1),
  )
  const mesh = instanced(geometry, material, 1)
  mesh.count = 1
  mesh.visible = false
  return { mesh, center: new THREE.Vector3(), radius: 0 }
}

interface Corner {
  at: THREE.Vector3
  normal: THREE.Vector3
  /** 割れ口なら 1 */
  cut: number
}

/** 面の外を切り落とし、割れ口でふたをする。ふたの縁は EDGE だけ落とす */
const slice = (faces: Corner[][], cut: Cut) => {
  const { n, swell, phase } = cut
  const kept: Corner[][] = []
  const rim: [Corner, Corner][] = []
  for (const face of faces) {
    const out = face.map(({ at }) => over(cut, at) + EDGE)
    if (out.every((v) => v <= 0)) kept.push(face)
    if (out.every((v) => v <= 0) || out.every((v) => v > 0)) continue
    const left: Corner[] = []
    let leave: Corner | undefined
    let enter: Corner | undefined
    face.forEach((a, i) => {
      const j = (i + 1) % face.length
      if (out[i] <= 0) left.push(a)
      if (out[i] <= 0 === out[j] <= 0) return
      const b = face[j]
      const t = out[i] / (out[i] - out[j])
      const corner = {
        at: a.at.clone().lerp(b.at, t),
        normal: a.normal.clone().lerp(b.normal, t).normalize(),
        cut: a.cut + (b.cut - a.cut) * t,
      }
      left.push(corner)
      if (out[i] <= 0) leave = corner
      else enter = corner
    })
    kept.push(left)
    if (leave && enter) rim.push([enter, leave])
  }
  const middle = new THREE.Vector3()
  for (const [a] of rim) middle.addScaledVector(a.at, 1 / rim.length)
  const lid = (p: THREE.Vector3): Corner => {
    const at = p.clone().addScaledVector(n, -over(cut, p))
    const normal = n
      .clone()
      .addScaledVector(LONG, -swell * Math.cos(LONG.dot(at) + phase))
      .addScaledVector(
        SHORT,
        -0.4 * swell * Math.cos(SHORT.dot(at) + phase * 2),
      )
      .normalize()
    return { at, normal, cut: 1 }
  }
  const top = lid(middle)
  const rings = ({ at }: Corner) => {
    const inset = Math.min(0.9, EDGE / at.distanceTo(middle))
    return [inset, (1 + inset) / 2].map((t) => lid(at.clone().lerp(middle, t)))
  }
  for (const [a, b] of rim) {
    const [a1, a2] = rings(a)
    const [b1, b2] = rings(b)
    kept.push([a, b, b1, a1], [a1, b1, b2, a2], [a2, b2, top])
  }
  return kept
}

const cross = new THREE.Vector3()
/** かたまり 1 つの形を作る。whole は割れる前の岩の形。4 つをまとめて作ると、遅い端末でコマが落ちる */
export const carve = (
  piece: Piece,
  rock: Rock,
  whole: THREE.BufferGeometry,
  cuts: Cut[],
) => {
  const from = whole.attributes as Record<string, THREE.BufferAttribute>
  const corners = Array.from(
    { length: from.position.count },
    (_, i): Corner => ({
      at: new THREE.Vector3()
        .fromBufferAttribute(from.position, i)
        .multiplyScalar(rock.scale)
        .applyQuaternion(rock.turn),
      normal: new THREE.Vector3()
        .fromBufferAttribute(from.normal, i)
        .applyQuaternion(rock.turn),
      cut: 0,
    }),
  )
  const index = whole.getIndex()!.array
  const triangles: Corner[][] = []
  for (let i = 0; i < index.length; i += 3)
    triangles.push([
      corners[index[i]],
      corners[index[i + 1]],
      corners[index[i + 2]],
    ])
  const faces = cuts.reduce(slice, triangles)

  const { geometry } = piece.mesh
  const { position, normal, aCut } = geometry.attributes as Record<
    string,
    THREE.BufferAttribute
  >
  // 岩の真ん中と三角形で作る四面体を足し合わせる
  const center = piece.center.setScalar(0)
  let volume = 0
  let count = 0
  for (const face of faces)
    for (let i = 2; i < face.length; i++) {
      const triangle = [face[0], face[i - 1], face[i]]
      const [a, b, c] = triangle
      const part = cross.crossVectors(b.at, c.at).dot(a.at) / 6
      volume += part
      for (const corner of triangle) {
        center.addScaledVector(corner.at, part / 4)
        position.setXYZ(count, ...corner.at.toArray())
        normal.setXYZ(count, ...corner.normal.toArray())
        aCut.setX(count, corner.cut)
        count++
      }
    }
  center.divideScalar(volume)
  const radius = ((volume * 3) / 4 / Math.PI) ** (1 / 3)
  piece.radius = radius * SPARE
  for (let i = 0; i < count; i++) {
    cross.fromBufferAttribute(position, i).sub(center)
    const far = cross.length() / radius - BLUNT
    if (far <= 0) continue
    const room = REACH - BLUNT
    cross.setLength(radius * (BLUNT + room * (1 - Math.exp(-far / room))))
    position.setXYZ(i, ...cross.add(center).toArray())
  }
  position.needsUpdate = normal.needsUpdate = aCut.needsUpdate = true
  geometry.setDrawRange(0, count)
}
