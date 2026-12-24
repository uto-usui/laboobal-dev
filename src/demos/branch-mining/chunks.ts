/** 岩を太い溝で 4 つのかたまりに分ける。割れる前と後で同じ形を使うので、別の石に入れ替わって見えない */
import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { instanced, ROCK_POWER, rockRadius } from './look'
import type { Rock } from './rubble'

export const PIECES = 4
/** 溝の幅の半分（m） */
const GROOVE = 0.011
/** 角の丸さ。小さいほど丸い */
const ROUND = 11
/** 岩の大きさより少し大きい範囲（m）を、この数の点で調べる */
const AREA = 1.2
const GRID = 12

/** n の向きに d まで残す平面 */
interface Cut {
  n: THREE.Vector3
  d: number
}

/** 立方体を球にふくらませた向き。どのかたまりも同じ頂点の並びを使う */
const shell = mergeVertices(
  new THREE.BoxGeometry(2, 2, 2, 7, 7, 7)
    .deleteAttribute('uv')
    .deleteAttribute('normal'),
)
const directions = Array.from(
  { length: shell.getAttribute('position').count },
  (_, i) =>
    new THREE.Vector3()
      .fromBufferAttribute(shell.getAttribute('position'), i)
      .normalize(),
)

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
  })
  const flip = ({ n, d }: Cut): Cut => ({ n: n.clone().negate(), d: -d })
  const first = (rand(2) < 0.5 ? 0 : Math.PI / 2) + lean(1, 0.9)
  const main = cut(first, lean(3, 0.16), lean(4, 0.3))
  const across = first + Math.PI / 2
  const one = cut(across + lean(5, 0.7), 0.05 + rand(6) * 0.1, lean(7, 0.3))
  const two = cut(across + lean(8, 0.7), -0.05 - rand(9) * 0.1, lean(10, 0.3))
  // 奥の半分は見えないので作らない
  const back: Cut = { n: new THREE.Vector3(0, 0, -1), d: 0 }
  return [
    [main, one, back],
    [main, flip(one), back],
    [flip(main), two, back],
    [flip(main), flip(two), back],
  ].map((cuts) =>
    cuts.map(({ n, d }) => ({ n: n.clone().applyQuaternion(towards), d })),
  )
}

const local = new THREE.Vector3()
const back = new THREE.Quaternion()
/** 岩の表面から外へ出ている長さ。p は岩の真ん中から測る */
const outside = (rock: Rock, p: THREE.Vector3) => {
  const { x, y, z } = local
    .copy(p)
    .divideScalar(rock.scale)
    .applyQuaternion(back)
  const size =
    (Math.abs(x) ** ROCK_POWER +
      Math.abs(y) ** ROCK_POWER +
      Math.abs(z) ** ROCK_POWER) **
    (1 / ROCK_POWER)
  return size - rockRadius(rock.shape, x / size, y / size, z / size)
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
  geometry.setIndex(shell.getIndex())
  for (const name of ['position', 'normal'])
    geometry.setAttribute(
      name,
      new THREE.BufferAttribute(new Float32Array(directions.length * 3), 3),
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

const p = new THREE.Vector3()
/** かたまり 1 つの形を作る。4 つをまとめて作ると、遅い端末でコマが落ちる */
export const carve = (piece: Piece, rock: Rock, cuts: Cut[]) => {
  back.copy(rock.turn).conjugate()
  const center = piece.center.setScalar(0)
  let count = 0
  for (let i = 0; i < GRID ** 3; i++) {
    p.set(i % GRID, Math.floor(i / GRID) % GRID, Math.floor(i / GRID / GRID))
      .addScalar(0.5)
      .multiplyScalar(AREA / GRID)
      .subScalar(AREA / 2)
    if (cuts.some(({ n, d }) => n.dot(p) > d) || outside(rock, p) > 0) continue
    center.add(p)
    count++
  }
  center.divideScalar(count)
  piece.radius = ((count * (AREA / GRID) ** 3 * 3) / 4 / Math.PI) ** (1 / 3)

  const { geometry } = piece.mesh
  const at = geometry.getAttribute('position')
  directions.forEach((to, i) => {
    let near = 0
    let far = 1.6
    for (let k = 0; k < 11; k++) {
      const middle = (near + far) / 2
      if (outside(rock, p.copy(center).addScaledVector(to, middle)) > 0)
        far = middle
      else near = middle
    }
    // 岩の表面と割れ目のうち、近いほうまで。角ではなめらかにつなぐ
    let sum = ((near + far) / 2) ** -ROUND
    for (const { n, d } of cuts) {
      const along = n.dot(to)
      if (along > 1e-3)
        sum += (Math.max(0.02, d - GROOVE - n.dot(center)) / along) ** -ROUND
    }
    p.copy(center).addScaledVector(to, sum ** (-1 / ROUND))
    at.setXYZ(i, p.x, p.y, p.z)
  })
  at.needsUpdate = true
  geometry.computeVertexNormals()
}
