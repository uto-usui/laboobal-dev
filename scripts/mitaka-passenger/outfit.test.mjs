import {
  eyelids,
  eyeProfile,
} from '../../src/demos/mitaka-station/people/expression.ts'
import { fingertips } from '../../src/demos/mitaka-station/people/fingertips.ts'
import {
  attachPhone,
  fingerCenters,
  handsetSize,
  relaxedHands,
  rightFingers,
} from '../../src/demos/mitaka-station/people/hands.ts'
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
import {
  detail,
  hairLayers,
} from '../../src/demos/mitaka-station/people/detail.ts'
import { bodyShape } from '../../src/demos/mitaka-station/people/shape.ts'

const directory = new URL(
  '../../src/demos/mitaka-station/assets/passengers/',
  import.meta.url,
)
const entries = JSON.parse(
  readFileSync(new URL('index.json', directory), 'utf8'),
)
const parts = catalog(entries)
const portraits = JSON.parse(
  readFileSync(new URL('./parts/face/marks.json', import.meta.url), 'utf8'),
)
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
      assert.equal(p.face.sex, p.hair.sex)
      if (p.hair.age) assert.equal(p.hair.age, p.face.age)
      if (p.shape.sex === 'm')
        assert.ok(!p.bottom.id.startsWith('bottom/skirt'))
      if (i) assert.notEqual(signature(people[i - 1]), signature(p))
      for (const slot of slots) assert.ok(p[slot].id.startsWith(`${slot}/`))
    })
  }
})

test('顔を足しても体型と服装は変わらず、同じ髪型に別の顔が現れる', () => {
  const primary = parts.filter((p) => !p.variantOf)
  const used = new Set()
  for (let block = 0; block < 3; block++) {
    const before = planOutfits(primary, block)
    const previous = new Map()
    for (const [i, { face, ...outfit }] of planOutfits(
      parts.filter((p) => p.slot !== 'hair' || !p.variantOf),
      block,
    ).entries()) {
      const { face: original, ...rest } = before[i]
      assert.deepEqual(outfit, rest)
      assert.equal(face.variantOf ?? face.id, original.id)
      const key = `${original.id}|${outfit.hair.id}`
      if (parts.some((p) => p.variantOf === original.id))
        assert.notEqual(face.id, previous.get(key))
      previous.set(key, face.id)
      used.add(face.id)
    }
  }
  assert.deepEqual(
    used,
    new Set(Object.keys(portraits).map((id) => `face/${id}`)),
  )
  for (const sex of ['f', 'm']) {
    const ages = Object.values(portraits)
      .filter((p) => p.sex === sex)
      .map((p) => Math.floor(p.years / 10))
    assert.deepEqual(new Set(ages), new Set([2, 3, 4, 5, 6]))
  }
})

test('髪を選び直しても223人の顔・体型・服・色・持ち物と専用モデルの代役は変わらない', () => {
  const places = Array.from({ length: 223 }, (_, i) => ({
    path: new Float32Array([i, 0, 0]),
    sheet: i === 0 ? 18 : i === 221 ? 35 : i === 222 ? 33 : undefined,
  }))
  const before = parts.filter((p) => p.slot !== 'hair' || !p.variantOf)
  const original = [0, 1, 2].flatMap((block) => planOutfits(before, block))
  const current = planOutfits(parts, 0, places)
  assert.equal(current.length, places.length)
  assert.deepEqual(current, planOutfits(parts, 0, places))
  const used = new Set()
  for (const [i, { hair, ...rest }] of current.entries()) {
    const { hair: old, ...previous } = original[i]
    assert.deepEqual(rest, previous)
    if (places[i].sheet) {
      assert.deepEqual(hair, old)
      continue
    }
    assert.equal(hair.sex, rest.face.sex)
    if (hair.age) assert.equal(hair.age, rest.face.age)
    if (rest.bag.id === 'bag/backpack')
      assert.ok(
        !['hair/long', 'hair/lob', 'hair/ponytail', 'hair/half-up'].includes(
          hair.id,
        ),
      )
    used.add(hair.id)
  }
  assert.deepEqual(
    used,
    new Set(parts.filter((p) => p.slot === 'hair').map((p) => p.id)),
  )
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

function checkHair(part, attribute, file) {
  const { indices, attributes: a } = part.primitives[0]
  const mesh = new T.SkinnedMesh()
  mesh.name = 'HairCards'
  const source = mesh.geometry
  const uv = attribute(a.TEXCOORD_0)
  source.setAttribute('uv', uv)
  source.setAttribute('position', attribute(a.POSITION))
  const weights = attribute(a.WEIGHTS_0)
  for (let i = 0; i < weights.count; i++) assert.equal(weights.getW(i), 0, file)
  source.setIndex(attribute(indices))
  const flowing = /^hair\/(bob|lob|half-up|long|ponytail)(@[^/]+)?\.glb$/.test(
    file,
  )
  assert.equal(a._SWING !== undefined, flowing, file)
  const swing = flowing ? attribute(a._SWING) : undefined
  const delays = new Set()
  const gains = new Set()
  // 1本の帯の各段で、Vの大きい端から小さい端までの頂点に同じ番号を振る。
  // 間引いた三角形の3点が別の毛束にまたがると、頭の前後を結ぶ板ができる。
  const strands = new Uint32Array(uv.count)
  const mainStrands = new Set()
  let id = 0
  let root
  const all = source.index.array
  for (let i = 0; i < all.length; ) {
    const tile = Math.floor(uv.getX(all[i]) * 8)
    if (tile === 4) {
      i += 3
      continue
    }
    const group = all.subarray(i, i + 6)
    if (group.some((x) => uv.getY(x) > 0.98)) {
      id++
      root = group[0]
      if (tile % 4 < 2) mainStrands.add(id)
    }
    for (const x of group) {
      // 細い三角形の途中で別の列の下毛を拾うと、地肌に点が出る。
      assert.equal(Math.floor(uv.getX(x) * 8), tile, file)
      if (strands[x]) assert.equal(strands[x], id, file)
      strands[x] = id
      // 同じ帯の左右や途中で位相が変わると、振り向いたときに毛束がねじれる。
      if (swing) {
        const lag = swing.getX(x)
        const gain = swing.getY(x)
        assert.equal(lag, swing.getX(root), file)
        assert.equal(gain, swing.getY(root), file)
        assert.ok(lag >= 0 && lag <= 1 && gain >= 0 && gain <= 1.31, file)
        if (gain && uv.getY(x) < 0.15) {
          delays.add(Math.round(lag * 10))
          gains.add(Math.round(gain * 10))
        }
      }
    }
    i += 6
  }
  if (flowing) {
    assert.ok(delays.size >= 6, file)
    assert.ok(gains.size >= 4, file)
  }
  // 透明にする毛束が下毛の中に混ざると、耳の上に奥の毛が透けて見える。
  for (const geometry of [source, detail(mesh, source, 0, true)]) {
    const [inner, outer] = hairLayers(geometry)
    assert.equal(inner.index, geometry.index)
    assert.equal(outer.index, geometry.index)
    assert.equal(outer.drawRange.start, inner.drawRange.count)
    assert.equal(
      outer.drawRange.start + outer.drawRange.count,
      geometry.index.count,
    )
    assert.ok(inner.drawRange.count > 0 && outer.drawRange.count > 0)
    for (let i = 0; i < geometry.index.count; i += 3) {
      const tile = Math.floor(uv.getX(geometry.index.getX(i)) * 8)
      assert.equal(tile % 4 === 0, i < outer.drawRange.start, file)
    }
  }
  assert.ok(id > 0)
  let count = source.index.count
  assert.equal(detail(mesh, source, 0), source)
  for (const level of [0, 1, 2, 3]) {
    const reduced = detail(mesh, source, level, level === 0)
    const index = reduced.index.array
    assert.ok(index.length > 0 && index.length < count, file)
    count = index.length
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i],
        b = index[i + 1],
        c = index[i + 2]
      assert.ok(a !== b && b !== c && c !== a, file)
      assert.equal(strands[a], strands[b], file)
      assert.equal(strands[a], strands[c], file)
      if (level === 0) mainStrands.delete(strands[a])
    }
    // 近景で曲線の段をまとめても、芯と表面の毛束は一本も落とさない。
    if (level === 0) assert.equal(mainStrands.size, 0, file)
    reduced.dispose()
  }
  source.dispose()
}

// 顔の形を替えても、目頭から目尻までの開口と指の関節を実際の配布データから取れること。
function checkPose(doc, decode, file, hands) {
  const part = (key) =>
    doc.meshes.find((m) => m.name.split('__').at(-1) === key)
  function attribute(id) {
    const a = doc.accessors[id]
    const ArrayType = {
      5121: Uint8Array,
      5122: Int16Array,
      5123: Uint16Array,
      5125: Uint32Array,
      5126: Float32Array,
    }[a.componentType]
    const data = decode(doc.bufferViews[a.bufferView])
    // 法線の 3 成分は 8 バイト境界にそろえている。
    const stride = doc.bufferViews[a.bufferView].byteStride
    const width = stride
      ? stride / ArrayType.BYTES_PER_ELEMENT
      : { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type]
    return new T.BufferAttribute(
      new ArrayType(
        data.buffer,
        data.byteOffset + (a.byteOffset ?? 0),
        a.count * width,
      ),
      width,
      a.normalized,
    )
  }
  if (part('HairCards') && !doc.asset.extras?.portrait)
    checkHair(part('HairCards'), attribute, file)
  if (!part('Cornea')) return
  const head = new T.Group()
  for (const k of ['Eye', 'Lid', 'Lash', 'Tear', 'Cornea']) {
    const mesh = new T.SkinnedMesh()
    const { attributes: a } = part(k).primitives[0]
    mesh.name = part(k).name
    mesh.geometry.setAttribute('position', attribute(a.POSITION))
    if (k === 'Cornea')
      mesh.geometry.setAttribute('uv', attribute(a.TEXCOORD_0))
    head.add(mesh)
  }
  eyelids(head)
  for (const { geometry } of head.children) {
    const iris = eyeProfile(geometry)
    assert.ok(iris.y + iris.z > 0.055 && iris.y + iris.z < 0.071, file)
    const delta = geometry.attributes.lidPose
    assert.ok(delta.array.every(Number.isFinite), file)
  }
  const tear = head.getObjectByName(part('Tear').name).geometry.attributes
    .lidPose
  for (let i = 0; i < tear.count; i++) {
    // 目頭の丸い面の上半分だけが上まぶたについて下がると、閉じ目が三角に裂ける。
    assert.ok(tear.getY(i) >= 0 && tear.getZ(i) < 0, file)
  }
  if (!doc.asset.extras?.portrait) {
    const key = file.startsWith('face/') ? file.slice(5, -4) : 'base'
    const mark = portraits[key]
    // 幅のない UV では、下まぶたに沿う反射がどこから見ても消えてしまう。
    const film = attribute(part('Tear').primitives[0].attributes.TEXCOORD_0)
    const along = new Set(),
      across = new Set()
    for (let i = 0; i < film.count; i++) {
      along.add(film.getX(i))
      across.add(film.getY(i))
    }
    assert.ok(along.size >= 32 && across.size >= 4, key)
    const lens = head.getObjectByName(part('Cornea').name).geometry
    const iris = eyeProfile(lens)
    assert.ok(Math.abs((iris.y + iris.z) * 1000 - mark.pupil) < 1, key)
    for (const side of [-1, 1]) {
      const { position } = lens.attributes
      const x = [],
        y = []
      for (let i = 0; i < position.count; i++) {
        if (position.getX(i) * side <= 0) continue
        x.push(Math.abs(position.getX(i)) * 1000)
        y.push(position.getY(i) * 1000)
      }
      const width = Math.max(...x) - Math.min(...x)
      const opening = Math.max(...y) - Math.min(...y)
      assert.ok(Math.abs(width - mark.eyeWidth) < 0.65, key)
      assert.ok(Math.abs(opening - mark.opening) < 0.95, key)
    }
  }
  const { position, lidPose: lid } = head.getObjectByName(part('Lid').name)
    .geometry.attributes
  for (const side of [-1, 1]) {
    const motion = []
    for (let i = 0; i < lid.count; i++)
      if (Math.sign(position.getX(i)) === side) motion.push(lid.getY(i))
    assert.ok(
      Math.min(...motion) < -0.003 && Math.max(...motion) > 0.0007,
      file,
    )
  }
  const { joints, inverseBindMatrices } = doc.skins[0]
  const bones = joints.map((i) =>
    Object.assign(new T.Bone(), { name: doc.nodes[i].name }),
  )
  for (const [i, index] of joints.entries())
    for (const child of doc.nodes[index].children ?? [])
      if (joints.includes(child)) bones[i].add(bones[joints.indexOf(child)])
  const skin = new T.SkinnedMesh()
  const bind = attribute(inverseBindMatrices)
  skin.skeleton = new T.Skeleton(
    bones,
    bones.map((_, i) => new T.Matrix4().fromArray(bind.array, 16 * i)),
  )
  const data = part('Skin').primitives[0].attributes
  skin.geometry.setAttribute('position', attribute(data.POSITION))
  skin.geometry.setAttribute('skinWeight', attribute(data.WEIGHTS_0))
  skin.geometry.setAttribute('skinIndex', attribute(data.JOINTS_0))
  skin.geometry.setAttribute('normal', attribute(data.NORMAL))
  if (!doc.asset.extras?.portrait) {
    // 顔を替えても鞄やスマホを握る手の位置、骨と重みは共通。
    const { position, skinIndex, skinWeight } = skin.geometry.attributes
    const points = []
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) > 1) continue
      for (const attr of [position, skinIndex, skinWeight])
        for (let j = 0; j < attr.itemSize; j++)
          points.push(attr.getComponent(i, j))
    }
    assert.ok(points.length > 0)
    hands.add(hash(Buffer.from(new Float32Array(points).buffer)))
    assert.equal(hands.size, 1, file)
  }
  const { offset, positions } = fingerCenters(skin)
  fingertips(skin, positions)
  const nail = skin.geometry.attributes.fingertip
  assert.ok(nail.array.every(Number.isFinite), file)
  // 姿勢を変える前に、指先の表側にだけ爪の幅と長さを収められる。
  const tips = new Set()
  for (let i = 0; i < nail.count; i++)
    if (nail.getZ(i) > 0.5 && Math.hypot(nail.getX(i), nail.getY(i)) < 1)
      tips.add(bones[skin.geometry.attributes.skinIndex.getX(i)].name)
  assert.equal(tips.size, 10, file)
  if (file === 'face/oval.glb') checkPhone(skin, offset)
  if (file.endsWith('/sheet33.glb')) {
    // 袖で隠れない左右の手首。位置に加えて法線と関節の重みを比べ、
    // 手首を返したときに境界だけが光ったり割れたりしないことを確かめる。
    function seam(attrs) {
      const p = attribute(attrs.POSITION)
      const n = attribute(attrs.NORMAL)
      const joint = attribute(attrs.JOINTS_0),
        weight = attribute(attrs.WEIGHTS_0)
      const points = new Map()
      for (let i = 0; i < p.count; i++) {
        if (p.getY(i) < 0.8 || p.getY(i) > 0.9) continue
        const key = [p.getX(i), p.getY(i), p.getZ(i)].join(',')
        const w = new Float32Array(bones.length)
        for (let k = 0; k < 4; k++)
          w[joint.getComponent(i, k)] += weight.getComponent(i, k)
        points.set(key, {
          side: Math.sign(p.getX(i)),
          normal: new T.Vector3().fromBufferAttribute(n, i),
          w,
        })
      }
      return points
    }
    const hands = seam(data)
    const total = { '-1': 0, 1: 0 }
    for (const [key, arm] of seam(part('Forearms').primitives[0].attributes)) {
      const hand = hands.get(key)
      if (!hand) continue
      total[arm.side]++
      assert.ok(arm.normal.dot(hand.normal) > 0.999, key)
      assert.ok(
        arm.w.every((w, i) => Math.abs(w - hand.w[i]) < 1e-5),
        key,
      )
    }
    assert.deepEqual(total, { '-1': 96, 1: 96 })
  }
  for (const side of ['l', 'r'])
    for (const finger of ['thumb', 'index', 'middle', 'ring', 'pinky'])
      for (const joint of [1, 2, 3]) {
        const name = `${finger}_0${joint}_${side}`
        assert.ok(offset.get(name)?.length() < 0.075, `${file}: ${name}`)
      }
}

// ホームで端末を見る二人は oval の手を使う。手首を基準に、端末の
// 中に入った頂点がなく、親指が画面まで届くことを実際の骨と肌で調べる。
function checkPhone(skin, offset) {
  const find = (name) => skin.skeleton.getBoneByName(name)
  const device = new T.Object3D()
  attachPhone(find('hand_r'), device)
  const hold = rightFingers(find)
  const hands = relaxedHands(find, offset, 0.41, 1)
  const { position, skinIndex } = skin.geometry.attributes
  const point = new T.Vector3()
  const half = new T.Vector3(...handsetSize).multiplyScalar(0.5)
  const thumb = skin.skeleton.bones.indexOf(find('thumb_03_r'))
  for (const angle of [-Math.PI / 2, Math.PI / 2]) {
    skin.skeleton.pose()
    hands.pose(0, 0.31, 0, 0)
    hold(0.12, 0, angle / 4)
    hands.align()
    for (const bone of skin.skeleton.bones)
      if (!bone.parent) bone.updateMatrixWorld(true)
    const inverse = device.matrixWorld.clone().invert()
    let contact = Infinity,
      clearance = Infinity
    for (let i = 0; i < position.count; i++) {
      if (position.getX(i) > 0 || position.getY(i) > 0.855) continue
      skin.getVertexPosition(i, point).applyMatrix4(inverse)
      if (
        skinIndex.getX(i) === thumb &&
        Math.abs(point.x) < 0.0325 &&
        Math.abs(point.y) < 0.0675
      )
        contact = Math.min(contact, point.z - 0.005)
      clearance = Math.min(
        clearance,
        Math.max(
          Math.abs(point.x) - half.x,
          Math.abs(point.y) - half.y,
          Math.abs(point.z) - half.z,
        ),
      )
    }
    assert.ok(clearance >= 0, `端末と手のすき間 ${clearance} m`)
    assert.ok(
      contact >= 0 && contact < 0.001,
      `親指と画面のすき間 ${contact} m`,
    )
  }
}

test('配布用の全 GLB を共有バッファと合わせて展開できる', async () => {
  await MeshoptDecoder.ready
  const common = new Map()
  const longTextures = new Map()
  const hands = new Set()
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
    assert.ok(bytes.length <= 50 * 1024 * 1024, file)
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
      assert.ok(data.length <= 50 * 1024 * 1024, uri)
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
    checkPose(doc, decode, file, hands)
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
            assert.ok(top.length <= 50 * 1024 * 1024, uri)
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
