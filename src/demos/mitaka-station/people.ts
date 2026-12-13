import * as T from 'three'
import { clamp, damp } from '../../shared/math'
import { clothing } from './cloth'
import { feet } from './render'
import { along, height, run } from './layout'
import type { Walker } from './movement'
import { Model } from './people/model'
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
  const mat = clothing()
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
    return {
      s,
      hip,
      knee,
      foot,
      shoulder,
      elbow,
      forward: 0,
      rise: 0,
      swing: 0,
      floor: 0,
    }
  })
  let phase = 0,
    pace = 0,
    time = 0
  function pose(
    p: Walker,
    travel: number,
    dt: number,
    reduce: boolean,
    distance: number,
  ) {
    const speed = travel / Math.max(dt, 0.001)
    pace = reduce ? speed : damp(pace, speed, 16, dt)
    if (!reduce) time += dt
    const gait = clamp(pace / 1.55, 0, 1)
    const running = clamp((pace - 1.75) / 2.6, 0, 1)
    const step = 0.69 + 0.52 * running
    phase = (phase + (Math.PI * travel) / step) % (2 * Math.PI)
    const wave = Math.cos(phase) * gait
    const grade = p.ramp
      ? (-p.ramp.sign * Math.sin(root.rotation.y) * height) / run
      : 0
    const bounce = Math.sin(phase + running * 0.62) ** 2
    const rest = (1 - gait) * Math.sin(time * 1.9)
    hips.position.set(
      0.018 * gait * Math.sin(phase) + 0.013 * rest,
      0.895 +
        (0.852 - 0.895 + (0.048 + 0.048 * running) * bounce) * gait -
        0.065 * Math.abs(grade),
      0,
    )
    chest.rotation.set(
      0.042 + 0.18 * running + 0.19 * Math.max(grade, 0) + 0.006 * rest,
      -0.126 * wave,
      0.026 * wave - 0.011 * rest,
    )
    head.rotation.set(
      -0.72 * chest.rotation.x + 0.012 * rest,
      0.105 * wave + 0.055 * (1 - gait) * Math.sin(0.77 * time),
      -0.014 * wave,
    )
    for (const limb of limbs) {
      const { s } = limb
      const a = ((phase + (s === 1 ? 0 : Math.PI)) / (Math.PI * 2)) % 1
      const contact = 0.5 - 0.2 * running
      const swing = Math.max(0, (a - contact) / (1 - contact))
      const span = step * contact * gait
      // 着地中は進んだ距離だけ足首を引き、蹴り出しから次の接地まで弧を描く。
      const forward =
        (a < contact
          ? span * (1 - (2 * a) / contact)
          : -span * Math.cos(Math.PI * swing)) +
        0.034 * s * (1 - gait)
      const rise =
        gait *
        Math.sin(Math.PI * swing) *
        (0.103 + 0.215 * running + 0.19 * Math.abs(grade)) *
        (1 + 0.29 * Math.cos(Math.PI * swing))
      let floor = forward * grade
      if (p.ramp && !p.ramp.belt) {
        const x =
          p.x +
          (0.096 * s + hips.position.x) * Math.cos(root.rotation.y) +
          forward * Math.sin(root.rotation.y)
        const index = Math.floor((along(p.ramp, x) * 36) / run)
        floor = clamp(height - ((index + 0.5) * height) / 36, 0, height) - p.y
      }
      limb.forward = forward
      limb.rise = rise
      limb.swing = swing
      limb.floor = floor
      // 両足のうち低い段の足にも届く範囲で腰を下げる。膝が伸び切る直前にわずかに余裕を残す。
      const reach = Math.sqrt(0.829 ** 2 - forward ** 2)
      hips.position.y = Math.min(hips.position.y, reach + 0.078 + rise + floor)
    }
    for (const [
      i,
      { s, hip, knee, foot, shoulder, elbow, forward, rise, swing, floor },
    ] of limbs.entries()) {
      const down = hips.position.y - 0.078 - rise - floor
      const bend = Math.acos(clamp(Math.hypot(forward, down) / 0.83, 0.08, 1))
      hip.rotation.set(
        -Math.atan2(forward, down) - bend,
        0,
        -hips.position.x / 0.83,
      )
      knee.rotation.x = 2 * bend
      foot.rotation.set(
        -hip.rotation.x -
          knee.rotation.x +
          rise * (1.38 + Math.cos(Math.PI * swing)),
        s * 0.078,
        -hip.rotation.z,
      )
      foot.getWorldPosition(feet[i])
      shoulder.rotation.set(
        0.131 + s * wave * (0.39 + 0.18 * running) + 0.21 * running,
        0.05 * s,
        s * (0.108 + 0.048 * running) + 0.008 * rest,
      )
      elbow.rotation.x =
        -0.265 -
        0.96 * running -
        0.084 * gait +
        0.09 * s * gait * Math.sin(phase)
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
