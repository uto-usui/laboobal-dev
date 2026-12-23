// GLB は遠景だけでも開けるようにし、近景用に必要な上位ミップだけを外に出す。
import assert from 'node:assert/strict'
import { globSync, readFileSync, writeFileSync } from 'node:fs'
import { glb, hash, pack } from './packing.mjs'

const station = 'src/demos/mitaka-station'
const prefix = '/mitaka-station/passengers/'
const maxBytes = 50 * 1024 * 1024
const ext = 'EXT_meshopt_compression'
const files = globSync([
  `${station}/people/*.glb`,
  `${station}/assets/passengers/*/*.glb`,
]).sort()
const uses = new Map()
const longViews = new Set()
const common = new Map()
function save(uri, data) {
  assert.match(uri, /^\/mitaka-station\/passengers\/[a-f0-9]+\.bin$/)
  assert.ok(data.length <= maxBytes, uri)
  writeFileSync(`public${uri}`, data)
}
function read(uri) {
  assert.match(uri, /^\/mitaka-station\/passengers\/[a-f0-9]+\.bin$/)
  if (!common.has(uri)) common.set(uri, readFileSync(`public${uri}`))
  return common.get(uri)
}

// UASTC + Zstd は縮小段ごとに独立して圧縮され、小さい順に末尾へ並ぶ。
// 先頭の索引だけを詰めると DFD 以降の位置と各段のバイト列は変わらない。
function separate(bytes, count) {
  const levels = bytes.readUInt32LE(40)
  assert.equal(bytes.readUInt32LE(44), 2)
  assert(levels > count)
  const header = 80 + 24 * levels
  const end = Number(bytes.readBigUInt64LE(80 + 24 * (count - 1)))
  const low = Buffer.from(bytes.subarray(0, end))
  for (const axis of [20, 24])
    low.writeUInt32LE(bytes.readUInt32LE(axis) >> count, axis)
  low.writeUInt32LE(levels - count, 40)
  bytes.copy(low, 80, 80 + 24 * count, header)
  low.fill(0, header - 24 * count, header)
  const top = Buffer.concat([bytes.subarray(0, header), bytes.subarray(end)])
  const uri = `${prefix + hash(top)}.bin`
  save(uri, top)
  return { low, entry: { uri, header } }
}

function split(image, bytes, hero) {
  if (
    image.extras?.detail ||
    !/^(Pores|Complexion|FlameNormal|SkinGloss)/.test(image.name)
  )
    return bytes
  assert.equal(bytes.readUInt32LE(20), 3072)
  assert.equal(bytes.readUInt32LE(24), 3072)
  // 384 → 1536 → 3072。主人公は1536から始める。
  const top = separate(bytes, 1)
  const mid = hero ? null : separate(top.low, 2)
  image.extras = {
    ...image.extras,
    detail: mid ? [mid.entry, top.entry] : [top.entry],
  }
  return mid?.low ?? top.low
}

const models = files.map((file) => {
  const raw = readFileSync(file)
  const end = 20 + raw.readUInt32LE(12)
  const doc = JSON.parse(raw.toString('utf8', 20, end))
  const binary = raw.subarray(end + 8)
  const views = doc.bufferViews.map((v) => {
    const src = v.extensions?.[ext] ?? v
    const data = src.buffer === 0 ? binary : read(doc.buffers[src.buffer].uri)
    const start = src.byteOffset ?? 0
    return data.subarray(start, start + src.byteLength)
  })
  for (const image of doc.images ?? []) {
    const i = image.bufferView
    views[i] = split(image, views[i], file.endsWith('/hero.glb'))
  }
  // 同じ名前や長さだけでは判定しない。法線は人物ごとに違う。
  const ids = views.map((bytes) => hash(bytes))
  // 長い毛のアトラスは共通の衣装と別にし、短髪だけのときに読み込まない。
  if (doc.materials?.some((m) => m.extras?.longHair))
    for (const image of doc.images)
      if (['Strands-Cards', 'BundleFlow', 'Strands-ID'].includes(image.name))
        longViews.add(ids[image.bufferView])
  for (const id of new Set(ids)) uses.set(id, (uses.get(id) ?? 0) + 1)
  return { file, doc, views, ids }
})

const shared = pack(),
  locks = pack()
for (const { views, ids } of models) {
  ids.forEach((id, i) => {
    if (longViews.has(id)) locks.append(views[i], id)
    else if (uses.get(id) > 1) shared.append(views[i], id)
  })
}
const data = shared.finish()
const uri = `${prefix + hash(data)}.bin`
save(uri, data)
const atlas = locks.finish(),
  atlasUri = `${prefix}${hash(atlas)}.bin`
if (atlas.length) save(atlasUri, atlas)
for (const { file, doc, views, ids } of models) {
  const local = pack()
  const external = ids.some((id) => !longViews.has(id) && uses.get(id) > 1)
  const long = ids.some((id) => longViews.has(id))
  doc.bufferViews.forEach((v, i) => {
    const src = v.extensions?.[ext] ?? v
    const reuse = uses.get(ids[i]) > 1
    const hair = longViews.has(ids[i])
    src.buffer = hair ? (external ? 3 : 2) : reuse ? 2 : 0
    src.byteOffset = (hair ? locks : reuse ? shared : local).append(
      views[i],
      ids[i],
    )
    src.byteLength = views[i].length
  })
  const binary = local.finish()
  doc.buffers.length = 2
  doc.buffers[0].byteLength = binary.length
  if (external) doc.buffers.push({ uri, byteLength: data.length })
  if (long) doc.buffers.push({ uri: atlasUri, byteLength: atlas.length })
  const result = glb(doc, binary)
  assert.ok(result.length <= maxBytes, file)
  if (!result.equals(readFileSync(file))) writeFileSync(file, result)
}
console.log('Shared', uri, data.length)
