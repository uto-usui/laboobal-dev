import * as T from 'three'
import { clamp, damp } from '../../shared/math'
import { clothing } from './cloth'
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
    // 肘や膝の周囲は断面を増やし、縫い目に対して斜めに折れるしわをつける。
    const cloth = color === coat || color === trouser
    if (cloth) {
      const expanded: Ring[] = []
      for (let j = 1; j < rings.length; j++) {
        const from = rings[j - 1],
          to = rings[j]
        const count = Math.ceil((to[0] - from[0]) / 0.012)
        for (let k = 0; k < count; k++) {
          const mix = (index: number) =>
            (from[index] ?? 0) * (1 - k / count) +
            ((to[index] ?? 0) * k) / count
          expanded.push([mix(0), mix(1), mix(2), mix(3), mix(4)])
        }
      }
      rings = [...expanded, rings[rings.length - 1]]
      segments = 24
    }
    const start = positions.length / 3
    const base = new T.Color(color)
    const shape = (n: number) => Math.sign(n) * Math.abs(n) ** power
    for (const [j, [y, w, d, z = 0, x = 0]] of rings.entries()) {
      const light = 0.85 + (0.15 * j) / (rings.length - 1)
      for (let i = 0; i < segments; i++) {
        const a = (i * 2 * Math.PI) / segments
        const bunch =
          Math.exp(-((y + 0.268) ** 2) * 140) + 0.6 * Math.exp(-(y ** 2) * 180)
        const fold = cloth
          ? Math.sin(
              y * 127 + 2.1 * Math.cos(3 * a) + 1.6 * Math.cos(4 * a + y * 18),
            ) *
            Math.sin(y * 38 + a * 0.5) ** 2 *
            (0.16 + bunch)
          : 0
        const volume = cloth ? (w > 0.13 ? 0.002 : 0.0035) * fold : 0
        positions.push(
          x + (w + volume) * shape(Math.sin(a)),
          y,
          z + (d + volume) * shape(Math.cos(a)),
        )
        const shade = light * (1 + 0.1 * fold)
        colors.push(base.r * shade, base.g * shade, base.b * shade)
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

const coat = 0x263949
const seam = 0x182c43
const scarf = 0xf2dfbb
const skin = 0xdd9f80
const canvas = 0x97502e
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
  for (const side of [-1, 1]) {
    for (const dx of [-0.008, 0.008]) {
      for (let j = 0; j < 11; j++) {
        oval(
          0xc59a68,
          0.099 * side + dx,
          0.32 + j * 0.011,
          -0.346,
          0.0011,
          0.003,
          0.001,
        )
      }
    }
    oval(0x352a27, 0.164 * side, 0.226, -0.29, 0.009, 0.105, 0.013)
    oval(0xb69c69, 0.168 * side, 0.257, -0.306, 0.004, 0.024, 0.007, 0.34)
  }
  oval(hide, 0, 0.285, -0.2, 0.182, 0.224, 0.092, 0.42)
  oval(canvas, 0, 0.29, -0.225, 0.177, 0.211, 0.086, 0.44)
  oval(hide, 0, 0.12, -0.224, 0.177, 0.049, 0.087, 0.33)
  oval(0x844129, 0, 0.41, -0.273, 0.178, 0.073, 0.058, 0.43)
  oval(0xb66232, 0, 0.422, -0.278, 0.178, 0.069, 0.059, 0.48)
  oval(hide, 0, 0.217, -0.302, 0.141, 0.082, 0.033, 0.32)
  oval(0x9f542e, 0, 0.218, -0.313, 0.138, 0.073, 0.032, 0.31)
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
  const part = piece(body, mat, 0, 0.552, 0)
  const { loft, oval } = part
  // 顎からこめかみまでの幅と、耳から頬までの奥行きを独立に変える。
  loft(
    skin,
    [
      [0.002, 0.023, 0.029, 0.062],
      [0.009, 0.041, 0.047, 0.051],
      [0.026, 0.059, 0.065, 0.035],
      [0.048, 0.07, 0.079, 0.022],
      [0.067, 0.074, 0.084, 0.019],
      [0.086, 0.079, 0.088, 0.017],
      [0.105, 0.081, 0.087, 0.016],
      [0.117, 0.081, 0.091, 0.017],
      [0.142, 0.08, 0.094, 0.012],
      [0.177, 0.079, 0.092, 0.005],
      [0.203, 0.068, 0.079, 0.002],
      [0.231, 0.033, 0.036, 0.002],
    ],
    0.91,
    32,
  )
  loft(
    0xd79878,
    [
      [0.061, 0.012, 0.007, 0.102],
      [0.069, 0.015, 0.013, 0.112],
      [0.077, 0.012, 0.014, 0.111],
      [0.108, 0.007, 0.01, 0.102],
      [0.121, 0.011, 0.006, 0.1],
    ],
    1,
    14,
  )
  for (const s of [-1, 1]) {
    oval(skin, s * 0.079, 0.083, 0.001, 0.012, 0.025, 0.017)
    oval(0xb8765c, s * 0.087, 0.083, 0.003, 0.006, 0.016, 0.012)
    oval(0x885249, s * 0.009, 0.066, 0.119, 0.003, 0.002, 0.002)
    oval(0x8b5a4e, s * 0.032, 0.098, 0.098, 0.018, 0.007, 0.005)
    oval(0xd7b9a1, s * 0.032, 0.097, 0.1, 0.014, 0.004, 0.004)
    oval(0x322526, s * 0.031, 0.097, 0.105, 0.0058, 0.0056, 0.004)
    oval(0xffebc9, s * 0.03, 0.098, 0.109, 0.001, 0.001, 0.0008)
    oval(0x48302a, s * 0.033, 0.114, 0.102, 0.019, 0.0034, 0.003)
  }
  oval(0xac6559, 0, 0.041, 0.1015, 0.022, 0.005, 0.003)
  oval(0x7f453e, 0, 0.042, 0.104, 0.019, 0.0014, 0.001)
  // 生え際の外側は左右で分け目をずらし、後ろは襟に沿わせる。
  oval(0x211a1d, 0, 0.155, -0.028, 0.097, 0.112, 0.111)
  oval(0x2d2221, 0, 0.203, 0.016, 0.094, 0.06, 0.099)
  loft(
    0x271d1b,
    [
      [-0.012, 0.084, 0.044, -0.092],
      [0.036, 0.101, 0.053, -0.09],
      [0.122, 0.102, 0.062, -0.083],
      [0.192, 0.09, 0.051, -0.067],
      [0.245, 0.05, 0.035, -0.039],
    ],
    0.78,
    24,
  )
  for (const side of [-1, 1]) {
    oval(0x261f1e, side * 0.085, 0.104, -0.018, 0.022, 0.117, 0.089)
  }
  for (let i = 0; i < 173; i++) {
    const a = (i / 173) * Math.PI * 2
    const side = Math.sin(a),
      front = Math.cos(a)
    const r = Math.sin(i * 26.36) * 0.5 + 0.5
    const top = 0.263 - 0.006 * r
    const end =
      0.003 +
      0.144 * Math.max(0, front) ** 1.4 -
      0.029 * r +
      0.008 * Math.cos(4 * a)
    const rings: Ring[] = []
    for (let j = 0; j <= 14; j++) {
      const t = j / 14
      const y = end + (top - end) * t
      const radius = Math.sqrt(
        Math.max(0.001, 1 - ((Math.max(y, 0.145) - 0.145) / 0.122) ** 2),
      )
      const w = (0.004 + r * 0.004) * Math.min(1, 0.08 + j * 0.48)
      const sweep = 0.046 * Math.sin(t * Math.PI) * (0.72 + 0.26 * r)
      const x =
        radius * (side * (0.094 + 0.009 * r) - sweep * (front + 0.23)) -
        0.016 * t
      const z =
        radius * front * (0.127 + 0.006 * r) -
        0.012 +
        0.012 * side * (1 - t) -
        0.021 * (1 - t) +
        0.018 * Math.max(front, 0) * (1 - t)
      rings.push([y, w, w * 0.84, z, x])
    }
    loft([0x2e231f, 0x261e1e, 0x372922, 0x241c1c, 0x302322][i % 5], rings, 1, 5)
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
  const arm = piece(body, mat, 0.212 * s, 0.45, 0)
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
  sleeve.oval(skin, 0, -0.331, 0, 0.025, 0.052, 0.044, 0.76)
  for (let j = 0; j < 4; j++) {
    const length = [0.032, 0.041, 0.044, 0.04][j]
    sleeve.oval(
      skin,
      -s * 0.008,
      -0.367 - length * 0.39,
      j * 0.019 - 0.029,
      0.015,
      length,
      0.011,
    )
  }
  sleeve.oval(skin, -s * 0.028, -0.334, 0.039, 0.022, 0.04, 0.023)
  return { s, shoulder: arm.finish(), elbow: sleeve.finish() }
}

export function character() {
  const root = new T.Group()
  const hips = new T.Group()
  root.add(hips)
  const mat = clothing()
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
  for (const s of [-1, 1]) {
    body.oval(0x171f26, s * 0.144, 0.114, 0.105, 0.012, 0.073, 0.018, 0.5)
    body.oval(0x956f4e, s * 0.15, 0.188, 0.133, 0.016, 0.009, 0.008, 0.41)
  }
  body.loft(
    0x1a232a,
    [
      [0.01, 0.009, 0.014, 0.14],
      [0.18, 0.009, 0.012, 0.128],
      [0.39, 0.009, 0.012, 0.154],
      [0.49, 0.011, 0.012, 0.139],
    ],
    0.65,
  )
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
