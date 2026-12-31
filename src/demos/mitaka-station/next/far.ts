import * as T from 'three'
import type { Shader } from '../people/hero-material'
import { textile, wrinkles, yarn } from '../people/fabric'
import { skipHistory } from '../moving'

// 頂点ごとの種類。1 から先は yarn の並び。
const fabrics = Object.keys(yarn)
const kinds = { skin: 6, hair: 7, tapered: 8 }
// 肌と髪の色の補正は 1 を超えるので、0〜1 の整数に縮めて持つ。
const range = 4
const silver = 2

const vertexPars = /* glsl */ `
  attribute vec4 surface;
  varying vec4 bodySurface;
  varying vec3 bodyPoint;
  varying vec4 hairShade;
  // 画素の中心が細い毛束の外に出ても、隣の列の毛を拾わない。
  centroid varying vec2 hairUv;
`
const vertex = /* glsl */ `
  #include <begin_vertex>
  bodySurface=surface;
  bodyPoint=position;
  hairUv=vMapUv;
  // people/crowd-hair.ts と同じ、毛の位置ごとの濃淡。
  hairShade=vec4(
    sin(dot(position,vec3(142.,24.,181.))+.63*sin(position.y*78.)),
    smoothstep(.045,.078,abs(position.x))*(1.-smoothstep(1.605,1.682,position.y))
      *smoothstep(1.476,1.536,position.y),
    1.-smoothstep(1.432,1.602,position.y),
    smoothstep(.058,.102,position.z)*(1.-smoothstep(1.603,1.693,position.y)));
`

const fragmentPars = /* glsl */ `
  uniform sampler2D hairMap;
  uniform vec4 yarns[${fabrics.length + 1}];
  varying vec4 bodySurface;
  varying vec3 bodyPoint;
  varying vec4 hairShade;
  centroid varying vec2 hairUv;
  ${wrinkles}
`

// 近くの筋とつやは 6.8 m までに消えるので、遠くまで残る被覆率と色だけを計算する。
const hair = /* glsl */ `
  float column=floor(hairUv.x*8.);
  float u=fract(hairUv.x*8.);
  float t=1.-hairUv.y;
  float width=fwidth(u);
  vec4 texel=texture2D(hairMap,hairUv);
  float fibers=hairShade.x,temples=hairShade.y,lowerHair=hairShade.z,forehead=hairShade.w;
  float cover;
  if(column==4.){
    cover=1.-smoothstep(.565,.94,t);
  }else{
    float strand=mod(column,4.);
    float wispy=step(1.5,strand);
    cover=texel.a*mix(1.12,1.42,wispy)*mix(.65,1.,smoothstep(.05,.23,t));
    float fringe=1.-smoothstep(.23-.09*smoothstep(.35,.95,t),.476,abs(u-.5));
    cover*=mix(fringe,.82,smoothstep(.18,.91,width));
    cover=smoothstep(.019,.84,cover*mix(.18,1.,smoothstep(.088,.33,hairUv.y)));
    if(bodyKind==${kinds.tapered}){
      cover*=1.-.93*clamp(.58*temples+2.65*sqrt(max(0.,lowerHair)),0.,1.);
    }else if(column==0.){
      if(cover<.13)discard;
      cover=mix(1.,cover,forehead);
    }else if(strand>=2.){
      cover*=1.-.92*temples;
    }
    cover*=1.-.94*forehead*smoothstep(.19,.76,t);
  }
  if(cover<.013)discard;
  float ash=smoothstep(.026,.119,texel.r);
  float gray=clamp(bodySurface.z*${silver.toFixed(1)}*(1.03+.66*temples)*(.17+.47*ash+step(4.5,column)*.16),0.,1.);
  vec3 shade=mix(texel.rgb*min(1.28,.043/max(texel.r,.0001)+.26),vec3(.132+.77*texel.g),gray);
  if(column==4.){
    float clipped=smoothstep(.445,.94,t);
    shade+=vec3(.115,.078,.056)*clipped*(.39+.61*clipped+.26*ash);
  }
  float depth=column==4.?.79:mix(.84,1.32,smoothstep(.04,.63,t));
  diffuseColor.rgb*=shade*depth*mix(vec3(.92,.89,.86),vec3(1.14,1.05,1.),t)*(1.+.14*fibers);
  diffuseColor.a=cover;
`

function swap(source: string, pairs: [string, string][]) {
  for (const [marker, next] of pairs) {
    if (!source.includes(marker))
      throw Error(`遠い乗客の材質の差し替え先がありません（${marker}）`)
    source = source.replace(marker, () => next)
  }
  return source
}

function shader(program: Shader, hairMap: T.Texture) {
  program.uniforms.hairMap = { value: hairMap }
  program.uniforms.yarns = {
    value: [new T.Vector4(), ...Object.values(yarn)],
  }
  program.vertexShader =
    vertexPars +
    swap(program.vertexShader, [
      [
        '#include <color_vertex>',
        `#include <color_vertex>\nvColor.rgb*=${range.toFixed(1)};`,
      ],
      ['#include <begin_vertex>', vertex],
    ])
  program.fragmentShader =
    fragmentPars +
    swap(program.fragmentShader, [
      [
        '#include <map_fragment>',
        `
        int bodyKind=int(bodySurface.x*255.+.5);
        // 肌と短く刈った髪は、今までどおり表だけを描く。
        if(bodySurface.w>.5 && !gl_FrontFacing)discard;
        if(bodyKind==${kinds.skin}){
          diffuseColor.rgb*=texture2D(map,vMapUv).rgb;
        }else if(bodyKind>=${kinds.hair}){
          ${hair}
        }
      `,
      ],
      [
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor*=bodySurface.y;',
      ],
      [
        '#include <lights_physical_fragment>',
        `
        bool woven=bodyKind>0 && bodyKind<=${fabrics.length};
        if(woven){
          float fold=wrinkles(bodyPoint*1000.)*yarns[bodyKind].z;
          diffuseColor.rgb*=max(.56,1.+.115*fold-.19*bodySurface.z);
          roughnessFactor=clamp(roughnessFactor-.042*fold+.096*bodySurface.z,.50,.96);
        }
        #include <lights_physical_fragment>
      `,
      ],
      [
        '#include <lights_fragment_end>',
        `
        #include <lights_fragment_end>
        if(bodyKind>=${kinds.hair}){
          vec3 strandNormal=normalize(vNormal);
          reflectedLight=ReflectedLight(vec3(0.),vec3(0.),vec3(0.),vec3(0.));
          #if NUM_HEMI_LIGHTS > 0
            reflectedLight.indirectDiffuse=diffuseColor.rgb*RECIPROCAL_PI*mix(
              hemisphereLights[0].groundColor,hemisphereLights[0].skyColor,
              clamp(dot(strandNormal,hemisphereLights[0].direction)*.5+.5,0.,1.));
          #endif
          #if NUM_DIR_LIGHTS > 0
            #pragma unroll_loop_start
            for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
              reflectedLight.directDiffuse+=directionalLights[ i ].color*diffuseColor.rgb*RECIPROCAL_PI
                *max(0.,dot(strandNormal,directionalLights[ i ].direction));
            }
            #pragma unroll_loop_end
          #endif
          normal=strandNormal;
        }
      `,
      ],
      [
        '#include <aomap_fragment>',
        `
        #include <aomap_fragment>
        #if NUM_HEMI_LIGHTS > 0
          if(bodyKind==${kinds.skin}){
            float sky=dot(normal,hemisphereLights[0].direction);
            reflectedLight.indirectDiffuse *= 1.34+.46*sky;
          }
        #endif
      `,
      ],
      [
        '#include <opaque_fragment>',
        `
        if(bodyKind==${kinds.skin})outgoingLight*=bodySurface.z;
        #if NUM_HEMI_LIGHTS > 0
          if(woven){
            float edge=1.-clamp(dot(normalize(vViewPosition),normal),0.,1.);
            float pile=edge*edge*(.35+.65*edge);
            float sky=dot(normal,hemisphereLights[0].direction);
            float fuzz=yarns[bodyKind].y*(.21+.79*pile)*(.71+.29*sky)*(1.-.57*bodySurface.z);
            outgoingLight+=hemisphereLights[0].skyColor*fuzz*(.69+.31*sqrt(max(diffuseColor.rgb,vec3(0.))));
          }
        #endif
        #include <opaque_fragment>
      `,
      ],
    ])
}

// 首から下と顔の色の補正。people/hero-skin.ts と face-material.ts で乗客に使う値。
const bodyTone = [1.14, 1.19, 1.32]
const headTone = [1.96, 1.765, 1.57]
const { clamp, lerp, smoothstep } = T.MathUtils

// 前髪が額に落とす影。people/face-material.ts の頂点シェーダーと同じ。
function shadeOf(fringe: Float32Array | undefined, p: T.Vector3) {
  if (!fringe || p.y <= 1.54 || p.z <= 0.057) return 1
  const x = clamp(p.x * 100 + 7.5, 0, 14.999)
  const i = Math.floor(x)
  const edge = lerp(fringe[i], fringe[i + 1], x - i)
  return (
    1 -
    0.42 *
      smoothstep(p.y, edge - 0.037, edge + 0.012) *
      smoothstep(p.z, 0.057, 0.1)
  )
}

type Part = T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial>
const partOf = (mesh: Part) => mesh.name.split('__').at(-1)!

function kindOf(mesh: Part) {
  const { name, defines } = mesh.material
  if (name === 'Skin') return kinds.skin
  if (name === 'HairCards')
    return defines?.TAPERED_HAIR === 1 ? kinds.tapered : kinds.hair
  const cloth = textile(mesh.name.split('__')[1], name)
  return cloth ? fabrics.indexOf(cloth) + 1 : 0
}

// 使う頂点だけを取り出し、部品の順に並べる。三角形の順がそのまま描く順になるので、
// 髪は体のあとに置き、透ける毛先を同じ人の肌と服に重ねる。
function merge(parts: Part[]) {
  const ids = parts.map(({ geometry }) => {
    const used = new Map<number, number>()
    const index = geometry.index!
    for (let i = 0; i < index.count; i++) {
      const id = index.getX(i)
      if (!used.has(id)) used.set(id, used.size)
    }
    return used
  })
  const count = ids.reduce((sum, used) => sum + used.size, 0)
  const position = new Float32Array(count * 3)
  const normal = new Int16Array(count * 4)
  const uv = new Float32Array(count * 2)
  const color = new Uint16Array(count * 4).fill(65535)
  const surface = new Uint8Array(count * 4)
  const skinIndex = new Uint8Array(count * 4)
  const skinWeight = new Uint16Array(count * 4)
  const triangles: number[] = []
  const p = new T.Vector3()
  const n = new T.Vector3()
  const morphed = new T.Vector3()
  let start = 0
  for (const [k, mesh] of parts.entries()) {
    const { geometry, material } = mesh
    const { attributes } = geometry
    const kind = kindOf(mesh)
    const { fringe, silver: gray = 0 } = material.userData
    const tint = material.color.toArray()
    const colors = material.vertexColors ? attributes.color : undefined
    const folds = Object.entries(mesh.morphTargetDictionary ?? {})
      .filter(([name]) => name.startsWith('Elbow'))
      .map(([, i]) => i)
    const { position: moves, normal: turns } = geometry.morphAttributes
    for (const [from, at] of ids[k]) {
      const to = start + at
      p.fromBufferAttribute(attributes.position, from)
      const head = smoothstep(p.y, 1.37, 1.42)
      for (let c = 0; c < 3; c++) {
        let value = tint[c] * (colors?.getComponent(from, c) ?? 1)
        if (kind === kinds.skin) value *= lerp(bodyTone[c], headTone[c], head)
        color[to * 4 + c] = Math.round(clamp(value / range, 0, 1) * 65535)
      }
      const third =
        kind === kinds.skin
          ? shadeOf(fringe, p)
          : kind >= kinds.hair
            ? gray / silver
            : (attributes.foldShade?.getX(from) ?? 0)
      surface[to * 4] = kind
      surface[to * 4 + 1] = Math.round(
        // 肌の粗さは画像にある。遠くでは差が見えないので、平均に近い値にする。
        (kind === kinds.skin ? 0.6 : material.roughness) * 255,
      )
      surface[to * 4 + 2] = Math.round(clamp(third, 0, 1) * 255)
      surface[to * 4 + 3] = material.side === T.FrontSide ? 255 : 0
      // 腕は下ろしていても少し曲がっている。肘のしわは、歩くときの平均の深さで固定する。
      n.fromBufferAttribute(attributes.normal, from)
      for (const fold of folds) {
        p.addScaledVector(morphed.fromBufferAttribute(moves![fold], from), 0.5)
        if (turns)
          n.addScaledVector(morphed.fromBufferAttribute(turns[fold], from), 0.5)
      }
      p.toArray(position, to * 3)
      n.normalize()
        .multiplyScalar(32767)
        .round()
        .toArray(normal, to * 4)
      uv[to * 2] = attributes.uv.getX(from)
      uv[to * 2 + 1] = attributes.uv.getY(from)
      for (let c = 0; c < 4; c++) {
        skinIndex[to * 4 + c] = attributes.skinIndex.getComponent(from, c)
        skinWeight[to * 4 + c] = Math.round(
          attributes.skinWeight.getComponent(from, c) * 65535,
        )
      }
    }
    const index = geometry.index!
    for (let i = 0; i < index.count; i++)
      triangles.push(start + ids[k].get(index.getX(i))!)
    start += ids[k].size
  }
  const geometry = new T.BufferGeometry()
  const set = (name: string, data: T.TypedArray, size: number, norm = false) =>
    geometry.setAttribute(name, new T.BufferAttribute(data, size, norm))
  set('position', position, 3)
  set('normal', normal, 4, true)
  set('uv', uv, 2)
  set('color', color, 4, true)
  set('surface', surface, 4, true)
  set('skinIndex', skinIndex, 4)
  set('skinWeight', skinWeight, 4, true)
  geometry.setIndex(triangles)
  return geometry
}

type Compile = (program: Shader) => void

// 25 m より遠い乗客を、1 人 1 回で描く。同じ顔の画像を使う人どうしは、材質も共有する。
export function farBodies() {
  const materials = new Map<string, T.MeshStandardMaterial>()
  function materialFor(skin: T.Texture, hairMap: T.Texture, compile: Compile) {
    const key = `${skin.uuid} ${hairMap.uuid}`
    let material = materials.get(key)
    if (material) return material
    material = new T.MeshStandardMaterial({
      map: skin,
      vertexColors: true,
      side: T.DoubleSide,
    })
    skipHistory(material, true)
    material.customProgramCacheKey = () => 'far-body'
    material.onBeforeCompile = (program) => {
      shader(program, hairMap)
      compile(program)
      // 服と髪も同じ材質で描くので、肌だけの計算は画素ごとに選ぶ。
      const onlySkin = /#ifdef PASSENGER_SKIN([^#]*)#endif/
      if (!onlySkin.test(program.fragmentShader))
        throw Error('遠い乗客の材質に、肌だけの計算がありません')
      program.fragmentShader = program.fragmentShader.replace(
        onlySkin,
        `if(bodyKind==${kinds.skin}){$1}`,
      )
      if (program.fragmentShader.includes('float fieldWeight'))
        program.fragmentShader = swap(program.fragmentShader, [
          [
            'reflectedLight.indirectDiffuse *= 1.34+.46*sky;',
            'reflectedLight.indirectDiffuse *= mix(1.34+.46*sky,1.,fieldWeight);',
          ],
        ])
    }
    materials.set(key, material)
    return material
  }
  // 専用のモデルを着た人は材質の作りが違うので、まとめない。
  return (
    meshes: T.SkinnedMesh[],
    compile: Compile,
  ): T.SkinnedMesh | undefined => {
    const parts = (meshes as Part[]).toSorted(
      (a, b) =>
        Number(partOf(a) === 'HairCards') - Number(partOf(b) === 'HairCards'),
    )
    const skin = parts.find((m) => m.material.defines?.CROWD_SKIN === 1)
    const hairMesh = parts.find((m) => m.material.defines?.COMBED_HAIR === 1)
    if (!skin?.material.map || !hairMesh?.material.map) return
    const { skeleton, bindMatrix } = skin
    if (parts.some((m) => m.skeleton !== skeleton)) return
    const material = materialFor(
      skin.material.map,
      hairMesh.material.map,
      compile,
    )
    const body = new T.SkinnedMesh(merge(parts), material)
    body.name = 'FarBody'
    body.bind(skeleton, bindMatrix)
    return body
  }
}
export type FarBodies = ReturnType<typeof farBodies>
