import * as T from 'three'
import type { GLTFParser } from 'three/addons/loaders/GLTFLoader.js'
import { hair } from './hero-hair'
import { diffusion, skin } from './hero-skin'
import { eyes } from './hero-eyes'

export type Shader = T.WebGLProgramParametersWithUniforms

// extras はテクスチャ番号ではなく images の添字。GLB の既存のバッファと
// KTX2 デコーダーを使い、色変換をかけずに元の UV に重ねる。
export async function portrait(parser: GLTFParser, textures: Set<T.Texture>) {
  const { skin: response, trim } = parser.json.asset.extras.portrait
  // 値を材質ごとの uniform に渡し、同じプログラムを別の人物にも使う。
  const skinResponse = new T.Vector3().fromArray(response)
  const haircut = new T.Vector2().fromArray(trim)
  const extras = (name: string) =>
    parser.json.materials.find((m: { name: string }) => m.name === name).extras
  async function image(index: number) {
    const map = await parser.loadImageSource(index, parser.options.ktx2Loader)
    map.flipY = false
    map.colorSpace = T.NoColorSpace
    textures.add(map)
    return map
  }
  const [flow, cavity] = await Promise.all([
    image(extras('HairCards').bundleFlow),
    image(extras('Skin').cavity),
  ])
  const scatter = diffusion()
  textures.add(scatter)
  return (mat: T.MeshStandardMaterial) => {
    const name = mat.name
    if (name === 'HairCards') {
      mat.onBeforeCompile = (program) => hair(program, flow, haircut)
    } else if (name === 'Skin') {
      mat.defines = { ...mat.defines, PASSENGER_SKIN: 1 }
      mat.onBeforeCompile = (program) =>
        skin(program, scatter, cavity, skinResponse)
    } else if (name === 'Eye' || name === 'Cornea' || name === 'Tear') {
      if (name === 'Cornea') {
        mat.transparent = true
        mat.depthWrite = false
      }
      mat.onBeforeCompile = (program) => eyes(program, name)
    } else return
    mat.customProgramCacheKey = () => `portrait-${name}`
  }
}
