// Blender の GLB から、頂点を分けてある法線と UV の継ぎ目を保って書き出す。
import assert from 'node:assert/strict'
import { MeshoptSimplifier } from 'meshoptimizer'
import { BufferAttribute, BufferGeometry, Vector2, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// 新しい三角形で面が裏返ったり UV が潰れたりする場合は、その周りを再び細かくする。
// 3D と UV の 2 本の辺からグラム行列を作り、どの方向も 1 m に 1024 画素あるか調べる。
function protect(g, indices, density, locked) {
  const { position, normal, uv } = g.attributes
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    n = new Vector3(),
    tmp = new Vector3()
  const st = new Vector2(),
    u = new Vector2(),
    v = new Vector2()
  let bad = 0
  for (let i = 0; i < indices.length; i += 3) {
    const x = indices[i],
      y = indices[i + 1],
      z = indices[i + 2]
    a.fromBufferAttribute(position, x)
    b.fromBufferAttribute(position, y).sub(a)
    c.fromBufferAttribute(position, z).sub(a)
    st.fromBufferAttribute(uv, x)
    u.fromBufferAttribute(uv, y).sub(st)
    v.fromBufferAttribute(uv, z).sub(st)
    const line = u.lengthSq() - b.lengthSq() * density
    const side = v.lengthSq() - c.lengthSq() * density
    const shear = u.dot(v) - b.dot(c) * density
    n.fromBufferAttribute(normal, x)
      .add(tmp.fromBufferAttribute(normal, y))
      .add(tmp.fromBufferAttribute(normal, z))
    a.crossVectors(b, c)
    if (
      line >= 0 &&
      side >= 0 &&
      line * side >= shear * shear &&
      a.lengthSq() > 1e-24 &&
      a.dot(n) > a.length() * 0.004
    )
      continue
    locked[x] = locked[y] = locked[z] = 1
    bad++
  }
  return bad
}

function lockNeighbors(indices, source, locked) {
  for (let i = 0; i < indices.length; i += 3) {
    const x = indices[i],
      y = indices[i + 1],
      z = indices[i + 2]
    if (source[x] || source[y] || source[z])
      locked[x] = locked[y] = locked[z] = 1
  }
}

// 近くで光を反射する平板や読取部を避け、繰り返し配置した小さな曲面だけを対象にする。
// 数値は meshoptimizer に渡す実寸（m）の誤差の目安。細長い留め具と惣菜の
// 下地では、三角形の大きさをそろえるより、細い筋の向きを優先する。
function settings(assembly, mat, kind) {
  if (assembly === 'PlatformDots' && mat === 'TactileDot')
    return { error: 0.00055 }
  if (
    (assembly === 'TrackSleeper' && mat === 'Rust') ||
    /^Bed\d+$/.test(assembly)
  )
    return { error: 0.00013, regularize: false }
  if (assembly.startsWith('Bun')) return { error: 0.00035 }
  if (kind === 'crust' || kind === 'greens' || assembly === 'TwistBag')
    return { error: 0.00045 }
}

function simplify(g, scale, pixels, { error, regularize = true }) {
  const { position, normal, uv, color } = g.attributes
  // 同じ距離の移動でも、法線、模様の位置、焼き込んだ遮蔽の差が小さい辺を優先する。
  const weights = [0.0012, 0.0012, 0.0012, 0.07, 0.07, 0.003]
  const attributes = new Float32Array(position.count * weights.length)
  for (let i = 0; i < position.count; i++) {
    const j = i * weights.length
    attributes[j] = normal.getX(i)
    attributes[j + 1] = normal.getY(i)
    attributes[j + 2] = normal.getZ(i)
    attributes[j + 3] = uv.getX(i)
    attributes[j + 4] = uv.getY(i)
    attributes[j + 5] = color.getX(i)
  }
  const flags = ['ErrorAbsolute', 'LockBorder']
  if (regularize) flags.push('Regularize')
  const locked = new Uint8Array(position.count)
  const original = new Uint32Array(g.index.array)
  const density = ((1024 * scale) / pixels) ** 2
  // まず問題があった面の一周だけを残す。それで直らないときは範囲を広げ、
  // 最後まで条件に合わない部材には元のメッシュを使う。
  for (let pass = 0; pass < 12; pass++) {
    const [indices] = MeshoptSimplifier.simplifyWithAttributes(
      original,
      position.array,
      3,
      attributes,
      weights.length,
      weights,
      locked,
      3,
      error / scale,
      flags,
    )
    if (!indices.length || indices.length === g.index.count) return
    const adjacent = new Uint8Array(locked.length)
    if (!protect(g, indices, density, adjacent)) return compact(g, indices)
    for (let step = 6; step < pass; step++)
      lockNeighbors(original, adjacent.slice(), adjacent)
    lockNeighbors(original, adjacent, locked)
  }
}

function compact(g, indices) {
  const [remap, count] = MeshoptSimplifier.compactMesh(indices)
  for (const [key, attr] of Object.entries(g.attributes)) {
    const { array, itemSize, normalized } = attr
    const compact = new array.constructor(count * itemSize)
    for (let i = 0; i < remap.length; i++) {
      const dest = remap[i]
      if (dest >= count) continue
      for (let j = 0; j < itemSize; j++)
        compact[dest * itemSize + j] = array[i * itemSize + j]
    }
    g.setAttribute(key, new BufferAttribute(compact, itemSize, normalized))
  }
  g.setIndex(
    new BufferAttribute(count < 65535 ? new Uint16Array(indices) : indices, 1),
  )
}

// ごく離れた部材までまとめると、画角の端に一つ見えるだけで全部を描くことになる。
function batch(node, material, surface, copies, box) {
  if (copies || surface.alpha < 1 || ['Glass', 'Frost'].includes(material))
    return node.name
  const cell = (axis) => Math.round((box.min[axis] + box.max[axis]) / 2 / 12)
  return [material, cell('x'), cell('z')].join('/')
}

export async function geometry(
  doc,
  views,
  instances,
  surfaces,
  readMap,
  place,
) {
  await MeshoptSimplifier.ready
  const source = doc.accessors
  const inputs = views.slice()
  const nodes = doc.nodes
  const meshes = doc.meshes
  function read(id, dim) {
    const a = source[id]
    assert(!a.byteOffset && !doc.bufferViews[a.bufferView].byteStride)
    const bytes = inputs[a.bufferView]
    const Type = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[
      a.componentType
    ]
    return new BufferAttribute(
      new Type(bytes.buffer, bytes.byteOffset, a.count * dim),
      dim,
      a.normalized,
    )
  }
  const sizes = new Map()
  const batches = new Map()
  for (const node of nodes) {
    const mesh = meshes[node.mesh]
    assert(
      mesh.primitives.length === 1 &&
        !node.matrix &&
        !node.rotation &&
        !node.scale &&
        !node.translation,
    )
    const p = mesh.primitives[0]
    const g = new BufferGeometry()
    g.setIndex(read(p.indices, 1))
    g.setAttribute('position', read(p.attributes.POSITION, 3))
    g.setAttribute('normal', read(p.attributes.NORMAL, 3))
    g.setAttribute('uv', read(p.attributes.TEXCOORD_0, 2))
    g.setAttribute('color', read(p.attributes.COLOR_0, 4))
    // 簡略化前の接線を使い、法線マップが参照する磨き目の向きを変えない。
    g.computeTangents()
    const tangent = g.getAttribute('tangent').array
    for (let i = 0; i < tangent.length; i += 4) {
      const size = Math.hypot(tangent[i], tangent[i + 1], tangent[i + 2])
      assert(Math.abs(size - 1) < 0.0001, mesh.name)
    }
    const assembly = node.extras.assembly
    const copies = instances[assembly]
    const scale =
      copies?.reduce((s, r) => Math.max(s, r[7], r[8], r[9]), 0) ?? 1
    const mat = doc.materials[p.material].name
    const { kind, skin } = surfaces[mat]
    const options = settings(assembly, mat, kind)
    if (copies && kind === skin && options) {
      if (!sizes.has(kind)) {
        const raw = readMap(`maps/${skin}-normal.ktx2`)
        sizes.set(kind, Math.min(raw.readUInt32LE(20), raw.readUInt32LE(24)))
      }
      simplify(g, scale, sizes.get(kind), options)
    }
    g.computeBoundingBox()
    const key =
      place === 'atrium'
        ? node.name
        : batch(node, mat, surfaces[mat], copies, g.boundingBox)
    // 複数の材質にまたがる辺を同じ座標系で照合する。吹き抜けの可動部分は
    // シェーダーが組み立て名を参照するため、区別を保ったままにする。
    if (place !== 'atrium' && !copies) node.extras.assembly = 'Static'
    if (!batches.has(key)) batches.set(key, { node, mesh, parts: [] })
    batches.get(key).parts.push(g)
  }
  doc.nodes = []
  doc.meshes = []
  doc.accessors = []
  doc.bufferViews = []
  views.length = 0
  function write(attr, bounds) {
    const { array, count, itemSize, normalized } = attr
    const bufferView =
      views.push(
        Buffer.from(array.buffer, array.byteOffset, array.byteLength),
      ) - 1
    doc.bufferViews.push({
      buffer: 0,
      byteLength: array.byteLength,
      target: itemSize === 1 ? 34963 : 34962,
    })
    return (
      doc.accessors.push({
        bufferView,
        componentType:
          array instanceof Float32Array
            ? 5126
            : array instanceof Uint16Array
              ? 5123
              : 5125,
        count,
        type: itemSize === 1 ? 'SCALAR' : `VEC${itemSize}`,
        normalized: normalized || undefined,
        min: bounds?.min.toArray(),
        max: bounds?.max.toArray(),
      }) - 1
    )
  }
  for (const { node, mesh, parts } of batches.values()) {
    const g = parts.length === 1 ? parts[0] : mergeGeometries(parts)
    const p = mesh.primitives[0]
    const a = g.attributes
    g.computeBoundingBox()
    p.indices = write(g.index)
    p.attributes = {
      POSITION: write(a.position, g.boundingBox),
      NORMAL: write(a.normal),
      TEXCOORD_0: write(a.uv),
      COLOR_0: write(a.color),
      TANGENT: write(a.tangent),
    }
    node.mesh = doc.meshes.push(mesh) - 1
    doc.nodes.push(node)
  }
}
