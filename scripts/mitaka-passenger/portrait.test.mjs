import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as T from 'three'
import {
  attention,
  blinkMaterial,
} from '../../src/demos/mitaka-station/people/expression.ts'
import { relaxedHands } from '../../src/demos/mitaka-station/people/hands.ts'
import { fabric } from '../../src/demos/mitaka-station/people/fabric.ts'
import { eyes } from '../../src/demos/mitaka-station/people/hero-eyes.ts'
import { crowdHair } from '../../src/demos/mitaka-station/people/crowd-hair.ts'
import { hairMotion } from '../../src/demos/mitaka-station/people/hair-motion.ts'
import { hair } from '../../src/demos/mitaka-station/people/hero-hair.ts'
import {
  diffusion,
  skin,
} from '../../src/demos/mitaka-station/people/hero-skin.ts'
import { portrait as wardrobe } from './hero/wardrobe/outfit.mjs'

test('個別モデルの GLB で色の画像は sRGB、法線と毛流れはリニア', () => {
  for (const number of [11, 18, 33, 35]) {
    const profile = JSON.parse(
      readFileSync(
        new URL(`./study/profiles/${number}.json`, import.meta.url),
        'utf8',
      ),
    )
    const bytes = readFileSync(
      new URL(
        `../../src/demos/mitaka-station/people/${profile.asset}.glb`,
        import.meta.url,
      ),
    )
    const end = 20 + bytes.readUInt32LE(12)
    const doc = JSON.parse(bytes.toString('utf8', 20, end))
    assert.equal(doc.asset.extras.relaxedHands, profile.relaxedHands)
    assert.deepEqual(doc.asset.extras.portrait, {
      version: 1,
      skin: profile.skin.response,
      trim: [profile.hair.temple, profile.hair.nape],
      // 主人公は髪と服を作り直しているので、その値で上書きする。
      ...(number === 11 ? wardrobe : {}),
    })
    const skin = doc.materials.find((m) => m.name === 'Skin')
    assert.deepEqual(skin.extras.iris, profile.skin.iris)
    assert.ok(!doc.images.some((i) => i.name === 'Pores'))
    const transfer = (name) => {
      const image = doc.images.find((i) => i.name === name)
      assert.equal(image.mimeType, 'image/ktx2')
      const view = doc.bufferViews[image.bufferView]
      const uri = doc.buffers[view.buffer].uri
      const source = uri
        ? readFileSync(new URL(`../../public${uri}`, import.meta.url))
        : bytes.subarray(end + 8)
      const offset = view.byteOffset ?? 0
      // KTX2 のデータ形式記述子の transferFunction。色以外で sRGB 復号すると法線が傾く。
      return source[offset + source.readUInt32LE(offset + 48) + 14]
    }
    if (profile.clothes === 'winter') {
      assert.equal(transfer('TweedCloth'), 2)
      assert.equal(transfer('TweedWeave'), 1)
      for (const name of ['PleatedSkirt', 'BootShaft', 'Stockings'])
        assert.ok(doc.meshes.some((m) => m.name === name))
    }
    for (const name of ['Complexion', 'Iris', 'Strands-Cards'])
      assert.equal(transfer(name), 2)
    for (const name of ['Cavity', 'SkinRoughness', 'FlameNormal', 'BundleFlow'])
      assert.equal(transfer(name), 1)
  }
})

test('散乱の表は平面で拡散反射に戻り、曲面の明暗の境では赤が最も遠くまで届く', () => {
  const lut = diffusion()
  const { width, height, data } = lut.image
  const flat = data.subarray(0, width * 4)
  for (let i = 0; i < width; i++) {
    const cos = (2 * i) / (width - 1) - 1
    for (let c = 0; c < 3; c++)
      assert.ok(Math.abs(flat[4 * i + c] / 255 - Math.max(0, cos)) < 1 / 255)
  }
  const center = ((height - 1) * width + width / 2) * 4
  const [red, green, blue] = data.slice(center, center + 3)
  assert.ok(red > green && green > blue && blue > 0)
  lut.dispose()
})

test('three.js の照明の更新で個別モデルの計算が抜け落ちない', () => {
  // 置換先がなくても元のシェーダーは動く。実際のチャンクに各処理が入るかを見る。
  const program = () => ({ ...T.ShaderLib.physical, uniforms: {} })
  const face = program(),
    card = program(),
    eye = program(),
    lens = program()
  skin(face, new T.Texture(), new T.Texture(), new T.Vector3(1, 1, 1))
  hair(card, new T.Texture(), new T.Vector2(1, 1))
  eyes(eye, 'Eye')
  eyes(lens, 'Cornea')
  assert.ok(face.uniforms.headResponse.value.isVector3)
  assert.ok(card.uniforms.trimShape.value.isVector2)
  assert.match(face.fragmentShader, /texture2D\(diffusionMap,/)
  assert.match(face.fragmentShader, /specularBRDF = mix\(/)
  assert.match(card.fragmentShader, /scatterHair\(directLight.direction,/)
  assert.match(card.fragmentShader, /texture2D\(bundleFlow,/)
  assert.match(eye.fragmentShader, /texture2D\(map,uv\)/)
  assert.match(lens.fragmentShader, /getIBLRadiance\(look,/)
  assert.match(lens.vertexShader, /objectNormal=normalize\(mix\(/)
})

test('乗客の髪は頂点も毛流れも同じ骨で動き、天井の光を二つの帯で返す', () => {
  const program = { ...T.ShaderLib.physical, uniforms: {} }
  crowdHair(program, 0.63)
  assert.equal(program.uniforms.silver.value, 0.63)
  assert.match(program.vertexShader, /objectTangent=mat3\(hairPose\)/)
  assert.match(program.vertexShader, /transformed=\(hairPose\*/)
  assert.match(program.fragmentShader, /hemisphereLights\[0\].skyColor/)
  assert.match(program.fragmentShader, /bands\.x.*bands\.y/)
  assert.doesNotMatch(
    program.fragmentShader,
    /#include <lights_fragment_begin>/,
  )
})

test('ロングの毛先は束によって逆向きに動く時刻があり、止まると振れが収まる', () => {
  const mesh = new T.SkinnedMesh()
  mesh.name = 'hair__long__HairCards'
  mesh.geometry.setAttribute(
    '_swing',
    new T.Float32BufferAttribute([0, 1, 1, 1], 2),
  )
  const mat = new T.MeshStandardMaterial()
  const update = hairMotion(mesh, mat)
  const program = { ...T.ShaderLib.physical, uniforms: {} }
  mat.onBeforeCompile(program)
  assert.match(program.vertexShader, /mix\(tail,lag,_swing.x\)\*_swing.y/)
  const { tail, lag } = program.uniforms
  let previousTail = 0
  let previousLag = 0
  let reversed = false
  for (let i = 0; i < 120; i++) {
    update(1 / 60, (i % 60) / 60, 1, 0, 0)
    // 振れ幅だけが異なる場合は、同じコマで左右の向きが逆になることはない。
    const dx = tail.value.x - previousTail
    const delayed = lag.value.x - previousLag
    if (dx < -0.0001 && delayed > 0.0001) reversed = true
    previousTail = tail.value.x
    previousLag = lag.value.x
  }
  assert.ok(reversed)
  for (let i = 0; i < 90; i++) update(1 / 60, 0, 0, 0, 0)
  for (const tip of [tail, lag]) assert.ok(tip.value.length() < 0.0001)
  mesh.geometry.dispose()
  mesh.material.dispose()
  mat.dispose()
})

test('虹彩の倍率と角膜の反射の中心を同じ設定から読む', () => {
  const profile = new T.Vector4(1.075, 0.03062, 0.03165, 1.58385)
  for (const name of ['Eye', 'Cornea']) {
    const shader = { ...T.ShaderLib.physical, uniforms: {} }
    eyes(shader, name, 1, profile)
    assert.equal(shader.uniforms.irisProfile.value, profile)
    if (name === 'Eye') assert.match(shader.fragmentShader, /\/irisProfile.x/)
    else assert.match(shader.vertexShader, /irisProfile.w/)
  }
})

test('歩調の違う二人は別々に瞬き、同じ時刻に戻れば視線と表情も戻る', () => {
  const a = attention(0)
  const b = attention(0.38)
  a.look(0, 0, 0)
  const initial = a.gaze.clone()
  const expression = a.movement.clone()
  let closed = 0,
    separate = false
  for (let i = 0; i <= 1200; i++) {
    a.look(i / 60, 0.8, -0.4)
    b.look(i / 60, -0.5, 0.2, 0.7)
    if (a.gaze.z > 0.95) closed++
    if (a.gaze.z > 0.95 && b.gaze.z < 0.1) separate = true
    for (const { gaze, movement } of [a, b]) {
      assert.ok(gaze.z >= 0 && gaze.z <= 1)
      assert.ok(Math.hypot(gaze.x, gaze.y) < 0.003)
      assert.ok(movement.length() < 0.003)
    }
  }
  assert.ok(separate && closed >= 4)
  a.look(0, 0, 0)
  assert.deepEqual(a.gaze, initial)
  assert.deepEqual(a.movement, expression)
})

test('空いた手だけ歩調に合わせて曲げ、寸法の違う手でも関節の中心を保つ', () => {
  function sample(phase) {
    const bones = new Map()
    function find(name) {
      const bone = new T.Bone()
      bone.name = name
      bones.set(name, bone)
      return bone
    }
    const center = new T.Vector3(-0.028, 0.006, 0.003)
    const offsets = new Map([['index_01_r', center]])
    const hands = relaxedHands(find, offsets, 0.27, 0.92, 'l')
    hands.pose(2.5, phase, 1, 0)
    hands.align()
    const index = bones.get('index_01_r')
    const pivot = center
      .clone()
      .applyQuaternion(index.quaternion)
      .add(index.position)
    assert.ok(pivot.distanceTo(center) < 1e-8)
    return bones
  }
  const a = sample(0.18),
    b = sample(0.68)
  for (const name of ['thumb_03_l', 'middle_02_l', 'pinky_01_l', 'hand_l'])
    assert.ok(a.get(name).quaternion.equals(b.get(name).quaternion))
  for (const name of ['index_01_r', 'middle_02_r', 'pinky_03_r', 'hand_r'])
    assert.ok(a.get(name).quaternion.angleTo(b.get(name).quaternion) > 0.01)
})

test('角膜は瞳と同じ瞬きの量で覆い、服だけに織り目を載せる', () => {
  const gaze = new T.Vector3(0.0005, 0, 0.5)
  const lens = new T.MeshStandardMaterial()
  lens.name = 'Cornea'
  lens.onBeforeCompile = (program) =>
    eyes(program, lens.name, 1, undefined, gaze)
  blinkMaterial(lens, gaze)
  const shader = { ...T.ShaderLib.physical, uniforms: {} }
  lens.onBeforeCompile(shader)
  assert.equal(shader.uniforms.motionEye.value, gaze)
  assert.equal(shader.uniforms.gaze.value, gaze)
  assert.match(shader.fragmentShader, /openUntil < motionEye/)
  const cloth = new T.MeshStandardMaterial()
  cloth.name = 'Shell'
  const mesh = new T.SkinnedMesh()
  mesh.name = 'top__knit__Outer'
  fabric(mesh, cloth)
  const wool = { ...T.ShaderLib.physical, uniforms: {} }
  cloth.onBeforeCompile(wool)
  assert.ok(wool.uniforms.yarn.value.isVector4)
  assert.match(wool.fragmentShader, /wrinkles\(panelPoint\)/)
  assert.doesNotMatch(shader.fragmentShader, /wrinkles\(panelPoint\)/)
})
