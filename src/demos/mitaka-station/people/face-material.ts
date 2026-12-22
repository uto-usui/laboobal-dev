import * as T from 'three'
import { eyes } from './hero-eyes'
import { crowdHair } from './crowd-hair'
import { diffusion, skin } from './hero-skin'

// 額の影を付ける肌には、首と手もつながっている。頭部のほとんどの頂点は
// 頭の骨だけで動くので、重みが 0 の行列を骨のテクスチャから読み出さない。
const joints = `
  #ifdef USE_SKINNING
    mat4 boneMatX=getBoneMatrix(skinIndex.x);
    mat4 boneMatY=mat4(0.),boneMatZ=mat4(0.),boneMatW=mat4(0.);
    if(skinWeight.y>0.)boneMatY=getBoneMatrix(skinIndex.y);
    if(skinWeight.z>0.)boneMatZ=getBoneMatrix(skinIndex.z);
    if(skinWeight.w>0.)boneMatW=getBoneMatrix(skinIndex.w);
  #endif
`

// 額を横に 16 分割し、前髪の下端だけを拾う。浮き毛は影を落とさない。
// 髪型が違う人も同じ顔の形状を使うので、肌の頂点は書き換えない。
const shadows = new WeakMap<T.BufferGeometry, Float32Array>()
const clear = new Float32Array(16).fill(1.71)
export function hairShadow(geometry: T.BufferGeometry) {
  const cached = shadows.get(geometry)
  if (cached) return cached
  const { position, uv } = geometry.attributes
  const line = new Float32Array(16).fill(1.67)
  for (let i = 0; i < position.count; i++) {
    if (position.getZ(i) < 0.086 || position.getY(i) < 1.56) continue
    const column = Math.floor(uv.getX(i) * 8)
    if (column === 4 || column % 4 >= 2 || uv.getY(i) < 0.21) continue
    const x = Math.floor(position.getX(i) * 100) + 8
    if (x >= 0 && x < 16) line[x] = Math.min(line[x], position.getY(i))
  }
  const profile = line.map(
    (value, i) =>
      0.54 * value + 0.23 * ((line[i - 1] ?? value) + (line[i + 1] ?? value)),
  )
  shadows.set(geometry, profile)
  return profile
}

export function faceMaterial(textures: Set<T.Texture>) {
  const scatter = diffusion()
  textures.add(scatter)
  const response = new T.Vector3(1.96, 1.765, 1.57)
  return (
    mat: T.MeshStandardMaterial,
    gaze: T.Vector3,
    profile?: T.Vector4,
  ) => {
    if (mat.name === 'Skin') {
      mat.defines = { ...mat.defines, PASSENGER_SKIN: 1, CROWD_SKIN: 1 }
      mat.customProgramCacheKey = () => 'passenger-skin'
      mat.onBeforeCompile = (program) => {
        skin(program, scatter, undefined, response)
        program.uniforms.fringe = { value: mat.userData.fringe ?? clear }
        program.vertexShader = `uniform float fringe[16];
          varying float shade;
          ${program.vertexShader
            .replace('#include <skinbase_vertex>', joints)
            .replace(
              '#include <begin_vertex>',
              `
            #include <begin_vertex>
            shade=1.;
            if(position.y>1.54 && position.z>.057){
              float x=clamp(position.x*100.+7.5,0.,14.999);
              int i=int(x);
              float edge=mix(fringe[i],fringe[i+1],fract(x));
              shade-=.42*smoothstep(edge-.037,edge+.012,position.y)*smoothstep(.057,.10,position.z);
            }
          `,
            )}`
        program.fragmentShader = `varying float shade;\n${program.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight*=shade;\n#include <opaque_fragment>')}`
      }
    } else if (mat.name === 'HairCards') {
      mat.defines = { ...mat.defines, COMBED_HAIR: 1 }
      mat.customProgramCacheKey = () => 'passenger-hair'
      mat.onBeforeCompile = (program) => crowdHair(program, mat.userData.silver)
    } else if (['Eye', 'Cornea', 'Tear'].includes(mat.name)) {
      mat.defines = { ...mat.defines, PASSENGER_EYE: 1 }
      if (mat.name === 'Cornea') {
        mat.transparent = true
        mat.depthWrite = false
      }
      mat.customProgramCacheKey = () => `passenger-${mat.name}`
      mat.onBeforeCompile = (program) =>
        eyes(program, mat.name, 1, profile, gaze)
    }
  }
}
