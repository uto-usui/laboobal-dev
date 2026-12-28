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

// 画像の反射率を実測の値にした分だけ、肌は暗くなる。元の肌に近い明るさに戻す倍率。
const fill = '2.9'
// 光の格子から届く光の倍率。日陰の明るさは、ほぼこれで決まる。今は fill と同じ値だが、格子の光を直したら選び直す。
const shade = '2.9'

// 元のつやは 3 つのライトを屋根と関係なく反射する。格子の中では、西日と、格子から引いた光に替える。
const gloss = /* glsl */ `
  float skinSun=sunlight(worldPoint+fieldNormal*.004);
  if(fieldWeight>0.){
    vec3 eye=normalize(vViewPosition);
    float cavityOpen=detailSkin>0.?mix(1.,specularVisibility,detailSkin):1.;
    vec3 mirror=reflect(-eye,normal);
    // 荒い面の反射は法線の側へ寄る。
    vec3 toward=normalize(mix(mirror,normal,material.roughness*material.roughness));
    vec3 around=bakedLight(worldPoint,inverseTransformDirection(toward,viewMatrix))*${shade};
    vec3 soft=around*EnvironmentBRDF(normal,eye,material.specularColor,material.specularF90,material.roughness)*cavityOpen;
    // 下を向いた面に映るのは、駅ではなく自分の首と胸。
    soft*=smoothstep(-.7,0.,fieldNormal.y);
    ReflectedLight evening=ReflectedLight(vec3(0.),vec3(0.),vec3(0.),vec3(0.));
    IncidentLight west;
    west.direction=normalize((viewMatrix*vec4(-1.,.17,.14,0.)).xyz);
    west.color=vec3(1.,.628,.31)*2.5*skinSun;
    west.visible=true;
    RE_Direct(west,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,evening);
    reflectedLight.directSpecular=mix(reflectedLight.directSpecular,evening.directSpecular,fieldWeight);
    reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,soft,fieldWeight);
  }
`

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
    fieldColor = mix(fieldColor,broadColor,vec3(.72,.42,.25))*(${shade}/${fill});`,
  )
  edit('vec3 totalDiffuse =', `${gloss}\n  vec3 totalDiffuse =`)
  edit('float direct=sunlight(worldPoint+N*.004);', 'float direct=skinSun;')
  // 影は 2 画素おきに読む。読む画素を固定しないと、細い毛の影が 1 画素ごとに変わり、四角いむらになる。
  edit(
    'vec2 pixel=q.xy*size-.5;',
    'vec2 pixel=q.xy*size-.5, cell=floor(pixel*.5+.5)*2.;',
  )
  edit('vec2 d=offset-fract(pixel);', 'vec2 d=offset+cell-pixel;')
  edit('(floor(pixel)+offset+.5)/size', '(cell+offset+.5)/size')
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
