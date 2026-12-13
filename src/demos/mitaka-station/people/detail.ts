import * as T from 'three'

// 頂点そのものを作り直すと、関節の重みや衣服のしわまで複製が要る。
// 同じ格子に入る頂点の番号をまとめて、残った三角形だけを別の索引で描く。
const levels = new WeakMap<T.BufferGeometry, T.BufferGeometry[]>()
export function detail(
  mesh: T.SkinnedMesh,
  source: T.BufferGeometry,
  level: number,
) {
  if (!level || !source.index) return source
  let cache = levels.get(source)
  if (!cache) levels.set(source, (cache = []))
  if (cache[level]) return cache[level]
  const position = source.attributes.position
  const index = source.index.array
  const triangles: number[] = []
  const name = mesh.name.split('__').at(-1)
  if (name === 'HairCards') {
    // 短髪は細い帯の集まり。途中で切らず、束ごとの間隔を広げる。
    const uv = source.attributes.uv
    let strand = 0
    for (let i = 0; i < index.length; i += 6) {
      const a = index[i],
        b = index[i + 1],
        c = index[i + 2]
      if (Math.max(uv.getY(a), uv.getY(b), uv.getY(c)) > 0.98) strand++
      if (strand % [1, 4, 7, 14][level] === 0)
        for (let k = 0; k < 6; k++) triangles.push(index[i + k])
    }
  } else {
    const cell = [0, 0.005, 0.016, 0.033][level] * (name === 'Skin' ? 0.7 : 1)
    const groups = new Map<number, number>()
    const ids = new Uint32Array(position.count)
    for (let i = 0; i < position.count; i++) {
      const key =
        Math.round(position.getX(i) / cell) +
        2048 *
          (Math.round(position.getY(i) / cell) +
            2048 * Math.round(position.getZ(i) / cell))
      const first = groups.get(key)
      if (first === undefined) groups.set(key, i)
      ids[i] = first ?? i
    }
    for (let i = 0; i < index.length; i += 3) {
      const a = ids[index[i]],
        b = ids[index[i + 1]],
        c = ids[index[i + 2]]
      if (a !== b && b !== c && a !== c) triangles.push(a, b, c)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.attributes = source.attributes
  geometry.morphAttributes = source.morphAttributes
  geometry.morphTargetsRelative = source.morphTargetsRelative
  geometry.setIndex(triangles)
  cache[level] = geometry
  return geometry
}
