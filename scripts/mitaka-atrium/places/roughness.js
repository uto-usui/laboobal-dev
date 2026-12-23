import * as T from 'three'

// 小さな面取りが多いので、頂点数で比べると磨き目のある広い面の影響が消えてしまう。
function distribution({ index, attributes: { position, uv } }) {
  const ids = index.array
  const cumulative = new Float64Array(ids.length / 3)
  const a = new T.Vector3()
  const b = new T.Vector3()
  const c = new T.Vector3()
  let area = 0
  for (let i = 0; i < ids.length; i += 3) {
    a.fromBufferAttribute(position, ids[i])
    b.fromBufferAttribute(position, ids[i + 1])
    c.fromBufferAttribute(position, ids[i + 2])
    area += b.sub(a).cross(c.sub(a)).length() * 0.5
    cumulative[i / 3] = area
  }
  return { area, cumulative, ids, uv }
}

function sample(parts, { width, height, pixels }, repeat) {
  const total = parts.reduce((s, part) => s + part.area, 0)
  if (!(total > 0)) throw new Error('検査対象の面積が 0 です')
  const count = 24576
  let part = 0
  let offset = 0
  let tri = 0
  let sum = 0
  let square = 0
  for (let i = 0; i < count; i++) {
    const distance = ((i + 0.5) / count) * total
    while (offset + parts[part].area < distance) {
      offset += parts[part++].area
      tri = 0
    }
    const { cumulative, ids, uv } = parts[part]
    while (offset + cumulative[tri] < distance) tri++
    const a = ids[3 * tri]
    const b = ids[3 * tri + 1]
    const c = ids[3 * tri + 2]
    // R2 列から三角形内の一様な点を選び、シェーダーと同じ繰り返しで最上位のテクセルを読む。
    const p = Math.sqrt(((i + 0.5) * 0.7548776662466927) % 1)
    const q = ((i + 0.5) * 0.5698402909980532) % 1
    const u =
      (uv.getX(a) * (1 - p) + uv.getX(b) * p * (1 - q) + uv.getX(c) * p * q) *
      repeat.x
    const v =
      (uv.getY(a) * (1 - p) + uv.getY(b) * p * (1 - q) + uv.getY(c) * p * q) *
      repeat.y
    const x = Math.floor((u - Math.floor(u)) * width)
    const y = Math.floor((v - Math.floor(v)) * height)
    const value = T.MathUtils.clamp(
      pixels[(y * width + x) * 4 + 1] / 255,
      0.116,
      0.94,
    )
    sum += value
    square += value * value
  }
  return Math.sqrt(square / count - (sum / count) ** 2)
}

// 複製は同じ UV を使うので、元のメッシュを材質ごとに集計する。
export function roughnessOnSurface(group) {
  const byMaterial = new Map()
  group.traverse((node) => {
    if (!node.isMesh) return
    const key = node.material.name
    if (!byMaterial.has(key)) byMaterial.set(key, [])
    byMaterial.get(key).push(node.geometry)
  })
  return (material, map) =>
    sample(
      byMaterial.get(material.name).map(distribution),
      map,
      material.uniforms.repeatDetail.value,
    )
}
