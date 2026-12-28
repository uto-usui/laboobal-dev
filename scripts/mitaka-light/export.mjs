import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire, registerHooks } from 'node:module'
import { gunzipSync } from 'node:zlib'
import { MeshoptDecoder } from 'meshoptimizer'
import { BoxGeometry, Color, CylinderGeometry, Euler, Quaternion } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const out = '.work/light-bake'
mkdirSync(out, { recursive: true })
await MeshoptDecoder.ready
// Three のパッケージ内で .js を直接読むと CommonJS の初期化関数が公開されない。
const require = createRequire(import.meta.url)
const basisPath = require.resolve('three/addons/libs/basis/basis_transcoder.js')
copyFileSync(basisPath, `${out}/basis.cjs`)
const basis = await require(`../../${out}/basis.cjs`)({
  wasmBinary: readFileSync(
    require.resolve('three/addons/libs/basis/basis_transcoder.wasm'),
  ),
})
basis.initializeBasis()
const linear = Array.from(
  { length: 256 },
  (_, i) => new Color().setRGB(i / 255, 0, 0, 'srgb').r,
)
const rgba32 = 13
function average(bytes) {
  const file = new basis.KTX2File(new Uint8Array(bytes))
  try {
    assert(file.isValid() && file.startTranscoding())
    const rgba = new Uint8Array(
      file.getImageTranscodedSizeInBytes(0, 0, 0, rgba32),
    )
    assert(file.transcodeImage(rgba, 0, 0, 0, rgba32, 0, -1, -1))
    const rgb = [0, 0, 0]
    for (let i = 0; i < rgba.length; i += 4) {
      rgb[0] += linear[rgba[i]]
      rgb[1] += linear[rgba[i + 1]]
      rgb[2] += linear[rgba[i + 2]]
    }
    return rgb.map((v) => (v * 4) / rgba.length)
  } finally {
    file.close()
    file.delete()
  }
}

const parts = []
const objects = []

function part(name, color, positions, indices) {
  const id = parts.length
  writeFileSync(`${out}/${id}.xyz`, positions)
  writeFileSync(`${out}/${id}.tri`, Int32Array.from(indices))
  parts.push({ material: name, color, triangles: indices.length / 3 })
  return id
}

function load(site) {
  const first = parts.length
  const glb = gunzipSync(
    readFileSync(`src/demos/mitaka-station/assets/${site}.glb.gzip`),
  )
  const end = 20 + glb.readUInt32LE(12)
  const {
    nodes,
    meshes,
    materials,
    accessors,
    bufferViews,
    images,
    textures,
    buffers,
  } = JSON.parse(glb.subarray(20, end))
  const binary = glb.subarray(end + 8)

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

  const averages = new Map()
  function materialColor(mat) {
    const { baseColorFactor, baseColorTexture } = mat.pbrMetallicRoughness
    const source =
      textures[baseColorTexture.index].extensions.KHR_texture_basisu.source
    if (!averages.has(source)) {
      const {
        buffer,
        byteOffset = 0,
        byteLength,
      } = bufferViews[images[source].bufferView]
      const uri = buffers[buffer].uri
      const bytes = uri ? readFileSync(`public${uri}`) : binary
      averages.set(
        source,
        average(bytes.subarray(byteOffset, byteOffset + byteLength)),
      )
    }
    const rgb = averages.get(source)
    return [...rgb.map((v, i) => v * baseColorFactor[i]), baseColorFactor[3]]
  }

  for (const { primitives } of meshes) {
    assert.equal(primitives.length, 1)
    const p = primitives[0]
    const mat = materials[p.material]
    part(
      mat.name,
      materialColor(mat),
      read(p.attributes.POSITION),
      read(p.indices),
    )
  }
  let triangles = 0
  for (const n of nodes) {
    assert(
      !n.matrix && !n.translation && !n.rotation && !n.scale && !n.children,
    )
    const a = n.extensions?.EXT_mesh_gpu_instancing?.attributes
    const count = a ? accessors[a.TRANSLATION].count : 1
    triangles += parts[first + n.mesh].triangles * count
    objects.push({
      name: n.name,
      mesh: first + n.mesh,
      translation: a && Array.from(read(a.TRANSLATION)),
      rotation: a && Array.from(read(a.ROTATION)),
      scale: a && Array.from(read(a.SCALE)),
    })
  }
  console.log(site, triangles)
}
load('platform')
load('stairs')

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
const { structure } = await import(
  '../../src/demos/mitaka-station/structure.ts'
)
const { bridge } = await import('../../src/demos/mitaka-station/bridge.ts')
hooks.deregister()

// boxes.ts と同じ座標系で、同じ断面と色の部材はまとめて配置する。
const batches = new Map()
function box(x, y, z, w, h, d, surface, tilt = 0, cross = 0, shape) {
  const color = surface.color ?? surface
  const axis = shape === 'pipe' ? (w > d ? 'x' : 'z') : 'y'
  const key = `${shape}-${axis}-${color}`
  let group = batches.get(key)
  if (!group) {
    const geo =
      shape === 'round'
        ? new RoundedBoxGeometry(1, 1, 1, 2, 0.105)
        : shape
          ? new CylinderGeometry(0.5, 0.5, 1, 16)
          : new BoxGeometry()
    if (axis === 'x') geo.rotateZ(Math.PI / 2)
    if (axis === 'z') geo.rotateX(Math.PI / 2)
    const mesh = part(
      'Structure',
      [...new Color(color).toArray(), 1],
      geo.attributes.position.array,
      geo.index?.array ??
        Array.from({ length: geo.attributes.position.count }, (_, i) => i),
    )
    group = {
      name: 'Structure',
      mesh,
      translation: [],
      rotation: [],
      scale: [],
    }
    batches.set(key, group)
    objects.push(group)
  }
  group.translation.push(x, y, z)
  group.rotation.push(
    ...new Quaternion().setFromEuler(new Euler(cross, 0, tilt)).toArray(),
  )
  group.scale.push(w, h, d)
}
function skip() {}
// platform 用の箱は GLB の読み込み後に外れる。橋や架線の梁は残る。
platforms(box, skip, { box: skip, sign: skip })
structure(box, skip)
bridge(box)
console.log(
  'station boxes',
  Array.from(batches.values()).reduce(
    (count, item) => count + item.translation.length / 3,
    0,
  ),
)
writeFileSync(`${out}/scene.json`, JSON.stringify({ parts, objects }))
