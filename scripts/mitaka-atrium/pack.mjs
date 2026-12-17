// Blender の頂点順を保ち、KTX2 と繰り返し使う部材の変換を GLB に格納する。
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { MeshoptEncoder } from 'meshoptimizer'
import { BufferAttribute, BufferGeometry } from 'three'
import { beltPath, pitch } from '../../src/demos/mitaka-station/belt.ts'
import layout from '../../src/demos/mitaka-station/atrium-layout.json' with {
  type: 'json',
}
import { glb, pack } from '../mitaka-passenger/packing.mjs'

const place = process.argv[2] ?? 'atrium'
const root = `.work/${place}`
const read = (path) => readFileSync(`${root}/${path}`)
const original = read(`raw/${place}.glb`)
const end = 20 + original.readUInt32LE(12)
const doc = JSON.parse(original.toString('utf8', 20, end))
const instances = JSON.parse(read('instances.json'))
const surfaces = JSON.parse(read('materials.json'))
const ext = 'EXT_meshopt_compression',
  basis = 'KHR_texture_basisu',
  inst = 'EXT_mesh_gpu_instancing'
doc.extensionsUsed = [ext, basis, inst, 'KHR_mesh_quantization']
doc.extensionsRequired = [...doc.extensionsUsed]
const binary = pack()
const views = doc.bufferViews.map((v) =>
  original.subarray(
    end + 8 + (v.byteOffset ?? 0),
    end + 8 + (v.byteOffset ?? 0) + v.byteLength,
  ),
)
if (place === 'atrium') {
  const { entrance } = layout
  const belt = beltPath(entrance.rise, entrance.flat)
  // glTF ビューアで開いたときも、上下の踏段が水平方向を向くようにする。
  instances.Treads = []
  for (const side of [-1, 1]) {
    for (let i = 0; i < Math.ceil(belt.length / pitch); i++) {
      const { x, y } = belt.floor(i * pitch)
      instances.Treads.push([
        entrance.x + belt.span - x,
        layout.floor + y + 0.015,
        entrance.z + (side * entrance.distance) / 2,
        0,
        0,
        0,
        1,
        1,
        1,
        1,
        1,
        1,
        1,
      ])
    }
  }
}
const byGroup = new Map()
function attribute(array, dim) {
  const bufferView =
    doc.bufferViews.push({
      buffer: 0,
      byteLength: array.byteLength,
      target: 34962,
    }) - 1
  views.push(Buffer.from(array.buffer))
  return (
    doc.accessors.push({
      bufferView,
      componentType: 5126,
      count: array.length / dim,
      type: `VEC${dim}`,
    }) - 1
  )
}
for (const node of doc.nodes) {
  const name = node.extras.assembly
  const rows = instances[name]
  if (!rows) continue
  if (!byGroup.has(name)) {
    const field = (i, j) =>
      attribute(new Float32Array(rows.flatMap((row) => row.slice(i, j))), j - i)
    byGroup.set(name, {
      TRANSLATION: field(0, 3),
      ROTATION: field(3, 7),
      SCALE: field(7, 10),
      _COLOR_0: field(10, 13),
    })
  }
  node.extensions = { [inst]: { attributes: byGroup.get(name) } }
}

// Blender の並列処理で接線の下位ビットが揺れるため、UV を分けた後の三角形順で求める。
function coordinates(id, dim) {
  const a = doc.accessors[id]
  const bytes = views[a.bufferView]
  const Type = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[
    a.componentType
  ]
  return new BufferAttribute(
    new Type(bytes.buffer, bytes.byteOffset, a.count * dim),
    dim,
  )
}
for (const mesh of doc.meshes)
  for (const p of mesh.primitives) {
    const g = new BufferGeometry()
    g.setIndex(coordinates(p.indices, 1))
    g.setAttribute('position', coordinates(p.attributes.POSITION, 3))
    g.setAttribute('normal', coordinates(p.attributes.NORMAL, 3))
    g.setAttribute('uv', coordinates(p.attributes.TEXCOORD_0, 2))
    g.computeTangents()
    const tangent = g.getAttribute('tangent').array
    for (let i = 0; i < tangent.length; i += 4) {
      const size = Math.hypot(tangent[i], tangent[i + 1], tangent[i + 2])
      assert(Math.abs(size - 1) < 0.0001, mesh.name)
    }
    p.attributes.TANGENT = attribute(tangent, 4)
  }
await MeshoptEncoder.ready
// 小さな面取りの法線は乗客の GLB と同じ 16 ビットの八面体表現にする。
const slots = new Map()
for (const mesh of doc.meshes)
  for (const p of mesh.primitives) {
    assert(Number.isInteger(p.attributes.TANGENT))
    for (const [name, id] of Object.entries(p.attributes))
      slots.set(doc.accessors[id].bufferView, name)
  }
let decoded = 0
for (const [i, view] of doc.bufferViews.entries()) {
  let array = views[i]
  const use = doc.accessors.find((a) => a.bufferView === i)
  assert(use && !use.byteOffset && !view.byteStride)
  let filter
  if (['NORMAL', 'TANGENT'].includes(slots.get(i))) {
    const source = new Float32Array(
      array.buffer,
      array.byteOffset,
      array.byteLength / 4,
    )
    const tangent = slots.get(i) === 'TANGENT'
    const vectors = tangent ? source : new Float32Array(4 * use.count)
    if (!tangent)
      for (let k = 0; k < use.count; k++) {
        vectors[4 * k] = source[3 * k]
        vectors[4 * k + 1] = source[3 * k + 1]
        vectors[4 * k + 2] = source[3 * k + 2]
      }
    array = MeshoptEncoder.encodeFilterOct(vectors, use.count, 8, 16)
    filter = 'OCTAHEDRAL'
    use.componentType = 5122
    use.normalized = true
    view.byteStride = 8
    view.byteLength = array.length
  }
  if (slots.get(i) === 'COLOR_0') {
    // 頂点色の遮蔽は 0〜1 の範囲で、8 bit に丸めても誤差は 0.002 未満。
    assert.equal(use.componentType, 5123)
    array = Uint8Array.from(
      new Uint16Array(array.buffer, array.byteOffset, array.length / 2),
      (v) => Math.round(v / 257),
    )
    use.componentType = 5121
    view.byteLength = array.length
  }
  const stride = array.length / use.count
  const mode = view.target === 34963 ? 'TRIANGLES' : 'ATTRIBUTES'
  const data = Buffer.from(
    MeshoptEncoder.encodeGltfBuffer(array, use.count, stride, mode),
  )
  view.buffer = 1
  view.byteOffset = decoded
  view.extensions = {
    [ext]: {
      buffer: 0,
      byteOffset: binary.append(data),
      byteLength: data.length,
      byteStride: stride,
      count: use.count,
      mode,
      filter,
    },
  }
  decoded += (view.byteLength + 3) & ~3
}
doc.samplers = [
  { magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 },
]
doc.images = []
doc.textures = []
const indices = new Map()
function texture(name) {
  if (!indices.has(name)) {
    const data = read(`maps/${name}.ktx2`)
    assert.equal(data.toString('ascii', 1, 7), 'KTX 20')
    const bufferView =
      doc.bufferViews.push({
        buffer: 0,
        byteOffset: binary.append(data),
        byteLength: data.length,
      }) - 1
    const source =
      doc.images.push({ name, mimeType: 'image/ktx2', bufferView }) - 1
    indices.set(
      name,
      doc.textures.push({
        name,
        sampler: 0,
        extensions: { [basis]: { source } },
      }) - 1,
    )
  }
  return { index: indices.get(name) }
}
for (const mat of doc.materials) {
  const {
    skin,
    kind,
    depth,
    metal,
    factor,
    emission,
    weave,
    alpha: coverage,
  } = surfaces[mat.name]
  const alpha =
    coverage ?? (mat.name === 'Glass' ? 0.25 : mat.name === 'Frost' ? 0.78 : 1)
  if (alpha < 1) mat.alphaMode = 'BLEND'
  mat.doubleSided = false
  const orm = texture(`${skin}-orm`)
  mat.pbrMetallicRoughness = {
    baseColorFactor: [...factor, alpha],
    baseColorTexture: texture(`${kind}-color`),
    metallicFactor: metal,
    roughnessFactor: 1,
    metallicRoughnessTexture: orm,
  }
  mat.normalTexture = { ...texture(`${skin}-normal`), scale: depth }
  mat.occlusionTexture = orm
  // 印刷面の紙目や布目は、絵の物理寸法に合わせて反復する。
  if (kind !== skin) {
    const scale =
      weave ??
      {
        Banner: [12, 18],
        Schedule: [3, 5],
        Directory: [3, 5],
        Market: [3, 5],
        Safety: [2, 1],
        Direction: [1, 1],
        Notice: [1, 1],
        Platform: [15, 3],
        Stairs: [16, 3],
      }[mat.name]
    mat.extras = { weave: scale }
    const transform = 'KHR_texture_transform'
    if (!doc.extensionsUsed.includes(transform))
      doc.extensionsUsed.push(transform)
    const extensions = { [transform]: { scale } }
    orm.extensions = extensions
    mat.normalTexture.extensions = extensions
  }
  const emit =
    emission ??
    {
      Platform: [0.66, 0.59, 0.55],
      Stairs: [0.48, 0.49, 0.55],
      Diffuser: [0.96, 0.68, 0.94],
      Downlight: [0.97, 0.94, 0.87],
      Spot: [1, 0.97, 0.92],
      Schedule: [0.51, 0.42, 0.39],
      Direction: [0.32, 0.42, 0.32],
    }[mat.name]
  if (emit) {
    mat.emissiveFactor = emit
    mat.emissiveTexture = mat.pbrMetallicRoughness.baseColorTexture
  }
}
const buffer = binary.finish()
doc.buffers = [
  { byteLength: buffer.length },
  { byteLength: decoded, extensions: { [ext]: { fallback: true } } },
]
const result = glb(doc, buffer)
writeFileSync(`${root}/${place}.glb`, result)
console.log(
  result.length,
  'bytes',
  doc.images.length,
  'KTX2',
  doc.meshes.length,
  'meshes',
)
