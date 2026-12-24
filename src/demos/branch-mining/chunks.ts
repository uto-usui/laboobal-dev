/** 岩を太い溝で 4 つのかたまりに分ける。割れる前と後で同じ面を使うので、別の石に入れ替わって見えない */
import * as THREE from 'three'
import { instanced } from './look'
import type { Rock } from './rubble'
import { BEVEL, bevel, type Plane, rockPlanes, verticesOf } from './shape'

export const PIECES = 4
/** 溝の幅の半分（m） */
const GROOVE = 0.011
/** かたまり 1 つの頂点と、三角形の点の数の上限 */
const VERTICES = 700
const CORNERS = 1500

/**
 * 割れ目を決める。1 本目が岩を渡り、2 本目と 3 本目は 1 本目に突き当たって止まる。
 * towards は、手前（+z）を岩の見えている側へ向ける回転
 */
export const planCuts = (
  towards: THREE.Quaternion,
  rand: (n: number) => number,
): Plane[][] => {
  const lean = (n: number, spread: number) => (rand(n) - 0.5) * spread
  const cut = (id: number, angle: number, d: number, tilt: number): Plane => ({
    n: new THREE.Vector3(Math.cos(angle), Math.sin(angle), tilt).normalize(),
    d,
    id,
  })
  const flip = ({ n, d, id }: Plane): Plane => ({
    n: n.clone().negate(),
    d: -d,
    id: id + 1,
  })
  const first = (rand(2) < 0.5 ? 0 : Math.PI / 2) + lean(1, 0.9)
  const main = cut(50, first, lean(3, 0.16), lean(4, 0.3))
  const across = first + Math.PI / 2
  const one = cut(52, across + lean(5, 0.7), 0.05 + rand(6) * 0.1, lean(7, 0.3))
  const two = cut(
    54,
    across + lean(8, 0.7),
    -0.05 - rand(9) * 0.1,
    lean(10, 0.3),
  )
  // 奥の半分は見えないので作らない
  const back: Plane = { n: new THREE.Vector3(0, 0, -1), d: 0, id: 56 }
  return [
    [main, one, back],
    [main, flip(one), back],
    [flip(main), two, back],
    [flip(main), flip(two), back],
  ].map((cuts) =>
    cuts.map(({ n, d, id }) => ({
      n: n.clone().applyQuaternion(towards),
      d: d - GROOVE,
      id,
    })),
  )
}

/** 描くためのかたまり。形は、割れる前の岩の真ん中から測る */
export interface Piece {
  mesh: THREE.InstancedMesh
  center: THREE.Vector3
  /** 同じ体積の球の半径（m） */
  radius: number
}

export const emptyPiece = (material: THREE.Material): Piece => {
  const geometry = new THREE.BufferGeometry()
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(CORNERS), 1))
  for (const [name, size] of [
    ['position', 3],
    ['normal', 3],
    ['aFace', 1],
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

const cross = new THREE.Vector3()
/** かたまり 1 つの形を作る。4 つをまとめて作ると、遅い端末でコマが落ちる */
export const carve = (piece: Piece, rock: Rock, cuts: Plane[]) => {
  const sides = bevel(
    [
      ...rockPlanes(rock.shape).map(({ n, d, id }) => ({
        n: n.clone().applyQuaternion(rock.turn),
        d: d * rock.scale,
        id,
      })),
      ...cuts,
    ],
    BEVEL,
  )

  // 岩の真ん中と三角形で作る四面体を足し合わせる
  const center = piece.center.setScalar(0)
  let volume = 0
  for (const { points } of sides)
    for (let i = 2; i < points.length; i++) {
      const [a, b, c] = [points[0], points[i - 1], points[i]]
      const part = cross.crossVectors(b, c).dot(a) / 6
      volume += part
      center.addScaledVector(a, part / 4)
      center.addScaledVector(b, part / 4)
      center.addScaledVector(c, part / 4)
    }
  center.divideScalar(volume)
  piece.radius = ((volume * 3) / 4 / Math.PI) ** (1 / 3)

  const { geometry } = piece.mesh
  const { position, normal, face, index } = verticesOf(sides)
  const { attributes } = geometry
  for (const [attribute, values] of [
    [attributes.position, position],
    [attributes.normal, normal],
    [attributes.aFace, face],
    [geometry.index!, index],
  ] as [THREE.BufferAttribute, number[]][]) {
    attribute.set(values)
    attribute.needsUpdate = true
  }
  geometry.setDrawRange(0, index.length)
}
