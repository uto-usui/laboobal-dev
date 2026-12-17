// 配布用の GLB から面の索引、頂点、UV と配置行列を読み戻す。
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { MeshoptDecoder } from 'meshoptimizer'
import { beltPath } from '../../src/demos/mitaka-station/belt.ts'
import layout from '../../src/demos/mitaka-station/atrium-layout.json' with {
  type: 'json',
}
const area = process.argv[2] ?? 'atrium'
const folder = `.work/${area}`
const data = readFileSync(`${folder}/${area}.glb`)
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
for (const image of doc.images) {
  assert.equal(image.mimeType, 'image/ktx2')
  const offset = doc.bufferViews[image.bufferView].byteOffset
  image.size = [raw.readUInt32LE(offset + 20), raw.readUInt32LE(offset + 24)]
}
writeFileSync(`${folder}/geometry.bin`, output)
writeFileSync(`${folder}/geometry.json`, JSON.stringify({ doc, standing }))
execFileSync('python3', ['scripts/mitaka-atrium/verify.py', area], {
  stdio: 'inherit',
})
