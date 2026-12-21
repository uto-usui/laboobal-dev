import { skinDetail } from './skin-detail'
import * as T from 'three'
import type { loadPassenger } from './passenger'
import { detail } from './detail'
import { westLight } from './light'
import { inMirror, transient } from '../reflection'
import { height } from '../layout'

type Library = {
  create(
    seed?: number,
    id?: number,
    fitting?: (() => void)[],
  ): ReturnType<Awaited<ReturnType<typeof loadPassenger>>['create']>
}
export type ActorFactory = ReturnType<typeof actors>

const distant = new Set([
  'Skin',
  'Shirt',
  'Slacks',
  'Oxfords',
  'Belt',
  'Collar',
  'Soles',
  'Outer',
  'Arms',
  'Inset',
  'Forearms',
  'Jeans',
  'Tapered',
  'PleatedSkirt',
  'Stockings',
  'Waistband',
  'Ankles',
  'Outsoles',
  'Uppers',
  'BootShaft',
  'Instep',
  'BagCloth',
  'BagLeather',
  'HairCards',
])
const middle = new Set([...distant, 'Eye', 'Brow', 'Lid', 'Buckle'])
const bound = new T.Sphere(new T.Vector3(0, 0.9, 0), 1.18)
// 足だけが画面に入るときは目や髪を描かない。前傾と毛先の揺れの分だけ余裕を取る。
const headBound = new T.Sphere(new T.Vector3(0, 1.51, 0.04), 0.56)
const headParts = new Set([
  'HairCards',
  'Eye',
  'Lid',
  'Brow',
  'Lash',
  'Tear',
  'Cornea',
  'OralShadow',
])

// 手前で薄くなる人物だけ、全身で共有する深度を色より先に描く。
// 服の中の肌や裏側の髪が重なっても、背景との合成は一番手前の面だけ。
function depthOf(mesh: T.SkinnedMesh, mat: T.MeshStandardMaterial) {
  // 別の頂点シェーダーだと、袖のしわと骨を合成した位置の丸めで深度がずれる。
  const surface = mat.clone()
  // Standard / Physical の clone は defines を初期化する。半透明の人にも
  // 色と同じ肌の計算、髪の切り抜き、まぶたの開きを適用する。
  surface.defines = { ...mat.defines }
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
  depth.boundingSphere = mesh.boundingSphere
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
  return (seed = 0, id?: number, fitting?: (() => void)[]) => {
    const person = library.create(seed, id, fitting)
    transient.add(person.root)
    const meshes: T.SkinnedMesh[] = []
    person.root.traverse((o) => {
      if (o instanceof T.SkinnedMesh) meshes.push(o)
    })
    // 同じスキンの服・肌・髪には、1人分の骨行列を送ればよい。
    const rig = meshes[0].skeleton
    const bob = meshes.some((mesh) => mesh.name.includes('__bob__'))
    const refine: ((d: number) => void)[] = []
    const reflectedParts: ((active: boolean) => void)[] = []
    const parts = meshes.map((mesh) => {
      if (
        mesh.skeleton.bones.length === rig.bones.length &&
        mesh.skeleton.bones.every((bone, i) => bone === rig.bones[i])
      )
        mesh.skeleton = rig
      mesh.frustumCulled = true
      const mat = mesh.material as T.MeshStandardMaterial
      const sharpen = skinDetail(mat as T.MeshPhysicalMaterial)
      if (sharpen) refine.push(sharpen)
      // 角膜には天井灯の形を映す。粗い面用の環境マップに変換せず、駅が撮った
      // 立方体の縮小段を直接使う。初回描画中の環境マップ再描画も避けられる。
      const name = mesh.name.split('__').at(-1)!
      mesh.boundingSphere = headParts.has(name) ? headBound : bound
      const eye =
        !software && ['Eye', 'Tear', 'Cornea'].includes(name)
          ? { value: insideMap.value }
          : undefined
      if (eye) mat.defines = { ...mat.defines, STATION_EYE: 1 }
      const original = mat.onBeforeCompile.bind(mat)
      const key = mat.customProgramCacheKey()
      const masked = mat.alphaTest > 0
      const coverage = masked && material.uniforms.coverage.value
      // ニットの上に重なる細い毛先は、先に描いた服の色に混ぜる。
      // 全身が透けるときは他の髪型と同じ深度の描画に戻す。
      const tips = coverage && mat.defines?.LONG_HAIR === 1
      // ボブとひとつ結びは地肌に近い束から浮き毛の順に並ぶ。先に描く薄い毛の深度を
      // 固定すると、その奥の毛が消えて耳の上が縞状に透けてしまう。
      const combed =
        coverage &&
        (bob || mesh.name.includes('__ponytail__')) &&
        name === 'HairCards'
      if (coverage) mat.defines = { ...mat.defines, HAIR_COVERAGE: 1 }
      const nape = bob && name === 'Skin'
      const sharedSkin = name === 'Skin' && mat.defines?.CROWD_SKIN === 1
      const sharedHair = name === 'HairCards' && mat.defines?.COMBED_HAIR === 1
      // 肌の裏は頭と両手の中に隠れる。両面の必要な髪とまぶたはそのまま残す。
      if (sharedSkin) mat.side = T.FrontSide
      mat.customProgramCacheKey = () => `westLight-${masked}-${nape}-${key}`
      mat.onBeforeCompile = (program, context) => {
        original(program, context)
        if (eye) program.uniforms.eyeHall = eye
        westLight(program, shadows)
        // えり足で長い束の間から見える短い下毛。首を振ってもずれないよう変形前の座標を使う。
        if (nape) {
          program.vertexShader =
            'varying float underHair;\n' +
            program.vertexShader.replace(
              '#include <begin_vertex>',
              `
            #include <begin_vertex>
            float side=smoothstep(.049,.084,abs(position.x));
            underHair=smoothstep(1.477,1.504,position.y-side*.043)*(1.-smoothstep(.006,.04,position.z));
          `,
            )
          program.fragmentShader =
            'varying float underHair;\n' +
            program.fragmentShader.replace(
              '#include <color_fragment>',
              `
            #include <color_fragment>
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.008,.005,.004),underHair);
          `,
            )
        }
        // 毛束の切り抜きには元のテクスチャだけを使う。残った画素を肌や服と同じ濃さで合成する。
        if (masked) {
          program.fragmentShader = program.fragmentShader
            .replace(
              '#include <map_fragment>',
              'diffuseColor.a = 1.;\n#include <map_fragment>',
            )
            .replace(
              '#include <alphatest_fragment>',
              `
              #ifdef ALPHA_TO_COVERAGE
                float width=clamp(fwidth(diffuseColor.a),.13,.42);
                diffuseColor.a=smoothstep(alphaTest-width*.48,alphaTest+width*.56,diffuseColor.a);
                if(diffuseColor.a<=0.)discard;
              #elif defined(HAIR_COVERAGE)
                // 全身のフェード時は先に描いた深度のサンプルだけで抜き、色は肌と同じ割合で混ぜる。
                diffuseColor.a = opacity;
              #else
                #include <alphatest_fragment>
                diffuseColor.a = opacity;
              #endif
              `,
            )
        }
      }
      let source: T.BufferGeometry | undefined
      const last = distant.has(name) ? 3 : middle.has(name) ? 2 : 1
      // 床への映り込みは幅・高さともに42%で、さらに石の粗さに応じてぼかす。
      // 通常の索引はそのまま残し、反射にだけ遠景用の索引を使う。
      let reflected: T.BufferGeometry | undefined
      let direct: T.BufferGeometry | undefined
      reflectedParts.push((active) => {
        if (active) {
          if (!mesh.visible) return
          direct = mesh.geometry
          if (reflected) mesh.geometry = reflected
          else mesh.visible = false
        } else if (direct) {
          mesh.geometry = direct
          mesh.visible = true
          direct = undefined
        }
      })
      let depth: ReturnType<typeof depthOf> | undefined
      return (
        level: number,
        alpha: number,
        outside: boolean,
        simplifyHead: boolean,
      ) => {
        // 角膜を全身の深度に含めると、虹彩と白目が奥に隠れる。
        if (eye) eye.value = (outside ? outsideMap : insideMap).value
        if (name === 'Cornea') {
          mesh.visible = level === 0 && alpha === 1
          return
        }
        mesh.visible = level <= last
        if (!mesh.visible) return
        source ??= mesh.geometry
        mesh.geometry = detail(
          mesh,
          source,
          level,
          simplifyHead && (sharedSkin || sharedHair),
        )
        if (!software && level < 3) {
          // 遠くの床に映る顔は数画素しかない。輪郭を残し、目と眉は描き直さない。
          const mirrorLevel = level === 0 ? 2 : 3
          reflected =
            last >= mirrorLevel ? detail(mesh, source, mirrorLevel) : undefined
        }
        // 耳と鼻にかぶせた薄い面は頂点の透明度を保つ。全身を透かす間は描かない。
        if (name === 'Scatter') {
          mesh.visible = alpha === 1 && level === 0
          mat.transparent = true
          mat.depthWrite = false
          return
        }
        // 遠くでは細い毛先が一画素に収まる。下毛の後ろへ重なる束を毎回混ぜず、
        // 短髪と同じ被覆率を使って深度を先に確定する。
        const combedTips = combed && level < 2
        const fading = alpha < 1
        mat.alphaToCoverage = coverage && !fading && !tips && !combedTips
        if (tips) mat.blending = fading ? T.NormalBlending : T.CustomBlending
        mesh.renderOrder = fading ? 91 : tips || combedTips ? 4 : 0
        mat.depthFunc = fading ? T.EqualDepth : T.LessEqualDepth
        const transparent = fading || combedTips
        if (mat.transparent !== transparent) {
          mat.transparent = transparent
          mat.forceSinglePass = true
          mat.depthWrite = !transparent
          mat.needsUpdate = true
        }
        if (fading && !depth) depth = depthOf(mesh, mat)
        if (depth) {
          depth.visible = fading
          depth.material.alphaToCoverage = coverage
          depth.material.opacity = alpha
          depth.geometry = mesh.geometry
        }
        mat.opacity = alpha
      }
    })
    const reflect = (active: boolean) => {
      for (const part of reflectedParts) part(active)
    }
    let previous = 0
    let simplifyHead = false
    function show(distance: number, alpha: number) {
      person.root.visible = alpha > 0
      if (!person.root.visible) return
      // 同じ距離でも小柄な人は小さく映る。境界付近の往復で頻繁に切り替えない。
      const d = distance / person.root.scale.x
      // 肌の読み込みはカメラからの実距離で決める。身長補正は形状の間引きだけに使う。
      if (!software && distance < 2.7)
        for (const apply of refine) apply(distance)
      const level =
        d > 25 * (previous >= 3 ? 0.85 : 1)
          ? 3
          : d > 10 * (previous >= 2 ? 0.85 : 1) || software
            ? 2
            : d > 4.4 * (previous >= 1 ? 0.85 : 1)
              ? 1
              : 0
      // 手前で薄れる間は色と深度が同じ頂点を使う必要がある。
      if (!software && level < 3 && alpha === 1)
        inMirror.set(person.root, reflect)
      else inMirror.delete(person.root)
      simplifyHead =
        level === 0 && d > (simplifyHead || previous > 0 ? 0.98 : 1.15)
      previous = level
      person.activity?.show(alpha, level)
      for (const part of parts)
        part(level, alpha, person.root.position.y < height - 1, simplifyHead)
    }
    return {
      ...person,
      show,
      dispose() {
        for (const mesh of meshes)
          for (const child of mesh.children) {
            if (child instanceof T.SkinnedMesh) child.material.dispose()
          }
        person.dispose()
      },
    }
  }
}
