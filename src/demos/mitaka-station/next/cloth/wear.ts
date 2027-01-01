import { Matrix4, type SkinnedMesh } from 'three'
import type { Library } from './library'

// 粗い布を骨で動かし、パンツの外へ押し出す。位置はメッシュの座標で、骨だけで動かした plain と、
// 布の差を足して押し出した moved を返す。手順は scripts/mitaka-passenger/hero/cloth/envelope.py と同じ。
export function wear(library: Library, mesh: SkinnedMesh) {
  const { verts, rest, joints, weights, edge, lean, pants, hull, sleeve } =
    library
  const { turns, steps, low, high, axis, slope, reach, flat, again, each } =
    hull
  const { aside = 1 } = hull
  const { bones, boneInverses } = mesh.skeleton
  const slot = hull.names.map((name) => {
    const i = bones.findIndex((b) => b.name === name)
    if (i < 0) throw Error(`布を動かす骨がありません ${name}`)
    return i
  })
  const pelvis = hull.names.indexOf('pelvis')
  // 骨ごとに 3 行 4 列。
  const mats = new Float64Array(slot.length * 12)
  const m = new Matrix4(),
    home = new Matrix4()
  const plain = new Float32Array(verts * 3),
    moved = new Float32Array(verts * 3)
  const far = new Float64Array(turns * steps)
  const b = new Float64Array(12)
  // 輪切りごとの、重みの合計と中心。
  const rings = sleeve.girth.length
  const total = new Float64Array(rings),
    middle = new Float64Array(rings * 3),
    size = new Float64Array(rings)
  const tall = (high - low) / (steps - 1),
    wide = (Math.PI * 2) / turns
  // パンツの点ごとの、軸からの距離と、格子の上の位置。
  const points = pants.rest.length / 3
  const spot = new Float64Array(points * 3)
  // 先に値を付ける範囲（m）と、最小を探す範囲（目の数）。
  const near = Math.min(0.03, reach),
    span = 12
  const around = new Float64Array(turns * steps),
    lowest = new Float64Array(steps)

  function blend(js: Uint8Array, ws: Uint16Array, i: number) {
    b.fill(0)
    for (let k = i * each; k < (i + 1) * each; k++) {
      if (!ws[k]) continue
      const w = ws[k] / 65535,
        at = js[k] * 12
      for (let c = 0; c < 12; c++) b[c] += mats[at + c] * w
    }
  }

  // パンツの点から、腰の縦の軸のまわりの包みを作る。どの目も、点が付ける値のうち最大のものになる。
  function wrap(h: number[]) {
    far.fill(0)
    for (let i = 0; i < points; i++) {
      blend(pants.joints, pants.weights, i)
      const x = pants.rest[i * 3],
        y = pants.rest[i * 3 + 1],
        z = pants.rest[i * 3 + 2]
      const px = b[0] * x + b[1] * y + b[2] * z + b[3],
        py = b[4] * x + b[5] * y + b[6] * z + b[7],
        pz = b[8] * x + b[9] * y + b[10] * z + b[11]
      const qx = h[0] * px + h[4] * py + h[8] * pz + h[12],
        qy = h[1] * px + h[5] * py + h[9] * pz + h[13],
        qz = h[2] * px + h[6] * py + h[10] * pz + h[14] - axis
      spot[i * 3] = Math.hypot(qx, qz)
      spot[i * 3 + 1] = Math.atan2(qx, qz) / wide
      spot[i * 3 + 2] = (qy - low) / tall
      spread(i, near)
    }
    // 近くの目だけに付けた値の、まわりでの最小。これを超えられない遠い目は、次に広げるときに飛ばせる。
    for (let j = 0; j < steps; j++) {
      const row = j * turns
      let all = Infinity
      for (let k = 0; k < turns; k++) {
        all = Math.min(all, far[row + k])
        let least = Infinity
        for (let n = k - span; n <= k + span; n++)
          least = Math.min(least, far[row + ((n + turns) % turns)])
        around[row + k] = least
      }
      lowest[j] = all
    }
    for (let i = 0; i < points; i++) spread(i, reach, true)
  }

  // 1 つの点の値を、まわりの目に広げる。flat より離れると、傾き slope で下がる。
  function spread(i: number, limit: number, skip = false) {
    const r = spot[i * 3],
      u = spot[i * 3 + 1],
      v = spot[i * 3 + 2]
    const cell = Math.max(r * wide, 1e-6)
    const narrow = limit / cell + 0.5 <= span,
      middle = (Math.round(u) + turns) % turns
    const last = Math.min(steps - 1, Math.floor(v + limit / tall))
    for (let j = Math.max(0, Math.ceil(v - limit / tall)); j <= last; j++) {
      const row = j * turns,
        dy = (j - v) * tall
      let within = limit
      if (skip) {
        const least = narrow ? around[row + middle] : lowest[j]
        within = Math.min(limit, flat + (r - least) / slope + 1e-9)
      }
      const left = within * within - dy * dy
      if (within <= 0 || left <= 0) continue
      // 丸めで境目の目を落とさないよう少し広く取り、範囲の内か外かは距離で決める。
      const du = Math.min(
        turns / 2 - 1,
        limit / cell,
        Math.sqrt(left) / cell + 1e-9,
      )
      for (let k = Math.ceil(u - du); k <= u + du; k++) {
        const at = row + (k < 0 ? k + turns : k)
        if (far[at] >= r) continue
        const da = (k - u) * wide * r
        const gap = da * da + dy * dy
        if (gap >= limit * limit) continue
        const value = r - slope * Math.max(0, Math.sqrt(gap) - flat)
        if (value > far[at]) far[at] = value
      }
    }
  }

  // 細くなった袖を、輪切りの中心から広げる。前腕のひねりが違う収録を混ぜると、布どうしが打ち消し合って縮む。
  function fill(amount: number) {
    const { at, ring, along, girth } = sleeve
    total.fill(0)
    middle.fill(0)
    size.fill(0)
    for (let e = 0; e < at.length; e++) {
      const t = along[e * 2],
        p = at[e] * 3,
        i = ring[e]
      total[i] += 1 - t
      total[i + 1] += t
      for (let c = 0; c < 3; c++) {
        middle[i * 3 + c] += moved[p + c] * (1 - t)
        middle[i * 3 + 3 + c] += moved[p + c] * t
      }
    }
    for (let i = 0; i < rings; i++)
      for (let c = 0; c < 3; c++) middle[i * 3 + c] /= total[i]
    const away = (e: number, c: number) => {
      const t = along[e * 2],
        i = ring[e] * 3 + c
      return moved[at[e] * 3 + c] - middle[i] * (1 - t) - middle[i + 3] * t
    }
    for (let e = 0; e < at.length; e++) {
      const t = along[e * 2]
      const d = away(e, 0) ** 2 + away(e, 1) ** 2 + away(e, 2) ** 2
      size[ring[e]] += d * (1 - t)
      size[ring[e] + 1] += d * t
    }
    // ここから size は、輪切りごとに広げる割合。
    for (let i = 0; i < rings; i++)
      size[i] = Math.max(
        0,
        girth[i] / Math.max(Math.sqrt(size[i] / total[i]), 1e-6) - 1,
      )
    for (let e = 0; e < at.length; e++) {
      const t = along[e * 2],
        i = ring[e]
      const more =
        (size[i] * (1 - t) + size[i + 1] * t) * along[e * 2 + 1] * amount
      if (more > 0)
        for (let c = 0; c < 3; c++) moved[at[e] * 3 + c] += away(e, c) * more
    }
  }

  function push(h: number[], g: number[], clear: number) {
    for (let e = 0; e < edge.length; e++) {
      const i = edge[e] * 3
      const x = moved[i],
        y = moved[i + 1],
        z = moved[i + 2]
      const sx = h[0] * x + h[4] * y + h[8] * z + h[12],
        qy = h[1] * x + h[5] * y + h[9] * z + h[13],
        sz = h[2] * x + h[6] * y + h[10] * z + h[14] - axis
      const v = Math.min(steps - 1.001, Math.max(0, (qy - low) / tall))
      const iv = Math.floor(v),
        t = v - iv,
        row = iv * turns
      let qx = sx,
        qz = sz
      // 軸の近くでは押す向きが 1 コマで大きく回るので、裁断の向きを混ぜる。そのままでは押したあとの角度がずれて、
      // 腿の縁で中に残る。1 回押すと軸から離れるので、2 回目は混ぜる量を減らして読み直す。
      for (const part of [1, again]) {
        let dx = qx + lean[e * 3] * part,
          dz = qz + lean[e * 3 + 1] * part
        const l = Math.max(Math.hypot(dx, dz), 1e-6)
        dx /= l
        dz /= l
        const u = Math.atan2(dx, dz) / wide + turns
        const iu = Math.floor(u),
          s = u - iu,
          a = iu % turns,
          n = (iu + 1) % turns
        const edgeAt =
          (far[row + a] * (1 - s) + far[row + n] * s) * (1 - t) +
          (far[row + turns + a] * (1 - s) + far[row + turns + n] * s) * t
        const deep = edgeAt + lean[e * 3 + 2] - (qx * dx + qz * dz)
        if (deep <= 0) continue
        // 重なった布の順番を保つため、深いものほど少しだけ内側に残す。
        // 前では、放射状に押すと前端の角が横へずれて斜めに欠けるので、横へ動かす量を減らす。
        const side = dx * (1 - (1 - aside) * Math.max(0, dz))
        const move =
          (deep - 0.1 * Math.min(deep, 0.04)) /
          Math.max(side * dx + dz * dz, 0.5)
        qx += side * move
        qz += dz * move
      }
      const mx = (qx - sx) * clear,
        mz = (qz - sz) * clear
      moved[i] += g[0] * mx + g[8] * mz
      moved[i + 1] += g[1] * mx + g[9] * mz
      moved[i + 2] += g[2] * mx + g[10] * mz
    }
  }

  return {
    plain,
    moved,
    // amount は布を効かせる割合、clear は押し出す割合。
    update(shape: Float32Array, amount: number, clear: number) {
      slot.forEach((s, i) => {
        m.multiplyMatrices(mesh.bindMatrixInverse, bones[s].matrixWorld)
        m.multiply(boneInverses[s]).multiply(mesh.bindMatrix)
        const e = m.elements
        for (let r = 0; r < 3; r++)
          for (let c = 0; c < 4; c++) mats[i * 12 + r * 4 + c] = e[c * 4 + r]
        if (i === pelvis) home.copy(m)
      })
      for (let i = 0; i < verts; i++) {
        blend(joints, weights, i)
        const o = i * 3
        const x = rest[o],
          y = rest[o + 1],
          z = rest[o + 2]
        const dx = shape[o],
          dy = shape[o + 1],
          dz = shape[o + 2]
        for (let r = 0; r < 3; r++) {
          const c = r * 4
          const p = b[c] * x + b[c + 1] * y + b[c + 2] * z + b[c + 3]
          plain[o + r] = p
          moved[o + r] = p + b[c] * dx + b[c + 1] * dy + b[c + 2] * dz
        }
      }
      if (rings) fill(amount)
      if (clear <= 0 || !edge.length) return
      const out = home.elements.slice()
      const back = home.invert().elements
      wrap(back)
      push(back, out, clear)
    },
  }
}
