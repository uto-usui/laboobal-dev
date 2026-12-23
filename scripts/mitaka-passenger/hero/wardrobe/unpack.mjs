// GLB を展開して、メッシュごとの配列と画像を書き出す: node decode.mjs in.glb outdir
import fs from 'node:fs'
import { MeshoptDecoder as D } from 'meshoptimizer'
const [file, out] = process.argv.slice(2)
await D.ready
fs.mkdirSync(out, { recursive: true })
const raw = fs.readFileSync(file),
  end = 20 + raw.readUInt32LE(12)
const doc = JSON.parse(raw.toString('utf8', 20, end))
const bufs = doc.buffers.map((b, i) =>
  i === 0
    ? raw.subarray(end + 8)
    : b.uri
      ? fs.readFileSync(`public${b.uri}`)
      : null,
)
const views = doc.bufferViews.map((v) => {
  const e = v.extensions?.EXT_meshopt_compression
  if (!e)
    return bufs[v.buffer].subarray(
      v.byteOffset ?? 0,
      (v.byteOffset ?? 0) + v.byteLength,
    )
  const t = new Uint8Array(e.count * e.byteStride)
  D.decodeGltfBuffer(
    t,
    e.count,
    e.byteStride,
    bufs[e.buffer].subarray(e.byteOffset, e.byteOffset + e.byteLength),
    e.mode,
    e.filter,
  )
  return t
})
const C = {
  5120: Int8Array,
  5121: Uint8Array,
  5122: Int16Array,
  5123: Uint16Array,
  5125: Uint32Array,
  5126: Float32Array,
}
const N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }
const M = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }
function read(i) {
  const a = doc.accessors[i]
  if (a.sparse) {
    const n = N[a.type],
      o = a.bufferView == null ? new Float32Array(a.count * n) : raw32(a)
    const { count, indices, values } = a.sparse
    const id = raw32({ ...indices, count, type: 'SCALAR' }),
      val = raw32({
        ...values,
        count,
        type: a.type,
        componentType: a.componentType,
      })
    for (let k = 0; k < count; k++)
      for (let j = 0; j < n; j++) o[id[k] * n + j] = val[k * n + j]
    return o
  }
  return raw32(a)
}
function raw32(a) {
  const v = views[a.bufferView],
    n = N[a.type],
    T = C[a.componentType],
    bs = T.BYTES_PER_ELEMENT
  const stride = doc.bufferViews[a.bufferView].byteStride ?? n * bs
  const o = new (
    a.normalized || a.componentType === 5126 ? Float32Array : Uint32Array
  )(a.count * n)
  const dv = new DataView(v.buffer, v.byteOffset, v.byteLength)
  const get = {
    5120: 'getInt8',
    5121: 'getUint8',
    5122: 'getInt16',
    5123: 'getUint16',
    5125: 'getUint32',
    5126: 'getFloat32',
  }[a.componentType]
  for (let k = 0; k < a.count; k++)
    for (let j = 0; j < n; j++) {
      const x = dv[get]((a.byteOffset ?? 0) + k * stride + j * bs, true)
      o[k * n + j] = a.normalized ? x / M[a.componentType] : x
    }
  return o
}
const manifest = { meshes: {}, joints: [], images: [] }
const put = (name, arr) => {
  fs.writeFileSync(
    `${out}/${name}.bin`,
    Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength),
  )
  return { file: `${name}.bin`, type: arr.constructor.name, length: arr.length }
}
for (const m of doc.meshes) {
  const p = m.primitives[0],
    e = {
      material: doc.materials[p.material].name,
      attrs: {},
      index: put(`${m.name}.index`, read(p.indices)),
    }
  for (const [k, i] of Object.entries(p.attributes))
    e.attrs[k] = put(`${m.name}.${k}`, read(i))
  e.targets = (p.targets ?? []).map((t, k) => ({
    name: m.extras.targetNames[k],
    POSITION: put(`${m.name}.t${k}`, read(t.POSITION)),
  }))
  const node = doc.nodes.find((n) => n.mesh === doc.meshes.indexOf(m))
  e.node = { t: node.translation, r: node.rotation, s: node.scale }
  manifest.meshes[m.name] = e
}
const skin = doc.skins[0],
  ibm = read(skin.inverseBindMatrices)
manifest.joints = skin.joints.map((j, i) => ({
  name: doc.nodes[j].name,
  t: doc.nodes[j].translation,
  r: doc.nodes[j].rotation,
  parent: doc.nodes.findIndex((n) => n.children?.includes(j)),
  node: j,
  ibm: [...ibm.subarray(i * 16, i * 16 + 16)],
}))
doc.images.forEach((im, _i) => {
  fs.writeFileSync(
    `${out}/${im.name}.${im.mimeType.split('/')[1]}`,
    views[im.bufferView],
  )
  manifest.images.push(im.name)
})
fs.writeFileSync(`${out}/manifest.json`, JSON.stringify(manifest))
console.log(
  Object.keys(manifest.meshes).length,
  'meshes',
  manifest.joints.map((j) => j.name).join(' '),
)
