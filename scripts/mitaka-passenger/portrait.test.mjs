import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as T from 'three'
import { eyes } from '../../src/demos/mitaka-station/people/hero-eyes.ts'
import { hair } from '../../src/demos/mitaka-station/people/hero-hair.ts'
import {
  diffusion,
  skin,
} from '../../src/demos/mitaka-station/people/hero-skin.ts'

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
