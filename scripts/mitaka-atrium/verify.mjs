// 配布用の GLB から面の索引、頂点、UV と配置行列を読み戻す。
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { MeshoptDecoder } from 'meshoptimizer'
import { hash } from '../mitaka-passenger/packing.mjs'
import { beltPath } from '../../src/demos/mitaka-station/belt.ts'
import layout from '../../src/demos/mitaka-station/atrium-layout.json' with {
  type: 'json',
}
const area = process.argv.slice(2).find((arg) => arg !== '--copy') ?? 'atrium'
assert.match(area, /^[a-z]+$/)
const folder = `.work/${area}`
const archive = readFileSync(`${folder}/${area}.glb.gzip`)
assert(
  archive.length <= 50 * 1024 * 1024,
  '配布用のファイルが 50 MiB を超えています',
)
const data = gunzipSync(archive)
assert(data.equals(readFileSync(`${folder}/${area}.glb`)))
const end = 20 + data.readUInt32LE(12)
const doc = JSON.parse(data.toString('utf-8', 20, end))
const raw = data.subarray(end + 8)
const output = new Uint8Array(doc.buffers[1].byteLength)
await MeshoptDecoder.ready
for (const view of doc.bufferViews) {
  const compressed = view.extensions?.EXT_meshopt_compression
  if (!compressed) continue
  const { byteOffset, byteLength, count, byteStride, mode, filter } = compressed
  MeshoptDecoder.decodeGltfBuffer(
    output.subarray(view.byteOffset, view.byteOffset + view.byteLength),
    count,
    byteStride,
    raw.subarray(byteOffset, byteOffset + byteLength),
    mode,
    filter,
  )
}
const { entrance } = layout
const path = beltPath(entrance.rise, entrance.flat)
const standing = []
for (const side of [-1, 1]) {
  for (let i = 0; i <= 200; i++) {
    const p = path.floor((path.length * i) / 200)
    standing.push([
      entrance.x + path.span - p.x,
      layout.floor + p.y,
      entrance.z + (side * entrance.distance) / 2,
    ])
  }
}
const buffers = doc.buffers.map(({ uri, byteLength }) => {
  if (!uri) return raw
  assert.match(uri, /^\/mitaka-station\/surfaces\/[a-f0-9]{20}\.bin$/)
  const content = readFileSync(folder + uri.slice('/mitaka-station'.length))
  assert.equal(content.byteLength, byteLength)
  assert.equal(uri, `/mitaka-station/surfaces/${hash(content)}.bin`)
  assert(content.byteLength <= 50 * 1024 * 1024)
  return content
})
for (const image of doc.images) {
  assert.equal(image.mimeType, 'image/ktx2')
  const { buffer, byteOffset: offset } = doc.bufferViews[image.bufferView]
  const source = buffers[buffer]
  assert.equal(source.toString('ascii', offset + 1, offset + 7), 'KTX 20')
  image.size = [
    source.readUInt32LE(offset + 20),
    source.readUInt32LE(offset + 24),
  ]
}
writeFileSync(`${folder}/geometry.bin`, output)
writeFileSync(`${folder}/geometry.json`, JSON.stringify({ doc, standing }))
execFileSync('python3', ['scripts/mitaka-atrium/verify.py', area], {
  stdio: 'inherit',
})

if (process.argv.includes('--copy')) {
  const name = `${area}.glb.gzip`
  mkdirSync('public/mitaka-station/surfaces', { recursive: true })
  for (const { uri } of doc.buffers) {
    if (uri)
      copyFileSync(folder + uri.slice('/mitaka-station'.length), `public${uri}`)
  }
  copyFileSync(`${folder}/${name}`, `src/demos/mitaka-station/assets/${name}`)
}
