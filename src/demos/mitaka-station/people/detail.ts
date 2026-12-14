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
    const bundle = source.getAttribute('_bundle')
    const uv = source.attributes.uv
    const bob = mesh.name.includes('__bob__')
    let strand = 0
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i],
        b = index[i + 1],
        c = index[i + 2]
      // 主人公のカードは根のVがタイルごとに異なる。束単位で残し、面の途中で切らない。
      if (bundle) {
        if (bundle.getX(a) % [1, 2, 4, 8][level] === 0) triangles.push(a, b, c)
        continue
      }
      const va = uv.getY(a),
        vb = uv.getY(b),
        vc = uv.getY(c)
      const root = Math.max(va, vb, vc)
      if (i % 6 === 0 && root > 0.98) strand++
      if (strand % [1, 4, 7, 14][level] !== 0) {
        // ボブの長い束は頭頂から毛先まで26段。地肌を覆う帯は残し、浮いた細い毛だけ減らす。
        // アトラスは濃淡2組、各4列の末尾が細い毛。圧縮後も頂点番号によらず判別する。
        if (
          !bob ||
          root - Math.min(va, vb, vc) > 0.05 ||
          Math.floor(uv.getX(a) * 8) % 4 === 3
        )
          continue
      }
      triangles.push(a, b, c)
    }
  } else {
    // 顔の細い面は服と同じ格子でまとめると、目や眉の三角形が全てつぶれる。
    const facial = name === 'Eye' || name === 'Brow' || name === 'Lid'
    const cell = facial
      ? [0, 0.002, 0.0035, 0.006][level]
      : [0, 0.005, 0.016, 0.033][level] * (name === 'Skin' ? 0.7 : 1)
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
