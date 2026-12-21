import * as T from 'three'

// 下毛は頭皮を覆う一枚の面。ほかの束は二つの三角形で一段を作り、
// V が根元の 0.996 から毛先の 0.09 へ下がる。頂点番号は圧縮のたびに変わりうる。
function combedHair(
  uv: T.BufferAttribute | T.InterleavedBufferAttribute,
  index: T.TypedArray,
  bob: boolean,
  level: number,
  triangles: number[],
) {
  const root = (i: number) =>
    Math.max(uv.getY(index[i]), uv.getY(index[i + 1]), uv.getY(index[i + 2]))
  const stride = [2, 2, 3, 5][level] * 6
  let strand = 0
  let left = 0,
    right = 0
  function edge(i: number, top: boolean) {
    const v = root(i)
    for (let j = i; j < i + 6; j++) {
      const id = index[j]
      if ((uv.getY(id) === v) !== top) continue
      if ((uv.getX(id) * 8) % 1 < 0.5) left = id
      else right = id
    }
  }
  let i = 0
  while (i < index.length) {
    const tile = Math.floor(8 * uv.getX(index[i]))
    if (tile === 4) {
      triangles.push(index[i], index[i + 1], index[i + 2])
      i += 3
      continue
    }
    const first = i
    do {
      i += 6
    } while (i < index.length && root(i) < 0.98)
    // ボブの内側は26段で、各4列の末尾だけが浮き毛。地肌を覆う束は減らさない。
    const inner = bob && i - first === 26 * 6 && tile % 4 !== 3
    if (++strand % [1, 4, 7, 14][level] && !inner) continue
    if (level < 2 && i - first < 8 * 6) {
      for (let j = first; j < i; j++) triangles.push(index[j])
      continue
    }
    // 画面上で一画素より小さくなる段は、束の幅と両端を残してつなぐ。
    edge(first, true)
    for (let j = first; j < i; j += stride) {
      const a = left,
        b = right
      edge(Math.min(i, j + stride) - 6, false)
      triangles.push(a, left, right, a, right, b)
    }
  }
}

// 頂点そのものを作り直すと、関節の重みや衣服のしわまで複製が要る。
// 同じ格子に入る頂点の番号をまとめて、残った三角形だけを別の索引で描く。
const levels = new WeakMap<T.BufferGeometry, T.BufferGeometry[]>()
export function detail(
  mesh: T.SkinnedMesh,
  source: T.BufferGeometry,
  level: number,
  simplifyHead = false,
) {
  // 近景と中景の間では、細分割の密な肌を約 1 mm の格子にまとめ、
  // 長い髪は束を減らさずにたわみを表す段を減らす。
  const useGrid = !level && simplifyHead
  if ((!level && !useGrid) || !source.index) return source
  const key = useGrid ? 4 : level
  let cache = levels.get(source)
  if (!cache) levels.set(source, (cache = []))
  if (cache[key]) return cache[key]
  const position = source.attributes.position
  const index = source.index.array
  const triangles: number[] = []
  const name = mesh.name.split('__').at(-1)
  if (name === 'HairCards') {
    const bundle = source.getAttribute('_bundle')
    if (!bundle) {
      combedHair(
        source.attributes.uv,
        index,
        mesh.name.includes('__bob__'),
        level,
        triangles,
      )
    } else {
      // 専用モデルは根の V がタイルごとに異なる。番号で束を選ぶ。
      for (let i = 0; i < index.length; i += 3) {
        if (bundle.getX(index[i]) % [1, 2, 4, 8][level] === 0)
          triangles.push(index[i], index[i + 1], index[i + 2])
      }
    }
  } else {
    // 顔の細い面は服と同じ格子でまとめると、目や眉の三角形が全てつぶれる。
    const facial = name === 'Eye' || name === 'Brow' || name === 'Lid'
    const cell = useGrid
      ? 0.00108
      : facial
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
  cache[key] = geometry
  return geometry
}
