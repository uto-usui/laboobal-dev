import * as T from 'three'
import type { ActorFactory } from '../people/actor'
import type { controller } from '../control'
import { measureAfter } from '../../../../scripts/mitaka-lab/inputs'
import { dt } from '../../../../scripts/mitaka-lab/replay'
import { footMeter, shoe } from '../../../../scripts/mitaka-lab/feet'
import type { Frame, MotionFrame } from './types'

type Actor = ReturnType<ActorFactory>
export interface Rig {
  actor: Actor
  bones: Map<string, T.Bone>
  materials: Map<T.SkinnedMesh, T.MeshStandardMaterial>
  gaze?: T.Vector3
  shoe: typeof shoe
  // 右足、左足が床に着いているか。
  contact: readonly [boolean, boolean]
  // 階段などで、今の足運びを左右反転して使っている。actor.state の左右と逆になる。
  flipped: boolean
}
type Stage = (frame: MotionFrame, rig: Rig) => void
export interface Motion {
  // actor.update() は select() の中で 1 回呼ぶ。fallback は、今の足運びの姿勢を使うコマ。
  select(
    frame: Frame,
    rig: Rig,
  ): Pick<MotionFrame, 'current' | 'previous' | 'blend' | 'fallback'>
  blend: Stage
  look: Stage
  pin(frame: MotionFrame, rig: Rig): readonly [boolean, boolean]
}
export interface HeroOptions {
  controller?: typeof controller
  create?: (create: ActorFactory) => Actor
  motion?: Motion
  prepare?: (root: T.Object3D) => void
  cloth?: Stage
  hair?: Stage
  // 更新のあとと、描く前後に呼ぶ。t は描く時刻で、0 が 1 つ前の更新、1 が今の更新。
  // 布と髪も、骨と同じ割合で前後の形を混ぜる。
  view?: (t: number, rig: Rig) => void
  vertex?: (mesh: T.SkinnedMesh) =>
    | {
        key: string
        apply(program: T.WebGLProgramParametersWithUniforms): void
      }
    | undefined
}

function surfaces(scene: T.Scene, rig: Rig, vertex: HeroOptions['vertex']) {
  const active = new Map<T.SkinnedMesh, (source: T.Material) => T.Material>()
  const copies: T.Material[] = []
  for (const [mesh, material] of rig.materials) {
    const patch = vertex?.(mesh)
    const compile = material.onBeforeCompile.bind(material)
    material.onBeforeCompile = (program, renderer) => {
      compile(program, renderer)
      if (program.uniforms.gaze) rig.gaze = program.uniforms.gaze.value
      patch?.apply(program)
    }
    if (!patch) continue
    const key = material.customProgramCacheKey()
    material.customProgramCacheKey = () => `${key}-${patch.key}`
    const shadows = new Map<T.Material, T.Material>()
    active.set(mesh, (source) => {
      let copy = shadows.get(source)
      if (!copy) {
        copy = source.clone()
        copy.allowOverride = false
        copy.customProgramCacheKey = () =>
          `${source.customProgramCacheKey()}-${patch.key}`
        copy.onBeforeCompile = (program, renderer) => {
          source.onBeforeCompile(program, renderer)
          patch.apply(program)
        }
        shadows.set(source, copy)
        copies.push(copy)
      }
      return copy
    })
  }
  if (!active.size) return () => {}
  // 西日と床の影は scene.overrideMaterial で全員を描く。布のあるメッシュだけ同じ変形を加えた材質に替える。
  const before = scene.onBeforeRender,
    after = scene.onAfterRender
  const saved = new Map<T.SkinnedMesh, T.Material | T.Material[]>()
  scene.onBeforeRender = function (...args) {
    before.apply(this, args)
    const source = scene.overrideMaterial
    if (!source) return
    for (const [mesh, shadow] of active) {
      const swap = (part: T.SkinnedMesh) => {
        saved.set(part, part.material)
        part.material = shadow(source)
      }
      swap(mesh)
      for (const child of mesh.children)
        if (child instanceof T.SkinnedMesh) swap(child)
    }
  }
  scene.onAfterRender = function (...args) {
    for (const [mesh, original] of saved) mesh.material = original
    saved.clear()
    after.apply(this, args)
  }
  return () => {
    scene.onBeforeRender = before
    scene.onAfterRender = after
    for (const mat of copies) mat.dispose()
  }
}

// 更新は毎秒 60 回に固定し、描く時刻が更新の間に来たときは前後の姿勢から求める。
export function between(root: T.Object3D, bones: T.Bone[]) {
  // 向きは rotation.y だけで書き換えられる。XYZ の順だと、view() が quaternion を戻したときに
  // 90 度を超える向きの x と z が 180 度になり、次の更新で体が反転する。
  root.rotation.order = 'YXZ'
  const parts = [root, ...bones]
  const take = () =>
    parts.map((o) => ({ p: o.position.clone(), q: o.quaternion.clone() }))
  let last = take(),
    now = take(),
    cut = false
  return {
    keep() {
      ;[last, now] = [now, last]
      parts.forEach((o, i) => {
        now[i].p.copy(o.position)
        now[i].q.copy(o.quaternion)
      })
      // 位置が飛んだとみなす距離は displaced() と同じ。
      cut = last[0].p.distanceTo(now[0].p) > 12 * dt
      if (!cut) return
      parts.forEach((o, i) => {
        last[i].p.copy(o.position)
        last[i].q.copy(o.quaternion)
      })
    },
    // 実際に使った t を返す。位置が飛んだコマは混ぜないので 1 になる。
    view(t: number) {
      const at = cut ? 1 : t
      parts.forEach((o, i) => {
        o.position.lerpVectors(last[i].p, now[i].p, at)
        o.quaternion.slerpQuaternions(last[i].q, now[i].q, at)
      })
      root.updateMatrixWorld(true)
      return at
    },
  }
}

export function createHero(
  create: ActorFactory,
  scene: T.Scene,
  options: HeroOptions = {},
  test = 'platform',
) {
  const actor = options.create?.(create) ?? create()
  const rig: Rig = {
    actor,
    bones: new Map(),
    materials: new Map(),
    shoe,
    contact: [true, true],
    flipped: false,
  }
  actor.root.traverse((node) => {
    if (node instanceof T.Bone) rig.bones.set(node.name, node)
    if (node instanceof T.SkinnedMesh)
      rig.materials.set(node, node.material as T.MeshStandardMaterial)
  })
  const release = surfaces(scene, rig, options.vertex)
  const meter = footMeter()
  const poses = between(actor.root, [...rig.bones.values()])
  function advance(frame: Frame) {
    const { motion, cloth, hair } = options
    const pose: MotionFrame = {
      ...frame,
      // 毎コマ書き換わる 1 つの配列なので、姿勢の記録には残さない。
      waiting: undefined,
      ...(motion?.select(frame, rig) ?? {
        current: null,
        previous: null,
        blend: 1,
        fallback: true,
      }),
    }
    if (motion) {
      motion.blend(pose, rig)
      motion.look(pose, rig)
      rig.contact = motion.pin(pose, rig)
    } else {
      actor.update(
        frame.x,
        frame.y,
        frame.z,
        frame.heading,
        dt,
        frame.ramp ?? undefined,
        frame.travel,
      )
      const [right, left] = actor.state.legs
      rig.contact = [right.planted, left.planted]
    }
    // 動きの処理は途中の姿勢でも行列を更新するので、決まった姿勢で求め直してから渡す。
    actor.root.updateMatrixWorld(true)
    cloth?.(pose, rig)
    hair?.(pose, rig)
    // 服や髪が骨を動かした分を反映する。
    actor.root.updateMatrixWorld(true)
    poses.keep()
    options.view?.(1, rig)
    if (frame.tick > measureAfter(test))
      meter.read(frame.tick, actor.feet, rig.contact)
    return pose
  }
  return {
    ...actor,
    rig,
    advance,
    view(t: number) {
      const at = poses.view(t)
      options.view?.(at, rig)
    },
    slip: meter.result,
    dispose() {
      release()
      actor.dispose()
    },
  }
}
