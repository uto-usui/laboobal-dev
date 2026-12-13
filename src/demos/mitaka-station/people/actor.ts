import * as T from 'three'
import type { loadPassenger } from './passenger'
import { detail } from './detail'
import { westLight } from './light'
import { height } from '../layout'

type Library = Awaited<ReturnType<typeof loadPassenger>>
export type ActorFactory = ReturnType<typeof actors>

const distant = new Set([
  'Skin',
  'Shirt',
  'Slacks',
  'Oxfords',
  'Belt',
  'Collar',
  'Soles',
])
const middle = new Set([...distant, 'Eye', 'Brow', 'Lid', 'Buckle'])
const bound = new T.Sphere(new T.Vector3(0, 0.9, 0), 1.18)

// 手前で薄くなる人物だけ、全身で共有する深度を色より先に描く。
// 服の中の肌や裏側の髪が重なっても、背景との合成は一番手前の面だけ。
function depthOf(mesh: T.SkinnedMesh, mat: T.MeshStandardMaterial) {
  // 別の頂点シェーダーだと、袖のしわと骨を合成した位置の丸めで深度がずれる。
  const surface = mat.clone()
  surface.onBeforeCompile = mat.onBeforeCompile
  surface.customProgramCacheKey = mat.customProgramCacheKey
  surface.blending = T.NoBlending
  surface.colorWrite = false
  surface.depthWrite = true
  surface.depthFunc = T.LessEqualDepth
  const depth = new T.SkinnedMesh(mesh.geometry, surface)
  depth.material.forceSinglePass = true
  depth.bind(mesh.skeleton, mesh.bindMatrix)
  depth.morphTargetInfluences = mesh.morphTargetInfluences
  depth.boundingSphere = bound
  depth.renderOrder = 90
  mesh.add(depth)
  return depth
}

export function actors(
  library: Library,
  material: T.ShaderMaterial,
  software: boolean,
) {
  const {
    sunShadow,
    sunMatrix,
    nearShadow,
    nearMatrix,
    insideMap,
    outsideMap,
  } = material.uniforms
  const shadows = { sunShadow, sunMatrix, nearShadow, nearMatrix }
  return (seed = 0) => {
    const person = library.create(seed)
    const meshes: T.SkinnedMesh[] = []
    person.root.traverse((o) => {
      if (o instanceof T.SkinnedMesh) meshes.push(o)
    })
    // 同じスキンの服・肌・髪には、1人分の骨行列を送ればよい。
    const rig = meshes[0].skeleton
    const parts = meshes.map((mesh) => {
      if (mesh.skeleton.bones[0] === rig.bones[0]) mesh.skeleton = rig
      mesh.boundingSphere = bound
      mesh.frustumCulled = true
      const mat = mesh.material as T.MeshStandardMaterial
      const original = mat.onBeforeCompile.bind(mat)
      const key = mat.customProgramCacheKey()
      const masked = mat.alphaTest > 0
      mat.customProgramCacheKey = () => `westLight-${masked}-${key}`
      mat.onBeforeCompile = (program, context) => {
        original(program, context)
        westLight(program, shadows)
        // 毛束の切り抜きには元のテクスチャだけを使う。残った画素を肌や服と同じ濃さで合成する。
        if (masked) {
          program.fragmentShader = program.fragmentShader
            .replace(
              '#include <map_fragment>',
              'diffuseColor.a = 1.;\n#include <map_fragment>',
            )
            .replace(
              '#include <alphatest_fragment>',
              '#include <alphatest_fragment>\ndiffuseColor.a = opacity;',
            )
        }
      }
      const eye = mesh.name === 'Eye' || mesh.name === 'Tear'
      const source = mesh.geometry
      const last = distant.has(mesh.name) ? 3 : middle.has(mesh.name) ? 2 : 1
      let depth: ReturnType<typeof depthOf> | undefined
      return (level: number, alpha: number, outside: boolean) => {
        mesh.visible = level <= last
        if (!mesh.visible) return
        mesh.geometry = detail(mesh, source, level)
        if (eye) mat.envMap = (outside ? outsideMap : insideMap).value
        if (eye) mat.envMapIntensity = 0.62
        const fading = alpha < 1
        if (mat.transparent !== fading) {
          mat.transparent = fading
          mat.forceSinglePass = true
          mat.depthWrite = !fading
          mat.depthFunc = fading ? T.EqualDepth : T.LessEqualDepth
          mat.needsUpdate = true
          mesh.renderOrder = fading ? 91 : 0
        }
        if (fading && !depth) depth = depthOf(mesh, mat)
        if (depth) {
          depth.visible = fading
          depth.material.opacity = alpha
          depth.geometry = mesh.geometry
        }
        mat.opacity = alpha
      }
    })
    function show(distance: number, alpha: number) {
      person.root.visible = alpha > 0
      if (!person.root.visible) return
      const level =
        distance > 25
          ? 3
          : distance > 10 || software
            ? 2
            : distance > 4.4
              ? 1
              : 0
      for (const part of parts)
        part(level, alpha, person.root.position.y < height - 1)
    }
    return { ...person, show }
  }
}
