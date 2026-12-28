import { Matrix4, type SkinnedMesh } from 'three'
import type { Library } from './library'

// 粗い布とパンツのすき間（m）。表示用の布は粗い布より内側へ数 mm 入ることがある。
const margin = 0.01
// 押す量の上限と、押すのをやめる深さ（m）。腿のあいだでは左右どちらの腿とも読め、
// 深さが 1 コマで大きく変わる。
const most = 0.02,
  stop = 0.05

// 足を床に留める処理で、腿の向きは収録から 6 度ほど変わる。計算した布はそれを知らないので、
// パンツに入った頂点を外へ出す。手順は scripts/mitaka-passenger/hero/cloth/field.py と同じ。
export function push(library: Library, mesh: SkinnedMesh) {
  const { rows, joints, weights, grid, rest } = library
  const { low, size, step, unit, names, each } = library.field
  const { bones, boneInverses } = mesh.skeleton
  const slot = names.map((name) => {
    const i = bones.findIndex((b) => b.name === name)
    if (i < 0) throw Error(`布を動かす骨がありません ${name}`)
    return i
  })
  const [pelvis, left, right] = ['pelvis', 'thigh_l', 'thigh_r'].map((name) =>
    names.indexOf(name),
  )
  const mats = names.map(() => new Matrix4())
  const read = [0, 0, 0]
  const a = new Float64Array(12),
    b = new Float64Array(12)
  const p = [0, 0, 0],
    q = [0, 0, 0],
    n = [0, 0, 0]

  function sample(x: number, y: number, z: number) {
    const fx = Math.min(size[0] - 1.001, Math.max(0, (x - low[0]) / step)),
      fy = Math.min(size[1] - 1.001, Math.max(0, (y - low[1]) / step)),
      fz = Math.min(size[2] - 1.001, Math.max(0, (z - low[2]) / step))
    const ix = Math.floor(fx),
      iy = Math.floor(fy),
      iz = Math.floor(fz)
    const tx = fx - ix,
      ty = fy - iy,
      tz = fz - iz
    read[0] = read[1] = read[2] = 0
    for (let c = 0; c < 8; c++) {
      const ox = c & 1,
        oy = (c >> 1) & 1,
        oz = c >> 2
      const k = (ox ? tx : 1 - tx) * (oy ? ty : 1 - ty) * (oz ? tz : 1 - tz)
      const at = (((iz + oz) * size[1] + iy + oy) * size[0] + ix + ox) * 3
      read[0] += grid[at] * k
      read[1] += grid[at + 1] * k
      read[2] += grid[at + 2] * k
    }
    read[0] *= unit
    read[1] /= 127
    read[2] /= 127
    return read[0]
  }
  // 骨の行列に重みを掛けて足す。並びは 3 行 4 列。
  function add(out: Float64Array, joint: number, w: number) {
    const e = mats[joint].elements
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 4; c++) out[r * 4 + c] += e[c * 4 + r] * w
  }
  // 3×3 の部分の逆行列を掛ける。
  function back(
    m: Float64Array,
    x: number,
    y: number,
    z: number,
    out: number[],
  ) {
    const c0 = m[5] * m[10] - m[6] * m[9],
      c1 = m[6] * m[8] - m[4] * m[10],
      c2 = m[4] * m[9] - m[5] * m[8]
    const d = 1 / (m[0] * c0 + m[1] * c1 + m[2] * c2)
    out[0] =
      (c0 * x +
        (m[2] * m[9] - m[1] * m[10]) * y +
        (m[1] * m[6] - m[2] * m[5]) * z) *
      d
    out[1] =
      (c1 * x +
        (m[0] * m[10] - m[2] * m[8]) * y +
        (m[2] * m[4] - m[0] * m[6]) * z) *
      d
    out[2] =
      (c2 * x +
        (m[1] * m[8] - m[0] * m[9]) * y +
        (m[0] * m[5] - m[1] * m[4]) * z) *
      d
  }

  return (shape: Float32Array, amount: number) => {
    names.forEach((_, i) => {
      mats[i].multiplyMatrices(
        bones[slot[i]].matrixWorld,
        boneInverses[slot[i]],
      )
    })
    for (let r = 0; r < rows.length; r++) {
      const i = rows[r] * 3
      const x = rest[i] + shape[i],
        y = rest[i + 1] + shape[i + 1],
        z = rest[i + 2] + shape[i + 2]
      a.fill(0)
      for (let k = r * each; k < (r + 1) * each; k++)
        if (weights[k]) add(a, joints[k], weights[k] / 65535)
      for (let c = 0; c < 3; c++)
        p[c] = a[c * 4] * x + a[c * 4 + 1] * y + a[c * 4 + 2] * z + a[c * 4 + 3]
      b.fill(0)
      add(b, pelvis, 1)
      back(b, p[0] - b[3], p[1] - b[7], p[2] - b[11], q)
      for (let k = 0; k < 3; k++) {
        sample(q[0], q[1], q[2])
        const wl = read[1],
          wr = read[2]
        b.fill(0)
        add(b, pelvis, 1 - wl - wr)
        add(b, left, wl)
        add(b, right, wr)
        back(b, p[0] - b[3], p[1] - b[7], p[2] - b[11], q)
      }
      if (q.some((v, c) => v <= low[c] || v >= low[c] + (size[c] - 1) * step))
        continue
      // 布を戻し終える瞬間に、押し出しが急に切れないようにする。
      const deep = margin - sample(q[0], q[1], q[2])
      if (deep <= 0 || deep >= stop) continue
      const move =
        Math.min(deep, (most * (stop - deep)) / (stop - most)) *
        Math.min(1, amount * 3)
      const e = step * 0.75
      n[0] = sample(q[0] + e, q[1], q[2]) - sample(q[0] - e, q[1], q[2])
      n[1] = sample(q[0], q[1] + e, q[2]) - sample(q[0], q[1] - e, q[2])
      n[2] = sample(q[0], q[1], q[2] + e) - sample(q[0], q[1], q[2] - e)
      const s = move / Math.max(1e-9, Math.hypot(n[0], n[1], n[2]))
      for (let c = 0; c < 3; c++)
        p[c] = (b[c * 4] * n[0] + b[c * 4 + 1] * n[1] + b[c * 4 + 2] * n[2]) * s
      back(a, p[0], p[1], p[2], q)
      shape[i] += q[0]
      shape[i + 1] += q[1]
      shape[i + 2] += q[2]
    }
  }
}
