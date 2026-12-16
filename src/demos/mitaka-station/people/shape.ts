import * as T from 'three'
import type { Grid } from './outfit'

// 書き出し側の配列は末尾から座標成分、Z、Y、X の順に変化する。
export function bodyShape(grid: Grid, values: Float32Array) {
  const { lower, upper, count } = grid
  const [nx, ny, nz] = count
  if (values.length !== nx * ny * nz * 3) throw new Error('Invalid shape grid')
  const scale = count.map((n, i) => (n - 1) / (upper[i] - lower[i]))
  // 体格を変える格子の上下には変位がない。髪や顔の大半は補間も複製も要らない。
  let low = ny,
    high = -1
  for (let i = 0; i < values.length; i += 3) {
    if (!values[i] && !values[i + 1] && !values[i + 2]) continue
    const layer = Math.floor(i / (3 * nz)) % ny
    low = Math.min(low, layer)
    high = Math.max(high, layer)
  }
  const from = lower[1] + (low - 1) / scale[1],
    to = lower[1] + (high + 1) / scale[1]
  function deform(point: T.Vector3) {
    const x = (point.x - lower[0]) * scale[0],
      y = (point.y - lower[1]) * scale[1],
      z = (point.z - lower[2]) * scale[2]
    if (x < 0 || x > nx - 1 || y < 0 || y > ny - 1 || z < 0 || z > nz - 1)
      return
    const i = Math.min(Math.floor(x), nx - 2),
      j = Math.min(Math.floor(y), ny - 2),
      k = Math.min(Math.floor(z), nz - 2)
    const fx = x - i,
      fy = y - j,
      fz = z - k
    for (let dx = 0; dx <= 1; dx++) {
      for (let dy = 0; dy <= 1; dy++) {
        const base = 3 * (((i + dx) * ny + j + dy) * nz + k)
        const w = (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy)
        point.x += w * ((1 - fz) * values[base] + fz * values[base + 3])
        point.y += w * ((1 - fz) * values[base + 1] + fz * values[base + 4])
        point.z += w * ((1 - fz) * values[base + 2] + fz * values[base + 5])
      }
    }
  }
  const cache = new Map<T.BufferGeometry, T.BufferGeometry>()
  function apply(source: T.BufferGeometry) {
    const existing = cache.get(source)
    if (existing) return existing
    if (
      low > high ||
      (source.boundingBox &&
        (source.boundingBox.min.y > to || source.boundingBox.max.y < from))
    )
      return source
    const position = source.getAttribute('position')
    const point = new T.Vector3(),
      moved = new T.Vector3(),
      target = new T.Vector3()
    let result: T.BufferGeometry | undefined
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) < from || position.getY(i) > to) continue
      point.fromBufferAttribute(position, i)
      moved.copy(point)
      deform(moved)
      if (point.distanceToSquared(moved) < 1e-14) continue
      result ??= source.clone()
      result.attributes.position.setXYZ(i, moved.x, moved.y, moved.z)
      // 膝・肘の補正形状にも同じ変形を通してから差分に戻す。
      for (const attr of result.morphAttributes.position ?? []) {
        target.fromBufferAttribute(attr, i)
        if (source.morphTargetsRelative) target.add(point)
        deform(target)
        if (source.morphTargetsRelative) target.sub(moved)
        attr.setXYZ(i, target.x, target.y, target.z)
      }
    }
    if (result) {
      // 元の面の法線を保つ。縮退した縫い代の面から再計算すると長さ 0 の法線になる。
      const normals = source.getAttribute('normal')
      const changed = result.getAttribute('normal')
      const tangent = new T.Vector3(),
        bitangent = new T.Vector3(),
        n = new T.Vector3()
      const axis = new T.Vector3()
      for (let i = 0; i < position.count; i++) {
        if (position.getY(i) < from || position.getY(i) > to) continue
        point.fromBufferAttribute(position, i)
        moved.fromBufferAttribute(result.attributes.position, i)
        if (point.distanceToSquared(moved) < 1e-14) continue
        n.fromBufferAttribute(normals, i)
        axis.set(0, 1, 0)
        if (Math.abs(n.y) > 0.85) axis.set(1, 0, 0)
        tangent.crossVectors(axis, n).normalize()
        bitangent.crossVectors(n, tangent)
        for (const edge of [tangent, bitangent]) {
          edge.multiplyScalar(0.001).add(point)
          deform(edge)
          edge.sub(moved)
        }
        n.crossVectors(tangent, bitangent)
        if (n.lengthSq() > 1e-16) {
          n.normalize()
          changed.setXYZ(i, n.x, n.y, n.z)
        }
      }
      result.computeBoundingSphere()
      result.computeBoundingBox()
    }
    cache.set(source, result ?? source)
    return result ?? source
  }
  return {
    apply,
    dispose() {
      for (const [source, result] of cache)
        if (source !== result) result.dispose()
      cache.clear()
    },
  }
}
