// node scripts/mitaka-passenger/compress.mjs .work/passenger
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { MeshoptEncoder as encoder } from 'meshoptimizer'

const input = process.argv[2]
const option = process.argv[3]
assert(
  [
    undefined,
    '--hero',
    '--sheet18',
    '--hero-face',
    '--hero-cards',
    '--portrait',
  ].includes(option),
  'Unknown model option',
)
const portrait = option === '--portrait' || option === '--hero-cards'
const number = option === '--hero-cards' ? '11' : process.argv[4]
if (portrait) assert(/^\d+$/.test(number), 'Missing sheet number')
const profile = portrait
  ? JSON.parse(
      readFileSync(
        new URL(
          `./study/profiles/${number.padStart(2, '0')}.json`,
          import.meta.url,
        ),
        'utf8',
      ),
    )
  : undefined
if (profile)
  assert(
    profile.number === Number(number) &&
      /^[a-z][a-z0-9-]*$/.test(profile.asset),
  )
const single = profile
  ? `${profile.asset}.glb`
  : option === '--sheet18'
    ? 'sheet18.glb'
    : option
      ? 'hero.glb'
      : undefined
assert(input, 'Missing folder containing passenger.glb and passengers/')
const station = 'src/demos/mitaka-station'
const cache = join(input, 'basis')
mkdirSync(cache, { recursive: true })
function hash(data) {
  return createHash('sha256').update(data).digest('hex').slice(0, 20)
}
function encodeImage(image, data) {
  // 毛先の透過判定が数画素ずれるので、髪だけ元の PNG を残す。
  if (image.name.startsWith('Strands')) return data
  // 顔の色と毛穴は UASTC、粗さだけ ETC1S にする。
  const color = /^(Complexion|SkinGloss|Iris|TweedCloth)/.test(image.name)
  const options = [
    '-ktx2',
    '-mipmap',
    '-mip_filter',
    'box',
    ...(color ? ['-mip_srgb'] : ['-linear', '-mip_linear']),
    ...(/Roughness/.test(image.name)
      ? ['-q', '212']
      : ['-uastc', '-uastc_level', '2', '-ktx2_zstandard_level', '15']),
  ]
  const prefix = join(cache, `${hash(data)}-${hash(options.join(' '))}`)
  const output = `${prefix}.ktx2`
  if (!existsSync(output)) {
    console.log('Basis', image.name)
    writeFileSync(`${prefix}.png`, data)
    execFileSync(process.env.BASISU ?? 'basisu', [
      ...options,
      '-file',
      `${prefix}.png`,
      '-output_file',
      output,
    ])
  }
  const bytes = readFileSync(output)
  assert.equal(bytes.toString('ascii', 1, 7), 'KTX 20')
  return bytes
}
const ext = 'EXT_meshopt_compression'
const basis = 'KHR_texture_basisu'
const entries = single
  ? []
  : JSON.parse(readFileSync(join(input, 'passengers/index.json')))
const files = [
  single ?? 'passenger.glb',
  ...entries.filter((p) => p.file).map((p) => `passengers/${p.file}`),
]
const models = []
for (const file of files.filter((f) => f.endsWith('.glb'))) {
  const raw = readFileSync(join(input, file))
  const end = 20 + raw.readUInt32LE(12)
  const doc = JSON.parse(raw.toString('utf8', 20, end))
  assert(!doc.extensionsUsed?.includes(ext), 'Use uncompressed Blender exports')
  assert(doc.buffers.length === 1 && !doc.buffers[0].uri)
  assert(doc.images?.every((i) => i.mimeType === 'image/png') ?? true)
  const views = doc.bufferViews.map((v) =>
    raw.subarray(
      end + 8 + (v.byteOffset ?? 0),
      end + 8 + (v.byteOffset ?? 0) + v.byteLength,
    ),
  )
  if (profile) {
    // 読み手はファイル名ではなく、追加画像を含むことを示す印で描画方法を選ぶ。
    doc.asset.extras = {
      ...doc.asset.extras,
      portrait: {
        version: 1,
        skin: profile.skin.response,
        trim: [profile.hair.temple, profile.hair.nape],
      },
    }
    const hair = doc.materials.find((m) => m.name === 'HairCards')
    const skin = doc.materials.find((m) => m.name === 'Skin')
    const append = (name) => {
      const data = readFileSync(join(input, `${name}.png`))
      const bufferView =
        doc.bufferViews.push({ buffer: 0, byteLength: data.length }) - 1
      views[bufferView] = data
      return doc.images.push({ name, mimeType: 'image/png', bufferView }) - 1
    }
    hair.extras = {
      bundleFlow: append('BundleFlow'),
      bundleId: append('Strands-ID'),
    }
    skin.extras = { cavity: append('Cavity'), microNormal: append('Micro') }
  }
  const images = (doc.images ?? []).map((i) =>
    encodeImage(i, views[i.bufferView]),
  )
  if (option === '--hero-face') {
    projectFace(join(station, 'people', file), doc, images)
  } else {
    models.push({ file, doc, views, images })
  }
}

// 頂点の順、骨番号、バインド行列、体型変形と遠景の間引きに使う座標は維持する。
await encoder.ready
function compressView(doc, accessor, name, data) {
  const { count, bufferView } = accessor
  const view = doc.bufferViews[bufferView]
  assert(!accessor.byteOffset && !view.byteStride)
  const mode = view.target === 34963 ? 'TRIANGLES' : 'ATTRIBUTES'
  let filter
  if (name === 'NORMAL' || name === 'TANGENT') {
    const floats = new Float32Array(
      data.buffer,
      data.byteOffset,
      data.length / 4,
    )
    const vectors = name === 'NORMAL' ? new Float32Array(count * 4) : floats
    if (name === 'NORMAL') {
      for (let i = 0; i < count; i++) {
        for (let j = 0; j < 3; j++) vectors[4 * i + j] = floats[3 * i + j]
      }
    }
    data = encoder.encodeFilterOct(vectors, count, 8, 14)
    filter = 'OCTAHEDRAL'
    accessor.componentType = 5122
    accessor.normalized = true
    view.byteStride = 8
  } else if (name === 'TEXCOORD_0') {
    const uv = new Float32Array(data.buffer, data.byteOffset, data.length / 4)
    if (uv.every((v) => v >= 0 && v <= 1)) {
      data = Buffer.from(
        Uint16Array.from(uv, (v) => Math.round(v * 65535)).buffer,
      )
      accessor.componentType = 5123
      accessor.normalized = true
    }
  }
  const byteStride = data.length / count
  const bytes = Buffer.from(
    encoder.encodeGltfBuffer(data, count, byteStride, mode),
  )
  view.byteLength = data.length
  view.extensions = { [ext]: { byteStride, count, mode, filter } }
  return bytes
}
const uses = new Map()
const contentIds = new Map()
for (const { doc, views, images, file } of models) {
  const names = new Map()
  for (const mesh of doc.meshes)
    for (const p of mesh.primitives) {
      for (const [semantic, id] of Object.entries(p.attributes)) {
        // 透過の境界と、遠景で毛束の起点を判定する V 値を保つ。
        if (
          semantic === 'TEXCOORD_0' &&
          (mesh.name === 'HairCards' || file.startsWith('passengers/hair/'))
        )
          continue
        names.set(id, semantic)
      }
    }
  doc.accessors.forEach((a, i) => {
    if (a.bufferView === undefined || !doc.bufferViews[a.bufferView].target)
      return
    views[a.bufferView] = compressView(
      doc,
      a,
      names.get(i),
      views[a.bufferView],
    )
  })
  for (const [index, image] of (doc.images ?? []).entries()) {
    if (!image.name.startsWith('Strands')) image.mimeType = 'image/ktx2'
    views[image.bufferView] = images[index]
    doc.bufferViews[image.bufferView].byteLength = images[index].length
  }
  for (const texture of doc.textures ?? []) {
    if (doc.images[texture.source].mimeType !== 'image/ktx2') continue
    texture.extensions = { [basis]: { source: texture.source } }
    delete texture.source
  }
  const required = [
    ext,
    'KHR_mesh_quantization',
    ...(doc.images?.some((i) => i.mimeType === 'image/ktx2') ? [basis] : []),
  ]
  doc.extensionsUsed = [
    ...new Set([...(doc.extensionsUsed ?? []), ...required]),
  ]
  doc.extensionsRequired = [...(doc.extensionsRequired ?? []), ...required]
  // スケルトンとモーションは単体で Blender から参照できるよう本体に残す。
  for (const [i, data] of views.entries()) {
    if (
      !doc.bufferViews[i].target &&
      !doc.images?.some((image) => image.bufferView === i)
    )
      continue
    const id = hash(data)
    const set = uses.get(id) ?? new Set()
    uses.set(id, set.add(file))
    contentIds.set(data, id)
  }
}

function pack() {
  const offsets = new Map(),
    buffers = []
  let length = 0
  return {
    append(bytes, id) {
      if (id && offsets.has(id)) return offsets.get(id)
      const start = length
      if (id) offsets.set(id, start)
      const pad = Buffer.alloc(-bytes.length & 3)
      buffers.push(bytes, pad)
      length += bytes.length + pad.length
      return start
    },
    finish: () => Buffer.concat(buffers),
  }
}
const shared = pack()
for (const [data, id] of contentIds)
  if (uses.get(id).size > 1) shared.append(data, id)
const common = shared.finish()
const uri = `/mitaka-station/passengers/${hash(common)}.bin`
function save(path, data) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, data)
  console.log(path, data.length)
}
if (!single) save(`public${uri}`, common)
function glb(doc, binary) {
  const json = Buffer.from(JSON.stringify(doc))
  const padded = (json.length + 3) & ~3
  const result = Buffer.alloc(28 + padded + binary.length, 32)
  result.write('glTF')
  result.writeUInt32LE(2, 4)
  result.writeUInt32LE(result.length, 8)
  result.writeUInt32LE(padded, 12)
  result.write('JSON', 16)
  json.copy(result, 20)
  result.writeUInt32LE(binary.length, 20 + padded)
  result.write('BIN\0', 24 + padded)
  binary.copy(result, 28 + padded)
  return result
}
// Blender は同じ形状でも接線の丸めが変わることがある。顔だけ替えるときは、
// 既存の主人公から画像以外のバッファをそのまま引き継ぐ。
function projectFace(path, source, images) {
  const current = readFileSync(path)
  const end = 20 + current.readUInt32LE(12)
  const doc = JSON.parse(current.toString('utf8', 20, end))
  const replacements = new Map()
  for (const name of ['Complexion', 'Pores', 'SkinRoughness']) {
    const image = doc.images.find((i) => i.name === name)
    const index = source.images.findIndex((i) => i.name === name)
    assert(image?.mimeType === 'image/ktx2' && index >= 0, name)
    replacements.set(image.bufferView, images[index])
  }
  const local = pack()
  for (const [index, view] of doc.bufferViews.entries()) {
    const data = view.extensions?.[ext] ?? view
    assert.equal(data.buffer, 0)
    const start = end + 8 + (data.byteOffset ?? 0)
    const bytes =
      replacements.get(index) ??
      current.subarray(start, start + data.byteLength)
    data.byteOffset = local.append(bytes)
    data.byteLength = bytes.length
  }
  const binary = local.finish()
  doc.buffers[0].byteLength = binary.length
  save(path, glb(doc, binary))
}

for (const { file, doc, views } of models) {
  const local = pack()
  let decoded = 0,
    external = false
  doc.bufferViews.forEach((view, i) => {
    const data = views[i],
      id = contentIds.get(data)
    const compressed = view.extensions?.[ext]
    const source = compressed ?? view
    const reuse = id && uses.get(id).size > 1
    external ||= !!reuse
    source.buffer = reuse ? 2 : 0
    source.byteOffset = (reuse ? shared : local).append(data, id)
    source.byteLength = data.length
    if (compressed) {
      view.buffer = 1
      view.byteOffset = decoded
      decoded += (view.byteLength + 3) & ~3
    }
  })
  const binary = local.finish()
  doc.buffers = [
    { byteLength: binary.length },
    { byteLength: decoded, extensions: { [ext]: { fallback: true } } },
  ]
  if (external) doc.buffers.push({ uri, byteLength: common.length })
  save(
    option === '--portrait'
      ? join(input, 'packed', file)
      : join(
          station,
          file.startsWith('passengers/') ? 'assets' : 'people',
          file,
        ),
    glb(doc, binary),
  )
}
for (const file of files.filter((f) => f.endsWith('.bin'))) {
  const bytes = readFileSync(join(input, file))
  save(join(station, 'assets', file), gzipSync(bytes, { level: 9 }))
}
if (!single) {
  save(
    join(station, 'people/passenger.json'),
    readFileSync(join(input, 'passenger.json')),
  )
  function metadata(file, data) {
    save(
      join(station, 'assets/passengers', file),
      `${JSON.stringify(data, null, 2)}\n`,
    )
  }
  for (const part of entries) {
    if (part.grid) part.grid.compression = 'gzip'
    metadata(part.file?.replace(/\.[^.]+$/, '.json') ?? `${part.id}.json`, part)
  }
  metadata('index.json', entries)
}
