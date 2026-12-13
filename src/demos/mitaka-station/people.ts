import * as T from 'three'
import { clamp } from '../../shared/math'
import { clothing } from './cloth'
import { feet } from './render'
import { gait, stride } from './gait'
import type { Walker } from './movement'
import { Model } from './people/model'
import { proportions } from './people/proportions'
import { face, hair, longerHair } from './people/head'
import {
  backpack,
  hand,
  shoe,
  skirt,
  sleeve,
  torso,
  trouser,
} from './people/wardrobe'

// crowd.ts の silhouettes がまとめて finish する順番。関節の原点は呼び出し側のままにする。
const passengerParts: ((m: Model) => void)[] = [
  torso,
  skirt,
  face,
  hair,
  longerHair,
  (m) => trouser(m, false),
  (m) => trouser(m, true),
  shoe,
  sleeve,
  hand,
  backpack,
  (m) => {
    m.surface('plain', 0.39)
    m.oval(0x181c21, 0, 0, 0, 0.037, 0.074, 0.006, 0.25, 8, 4)
    m.oval(0x526575, 0, 0, -0.006, 0.034, 0.069, 0.001, 0.25, 8, 4)
  },
]

export function piece(
  parent: T.Object3D,
  material: T.Material,
  x: number,
  y: number,
  z: number,
) {
  const geometry = new T.BufferGeometry()
  const joint = new T.Mesh(geometry, material)
  joint.position.set(x, y, z)
  const index = parent.children.length
  parent.add(joint)
  const model = new Model()
  function finish() {
    if (
      parent.children.length === passengerParts.length &&
      parent.children.every(
        (child) =>
          child instanceof T.Mesh &&
          child.material === material &&
          child.position.lengthSq() === 0,
      )
    ) {
      const passenger = new Model()
      passengerParts[index](passenger)
      passenger.finish(geometry)
    } else model.finish(geometry)
    return joint
  }
  return {
    joint,
    loft: model.loft.bind(model),
    oval: model.oval.bind(model),
    finish,
  }
}

export function character() {
  const root = new T.Group()
  const hips = new T.Group()
  root.add(hips)
  const kneeLift = new T.Vector2()
  const mat = clothing(kneeLift)
  function joint(
    parent: T.Object3D,
    x: number,
    y: number,
    build: (m: Model) => void,
  ) {
    const model = new Model()
    build(model)
    const mesh = new T.Mesh(new T.BufferGeometry(), mat)
    model.finish(mesh.geometry)
    mesh.position.set(x, y, 0)
    parent.add(mesh)
    return mesh
  }
  const chest = joint(hips, 0, 0, (m) => torso(m, true))
  const head = joint(chest, 0, 0.571, (m) => {
    face(m, true)
    hair(m, true)
  })
  const limbs = [-1, 1].map((s) => {
    const hip = joint(hips, s * 0.096, 0, (m) => trouser(m, false, true))
    const knee = joint(hip, 0, -0.415, (m) => trouser(m, true, true))
    const foot = joint(knee, 0, -0.415, (m) => shoe(m, true))
    const shoulder = joint(chest, 0.2 * s, 0.43, (m) =>
      sleeve(m, true, false, s),
    )
    const elbow = joint(shoulder, 0, -0.293, (m) => sleeve(m, true, true, s))
    return { s, hip, knee, foot, shoulder, elbow }
  })
  const build = proportions(-1)
  root.scale.set(build.width, build.scale, build.depth)
  const state = gait()
  const ankleRotation = new T.Euler()
  const target = new T.Quaternion()
  let time = 0
  function pose(
    p: Walker,
    travel: number,
    dt: number,
    reduce: boolean,
    distance: number,
  ) {
    if (!reduce) time += dt
    stride(state, build, p.x, p.y, p.z, root.rotation.y, dt, p.ramp, travel)
    const { waist, sway, run: running, amount, turn } = state
    const rest = (1 - amount) * Math.sin(time * 1.9)
    const climb = p.ramp
      ? Math.max(0, -p.ramp.sign * Math.sin(root.rotation.y))
      : 0
    hips.position.set(0, waist, 0)
    chest.position.x = sway
    chest.rotation.set(
      0.042 + 0.18 * running + 0.095 * climb + 0.006 * rest,
      turn,
      -sway * 0.66 - 0.011 * rest,
      'YXZ',
    )
    head.position.y = 0.571 + build.neck
    head.rotation.set(
      -0.78 * chest.rotation.x + 0.012 * rest,
      -0.8 * turn + 0.055 * (1 - amount) * Math.sin(0.77 * time),
      sway * 0.52,
    )
    for (const [
      i,
      { s, hip, knee, foot, shoulder, elbow },
    ] of limbs.entries()) {
      const leg = state.legs[i]
      kneeLift.setComponent(i, T.MathUtils.smoothstep(-leg.thigh, 0.29, 1.53))
      hip.position.set(leg.hipX, 0, leg.hipZ)
      hip.rotation.set(leg.thigh, 0, leg.roll, 'ZXY')
      knee.rotation.x = leg.shin - leg.thigh
      // 足首は膝と股関節の回転を打ち消してから、靴底を床に合わせる。
      ankleRotation.set(leg.pitch, leg.yaw, 0, 'YXZ')
      foot.quaternion
        .multiplyQuaternions(hip.quaternion, knee.quaternion)
        .invert()
        .multiply(target.setFromEuler(ankleRotation))
      foot.getWorldPosition(feet[i])
      shoulder.position.x = build.shoulder * s
      shoulder.rotation.set(
        0.122 + s * state.stride * (0.29 + 0.21 * running) + 0.24 * running,
        0.042 * s,
        s * (0.086 + 0.045 * running),
      )
      elbow.rotation.x =
        -0.244 - 0.99 * running - 0.11 * amount + 0.078 * s * state.stride
    }
    const alpha = clamp((distance - 0.42) / 1.14, 0, 1)
    mat.opacity = alpha
    if (mat.transparent !== alpha < 1) {
      mat.transparent = alpha < 1
      mat.needsUpdate = true
    }
    root.visible = alpha > 0
  }
  return { root, pose }
}
