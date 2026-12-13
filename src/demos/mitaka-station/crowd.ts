import * as T from 'three'
import { clamp, damp, lerp } from '../../shared/math'
import { along, halfWidth, height, ramps, run } from './layout'
import { passBy, type Walker, type Obstacle } from './movement'
import { passengers, walk, type Passenger } from './passengers'
import { service } from './traffic'
import { clothing } from './cloth'
import { piece } from './people'

const coats = [
  0x344554, 0x947767, 0x22222a, 0x45524a, 0x67424a, 0xafa491, 0x333440,
  0x484342, 0x506376,
]
const hair = [0x201e22, 0x402b25, 0x1a1517, 0x473632, 0x7a7573]
const skin = [0xc98762, 0xeead82, 0xd49a7b, 0xbe8e78]
const fabric = 0xffffff

// 踏面の中心に靴底を固定し、反対の足だけ次の二段先まで持ち上げる。
// 上りは段番号が減るので、下りと同じ軌跡を逆向きにたどれる。
function stairPose(
  p: Passenger,
  x: number,
  z: number,
  scale: number,
  width: number,
) {
  if (p.y <= 0 || p.y >= height) return
  const ramp = ramps.find(
    (r) =>
      !r.belt &&
      Math.abs(z - r.z) < r.width / 2 &&
      along(r, x) >= 0 &&
      along(r, x) <= run,
  )
  if (!ramp) return
  const step = (along(ramp, x) * 36) / run
  const facing = ramp.sign * Math.sign(Math.sin(p.direction))
  let waist = 0.864
  const legs = [0, 1].map((parity) => {
    const cycle = (step - parity + 2) % 2
    const swing = Math.max(0, cycle - 1)
    const start = step - cycle + 0.5
    const end = start + 2
    const u = swing * swing * (3 - 2 * swing)
    const forward =
      ((((lerp(start, end, u) - step) * run) / 36) * facing) / width - 0.052
    const floor = (at: number) => clamp(height * (1 - at / 36), 0, height)
    const lift = 0.178 * Math.sin(Math.PI * swing)
    const ankle =
      0.078 + (lerp(floor(start), floor(end), u) + lift - p.y) / scale
    waist = Math.min(waist, ankle + Math.sqrt(0.823 ** 2 - forward ** 2))
    return { ankle, forward }
  })
  return { waist, legs }
}

function silhouettes(scene: T.Scene, capacity: number) {
  const temp = new T.Group()
  const cloth = clothing()
  // 手前の乗客だけ、全身の深度を先に描く。最前面だけを背景と混ぜれば、
  // 上着の内側や反対の腕が透けたり、重なった部分だけ濃くなったりしない。
  const depth = clothing()
  depth.transparent = true
  depth.colorWrite = false
  depth.blending = T.NoBlending
  const fade = clothing()
  fade.defines = { ...fade.defines, FADING: 1 }
  fade.transparent = true
  fade.depthWrite = false
  fade.depthFunc = T.EqualDepth
  const body = piece(temp, cloth, 0, 0, 0)
  body.loft(
    fabric,
    [
      [-0.128, 0.223, 0.171],
      [-0.092, 0.219, 0.172],
      [0.012, 0.213, 0.157],
      [0.08, 0.202, 0.148],
      [0.3, 0.205, 0.147],
      [0.436, 0.224, 0.138],
      [0.5, 0.16, 0.11],
      [0.526, 0.081, 0.073],
    ],
    0.78,
    10,
  )
  body.oval(0xc9c2af, 0, 0.5, 0, 0.136, 0.061, 0.112)
  body.oval(0x62594f, 0, 0.23, 0.141, 0.006, 0.21, 0.013)
  const skirt = piece(temp, cloth, 0, 0, 0)
  skirt.loft(
    fabric,
    [
      [-0.34, 0.266, 0.168],
      [-0.31, 0.263, 0.168],
      [0.05, 0.204, 0.137],
      [0.14, 0.19, 0.131],
    ],
    0.76,
    12,
  )
  const face = piece(temp, cloth, 0, 0, 0)
  face.loft(
    fabric,
    [
      [-0.147, 0.06, 0.056],
      [0.01, 0.06, 0.055],
      [0.035, 0.061, 0.071, 0.041],
      [0.091, 0.091, 0.093, 0.022],
      [0.167, 0.092, 0.105, 0.016],
      [0.206, 0.08, 0.087],
    ],
    1,
    10,
  )
  for (const side of [-1, 1])
    face.oval(0x231918, side * 0.04, 0.105, 0.108, 0.011, 0.006, 0.007)
  face.oval(fabric, 0, 0.078, 0.116, 0.012, 0.017, 0.015)
  face.oval(0x8d514c, 0, 0.047, 0.112, 0.018, 0.003, 0.004)
  for (const s of [-1, 1]) {
    face.oval(0x442e27, s * 0.036, 0.12, 0.109, 0.018, 0.004, 0.003)
    face.oval(fabric, s * 0.09, 0.083, 0.007, 0.014, 0.024, 0.02)
  }
  const locks = piece(temp, cloth, 0, 0, 0)
  locks.oval(fabric, 0, 0.19, -0.007, 0.113, 0.089, 0.127)
  locks.oval(fabric, 0, 0.114, -0.052, 0.108, 0.102, 0.092)
  for (const s of [-1, 1]) {
    locks.oval(fabric, s * 0.088, 0.141, 0.033, 0.014, 0.06, 0.048)
    locks.oval(fabric, s * 0.069, 0.166, 0.081, 0.026, 0.035, 0.036)
  }
  const longHair = piece(temp, cloth, 0, 0, 0)
  longHair.loft(
    fabric,
    [
      [-0.12, 0.112, 0.05, -0.137],
      [0.04, 0.124, 0.081, -0.086],
      [0.17, 0.112, 0.082, -0.061],
      [0.22, 0.084, 0.06, -0.045],
    ],
    1,
    10,
  )
  const upper = piece(temp, cloth, 0, 0, 0)
  upper.loft(
    fabric,
    [
      [-0.466, 0.073, 0.073],
      [-0.38, 0.071, 0.078],
      [-0.19, 0.086, 0.094],
      [0.035, 0.094, 0.114],
    ],
    0.8,
    8,
  )
  const lower = piece(temp, cloth, 0, 0, 0)
  lower.loft(
    fabric,
    [
      [-0.405, 0.054, 0.056],
      [-0.35, 0.059, 0.06],
      [-0.17, 0.071, 0.079, -0.011],
      [0.054, 0.071, 0.079],
    ],
    0.83,
    8,
  )
  const shoe = piece(temp, cloth, 0, 0, 0)
  shoe.oval(fabric, 0, -0.025, 0.048, 0.066, 0.052, 0.134, 0.57)
  const sleeve = piece(temp, cloth, 0, 0, 0)
  sleeve.loft(
    fabric,
    [
      [-0.32, 0.053, 0.058],
      [-0.23, 0.064, 0.068],
      [-0.03, 0.077, 0.081],
      [0.034, 0.062, 0.066],
    ],
    0.89,
    8,
  )
  const hand = piece(temp, cloth, 0, 0, 0)
  hand.oval(fabric, 0, -0.34, 0, 0.041, 0.082, 0.045)
  body.oval(0x242120, 0, 0.197, 0.145, 0.01, 0.247, 0.006)
  body.oval(0xd4bc9b, 0, 0.504, 0, 0.138, 0.04, 0.12)
  for (const s of [-1, 1]) {
    body.oval(0x6c6462, s * 0.164, 0.088, 0.094, 0.023, 0.079, 0.009)
  }
  const bag = piece(temp, cloth, 0, 0, 0)
  bag.oval(fabric, 0, 0, 0, 0.162, 0.22, 0.094, 0.45)
  bag.oval(0xa9a6a1, 0, -0.045, -0.097, 0.134, 0.008, 0.008)
  const phone = piece(temp, cloth, 0, 0, 0)
  phone.oval(0x181c21, 0, 0, 0, 0.043, 0.082, 0.009, 0.26)
  const batches = [
    body,
    skirt,
    face,
    locks,
    longHair,
    upper,
    lower,
    shoe,
    sleeve,
    hand,
    bag,
    phone,
  ].map((part) => {
    const geometry = part.finish().geometry
    const opacity = new T.InstancedBufferAttribute(
      new Float32Array(capacity * 4),
      1,
    )
    geometry.setAttribute('instanceOpacity', opacity)
    const solid = new T.InstancedMesh(geometry, cloth, capacity * 4)
    const surface = new T.InstancedMesh(geometry, depth, capacity * 4)
    const front = new T.InstancedMesh(geometry, fade, capacity * 4)
    surface.instanceMatrix = front.instanceMatrix
    surface.renderOrder = 1
    front.renderOrder = 2
    for (const mesh of [solid, surface, front]) {
      mesh.frustumCulled = false
      scene.add(mesh)
    }
    return { solid, surface, front, opacity }
  })
  let alpha = 1
  const shadow = new T.InstancedMesh(
    new T.PlaneGeometry(1.27, 0.84).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec2 v;void main(){v=uv-.5;gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 v;void main(){gl_FragColor=vec4(.004,.009,.02,.76*exp(-dot(v,v)*17.));}',
    }),
    capacity,
  )
  shadow.frustumCulled = false
  scene.add(shadow)
  const root = new T.Object3D(),
    joint = new T.Object3D(),
    matrix = new T.Matrix4(),
    tint = new T.Color()
  function part(
    id: number,
    color: number,
    x: number,
    y: number,
    z: number,
    angle = 0,
    roll = 0,
  ) {
    joint.position.set(x, y, z)
    joint.rotation.set(angle, 0, roll)
    joint.updateMatrix()
    const { solid, front, opacity } = batches[id]
    const batch = alpha < 1 ? front : solid,
      n = batch.count++
    batch.setMatrixAt(n, matrix.multiplyMatrices(root.matrix, joint.matrix))
    batch.setColorAt(n, tint.setHex(color))
    if (alpha < 1) opacity.setX(n, alpha)
  }
  return {
    start() {
      for (const { solid, front } of batches) solid.count = front.count = 0
      shadow.count = 0
    },
    draw(
      p: Passenger,
      i: number,
      time: number,
      x: number,
      z: number,
      visibility: number,
    ) {
      alpha = visibility
      const hue = coats[(i * 7 + Math.floor(i / 4)) % coats.length]
      const pants = i % 3 ? 0x20242c : 0x514f4c
      const skinTone = skin[i % 4]
      const walk = Math.min(1, p.speed / 0.99)
      const stride = Math.sin(p.phase) * walk
      const bob = 0.016 * Math.cos(p.phase * 2) * walk
      const incline = p.speed > 2 ? 0.18 : 0.025
      const scale = 0.9 + ((i * 17) % 21) * 0.009
      const width = 0.8 + ((i * 11) % 17) * 0.021
      root.scale.set(width, scale, width)
      root.position.set(x, p.y, z)
      root.rotation.y = p.direction
      root.updateMatrix()
      const stairs = stairPose(p, x, z, scale, width)
      const waist = stairs?.waist ?? 0.884 - bob
      const shoulder = 0.189 + (0.022 * ((i * 7) % 13)) / 12
      const spread = 0.04 + (0.056 * ((i * 13) % 19)) / 18
      part(0, hue, 0, waist, 0, incline)
      if (i % 4 === 1) part(1, hue, 0, waist, 0)
      const nod = p.phone ? 0.43 : 0.045 * Math.sin(time * 0.95 + i)
      part(2, skinTone, 0, waist + 0.55, incline * 0.5, nod)
      part(3, hair[i % 5], 0, waist + 0.55, incline * 0.5, nod)
      if (i % 4 === 1 || i % 6 === 0)
        part(4, hair[i % 5], 0, waist + 0.55, incline * 0.5, nod)
      if (i % 3 === 1)
        part(10, i % 2 ? 0x413732 : 0x1c222a, 0, waist + 0.21, -0.201, incline)
      for (const s of [-1, 1]) {
        const drive = stride * s
        let thigh = -drive * 0.38 - 0.12
        let shin =
          thigh + 0.23 + Math.max(0, -s * Math.cos(p.phase)) * 0.56 * walk
        const foot = stairs?.legs[s > 0 ? 1 : 0]
        if (foot) {
          const down = waist - foot.ankle
          const bend = Math.acos(
            clamp(Math.hypot(foot.forward, down) / 0.824, 0, 1),
          )
          thigh = -Math.atan2(foot.forward, down) - bend
          shin = thigh + 2 * bend
        }
        const knee = waist - 0.414 * Math.cos(thigh)
        const forward = -0.414 * Math.sin(thigh)
        part(5, pants, s * 0.104, waist, 0, thigh)
        part(6, pants, s * 0.104, knee, forward, shin)
        part(
          7,
          i % 4 === 0 ? 0xc4c3b8 : 0x201d21,
          s * 0.104,
          foot?.ankle ?? Math.max(0.078, knee - 0.41 * Math.cos(shin)),
          foot?.forward ?? forward - 0.41 * Math.sin(shin),
        )
        const phone = p.phone && s > 0
        const swing = foot ? foot.forward * 1.28 : drive * 0.41
        const arm = phone ? -0.48 : swing + 0.13
        const wrist = phone ? -2.1 : arm - 0.245 - incline * 2
        const y = waist + 0.423
        const reach = 0.291 * Math.cos(spread)
        const elbowX = (shoulder + 0.291 * Math.sin(spread)) * s
        const elbowY = y - reach * Math.cos(arm),
          elbowZ = -reach * Math.sin(arm)
        part(8, hue, shoulder * s, y, 0, arm, spread * s)
        part(8, hue, elbowX, elbowY, elbowZ, wrist)
        part(9, skinTone, elbowX, elbowY, elbowZ, wrist)
        if (phone)
          part(
            11,
            0xffffff,
            elbowX - 0.024,
            elbowY + 0.21,
            elbowZ + 0.29,
            -0.34,
          )
      }
      if (p.y === 0 || p.y === height) {
        joint.position.set(0, 0.046, 0)
        joint.rotation.set(0, 0, 0)
        joint.updateMatrix()
        shadow.setMatrixAt(
          shadow.count++,
          matrix.multiplyMatrices(root.matrix, joint.matrix),
        )
      }
    },
    finish() {
      for (const { solid, front, surface, opacity } of batches) {
        surface.visible = front.visible = front.count > 0
        solid.instanceMatrix.needsUpdate = true
        if (solid.instanceColor) solid.instanceColor.needsUpdate = true
        if (!front.count) continue
        surface.count = front.count
        surface.instanceColor = front.instanceColor
        opacity.needsUpdate = true
        front.instanceMatrix.needsUpdate = true
        if (front.instanceColor) front.instanceColor.needsUpdate = true
      }
      shadow.instanceMatrix.needsUpdate = true
    },
  }
}

// カメラと主人公の間を横切る人に、足元の位置から一人分の濃さを決める。
function visibility(
  eye: T.Vector3,
  player: Walker,
  x: number,
  y: number,
  z: number,
) {
  const rx = x - eye.x,
    rz = z - eye.z
  if (rx * rx + rz * rz > 16) return 1
  const dx = player.x - eye.x,
    dz = player.z - eye.z
  const t = clamp(
    (rx * dx + rz * dz) / Math.max(0.001, dx * dx + dz * dz),
    0,
    1,
  )
  const h = y + 0.91 - eye.y
  const vertical = Math.max(
    0,
    Math.abs(h - (player.y + 0.91 - eye.y) * t) - 0.84,
  )
  const distance = Math.hypot(rx - t * dx, rz - t * dz, vertical)
  const cover =
    (1 - T.MathUtils.smoothstep(distance, 0.18, 0.53)) *
    (1 - T.MathUtils.smoothstep(t, 0.8, 1))
  const near = Math.hypot(rx, rz) + Math.max(0, Math.abs(h) - 0.83)
  return Math.min(1 - 0.78 * cover, T.MathUtils.smoothstep(near, 0.13, 0.58))
}

export function crowd(
  scene: T.Scene,
  waiting: Obstacle[],
  camera: T.PerspectiveCamera,
) {
  const people = passengers()
  const shapes = silhouettes(scene, people.length)
  const flapMaterial = new T.MeshStandardMaterial({ color: 0x147640 })
  const flaps = [-1, 1].map((s) => {
    const z = (s * 14 * 3.5) / 12
    const pair = [-1, 1].map((side) => {
      const mesh = new T.Mesh(
        new T.BoxGeometry(0.075, 0.52, 0.42),
        flapMaterial,
      )
      scene.add(mesh)
      return { mesh, side }
    })
    return { z, pair }
  })
  return (dt: number, time: number, player: Walker, lower: boolean) => {
    shapes.start()
    waiting.length = 0
    const timetable = Array.from({ length: 6 }, (_, i) => service(i + 1, time))
    for (const [i, p] of people.entries()) {
      walk(p, dt, timetable)
      if (p.stop) {
        p.phone =
          !p.speed &&
          i % 3 === 0 &&
          Math.abs(p.z - timetable[p.stop.track - 1].island) < halfWidth
      }
      if (
        !p.speed &&
        Math.abs(p.x - player.x) < 3 &&
        Math.abs(p.z - player.z) < 3
      )
        waiting.push(p)
      if ((!lower && p.y < height - 1.8) || Math.abs(p.x - player.x) > 73)
        continue
      if (player.y === 0 && p.y === height) continue
      passBy(p, player, dt)
      const x = p.x + (p.offsetX ?? 0),
        z = p.z + (p.offsetZ ?? 0)
      const alpha = visibility(camera.position, player, x, p.y, z)
      if (alpha > 0) shapes.draw(p, i, time, x, z, alpha)
    }
    shapes.finish()
    for (const { z, pair } of flaps) {
      const open = people.some(
        (p) =>
          p.y === height &&
          Math.abs(p.z - z) < 0.48 &&
          Math.abs(p.x + 27.65) < 1.35,
      )
      for (const { mesh, side } of pair) {
        mesh.scale.z = damp(mesh.scale.z, open ? 0.035 : 1, 16, dt)
        mesh.position.set(
          -27.65,
          height + 0.59,
          z + side * (0.42 - 0.21 * mesh.scale.z),
        )
      }
    }
  }
}
