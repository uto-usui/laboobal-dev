import * as T from 'three'
import type { Appearance } from '../../../../../scripts/mitaka-lab/appearance'
import { replace } from '../light/station'
import colorUrl from './color.webp?url'
import normalUrl from './normal.webp?url'

async function image(url: string, colorSpace: T.ColorSpace) {
  const map = await new T.TextureLoader().loadAsync(url)
  map.flipY = false
  map.colorSpace = colorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 8
  return map
}

// 顔に届く光は床の半分以下で、反射率を実測の値にすると画面では黒く沈む。
// 光と露出を直すまでは、頬が今までの肌と同じ明るさになる倍率で補う。
const fill = '2.9'

export function skin(source: string) {
  const edit = (from: string, to: string) => {
    source = replace(source, from, to)
  }
  edit('diffuseColor.rgb*=responseAtPoint;', `diffuseColor.rgb*=${fill};`)
  // 毛穴、頬の赤み、色の粒は画像に入っている。
  edit('normal=normalize(normal+tbn*vec3(micro*1.05*pore,0.));', '')
  edit('diffuseColor.rgb*=mix(vec3(1.),vec3(1.012,.964,.959),blush);', '')
  edit('diffuseColor.rgb*=max(.74,1.+clamp(grain*1.55,-.24,.22)*fine);', '')
  edit('-.061*oil+.31*grain*fine', '-.061*oil')
  if (!source.includes('vec3 fieldColor = ')) return source
  // 赤い光ほど肌の中で広がるので、毛穴の陰は青に強く、赤に弱く出る。
  edit(
    'vec3 fieldColor = bakedLight(worldPoint,fieldNormal);',
    `vec3 fieldColor = bakedLight(worldPoint,fieldNormal);
    vec3 broadColor = bakedLight(worldPoint,inverseTransformDirection(nonPerturbedNormal,viewMatrix));
    fieldColor = mix(fieldColor,broadColor,vec3(.72,.42,.25));`,
  )
  return source
}

export async function setup(): Promise<Appearance> {
  const [color, normal] = await Promise.all([
    image(colorUrl, T.SRGBColorSpace),
    image(normalUrl, T.NoColorSpace),
  ])
  return {
    // vertex で替えると、近づいたときに元の画像の高い解像度で上書きされる。
    prepare(root) {
      root.traverse((object) => {
        if (!(object instanceof T.SkinnedMesh)) return
        const material = object.material as T.MeshStandardMaterial
        if (material.name !== 'Skin') return
        material.map = color
        material.normalMap = normal
      })
    },
    vertex(mesh) {
      if ((mesh.material as T.Material).name !== 'Skin') return
      return {
        key: 'scanned-skin',
        apply(program) {
          // 影の材質にも呼ばれる。肌の式が無ければ何もしない。
          if (program.fragmentShader.includes('responseAtPoint'))
            program.fragmentShader = skin(program.fragmentShader)
        },
      }
    },
  }
}
