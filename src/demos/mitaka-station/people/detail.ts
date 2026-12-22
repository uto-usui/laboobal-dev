import * as T from 'three'

// 下毛は頭皮を覆う一枚の面。ほかの束は二つの三角形で一段を作り、
// V が根元の 0.996 から毛先の 0.09 へ下がる。頂点番号は圧縮のたびに変わりうる。
function combedHair(
  position: T.BufferAttribute | T.InterleavedBufferAttribute,
  uv: T.BufferAttribute | T.InterleavedBufferAttribute,
  index: T.TypedArray,
  level: number,
  triangles: number[],
) {
  const root = (i: number) =>
    Math.max(uv.getY(index[i]), uv.getY(index[i + 1]), uv.getY(index[i + 2]))
  // 0 列目は輪郭を支える芯。2・6 列目の細い房と 3・7 列目の
  // 浮き毛を先に減らし、髪型や毛束を作った順番に依存させない。
  const step = [
    [1, 1, 3, 6],
    [1, 7, 13, 23],
    [2, 11, 21, 39],
    [4, 21, 43, 71],
  ][level]
  const stride = [3, 4, 6, 8][level]
  const strands = [0, 0, 0, 0]
  // 4.4 m から先では、頭に沿って敷いた下毛も一画素程度の格子にまとめる。
  const scalp = new Map<number, number>()
  function base(id: number) {
    if (!level) return id
    const scale = level === 1 ? 91 : level === 2 ? 57 : 35
    const cell =
      Math.round(position.getX(id) * scale) +
      64 * Math.round(position.getY(id) * scale) +
      4096 * Math.round(position.getZ(id) * scale)
    const prev = scalp.get(cell)
    if (prev !== undefined) return prev
    scalp.set(cell, id)
    return id
  }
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
      const a = base(index[i]),
        b = base(index[i + 1]),
        c = base(index[i + 2])
      if (a !== b && a !== c && b !== c) triangles.push(a, b, c)
      i += 3
      continue
    }
    const first = i
    do {
      i += 6
    } while (i < index.length && root(i) < 0.98)
    const kind = tile % 4
    if (strands[kind]++ % step[kind]) continue
    // 束の密度と両端を保ち、細い房では途中の段をまとめる。
    // 近くで輪郭を支える芯、短い産毛、長く巻く房には曲がり方を残す。
    const segments = (i - first) / 6
    const curved = kind === 0 || segments <= 6 || (kind === 1 && segments > 17)
    const stepSize = (!level && curved ? 2 : stride) * 6
    edge(first, true)
    for (let j = first; j < i; j += stepSize) {
      const a = left,
        b = right
      edge(Math.min(i, j + stepSize) - 6, false)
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
  // 近景と中景の間では、肌の細分割を 1.8 mm の格子にまとめる。
  // 髪は芯と表面の束を全て残し、細い毛から減らす。
  const useGrid = !level && simplifyHead
  if ((!level && !useGrid) || !source.index) return source
  const key = useGrid ? 4 : level
  let cache = levels.get(source)
  if (!cache) {
    const shapes: T.BufferGeometry[] = []
    levels.set(source, shapes)
    source.addEventListener('dispose', () => {
      for (const item of shapes) item?.dispose()
      levels.delete(source)
    })
    cache = shapes
  }
  if (cache[key]) return cache[key]
  const position = source.attributes.position
  const index = source.index.array
  const triangles: number[] = []
  const name = mesh.name.split('__').at(-1)
  if (name === 'HairCards') {
    const bundle = source.getAttribute('_bundle')
    if (!bundle) {
      combedHair(position, source.attributes.uv, index, level, triangles)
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
    // 専用モデルは頬やまぶたの分割が違うため、元の格子を保つ。
    const crowd =
      (mesh.material as T.MeshStandardMaterial).defines?.CROWD_SKIN === 1
    const cell = useGrid
      ? 0.0018
      : facial
        ? [0, 0.002, 0.0035, 0.006][level]
        : [0, 0.005, 0.016, 0.033][level] *
          (name === 'Skin' ? (crowd ? 0.82 : 0.7) : 1)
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

// 下毛と太い芯を先に描いて深度を決め、外側の毛だけを服や地肌に重ねる。
// 書き出し時も距離を変えたときも、この順番は保つ。
const layers = new WeakMap<
  T.BufferGeometry,
  [T.BufferGeometry, T.BufferGeometry]
>()
export function hairLayers(source: T.BufferGeometry) {
  const saved = layers.get(source)
  if (saved) return saved
  const index = source.index!
  const uv = source.attributes.uv
  let offset = 0
  while (
    offset < index.count &&
    Math.floor(uv.getX(index.getX(offset)) * 8) % 4 === 0
  )
    offset += 3
  function part(start: number, count: number) {
    const group = new T.BufferGeometry()
    group.attributes = source.attributes
    group.setIndex(index)
    group.setDrawRange(start, count)
    return group
  }
  const pair: [T.BufferGeometry, T.BufferGeometry] = [
    part(0, offset),
    part(offset, index.count - offset),
  ]
  source.addEventListener('dispose', () => {
    pair[0].dispose()
    pair[1].dispose()
    layers.delete(source)
  })
  layers.set(source, pair)
  return pair
}
