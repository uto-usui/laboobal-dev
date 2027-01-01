import * as T from 'three'
import type { GLTFParser } from 'three/addons/loaders/GLTFLoader.js'
import { cloth, isHeroCloth } from './hero-cloth'
import { hair } from './hero-hair'
import { diffusion, skin } from './hero-skin'
import { eyes } from './hero-eyes'

export type Shader = T.WebGLProgramParametersWithUniforms

// extras はテクスチャ番号ではなく images の添字。GLB の既存のバッファと
// KTX2 デコーダーを使い、色変換をかけずに元の UV に重ねる。
export async function portrait(parser: GLTFParser, textures: Set<T.Texture>) {
  const {
    skin: response,
    trim,
    complexion,
    sheen,
  } = parser.json.asset.extras.portrait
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
  const bare = parser.json.materials.some(
    (m: { name: string }) => m.name === 'BareSkin',
  )
  const sclera = extras('Skin').sclera ?? 1
  const eyeProfile = extras('Skin').iris
  const iris = eyeProfile && new T.Vector4().fromArray(eyeProfile)
  const scatter = diffusion()
  textures.add(scatter)
  return (
    mat: T.MeshStandardMaterial,
    gaze: T.Vector3,
    profile?: T.Vector4,
  ) => {
    const name = mat.name
    if (name === 'BareSkin' || (bare && name === 'Legs')) {
      // 首から胸元と足元は肌の画像を持たない。上からの白色灯の回り込みを
      // 顔に近づける。タイツにも使う Legs は素肌のある衣装に限る。
      mat.onBeforeCompile = (program) => {
        program.vertexShader =
          'varying float shoulder;\n' +
          program.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\nshoulder=smoothstep(1.29,1.41,position.y);',
          )
        program.fragmentShader =
          'varying float shoulder;\n' +
          program.fragmentShader.replace(
            '#include <aomap_fragment>',
            `
          #include <aomap_fragment>
          // 足元には白い天井からの光が届きにくい。
          vec3 fill=${
            name === 'Legs'
              ? 'vec3(1.32,.56,.44)'
              : 'mix(vec3(1.78,.91,.74),vec3(1.29,.73,.61),shoulder)'
          };
          reflectedLight.indirectDiffuse=1.16*reflectedLight.indirectDiffuse+diffuseColor.rgb*fill;
        `,
          )
      }
    } else if (name === 'OatKnit') {
      mat.onBeforeCompile = (program) => {
        program.fragmentShader = program.fragmentShader.replace(
          '#include <aomap_fragment>',
          `
          #include <aomap_fragment>
          reflectedLight.indirectDiffuse += diffuseColor.rgb*vec3(1.126,.572,.486);
        `,
        )
        program.fragmentShader = program.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `
          #include <roughnessmap_fragment>
          #ifdef USE_NORMALMAP
            // 編み地の法線の撚りで糸の濃淡と光沢をそろえ、遠くは縮小画像に任せる。
            vec2 fiber=texture2D(normalMap,vNormalMapUv,-.87).rg-.5;
            fiber+=texture2D(normalMap,vNormalMapUv*.31,-.6).gr-.5;
            float melange=clamp(dot(fiber,vec2(3.07,-2.3)),-.48,.46);
            diffuseColor.rgb*=1.+melange;
            roughnessFactor=clamp(roughnessFactor-.37*melange,.52,.92);
          #endif
        `,
        )
      }
    } else if (name === 'Ivory') {
      // 天井灯の下で白い編み地が灰色に沈む分だけ、拡散光の回り込みを補う。
      mat.onBeforeCompile = (program) => {
        program.fragmentShader = program.fragmentShader.replace(
          '#include <aomap_fragment>',
          '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= 1.86;',
        )
      }
    } else if (isHeroCloth(name)) {
      mat.onBeforeCompile = (program) => cloth(program, name)
    } else if (name === 'HairCards') {
      if (extras('HairCards').longHair && mat.map) {
        mat.map.anisotropy = 8
        const tint = extras('HairCards').tint
        if (tint) mat.color.fromArray(tint)
        mat.defines = { ...mat.defines, LONG_HAIR: 1 }
      }
      mat.onBeforeCompile = (program) => hair(program, flow, haircut, sheen)
    } else if (name === 'Skin') {
      mat.defines = { ...mat.defines, PASSENGER_SKIN: 1 }
      mat.onBeforeCompile = (program) =>
        skin(program, scatter, cavity, skinResponse, bare, complexion)
    } else if (name === 'Eye' || name === 'Cornea' || name === 'Tear') {
      if (name === 'Cornea') {
        mat.transparent = true
        mat.depthWrite = false
      }
      mat.onBeforeCompile = (program) =>
        eyes(program, name, sclera, iris ?? profile, gaze)
    } else return
    mat.customProgramCacheKey = () => `portrait-${name}-${bare}`
  }
}
