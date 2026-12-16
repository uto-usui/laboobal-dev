import { restoreLevels } from '../../src/demos/mitaka-station/people/skin-detail.ts'
import { hash } from './packing.mjs'
import { gunzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import * as T from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import {
  assemble,
  catalog,
  distribution,
  planOutfits,
  signature,
  slots,
} from '../../src/demos/mitaka-station/people/outfit.ts'
import { bodyShape } from '../../src/demos/mitaka-station/people/shape.ts'

const directory = new URL(
  '../../src/demos/mitaka-station/assets/passengers/',
  import.meta.url,
)
const entries = JSON.parse(
  readFileSync(new URL('index.json', directory), 'utf8'),
)
const parts = catalog(entries)
test('部品の仕様と一覧が一致し、体型の変位が有限値になる', () => {
  for (const part of entries) {
    assert.deepEqual(
      JSON.parse(readFileSync(new URL(`${part.id}.json`, directory), 'utf8')),
      part,
    )
    if (!part.file) {
      assert.equal(part.id, 'bag/none')
      continue
    }
    const bytes = readFileSync(new URL(part.file, directory))
    const data = part.grid ? gunzipSync(bytes) : bytes
    if (part.grid) {
      assert.equal(part.grid.compression, 'gzip')
      assert.equal(
        data.length,
        part.grid.count.reduce((a, b) => a * b, 12),
      )
      const grid = new Float32Array(
        data.buffer,
        data.byteOffset,
        data.byteLength / 4,
      )
      assert.ok(grid.every(Number.isFinite))
    } else {
      assert.equal(data.toString('ascii', 0, 4), 'glTF')
      assert.equal(data.readUInt32LE(8), data.length)
      const doc = JSON.parse(
        data.toString('utf8', 20, 20 + data.readUInt32LE(12)),
      )
      assert.equal(doc.skins.length, 1)
      assert.equal(doc.skins[0].joints.length, 56)
      assert.equal(doc.animations, undefined)
      for (const n of doc.nodes.filter((n) => n.mesh !== undefined)) {
        assert.equal(n.skin, 0)
        assert.ok(n.name.startsWith(`${part.id.replace('/', '__')}__`))
      }
    }
  }
})

test('100人ごとの割合、半袖と髪型、2回目の配役を確認する', () => {
  for (let block = 0; block < 3; block++) {
    const people = planOutfits(parts, block)
    assert.deepEqual(people, planOutfits(parts, block))
    assert.equal(people.length, 100)
    for (const [category, count] of Object.entries(distribution)) {
      assert.equal(
        people.filter((p) => p.top.category === category).length,
        count,
      )
    }
    assert.equal(people.filter((p) => p.top.id === 'top/tee').length, 4)
    people.forEach((p, i) => {
      assert.equal(p.face.sex, p.shape.sex)
      assert.equal(p.face.age, p.shape.age)
      assert.equal(
        p.face.sex === 'f',
        ['hair/bob', 'hair/ponytail'].includes(p.hair.id),
      )
      if (p.shape.sex === 'm')
        assert.ok(!p.bottom.id.startsWith('bottom/skirt'))
      if (i) assert.notEqual(signature(people[i - 1]), signature(p))
      for (const slot of slots) assert.ok(p[slot].id.startsWith(`${slot}/`))
    })
  }
})

test('専用の髪を優先し、両側の禁止指定を守る', () => {
  const fit = {
    slot: 'hair',
    id: 'hair/bob',
    fitFace: 'face/oval',
    file: 'hair/bob@oval.glb',
  }
  const chosen = assemble([...parts, fit], 4, {
    face: 'face/oval',
    hair: 'hair/bob',
  })
  assert.equal(chosen.hair.file, fit.file)
  assert.throws(() =>
    assemble(parts, 0, { face: 'face/oval', hair: 'hair/fade' }),
  )
  assert.throws(() =>
    assemble(
      [
        ...parts,
        {
          slot: 'top',
          id: 'top/conflict',
          category: 'light',
          exclude: ['bag/none'],
        },
      ],
      0,
      { top: 'top/conflict', bag: 'bag/none' },
    ),
  )
  assert.throws(() => planOutfits(catalog([])), /Missing categories/)
})

test('変形は同じ形状で共有し、元の形状と他の体型に影響させない', () => {
  const g = new T.BoxGeometry(0.15, 0.12, 0.12)
  g.translate(0, 1.01, 0)
  const positions = g.getAttribute('position').array.slice()
  const shape = parts.find((p) => p.id === 'shape/m-large')
  const data = gunzipSync(readFileSync(new URL(shape.file, directory)))
  const field = bodyShape(
    shape.grid,
    new Float32Array(data.buffer, data.byteOffset, data.byteLength / 4),
  )
  const result = field.apply(g)
  assert.equal(field.apply(g), result)
  assert.notEqual(g, result)
  assert.deepEqual(g.getAttribute('position').array, positions)
  const normal = result.getAttribute('normal')
  for (let i = 0; i < normal.count; i++) {
    assert.ok(
      Math.abs(new T.Vector3().fromBufferAttribute(normal, i).length() - 1) <
        1e-5,
    )
  }
  field.dispose()
  g.dispose()
})

test('配布用の全 GLB を共有バッファと合わせて展開できる', async () => {
  await MeshoptDecoder.ready
  const common = new Map()
  const longTextures = new Map()
  let baseRig
  const models = [
    '../../people/passenger.glb',
    '../../people/hero.glb',
    ...readdirSync(new URL('../../people/', directory))
      .filter((name) => /^sheet\d+\.glb$/.test(name))
      .map((name) => `../../people/${name}`),
    ...entries.map((p) => p.file).filter((file) => file?.endsWith('.glb')),
  ]
  for (const file of models) {
    const bytes = readFileSync(new URL(file, directory))
    assert.ok(bytes.length < 100_000_000)
    const end = 20 + bytes.readUInt32LE(12)
    const doc = JSON.parse(bytes.toString('utf8', 20, end))
    const buffers = doc.buffers.map(({ uri, byteLength }, index) => {
      if (index === 0) return bytes.subarray(end + 8)
      if (!uri) return
      if (!common.has(uri))
        common.set(
          uri,
          readFileSync(new URL(`../../public${uri}`, import.meta.url)),
        )
      const data = common.get(uri)
      assert.equal(data.length, byteLength)
      return data
    })
    const ext = 'EXT_meshopt_compression'
    assert.ok(doc.extensionsRequired.includes(ext))
    function source({ buffer, byteOffset = 0, byteLength }) {
      const data = buffers[buffer].subarray(byteOffset, byteOffset + byteLength)
      assert.equal(data.length, byteLength)
      return data
    }
    if (file.startsWith('../../people/')) {
      // 主人公の服や顔を差し替えても基準体の接地と手の動きを保つ。
      const skin = doc.skins[0]
      const data = (id) => source(doc.bufferViews[doc.accessors[id].bufferView])
      const rig = {
        bones: skin.joints.map((id) => {
          const node = doc.nodes[id]
          return [
            node.name,
            node.translation,
            node.rotation,
            node.children?.map((i) => doc.nodes[i].name),
          ]
        }),
        bind: data(skin.inverseBindMatrices),
        actions: doc.animations.map((clip) => [
          clip.name,
          clip.channels.map(({ target, sampler }) => {
            const channel = clip.samplers[sampler]
            return [
              doc.nodes[target.node].name,
              target.path,
              data(channel.input),
              data(channel.output),
            ]
          }),
        ]),
      }
      assert.equal(rig.bones.length, 56)
      if (baseRig) assert.deepEqual(rig, baseRig)
      else baseRig = rig
    }
    function decode(view) {
      const c = view.extensions?.[ext]
      if (!c) return source(view)
      assert.equal(c.count * c.byteStride, view.byteLength)
      const target = new Uint8Array(view.byteLength)
      MeshoptDecoder.decodeGltfBuffer(
        target,
        c.count,
        c.byteStride,
        source(c),
        c.mode,
        c.filter,
      )
      return target
    }
    for (const view of doc.bufferViews) {
      if (view.extensions?.[ext]) decode(view)
    }
    const marker = doc.asset.extras?.portrait
    if (file === '../../people/hero.glb') assert.equal(marker?.version, 1)
    if (file === '../../people/passenger.glb') assert.equal(marker, undefined)
    if (marker) {
      assert.equal(marker.version, 1)
      assert.equal(marker.skin.length, 3)
      assert.equal(marker.trim.length, 2)
      assert.ok([...marker.skin, ...marker.trim].every(Number.isFinite))
      const skin = doc.materials.find((m) => m.name === 'Skin')
      assert.equal(doc.images[skin.extras.cavity].name, 'Cavity')

      const hair = doc.materials.find((m) => m.name === 'HairCards')
      assert.equal(doc.images[hair.extras.bundleFlow].name, 'BundleFlow')
      assert.equal(doc.images[hair.extras.bundleId].name, 'Strands-ID')
      for (const name of ['Strands-Cards', 'Iris', 'FlameNormal'])
        assert.ok(doc.images.some((image) => image.name === name))

      if (hair.extras.longHair) {
        for (const name of ['Strands-Cards', 'BundleFlow', 'Strands-ID']) {
          const image = doc.images.find((img) => img.name === name)
          const view = doc.bufferViews[image.bufferView]
          const uri = doc.buffers[view.buffer].uri
          assert.ok(uri)
          const key = [uri, view.byteOffset ?? 0, view.byteLength]
          if (longTextures.has(name))
            assert.deepEqual(key, longTextures.get(name))
          longTextures.set(name, key)
          if (name !== 'Strands-ID') {
            const data = source(view)
            assert.equal(data.readUInt32LE(20), 8 * (64 + 16))
            assert.equal(data.readUInt32LE(24), 5 * (512 + 16))
          }
        }
      }

      // 1 枚の途中で間引かないよう、各三角形の 3 頂点は同じ束に属する。
      const card = doc.meshes
        .flatMap((mesh) => mesh.primitives)
        .find((p) => p.attributes._BUNDLE !== undefined)
      function array(id, componentType, Type) {
        const a = doc.accessors[id]
        assert.equal(a.componentType, componentType)
        const raw = decode(doc.bufferViews[a.bufferView])
        return new Type(
          raw.buffer,
          raw.byteOffset + (a.byteOffset ?? 0),
          a.count,
        )
      }
      const index = array(card.indices, 5125, Uint32Array)
      const ids = array(card.attributes._BUNDLE, 5126, Float32Array)
      const bundles = new Map()
      for (let i = 0; i < index.length; i += 3) {
        const id = ids[index[i]]
        assert.ok(Number.isInteger(id))
        assert.equal(ids[index[i + 1]], id)
        assert.equal(ids[index[i + 2]], id)
        bundles.set(id, (bundles.get(id) ?? 0) + 1)
      }
      assert.ok(bundles.size > 0)
      for (let id = 0; id < bundles.size; id++)
        assert.equal(bundles.get(id), 48)
    }
    for (const image of doc.images ?? []) {
      const data = source(doc.bufferViews[image.bufferView])
      if (image.name === 'Strands-ID') {
        assert.equal(image.mimeType, 'image/png')
        assert.equal(data.toString('ascii', 1, 4), 'PNG')
      } else {
        assert.equal(image.mimeType, 'image/ktx2')
        assert.equal(data.toString('ascii', 1, 7), 'KTX 20')
        assert.ok(data.readUInt32LE(40) > 1)
        if (/^(Pores|Complexion|FlameNormal|SkinGloss)/.test(image.name)) {
          const hero = file.endsWith('/hero.glb')
          let level = data
          const detail = image.extras.detail
          assert.equal(detail.length, hero ? 1 : 2)
          assert.equal(data.readUInt32LE(20), hero ? 1536 : 384)
          for (const { uri, header } of detail) {
            const top = readFileSync(
              new URL(`../../public${uri}`, import.meta.url),
            )
            assert.equal(uri, `/mitaka-station/passengers/${hash(top)}.bin`)
            const raw = (b) =>
              b.buffer.slice(b.byteOffset, b.byteOffset + b.length)
            const full = Buffer.from(
              restoreLevels(raw(level), raw(top), header),
            )
            const levels = full.readUInt32LE(40)
            assert.equal(header, 80 + 24 * levels)
            assert.equal(
              full.readUInt32LE(20),
              level.readUInt32LE(20) === 384 ? 1536 : 3072,
            )
            let offset = full.length
            for (let i = 0; i < levels; i++) {
              const at = 80 + 24 * i
              const start = Number(full.readBigUInt64LE(at))
              assert.equal(start + Number(full.readBigUInt64LE(at + 8)), offset)
              offset = start
            }
            // 遠景と近景の同じ縮小段に再圧縮による差がない。
            assert.deepEqual(
              full.subarray(offset, level.length),
              level.subarray(offset),
            )
            level = full
          }
        }
      }
    }
  }
  // 共通の骨格や衣装と、長い髪のアトラスの二つに限る。
  assert.equal(common.size, 2)
  assert.equal(longTextures.size, 3)
  assert.equal(new Set([...longTextures.values()].map(([uri]) => uri)).size, 1)
  for (const [uri, data] of common)
    assert.equal(uri, `/mitaka-station/passengers/${hash(data)}.bin`)
})
