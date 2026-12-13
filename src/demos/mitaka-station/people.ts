import * as T from 'three'
import { clamp, damp } from '../../shared/math'
import { feet } from './render'
import { along, height, run } from './layout'
import type { Walker } from './movement'

type Ring = [
  y: number,
  halfWidth: number,
  halfDepth: number,
  forward?: number,
  side?: number,
]

// 断面を縫い合わせ、関節ごとに一つのメッシュにする。人物の正面は +z。
export function piece(
  parent: T.Object3D,
  material: T.Material,
  x: number,
  y: number,
  z: number,
) {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  const geometry = new T.BufferGeometry()
  const joint = new T.Mesh(geometry, material)
  joint.position.set(x, y, z)
  parent.add(joint)
  function loft(color: number, rings: Ring[], power = 1, segments = 16) {
    const start = positions.length / 3
    const base = new T.Color(color)
    const shape = (n: number) => Math.sign(n) * Math.abs(n) ** power
    for (const [j, [y, w, d, z = 0, x = 0]] of rings.entries()) {
      const light = 0.85 + (0.15 * j) / (rings.length - 1)
      for (let i = 0; i < segments; i++) {
        const a = (i * 2 * Math.PI) / segments
        positions.push(
          x + w * shape(Math.sin(a)),
          y,
          z + d * shape(Math.cos(a)),
        )
        colors.push(base.r * light, base.g * light, base.b * light)
        const k = start + j * segments + i,
          next = start + j * segments + ((i + 1) % segments)
        if (j > 0)
          indices.push(
            k - segments,
            next - segments,
            k,
            next - segments,
            next,
            k,
          )
        if (i > 0 && i < segments - 1) {
          if (!j) indices.push(start, k + 1, k)
          if (j === rings.length - 1) indices.push(k - i, k, k + 1)
        }
      }
    }
  }
  function oval(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    power = 1,
  ) {
    const rings: Ring[] = []
    for (let i = -4; i <= 4; i++) {
      const a = (i * Math.PI) / 8
      const r = Math.max(0.015, Math.cos(a)) ** power
      rings.push([
        y + h * Math.sign(i) * Math.abs(Math.sin(a)) ** power,
        w * r,
        d * r,
        z,
        x,
      ])
    }
    loft(c, rings, power, 12)
  }
  function finish() {
    geometry.setAttribute(
      'position',
      new T.Float32BufferAttribute(positions, 3),
    )
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    return joint
  }
  return { joint, loft, oval, finish }
}

const coat = 0x244565
const seam = 0x182c43
const scarf = 0xf2dfbb
const hair = 0x251e25
const skin = 0xdf946d
const canvas = 0xc35c2b
const hide = 0x663625
const brass = 0xe4b373
const trouser = 0x32384c
const rubber = 0xe5dcca

function backpack(body: ReturnType<typeof piece>) {
  const { loft, oval } = body
  // 背中側のストラップを肩から脇まで通す。
  for (const side of [-1, 1]) {
    const s = side * 0.15
    loft(
      hide,
      [
        [0.05, 0.023, 0.032, -0.112, s],
        [0.18, 0.022, 0.04, -0.153, s],
        [0.48, 0.026, 0.074, -0.095, s],
        [0.545, 0.031, 0.084, -0.028, s],
        [0.558, 0.025, 0.04, 0.008, s],
      ],
      0.6,
    )
    loft(
      0x483137,
      [
        [0.09, 0.02, 0.03, 0.096, s],
        [0.27, 0.023, 0.02, 0.13, s],
        [0.39, 0.022, 0.023, 0.146, s],
        [0.53, 0.026, 0.039, 0.074, s],
        [0.55, 0.026, 0.04, 0.035, s],
      ],
      0.5,
    )
  }
  oval(hide, 0, 0.285, -0.2, 0.182, 0.224, 0.092, 0.42)
  oval(canvas, 0, 0.29, -0.225, 0.177, 0.211, 0.086, 0.44)
  oval(hide, 0, 0.12, -0.224, 0.177, 0.049, 0.087, 0.33)
  oval(0x844129, 0, 0.41, -0.273, 0.178, 0.073, 0.058, 0.43)
  oval(0xe47a3b, 0, 0.422, -0.278, 0.178, 0.069, 0.059, 0.48)
  oval(hide, 0, 0.217, -0.302, 0.141, 0.082, 0.033, 0.32)
  oval(0xcc6434, 0, 0.218, -0.313, 0.138, 0.073, 0.032, 0.31)
  oval(0x64311e, 0, 0.257, -0.346, 0.128, 0.005, 0.004)
  oval(brass, -0.107, 0.242, -0.352, 0.006, 0.017, 0.004, 0.45)
  oval(0xf1d8a6, 0, 0.421, -0.34, 0.035, 0.015, 0.003, 0.36)
  for (const s of [-1, 1]) {
    oval(hide, 0.099 * s, 0.364, -0.336, 0.017, 0.087, 0.009, 0.31)
    oval(brass, 0.099 * s, 0.331, -0.344, 0.021, 0.016, 0.006, 0.35)
    oval(0x522f27, 0.099 * s, 0.331, -0.35, 0.013, 0.01, 0.002, 0.28)
    oval(0xe8af71, 0.099 * s, 0.313, -0.35, 0.004, 0.004, 0.002)
    oval(0x753c27, 0.177 * s, 0.219, -0.206, 0.026, 0.089, 0.069, 0.45)
  }
}

function head(body: T.Mesh, mat: T.Material) {
  const part = piece(body, mat, 0, 0.568, 0)
  const { loft, oval } = part
  loft(skin, [
    [0.005, 0.039, 0.04, 0.058],
    [0.022, 0.064, 0.067, 0.042],
    [0.068, 0.092, 0.1, 0.019],
    [0.134, 0.094, 0.11, 0.01],
    [0.207, 0.081, 0.091],
    [0.238, 0.035, 0.054],
  ])
  oval(hair, 0, 0.147, -0.023, 0.117, 0.135, 0.133)
  oval(0x36262a, 0, 0.217, 0.009, 0.114, 0.068, 0.115)
  for (const s of [-1, 1]) {
    oval(skin, 0.093 * s, 0.092, 0.014, 0.018, 0.032, 0.024)
    oval(0x211e24, 0.042 * s, 0.103, 0.11, 0.009, 0.01, 0.005)
    oval(0x4a2c26, 0.044 * s, 0.124, 0.109, 0.021, 0.004, 0.004)
    oval(0xffe4c1, 0.04 * s, 0.105, 0.115, 0.0025, 0.0025, 0.002)
    loft(hair, [
      [-0.015, 0.009, 0.017, -0.034, 0.098 * s],
      [0.073, 0.026, 0.058, -0.003, 0.097 * s],
      [0.15, 0.028, 0.081, 0.005, 0.09 * s],
      [0.22, 0.023, 0.04, 0.021, 0.079 * s],
    ])
  }
  oval(skin, 0, 0.079, 0.114, 0.011, 0.017, 0.012)
  oval(0x995547, 0, 0.044, 0.111, 0.02, 0.003, 0.004)
  // 不揃いな毛先と、襟にかかる束。
  for (let i = -5; i <= 5; i++) {
    const t = i / 5
    const x = t * 0.096,
      z = -0.124 + 0.054 * t * t
    loft(
      i % 2 ? 0x2a1e25 : 0x33262c,
      [
        [-0.045 + 0.033 * Math.cos(i * 4), 0.005, 0.004, z + 0.055, x + 0.017],
        [0.048, 0.036, 0.042, z + 0.008, x + 0.015 * Math.sin(t * 4)],
        [0.15, 0.038, 0.041, z, x - 0.026 * (1 - t * t)],
        [0.239, 0.024, 0.021, z + 0.045, x * 0.76],
        [0.273, 0.012, 0.013, -0.028, x * 0.46],
      ],
      1,
      8,
    )
    loft(
      hair,
      [
        [
          0.128 + 0.042 * Math.cos(i * 2),
          0.004,
          0.004,
          0.131 - 0.053 * t * t,
          x - 0.026,
        ],
        [0.196, 0.028, 0.022, 0.107 - 0.03 * t * t, x],
        [0.256, 0.017, 0.022, 0.071 - 0.023 * t * t, x * 0.74],
      ],
      1,
      8,
    )
  }
  return part.finish()
}

function legs(root: T.Group, mat: T.Material, s: number) {
  const thigh = piece(root, mat, 0.109 * s, 0, 0)
  thigh.loft(
    trouser,
    [
      [-0.444, 0.07, 0.074],
      [-0.389, 0.073, 0.086, 0.012],
      [-0.36, 0.079, 0.082],
      [-0.31, 0.075, 0.084],
      [-0.11, 0.092, 0.113],
      [0.038, 0.095, 0.105],
    ],
    0.83,
  )
  const shin = piece(thigh.joint, mat, 0, -0.418, 0)
  shin.loft(
    trouser,
    [
      [-0.406, 0.057, 0.058],
      [-0.377, 0.066, 0.064],
      [-0.341, 0.062, 0.065, 0.008],
      [-0.302, 0.063, 0.067],
      [-0.19, 0.077, 0.088, -0.017],
      [-0.087, 0.075, 0.083, -0.011],
      [0.024, 0.069, 0.076],
    ],
    0.86,
  )
  shin.loft(
    0x46495a,
    [
      [-0.414, 0.061, 0.065],
      [-0.367, 0.065, 0.068],
    ],
    0.75,
  )
  const shoe = piece(shin.joint, mat, 0, -0.414, 0)
  shoe.loft(
    rubber,
    [
      [-0.079, 0.061, 0.129, 0.051],
      [-0.068, 0.068, 0.137, 0.051],
      [-0.046, 0.067, 0.137, 0.051],
    ],
    0.63,
  )
  shoe.loft(
    0x76402d,
    [
      [-0.046, 0.066, 0.133, 0.05],
      [-0.011, 0.066, 0.127, 0.047],
      [0.006, 0.064, 0.076, 0.004],
      [0.068, 0.058, 0.066, -0.003],
    ],
    0.69,
  )
  for (let i = 0; i < 3; i++)
    shoe.oval(
      rubber,
      0,
      0.028 - 0.012 * i,
      0.068 + 0.015 * i,
      0.042,
      0.004,
      0.008,
    )
  return { s, hip: thigh.finish(), knee: shin.finish(), foot: shoe.finish() }
}

function arms(body: T.Mesh, mat: T.Material, s: number) {
  const arm = piece(body, mat, 0.225 * s, 0.45, 0)
  arm.loft(coat, [
    [-0.326, 0.061, 0.069],
    [-0.25, 0.071, 0.075],
    [-0.224, 0.066, 0.073],
    [-0.102, 0.079, 0.09],
    [-0.03, 0.081, 0.095],
    [0.039, 0.066, 0.078, 0, -0.018 * s],
    [0.065, 0.029, 0.041, 0, -0.045 * s],
  ])
  const sleeve = piece(arm.joint, mat, 0, -0.295, 0)
  sleeve.loft(coat, [
    [-0.267, 0.053, 0.058],
    [-0.24, 0.062, 0.064],
    [-0.185, 0.066, 0.068],
    [-0.17, 0.06, 0.062],
    [-0.117, 0.073, 0.069],
    [-0.041, 0.066, 0.075],
    [0.025, 0.058, 0.062],
  ])
  sleeve.loft(seam, [
    [-0.295, 0.049, 0.054],
    [-0.251, 0.058, 0.059],
  ])
  sleeve.oval(skin, 0, -0.343, 0, 0.04, 0.086, 0.049, 0.8)
  sleeve.oval(skin, -s * 0.028, -0.334, 0.039, 0.022, 0.04, 0.023)
  return { s, shoulder: arm.finish(), elbow: sleeve.finish() }
}

export function character() {
  const root = new T.Group()
  const hips = new T.Group()
  root.add(hips)
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.74,
  })
  const body = piece(hips, mat, 0, 0, 0)
  body.loft(
    coat,
    [
      [-0.077, 0.217, 0.154],
      [-0.045, 0.224, 0.151],
      [0.002, 0.211, 0.153],
      [0.046, 0.222, 0.148],
      [0.17, 0.191, 0.127],
      [0.3, 0.212, 0.151],
      [0.427, 0.232, 0.159],
      [0.487, 0.225, 0.129],
      [0.535, 0.143, 0.1],
    ],
    0.82,
  )
  body.loft(
    seam,
    [
      [-0.089, 0.218, 0.155],
      [-0.061, 0.219, 0.156],
    ],
    0.8,
  )
  body.oval(seam, 0, 0.217, 0.144, 0.009, 0.238, 0.012)
  body.oval(skin, 0, 0.552, 0.015, 0.064, 0.102, 0.071)
  body.oval(0x17283c, 0, 0.473, -0.076, 0.203, 0.091, 0.128)
  body.oval(0xd0b48b, 0, 0.511, 0.024, 0.177, 0.06, 0.16)
  body.oval(scarf, 0, 0.55, 0, 0.162, 0.049, 0.154)
  backpack(body)
  const torso = body.finish()
  const face = head(torso, mat)
  const legsPair = [legs(hips, mat, -1), legs(hips, mat, 1)]
  const armsPair = [arms(torso, mat, -1), arms(torso, mat, 1)]
  let phase = 0
  let pace = 0
  function pose(
    p: Walker,
    travel: number,
    dt: number,
    reduce: boolean,
    distance: number,
  ) {
    const speed = travel / Math.max(dt, 0.001)
    pace = reduce ? speed : damp(pace, speed, 18, dt)
    const gait = Math.min(1, pace / 1.6)
    const running = clamp((pace - 1.75) / 2.6, 0, 1)
    const step = 0.68 + 0.41 * running
    phase = (phase + (Math.PI * travel) / step) % (2 * Math.PI)
    const wave = Math.cos(phase) * gait
    const grade = p.ramp
      ? (-p.ramp.sign * Math.sin(root.rotation.y) * height) / run
      : 0
    const bounce = Math.sin(phase) ** 2
    hips.position.y =
      0.85 + 0.038 * (1 - gait) + bounce * (0.044 + 0.039 * running) * gait
    torso.rotation.set(
      0.035 + running * 0.2 + 0.18 * Math.max(0, grade),
      -0.13 * wave,
      0.023 * wave,
    )
    face.rotation.set(-torso.rotation.x * 0.68, 0.095 * wave, 0)
    for (const [i, { s, hip, knee, foot }] of legsPair.entries()) {
      const a = ((phase + (s === 1 ? 0 : Math.PI)) / (Math.PI * 2)) % 1
      const contact = 0.5 - running * 0.16
      const lift = Math.max(0, (a - contact) / (1 - contact))
      const span = step * contact * gait
      const forward =
        a < contact
          ? span * (1 - (2 * a) / contact)
          : -span * Math.cos(Math.PI * lift)
      const rise =
        gait *
        Math.sin(Math.PI * lift) *
        (0.112 + running * 0.23 + Math.abs(grade) * 0.16)
      // 階段を横切る姿勢では左右の靴が別の段に載る。足首ごとに踏面の高さを求める。
      let floor = forward * grade
      if (p.ramp && !p.ramp.belt) {
        const x =
          p.x +
          0.109 * s * Math.cos(root.rotation.y) +
          forward * Math.sin(root.rotation.y)
        const index = Math.floor((along(p.ramp, x) * 36) / run)
        floor = clamp(height - ((index + 0.5) * height) / 36, 0, height) - p.y
      }
      const down = hips.position.y - 0.079 - rise - floor
      const bend = Math.acos(clamp(Math.hypot(forward, down) / 0.832, 0.08, 1))
      hip.rotation.x = -Math.atan2(forward, down) - bend
      knee.rotation.x = 2 * bend
      foot.rotation.x = -hip.rotation.x - knee.rotation.x + rise * 1.5
      foot.getWorldPosition(feet[i])
    }
    for (const { s, shoulder, elbow } of armsPair) {
      shoulder.rotation.set(
        s * wave * (0.49 + 0.25 * running) + 0.13,
        0,
        s * (0.12 + running * 0.08),
      )
      elbow.rotation.x = -0.21 - 0.84 * running - 0.12 * gait
    }
    // 壁際で背中が画面を塞がないよう、カメラが近づいた分だけ薄くする。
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
