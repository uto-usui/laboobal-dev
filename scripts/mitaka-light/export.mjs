import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { gunzipSync } from 'node:zlib'
import { MeshoptDecoder } from 'meshoptimizer'
import { Color } from 'three'

const out = '.work/light'
mkdirSync(out, { recursive: true })
const glb = gunzipSync(
  readFileSync('src/demos/mitaka-station/assets/platform.glb.gzip'),
)
const end = 20 + glb.readUInt32LE(12)
const { nodes, meshes, materials, accessors, bufferViews } = JSON.parse(
  glb.subarray(20, end),
)
const binary = glb.subarray(end + 8)
await MeshoptDecoder.ready

// platform.glb の座標と配置だけを展開する。テクスチャは使わない。
function read(index) {
  const a = accessors[index]
  const v = bufferViews[a.bufferView].extensions.EXT_meshopt_compression
  const Type = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[
    a.componentType
  ]
  assert(!a.byteOffset && !a.normalized && v.count === a.count)
  const bytes = new Uint8Array(v.count * v.byteStride)
  MeshoptDecoder.decodeGltfBuffer(
    bytes,
    v.count,
    v.byteStride,
    binary.subarray(v.byteOffset, v.byteOffset + v.byteLength),
    v.mode,
    v.filter,
  )
  return new Type(bytes.buffer)
}

const parts = meshes.map(({ primitives }, id) => {
  assert.equal(primitives.length, 1)
  const p = primitives[0]
  const mat = materials[p.material]
  const positions = read(p.attributes.POSITION)
  const indices = Int32Array.from(read(p.indices))
  writeFileSync(`${out}/${id}.xyz`, positions)
  writeFileSync(`${out}/${id}.tri`, indices)
  return {
    material: mat.name,
    color: mat.pbrMetallicRoughness.baseColorFactor,
    triangles: indices.length / 3,
  }
})
let triangles = 0
const objects = nodes.map((n) => {
  assert(!n.matrix && !n.translation && !n.rotation && !n.scale && !n.children)
  const a = n.extensions?.EXT_mesh_gpu_instancing?.attributes
  const count = a ? accessors[a.TRANSLATION].count : 1
  triangles += parts[n.mesh].triangles * count
  return {
    name: n.name,
    mesh: n.mesh,
    translation: a && Array.from(read(a.TRANSLATION)),
    rotation: a && Array.from(read(a.ROTATION)),
    scale: a && Array.from(read(a.SCALE)),
  }
})

// Astro と同じく、駅のコードの相対 import では .ts を補う。
const hooks = registerHooks({
  resolve(specifier, context, next) {
    return next(
      specifier.startsWith('.') && !specifier.endsWith('.ts')
        ? `${specifier}.ts`
        : specifier,
      context,
    )
  },
})
const { platforms } = await import(
  '../../src/demos/mitaka-station/platforms.ts'
)
hooks.deregister()
const boxes = []
function box(x, y, z, w, h, d, surface) {
  if (surface.finish === 'paving' || (w === 684 && y === -1.2)) {
    boxes.push({
      center: [x, y, z],
      size: [w, h, d],
      color: new Color(surface.color ?? surface).toArray(),
    })
  }
}
function skip() {}
platforms(box, skip, { box: skip, sign: skip })
assert.equal(boxes.length, 4)
writeFileSync(`${out}/scene.json`, JSON.stringify({ parts, objects, boxes }))
console.log({ triangles, boxes })
