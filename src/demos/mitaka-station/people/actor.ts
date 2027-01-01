import type { PlatformLight } from '../render'
import { skinDetail } from './skin-detail'
import * as T from 'three'
import type { loadPassenger } from './passenger'
import { detail, hairLayers } from './detail'
import { westLight } from './light'
import { inMirror, transient } from '../reflection'
import { height } from '../layout'
import { skipHistory } from '../moving'
import type { FarBodies } from '../next/far'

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

// 毛束を別に描くときも、手前で全身が薄くなる人の深度を先に描くときも、
// 同じ骨と同じ頂点シェーダーを使う。
function layerOf(
  mesh: T.SkinnedMesh,
  mat: T.MeshStandardMaterial,
  depthOnly: boolean,
) {
  // 別の頂点シェーダーだと、袖のしわと骨を合成した位置の丸めで深度がずれる。
  const surface = mat.clone()
  // Standard / Physical の clone は defines を初期化する。半透明の人にも
  // 色と同じ肌の計算、髪の切り抜き、まぶたの開きを適用する。
  surface.defines = { ...mat.defines }
  if (depthOnly && surface.defines.COMBED_HAIR === 1)
    surface.defines.HAIR_DEPTH = 1
  surface.onBeforeCompile = mat.onBeforeCompile
  surface.customProgramCacheKey = mat.customProgramCacheKey
  if (depthOnly) surface.blending = T.NoBlending
  else skipHistory(surface, true)
  surface.colorWrite = !depthOnly
  surface.transparent = !depthOnly
  surface.depthWrite = depthOnly
  surface.alphaToCoverage = false
  surface.opacity = 1
  surface.depthFunc = T.LessEqualDepth
  const layer = new T.SkinnedMesh(mesh.geometry, surface)
  layer.material.forceSinglePass = true
  layer.bind(mesh.skeleton, mesh.bindMatrix)
  layer.morphTargetInfluences = mesh.morphTargetInfluences
  layer.boundingSphere = mesh.boundingSphere
  layer.renderOrder = depthOnly ? 90 : 4
  mesh.add(layer)
  return layer
}

// three は描くたびに骨も 1 本ずつたどる。描く物に続かない骨は、そこで止める。
// 骨の位置は visible に関係なく計算されるので、姿勢は変わらない。
// あとから骨に物を付けるときは、その骨と親の骨を表示に戻す（hands.ts の attachPhone）。
function skipBones(node: T.Object3D): boolean {
  let drawn = !(node instanceof T.Bone)
  for (const child of node.children) if (skipBones(child)) drawn = true
  if (!drawn) node.visible = false
  return drawn
}

export function actors(
  library: Library,
  material: T.ShaderMaterial,
  software: boolean,
  light?: PlatformLight,
  prepareHero?: (root: T.Object3D) => void,
  // 渡すと、乗客の骨を描画のたびにたどらない。
  lean = false,
  // 渡すと、一番粗い形で描く距離の人を、返された 1 つのメッシュで描く。
  farBody?: FarBodies,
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
    if (id === undefined) prepareHero?.(person.root)
    else if (lean) skipBones(person.root)
    transient.add(person.root)
    const meshes: T.SkinnedMesh[] = []
    person.root.traverse((o) => {
      if (o instanceof T.SkinnedMesh) meshes.push(o)
    })
    // 同じスキンの服・肌・髪には、1人分の骨行列を送ればよい。
    const rig = meshes[0].skeleton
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
      const sharedSkin = name === 'Skin' && mat.defines?.CROWD_SKIN === 1
      const sharedHair = name === 'HairCards' && mat.defines?.COMBED_HAIR === 1
      if (coverage || sharedHair)
        mat.defines = { ...mat.defines, HAIR_COVERAGE: 1 }
      // 混雑する改札では乗客が駅のかなりの部分を隠す。体と髪の芯を駅より先に
      // 描いて深度を決め、隠れる床や案内板の画素には照明を計算しない。
      const solidOrder = id === undefined ? 0 : sharedHair ? -2 : -3
      const fadeOrder = sharedHair ? 92 : 91
      if (
        sharedHair &&
        !/__(bob|lob|long|ponytail|low-bun|half-up|pixie)__/.test(mesh.name)
      )
        mat.defines = { ...mat.defines, TAPERED_HAIR: 1 }
      // 頭皮に沿って短く刈った毛は、裏側を頭が隠す。
      // 額から浮く毛や結び目には裏側も見えるので、両面を残す。
      const cropped =
        sharedHair && /__(fade|salt-pepper|thinning)__/.test(mesh.name)
      if (sharedSkin || cropped) mat.side = T.FrontSide
      const local = light?.actor?.(mesh, mat, person.root, id)
      mat.customProgramCacheKey = () =>
        `westLight-${masked}-${key}${local ? '-' + local.key : ''}`
      mat.onBeforeCompile = (program, context) => {
        original(program, context)
        if (eye) program.uniforms.eyeHall = eye
        westLight(program, shadows)
        local?.compile(program)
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
      let fine: ReturnType<typeof layerOf> | undefined
      let layered = false
      // 床への映り込みは縦横ともに 42% に縮めてぼかす。反射には遠景の索引だけを使う。
      let reflected: T.BufferGeometry | undefined
      let direct: T.BufferGeometry | undefined
      reflectedParts.push((active) => {
        if (active) {
          if (!mesh.visible) return
          direct = mesh.geometry
          if (fine) fine.visible = false
          if (reflected) mesh.geometry = reflected
          else mesh.visible = false
        } else if (direct) {
          mesh.geometry = direct
          if (fine) fine.visible = layered
          mesh.visible = true
          direct = undefined
        }
      })
      let depth: ReturnType<typeof layerOf> | undefined
      return (
        level: number,
        alpha: number,
        outside: boolean,
        simplifyHead: boolean,
      ) => {
        // 角膜を全身の深度に含めると、虹彩と白目が奥に隠れる。
        local?.update?.(person.root.position)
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
          const mirrorLevel = level === 0 && !sharedHair ? 2 : 3
          reflected =
            last >= mirrorLevel ? detail(mesh, source, mirrorLevel) : undefined
        }
        // 耳と鼻にかぶせた薄い面は頂点の透明度を保つ。全身を透かす間は描かない。
        if (name === 'Scatter') {
          mesh.visible = alpha === 1 && level === 0
          mat.transparent = true
          mat.depthWrite = false
          if (!software) skipHistory(mat, true)
          return
        }
        const fading = alpha < 1
        // 肌に沿う下毛と芯で奥を隠し、輪郭から飛び出す細い毛は背景にも重ねる。
        layered = sharedHair && coverage && !fading && level === 0
        if (layered) {
          const [core, ends] = hairLayers(mesh.geometry)
          fine ??= layerOf(mesh, mat, false)
          mesh.geometry = core
          fine.geometry = ends
        }
        if (fine) fine.visible = layered
        // 生え際をサンプルごとに抜くと中距離で規則的な点が並ぶため、
        // 先に描いた肌に髪の色を直接混ぜる。芯の深度と描画順は保つ。
        mat.alphaToCoverage = coverage && !fading && !tips && !sharedHair
        if (!software) skipHistory(mat, fading || Boolean(tips) || sharedHair)
        else if (tips || sharedHair)
          mat.blending = fading ? T.NormalBlending : T.CustomBlending
        // 横切る人にも肌を先に描き、深度を残さなかった薄い部分を上に重ねる。
        mesh.renderOrder = fading ? fadeOrder : tips ? 4 : solidOrder
        mat.depthFunc = fading && !sharedHair ? T.EqualDepth : T.LessEqualDepth
        if (mat.transparent !== fading) {
          mat.transparent = fading
          mat.forceSinglePass = true
          mat.depthWrite = !fading
          mat.needsUpdate = true
        }
        if (fading && !depth) depth = layerOf(mesh, mat, true)
        if (depth) {
          depth.visible = fading
          depth.material.alphaToCoverage = coverage && !sharedHair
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
    let whole: T.SkinnedMesh | undefined
    let tried = false
    // 部品を一番粗い形にしてから合わせる。作れない人は、部品のまま描く。
    function mergeParts() {
      if (tried || !farBody || id === undefined) return
      tried = true
      for (const part of parts) part(3, 1, true, false)
      const visible = meshes.filter((m) => m.visible)
      const local = light?.actor?.(
        visible[0],
        new T.MeshStandardMaterial(),
        person.root,
        id,
      )
      whole = farBody(visible, (program) => {
        westLight(program, shadows)
        local?.compile(program)
      })
      if (!whole) return
      whole.frustumCulled = true
      whole.boundingSphere = bound
      whole.visible = false
      person.root.add(whole)
    }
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
      const merged = level === 3 && alpha === 1
      if (merged) mergeParts()
      if (whole) {
        whole.visible = merged
        if (merged) {
          for (const mesh of meshes) mesh.visible = false
          // 透ける毛先に奥の人を残すため、遠い人から順に描く。近くの人の体よりは後にする。
          whole.renderOrder = -2.5 - distance / 1000
          return
        }
      }
      for (const part of parts)
        part(level, alpha, person.root.position.y < height - 1, simplifyHead)
    }
    return {
      ...person,
      show,
      ...(farBody && { mergeParts }),
      dispose() {
        whole?.geometry.dispose()
        for (const mesh of meshes)
          for (const child of mesh.children) {
            if (child instanceof T.SkinnedMesh) child.material.dispose()
          }
        person.dispose()
      },
    }
  }
}
