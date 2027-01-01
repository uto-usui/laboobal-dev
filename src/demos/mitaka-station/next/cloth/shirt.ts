import {
  type BufferAttribute,
  type InterleavedBufferAttribute,
  Matrix4,
  type SkinnedMesh,
  Vector3,
} from 'three'
import type { Library } from './library'

// 値と手順は scripts/mitaka-passenger/hero/cloth/envelope.py の tee と ward と同じ。
// T シャツの外側の、縦の軸からの距離の表。角度と高さの数と、高さの範囲（m）。
const turns = 72,
  steps = 37,
  low = 0.78,
  high = 1.5
// 離しておく距離、1 つの点の値を広げる範囲、傾き、点のまわりを平らにする範囲（m）。
const margin = 0.01,
  reach = 0.06,
  slope = 0.6,
  flat = 0.012
// 当てる頂点の、上の端と後ろの端（m）。襟ぐりは骨に留めてあり、肩では軸から外への向きが面の向きと合わない。
// T シャツの面は前と脇にしか無いが、脇腹の布は 8 cm ほど前へずれて来る。
const top = 1.38,
  back = -0.08
// 腕と腿の骨。脇の前と裾では、上着のほうが T シャツより腕や腿に付いて動くので、初期姿勢で離しても、動かすと重なる。
const arm = /^(upperarm|lowerarm|hand)/,
  left = /^(upperarm|lowerarm|hand).*_l$/,
  right = /^(upperarm|lowerarm|hand).*_r$/,
  leg = /^thigh/
// その重みに応じて足す距離（m）と、押す量を弱め始める重み、押さなくなる重み。
const loose = 0.05,
  armFade = [0.7, 1],
  legFade = [0.3, 0.7]
// 上腕が胴の内側へ寄ると、袖の付け根の前の布が T シャツの中へ入る。寄るほど、その腕の重みに応じて足す距離（m）と、
// 足し始める向きと足し終わる向き。向きは、胴から見た肩から肘への単位ベクトルの、外向きの成分。いつも足すと、脇の布が重なる。
const tuck = 0.012,
  inward = [0.02, 0.06]
// 押す量を隣の頂点へ広げる回数。押した所の端で布が折れて、脇にギザギザの継ぎ目が見えるのを防ぐ。
const spread = 4
// 初めから近い所では、初期姿勢の隙間までしか離さない。ずれた先では骨の重みが T シャツと違うので、ずれの長さの割合を足す。
const slide = 0.3
const wide = (Math.PI * 2) / turns,
  tall = (high - low) / (steps - 1)

// 左右の上腕が、胴の内側へ寄った割合（0〜1）を求める。
export function reachIn({ skeleton, bindMatrix }: SkinnedMesh) {
  const find = (name: string) => {
    const i = skeleton.bones.findIndex((b) => b.name === name)
    if (i < 0) throw Error(`布を動かす骨がありません ${name}`)
    return i
  }
  const chest = find('spine_03')
  const arms = ['_l', '_r'].map((d) => [
    skeleton.bones[find(`upperarm${d}`)],
    skeleton.bones[find(`lowerarm${d}`)],
  ])
  const body = new Matrix4(),
    way = new Vector3(),
    shoulder = new Vector3()
  const result = [0, 0]
  return () => {
    body.multiplyMatrices(
      skeleton.bones[chest].matrixWorld,
      skeleton.boneInverses[chest],
    )
    body.multiply(bindMatrix).invert()
    for (let i = 0; i < 2; i++) {
      way.setFromMatrixPosition(arms[i][1].matrixWorld)
      way.sub(shoulder.setFromMatrixPosition(arms[i][0].matrixWorld))
      // 初期姿勢では、左の腕が x の正の側にある。
      const x = way.transformDirection(body).x
      result[i] = ease(i ? x : -x, inward)
    }
    return result
  }
}

// 収録がつながる途中や圧縮で、布が T シャツの中へ入った分を外へ戻す。初期姿勢の座標では T シャツが動かないので、
// 表は 1 度だけ作り、骨で動かす前の差に掛ける。
export function clearShirt(
  shirt: BufferAttribute | InterleavedBufferAttribute,
  { verts, rest, tris, joints, weights, hull }: Library,
) {
  const far = table(shirt)
  const weight = (i: number, bones: RegExp) => {
    let sum = 0
    for (let k = i * hull.each; k < (i + 1) * hull.each; k++)
      if (bones.test(hull.names[joints[k]])) sum += weights[k] / 65535
    return sum
  }
  const at: number[] = [],
    room: number[] = [],
    both: number[] = []
  for (let i = 0; i < verts; i++) {
    const x = rest[i * 3],
      y = rest[i * 3 + 1],
      z = rest[i * 3 + 2]
    if (y <= low || y >= top || z <= back) continue
    const a = weight(i, arm),
      l = weight(i, leg)
    const share = (1 - ease(a, armFade)) * (1 - ease(l, legFade))
    if (share <= 0) continue
    at.push(i)
    room.push(
      margin + loose * (a + l),
      Math.hypot(x, z) - read(far, x, y, z),
      share,
    )
    both.push(weight(i, left), weight(i, right))
  }
  const list = Uint16Array.from(at),
    keep = Float32Array.from(room),
    arms = Float32Array.from(both)
  const { first, near } = beside(tris, verts)
  const push = new Float32Array(verts),
    sum = new Float32Array(verts),
    // 押す頂点と、その隣の頂点。押さない頂点は多いので、毎回は見ない。
    active = new Uint16Array(verts),
    listed = new Uint8Array(verts)

  // l と r は、左右の上腕が内側へ寄った割合。
  return (shape: Float32Array, [l, r]: number[]) => {
    let count = 0
    for (let e = 0; e < list.length; e++) {
      const i = list[e],
        o = i * 3
      const dx = shape[o],
        dy = shape[o + 1],
        dz = shape[o + 2]
      const x = rest[o] + dx,
        y = rest[o + 1] + dy,
        z = rest[o + 2] + dz
      const edge = read(far, x, y, z)
      if (edge <= 0) continue
      const gap =
        keep[e * 3 + 1] + slide * Math.sqrt(dx * dx + dy * dy + dz * dz)
      const away = keep[e * 3] + tuck * (arms[e * 2] * l + arms[e * 2 + 1] * r)
      const deep = edge + Math.min(away, gap) - Math.sqrt(x * x + z * z)
      if (deep <= 0) continue
      // 重なった布の順番を保つため、深いものほど少しだけ内側に残す。
      push[i] = (deep - 0.1 * Math.min(deep, 0.04)) * keep[e * 3 + 2]
      active[count++] = i
      listed[i] = 1
    }
    for (let n = 0; n < spread; n++) {
      const before = count
      for (let e = 0; e < before; e++) {
        const i = active[e],
          p = push[i]
        for (let k = first[i]; k < first[i + 1]; k++) {
          const j = near[k]
          sum[j] += p
          if (listed[j]) continue
          listed[j] = 1
          active[count++] = j
        }
      }
      for (let e = 0; e < count; e++) {
        const i = active[e],
          mean = sum[i] / (first[i + 1] - first[i])
        if (mean > push[i]) push[i] = mean
        sum[i] = 0
      }
    }
    for (let e = 0; e < count; e++) {
      const i = active[e],
        o = i * 3
      const x = rest[o] + shape[o],
        z = rest[o + 2] + shape[o + 2]
      const move = push[i] / Math.max(Math.sqrt(x * x + z * z), 1e-6)
      shape[o] += x * move
      shape[o + 2] += z * move
      push[i] = 0
      listed[i] = 0
    }
  }
}

function ease(x: number, [from, to]: number[]) {
  const k = Math.min(1, Math.max(0, (x - from) / (to - from)))
  return k * k * (3 - 2 * k)
}

// 頂点ごとの、隣の頂点の一覧。
function beside(tris: Uint16Array, verts: number) {
  const sets = Array.from({ length: verts }, () => new Set<number>())
  for (let k = 0; k < tris.length; k += 3)
    for (let e = 0; e < 3; e++) {
      const a = tris[k + e],
        b = tris[k + ((e + 1) % 3)]
      sets[a].add(b)
      sets[b].add(a)
    }
  const first = new Uint32Array(verts + 1)
  for (let i = 0; i < verts; i++) first[i + 1] = first[i] + sets[i].size
  return { first, near: Uint16Array.from(sets.flatMap((s) => [...s])) }
}

function table(shirt: BufferAttribute | InterleavedBufferAttribute) {
  const far = new Float64Array(turns * steps)
  for (let i = 0; i < shirt.count; i++) {
    const x = shirt.getX(i),
      y = shirt.getY(i),
      z = shirt.getZ(i)
    const r = Math.hypot(x, z),
      a = Math.atan2(x, z)
    for (let j = 0; j < steps; j++) {
      const dy = low + j * tall - y
      if (Math.abs(dy) >= reach) continue
      for (let k = 0; k < turns; k++) {
        const turn = k * wide - a
        const d = Math.hypot(
          (turn - Math.PI * 2 * Math.round(turn / (Math.PI * 2))) * r,
          dy,
        )
        if (d >= reach) continue
        const cell = j * turns + k
        far[cell] = Math.max(far[cell], r - slope * Math.max(0, d - flat))
      }
    }
  }
  return far
}

function read(far: Float64Array, x: number, y: number, z: number) {
  const u = Math.atan2(x, z) / wide + turns,
    v = Math.min(steps - 1.001, Math.max(0, (y - low) / tall))
  const iu = Math.floor(u),
    iv = Math.floor(v)
  const s = u - iu,
    t = v - iv,
    a = iv * turns + (iu % turns),
    b = iv * turns + ((iu + 1) % turns)
  return (
    (far[a] * (1 - s) + far[b] * s) * (1 - t) +
    (far[a + turns] * (1 - s) + far[b + turns] * s) * t
  )
}
