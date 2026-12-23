// 確認用の GLB と共有バッファから書き出し後の肌の頂点を読む。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

await MeshoptDecoder.ready
const raw = readFileSync(process.argv[2])
const end = 20 + raw.readUInt32LE(12)
const doc = JSON.parse(raw.toString('utf8', 20, end))
const buffers = doc.buffers.map(({ uri }, i) => {
  if (i === 0) return raw.subarray(end + 8)
  if (!uri) return
  assert.match(uri, /^\/mitaka-station\/passengers\/[a-f0-9]+\.bin$/)
  return readFileSync(new URL(`../../../public${uri}`, import.meta.url))
})
const part = doc.meshes.find((m) => m.name === 'Skin').primitives[0]
function decode(index, type) {
  const a = doc.accessors[index]
  assert.equal(a.componentType, type)
  const c = doc.bufferViews[a.bufferView].extensions.EXT_meshopt_compression
  const data = Buffer.alloc(c.count * c.byteStride)
  const start = c.byteOffset ?? 0
  MeshoptDecoder.decodeGltfBuffer(
    data,
    c.count,
    c.byteStride,
    buffers[c.buffer].subarray(start, start + c.byteLength),
    c.mode,
    c.filter,
  )
  return data
}
const vertices = decode(part.attributes.POSITION, 5126)
const eye = doc.meshes.find((m) => m.name === 'Eye').primitives[0]
const eyes = decode(eye.attributes.POSITION, 5126)
const uv = decode(eye.attributes.TEXCOORD_0, 5126)
const header = Buffer.alloc(8)
header.writeUInt32LE(vertices.length, 0)
header.writeUInt32LE(eyes.length, 4)
process.stdout.write(
  Buffer.concat([header, eyes, uv, vertices, decode(part.indices, 5125)]),
)
