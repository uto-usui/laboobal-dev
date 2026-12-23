// 主人公の GLB の部品だけを差し替える。骨、クリップ、共通のバイナリへの参照は元のまま引き継ぐ。
// BASISU=<basisu> node scripts/mitaka-passenger/hero/pack.mjs <元の hero.glb> <部品のフォルダ> <出力先>
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { MeshoptEncoder as encoder } from 'meshoptimizer'
import { glb, hash, pack } from '../../packing.mjs'
import { drop, extras, materials, portrait } from './outfit.mjs'

const [from, folder, to] = process.argv.slice(2)
assert(from && folder && to, 'Usage: pack.mjs <hero.glb> <parts> <output.glb>')
const ext = 'EXT_meshopt_compression'
const basis = 'KHR_texture_basisu'
const cache = join(folder, 'basis')
mkdirSync(cache, { recursive: true })
await encoder.ready

const raw = readFileSync(from)
const end = 20 + raw.readUInt32LE(12)
const doc = JSON.parse(raw.toString('utf8', 20, end))
const binary = raw.subarray(end + 8)
const bytes = doc.bufferViews.map((view) => {
  const source = view.extensions?.[ext] ?? view
  if (source.buffer !== 0) return
  const start = source.byteOffset ?? 0
  return binary.subarray(start, start + source.byteLength)
})

function encode(file, { srgb, fine }) {
  const data = readFileSync(file)
  const options = [
    '-ktx2',
    '-mipmap',
    '-mip_filter',
    'box',
    ...(srgb ? ['-mip_srgb'] : ['-linear', '-mip_linear']),
    ...(fine
      ? ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '0.5']
      : ['-q', '230', '-comp_level', '3']),
    ...(fine ? ['-ktx2_zstandard_level', '15'] : []),
  ]
  const output = join(
    cache,
    `${hash(data)}-${hash(options.join(' ')).slice(0, 8)}.ktx2`,
  )
  if (!existsSync(output))
    execFileSync(process.env.BASISU ?? 'basisu', [
      ...options,
      '-file',
      file,
      '-output_file',
      output,
    ])
  return readFileSync(output)
}

function image(name, options) {
  const found = doc.images.findIndex((i) => i.name === name)
  if (found >= 0 && !options) return found
  const data = encode(join(folder, `${name}.png`), options ?? {})
  bytes.push(data)
  const bufferView =
    doc.bufferViews.push({ buffer: 0, byteLength: data.length }) - 1
  const entry = { name, mimeType: 'image/ktx2', bufferView }
  if (found >= 0) {
    doc.images[found] = entry
    return found
  }
  return doc.images.push(entry) - 1
}
function texture(name, options) {
  const source = image(name, options)
  const found = doc.textures.findIndex(
    (t) => t.extensions?.[basis]?.source === source,
  )
  if (found >= 0) return found
  return (
    doc.textures.push({ sampler: 0, extensions: { [basis]: { source } } }) - 1
  )
}
function material(name) {
  const found = doc.materials.findIndex((m) => m.name === name)
  const make = materials[name]
  if (!make) {
    assert(found >= 0, name)
    return found
  }
  const value = { name, ...make({ texture, image, old: doc.materials[found] }) }
  if (found >= 0) doc.materials[found] = value
  else return doc.materials.push(value) - 1
  return found
}

const layout = {
  POSITION: ['VEC3', 5126, 12],
  NORMAL: ['VEC3', 5126, 12],
  TEXCOORD_0: ['VEC2', 5126, 8],
  TANGENT: ['VEC4', 5126, 16],
  COLOR_0: ['VEC4', 5126, 16],
  JOINTS_0: ['VEC4', 5121, 4],
  WEIGHTS_0: ['VEC4', 5126, 16],
  _BUNDLE: ['SCALAR', 5126, 4],
}
function accessor(name, data, count, keepUv) {
  let [type, componentType, byteStride] = layout[name] ?? ['SCALAR', 5125, 4]
  let normalized, filter
  const extra = {}
  const floats = new Float32Array(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.length),
  )
  if (name === 'POSITION') {
    extra.min = [Infinity, Infinity, Infinity]
    extra.max = [-Infinity, -Infinity, -Infinity]
    floats.forEach((v, i) => {
      extra.min[i % 3] = Math.min(extra.min[i % 3], v)
      extra.max[i % 3] = Math.max(extra.max[i % 3], v)
    })
  } else if (name === 'NORMAL' || name === 'TANGENT') {
    const vectors = name === 'TANGENT' ? floats : new Float32Array(count * 4)
    if (name === 'NORMAL')
      for (let i = 0; i < count; i++)
        for (let j = 0; j < 3; j++) vectors[4 * i + j] = floats[3 * i + j]
    data = encoder.encodeFilterOct(vectors, count, 8, 14)
    ;[componentType, byteStride, normalized] = [5122, 8, true]
    filter = 'OCTAHEDRAL'
  } else if (
    name === 'TEXCOORD_0' &&
    !keepUv &&
    floats.every((v) => v >= 0 && v <= 1)
  ) {
    data = Buffer.from(
      Uint16Array.from(floats, (v) => Math.round(v * 65535)).buffer,
    )
    ;[componentType, byteStride, normalized] = [5123, 4, true]
  } else if (name === 'WEIGHTS_0') {
    // 端数を最大の重みに寄せ、量子化しても合計を 1 に保つ。
    const out = new Uint16Array(floats.length)
    for (let i = 0; i < count; i++) {
      let rest = 65535
      for (let j = 3; j >= 0; j--) {
        const v = j ? Math.round(floats[4 * i + j] * 65535) : rest
        out[4 * i + j] = v
        rest -= v
      }
    }
    data = Buffer.from(out.buffer)
    ;[componentType, byteStride, normalized] = [5123, 8, true]
  }
  const mode = name === 'index' ? 'TRIANGLES' : 'ATTRIBUTES'
  const packed = Buffer.from(
    encoder.encodeGltfBuffer(data, count, byteStride, mode),
  )
  bytes.push(packed)
  const bufferView =
    doc.bufferViews.push({
      buffer: 1,
      byteLength: count * byteStride,
      ...(name === 'index' ? {} : { byteStride }),
      target: name === 'index' ? 34963 : 34962,
      extensions: { [ext]: { buffer: 0, byteStride, count, mode, filter } },
    }) - 1
  return (
    doc.accessors.push({
      bufferView,
      componentType,
      count,
      type,
      ...(normalized ? { normalized } : {}),
      ...extra,
    }) - 1
  )
}

Object.assign(doc.asset.extras, extras)
Object.assign(doc.asset.extras.portrait, portrait)

const names = JSON.parse(readFileSync(join(folder, 'index.json'), 'utf8'))
const skin = doc.nodes.find((n) => n.skin !== undefined).skin
const remove = new Set([...drop, ...names])
const parent = doc.nodes.find((n) =>
  n.children?.some((c) => doc.nodes[c].mesh !== undefined),
)
const roots = parent?.children ?? doc.scenes[doc.scene ?? 0].nodes
for (const node of doc.nodes) {
  if (node.mesh === undefined || !remove.has(doc.meshes[node.mesh].name))
    continue
  roots.splice(roots.indexOf(doc.nodes.indexOf(node)), 1)
  delete node.mesh
  delete node.skin
  node.dead = true
}
for (const name of names) {
  const part = JSON.parse(readFileSync(join(folder, `${name}.json`), 'utf8'))
  const read = (k) => readFileSync(join(folder, `${name}.${k}.bin`))
  const attributes = {}
  for (const k of part.attrs)
    attributes[k] = accessor(k, read(k), part.count, name === 'HairCards')
  const mesh =
    doc.meshes.push({
      name,
      primitives: [
        {
          attributes,
          indices: accessor('index', read('index'), part.tris * 3),
          material: material(part.material),
        },
      ],
    }) - 1
  roots.push(doc.nodes.push({ name, mesh, skin }) - 1)
}
// 形を変えない部品も、材質だけを新しい値に替えられる。
for (const name of Object.keys(materials))
  if (doc.materials.some((m) => m.name === name)) material(name)

// 使われなくなったノードや画像を詰める。番号を持つ欄をすべて付け直す。
function compact(list, used) {
  const map = new Map()
  const kept = list.filter((_value, i) => {
    if (!used.has(i)) return false
    map.set(i, map.size)
    return true
  })
  return [kept, (i) => map.get(i)]
}
const live = new Set(doc.nodes.keys().filter((i) => !doc.nodes[i].dead))
let move
;[doc.nodes, move] = compact(doc.nodes, live)
for (const node of doc.nodes)
  if (node.children) node.children = node.children.map(move)
for (const scene of doc.scenes) scene.nodes = scene.nodes.map(move)
for (const s of doc.skins) {
  s.joints = s.joints.map(move)
  if (s.skeleton !== undefined) s.skeleton = move(s.skeleton)
}
for (const clip of doc.animations ?? [])
  for (const c of clip.channels) c.target.node = move(c.target.node)
;[doc.meshes, move] = compact(
  doc.meshes,
  new Set(doc.nodes.flatMap((n) => n.mesh ?? [])),
)
for (const node of doc.nodes)
  if (node.mesh !== undefined) node.mesh = move(node.mesh)
const primitives = doc.meshes.flatMap((m) => m.primitives)
;[doc.materials, move] = compact(
  doc.materials,
  new Set(primitives.map((p) => p.material)),
)
for (const p of primitives) p.material = move(p.material)

const slots = []
for (const m of doc.materials) {
  const pbr = m.pbrMetallicRoughness ?? {}
  slots.push(
    ...[
      pbr.baseColorTexture,
      pbr.metallicRoughnessTexture,
      m.normalTexture,
      m.occlusionTexture,
      m.emissiveTexture,
    ].filter(Boolean),
  )
}
const indexed = ['bundleFlow', 'bundleId', 'cavity', 'microNormal', 'weave']
;[doc.textures, move] = compact(
  doc.textures,
  new Set(slots.map((s) => s.index)),
)
for (const s of slots) s.index = move(s.index)
const imageUse = new Set(
  doc.textures.map((t) => t.extensions?.[basis]?.source ?? t.source),
)
for (const m of doc.materials)
  for (const k of indexed)
    if (m.extras?.[k] !== undefined) imageUse.add(m.extras[k])
;[doc.images, move] = compact(doc.images, imageUse)
for (const t of doc.textures) {
  if (t.extensions?.[basis])
    t.extensions[basis].source = move(t.extensions[basis].source)
  else t.source = move(t.source)
}
for (const m of doc.materials)
  for (const k of indexed)
    if (m.extras?.[k] !== undefined) m.extras[k] = move(m.extras[k])

const accessors = new Set(doc.skins.map((s) => s.inverseBindMatrices))
for (const p of primitives) {
  accessors.add(p.indices)
  for (const set of [p.attributes, ...(p.targets ?? [])])
    for (const i of Object.values(set)) accessors.add(i)
}
for (const clip of doc.animations ?? [])
  for (const s of clip.samplers) accessors.add(s.input).add(s.output)
;[doc.accessors, move] = compact(doc.accessors, accessors)
for (const s of doc.skins) s.inverseBindMatrices = move(s.inverseBindMatrices)
for (const p of primitives) {
  p.indices = move(p.indices)
  for (const set of [p.attributes, ...(p.targets ?? [])])
    for (const k of Object.keys(set)) set[k] = move(set[k])
}
for (const clip of doc.animations ?? [])
  for (const s of clip.samplers) {
    s.input = move(s.input)
    s.output = move(s.output)
  }

const views = new Set(doc.images.map((i) => i.bufferView))
for (const a of doc.accessors) {
  if (a.bufferView !== undefined) views.add(a.bufferView)
  if (a.sparse)
    views.add(a.sparse.indices.bufferView).add(a.sparse.values.bufferView)
}
const kept = bytes.filter((_, i) => views.has(i))
;[doc.bufferViews, move] = compact(doc.bufferViews, views)
for (const i of doc.images) i.bufferView = move(i.bufferView)
for (const a of doc.accessors) {
  if (a.bufferView !== undefined) a.bufferView = move(a.bufferView)
  if (a.sparse)
    for (const s of [a.sparse.indices, a.sparse.values])
      s.bufferView = move(s.bufferView)
}
const local = pack()
let decoded = 0
doc.bufferViews.forEach((view, i) => {
  const compressed = view.extensions?.[ext]
  if (kept[i]) {
    const source = compressed ?? view
    source.byteOffset = local.append(kept[i], hash(kept[i]))
    source.byteLength = kept[i].length
  }
  if (compressed) {
    view.buffer = 1
    view.byteOffset = decoded
    decoded += (view.byteLength + 3) & ~3
  }
})
const body = local.finish()
doc.buffers[0].byteLength = body.length
doc.buffers[1].byteLength = decoded
const result = glb(doc, body)
writeFileSync(to, result)
console.log(to, raw.length, '→', result.length)
for (const i of doc.images)
  console.log(i.name, doc.bufferViews[i.bufferView].byteLength)
