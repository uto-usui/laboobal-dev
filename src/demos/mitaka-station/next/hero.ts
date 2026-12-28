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
}
type Stage = (frame: MotionFrame, rig: Rig) => void
export interface Motion {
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

export function createHero(
  create: ActorFactory,
  scene: T.Scene,
  options: HeroOptions = {},
  test = 'platform',
) {
  const actor = options.create?.(create) ?? create()
  const rig: Rig = { actor, bones: new Map(), materials: new Map(), shoe }
  actor.root.traverse((node) => {
    if (node instanceof T.Bone) rig.bones.set(node.name, node)
    if (node instanceof T.SkinnedMesh)
      rig.materials.set(node, node.material as T.MeshStandardMaterial)
  })
  const release = surfaces(scene, rig, options.vertex)
  const meter = footMeter()
  function advance(frame: Frame) {
    const { motion, cloth, hair } = options
    const pose: MotionFrame = {
      ...frame,
      ...(motion?.select(frame, rig) ?? {
        current: null,
        previous: null,
        blend: 1,
        fallback: true,
      }),
    }
    let contact: readonly [boolean, boolean] | undefined
    if (pose.fallback) {
      actor.update(
        frame.x,
        frame.y,
        frame.z,
        frame.heading,
        dt,
        frame.ramp ?? undefined,
        frame.travel,
      )
    } else if (motion) {
      motion.blend(pose, rig)
      motion.look(pose, rig)
      contact = motion.pin(pose, rig)
      if (!contact) throw Error('左右の足の接地を指定してください')
    }
    cloth?.(pose, rig)
    hair?.(pose, rig)
    actor.root.updateMatrixWorld(true)
    if (frame.tick > measureAfter(test))
      meter.read(frame.tick, actor.feet, contact ?? actor.state.legs)
    return pose
  }
  return {
    ...actor,
    rig,
    advance,
    slip: meter.result,
    dispose() {
      release()
      actor.dispose()
    },
  }
}
