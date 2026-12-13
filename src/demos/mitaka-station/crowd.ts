import * as T from 'three'
import { clamp, damp, lerp } from '../../shared/math'
import {
  along,
  blocks,
  eastStair,
  halfWidth,
  height,
  inside,
  islands,
  nearestIsland,
  ramps,
  run,
  westStair,
} from './layout'
import type { Walker, Obstacle } from './movement'
import { boardingDoors, ride } from './exchange'
import { service } from './traffic'
import { clothing, walker } from './cloth'
import { piece } from './people'

type Point = [x: number, z: number, y?: number]
interface Passenger {
  route: Point[]
  x: number
  y: number
  z: number
  index: number
  distance: number
  phase: number
  direction: number
  speed: number
  offset?: number
  phone: boolean
  stop?: { track: number; exchange: ReturnType<typeof ride> }
}

const coats = [
  0x344554, 0x947767, 0x22222a, 0x45524a, 0x67424a, 0xafa491, 0x333440,
  0x484342, 0x506376,
]
const hair = [0x201e22, 0x402b25, 0x1a1517, 0x473632, 0x7a7573]
const skin = [0xc98762, 0xeead82, 0xd49a7b, 0xbe8e78]
const fabric = 0xffffff

function passengers() {
  const people: Passenger[] = []
  function add(
    route: Point[],
    at: number,
    speed: number,
    direction = 0,
    phone = false,
  ) {
    const who = people.length
    const p = {
      route,
      x: 0,
      y: 0,
      z: 0,
      index: 0,
      distance: 0,
      phase: who * 2.11,
      direction,
      speed,
      phone,
    }
    if (route.length > 1) advance(p, at, 1)
    else [p.x, p.z, p.y = height] = route[0]
    people.push(p)
  }
  // 人の通る2列だけ、改札の外の通路まで経路を延ばす。
  const gate = (14 * 3.5) / 12
  for (const s of [-1, 1]) {
    const loop: Point[] = [
      [-33, -gate],
      [-23, -gate],
      [-9, -5],
      [-3, -5],
      [-2.5, 4.4],
      [-10, 5],
      [-23, gate],
      [-33, gate],
    ]
    // 入場と退場は別のレーン。改札を抜けてから歩く列を分ける。
    const route =
      s === 1
        ? loop
        : loop.map(([x, z]) => [x, x <= -23 ? z : z * 1.32] as Point)
    for (let i = 0; i < 5; i++) add(route, 1 + i * 13 + (s === 1 ? 0 : 6), 1.33)
  }
  const across: Point[] = [
    [-2, -21],
    [-3, 18],
    [-0.3, 22],
    [2, 17],
    [2, -20],
    [0, -22],
  ]
  for (let i = 0; i < 11; i++)
    add(across, i * 8.21, i === 4 ? 2.85 : 1.06 + i * 0.039)
  const perimeter: Point[] = [
    [-23, -15.7],
    [-5, -15.7],
    [-4, 15.8],
    [-24, 15.8],
    [-24, 7],
  ]
  for (let i = 0; i < 9; i++) add(perimeter, i * 11.5, 1.15 + i * 0.04)
  for (const center of islands) {
    const lane = center - 0.75
    const journey: Point[] = [
      [eastStair, lane],
      [eastStair + run, lane, 0],
      [20.7, lane, 0],
      [20.7, center - 3, 0],
      [-21.3, center - 3, 0],
      [-21.3, lane, 0],
      [westStair - run, lane, 0],
      [westStair, lane],
    ]
    for (let i = 0; i < 7; i++) add(journey, i * 13.4, 1.15 + 0.086 * (i % 3))
    for (const s of [-1, 1]) {
      const flow: Point[] = [
        [-85, center + s * 2.9, 0],
        [88, center + s * 2.9, 0],
        [88, center + s * 3.65, 0],
        [-85, center + s * 3.65, 0],
      ]
      for (let i = 0; i < 7; i++)
        add(flow, 6 + i * 47.63 + s * 4, 1.13 + i * 0.047)
      const track = (2 - islands.indexOf(center)) * 2 + (s === 1 ? 1 : 2)
      for (const [index, door] of boardingDoors(track).entries()) {
        for (const parity of [0, 1]) {
          add([[door, center + 4 * s, 0]], 0, 0, s === 1 ? 0 : Math.PI)
          people[people.length - 1].stop = {
            track,
            exchange: ride(track, center, door, parity, index),
          }
        }
      }
    }
  }
  add([[5.6, -9]], 0, 0, Math.PI / 2, true)
  add([[4.7, 9]], 0, 0, 0.4)
  add([[5.07, 9.93]], 0, 0, 3.6)
  add([[-15.2, -8.5]], 0, 0, -Math.PI / 2, true)
  return people
}

function advance(p: Passenger, travel: number, dt: number) {
  const path = p.route
  p.distance += travel
  p.phase += travel * 4.75
  for (;;) {
    const [x, z, y = height] = path[p.index]
    const [tx, tz, ty = height] = path[(p.index + 1) % path.length]
    const length = Math.hypot(tx - x, tz - z, ty - y)
    if (p.distance >= length) {
      p.index = (p.index + 1) % path.length
      p.distance -= length
      continue
    }
    const t = p.distance / length
    p.x = x + t * (tx - x)
    p.y = y + t * (ty - y)
    p.z = z + t * (tz - z)
    const turn = Math.atan2(tx - x, tz - z) - p.direction
    p.direction += damp(0, Math.atan2(Math.sin(turn), Math.cos(turn)), 9, dt)
    return
  }
}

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
    const mesh = new T.InstancedMesh(
      part.finish().geometry,
      cloth,
      capacity * 4,
    )
    mesh.frustumCulled = false
    scene.add(mesh)
    return mesh
  })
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
    const batch = batches[id],
      n = batch.count++
    batch.setMatrixAt(n, matrix.multiplyMatrices(root.matrix, joint.matrix))
    batch.setColorAt(n, tint.setHex(color))
  }
  return {
    start() {
      for (const batch of batches) batch.count = 0
      shadow.count = 0
    },
    draw(p: Passenger, i: number, time: number, x: number, z: number) {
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
      for (const mesh of [...batches, shadow]) {
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      }
    },
  }
}

export function crowd(scene: T.Scene, waiting: Obstacle[]) {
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
    walker.set(player.x, player.y, player.z)
    shapes.start()
    waiting.length = 0
    const timetable = Array.from({ length: 6 }, (_, i) => service(i + 1, time))
    for (const [i, p] of people.entries()) {
      if (p.stop) {
        p.stop.exchange(p, timetable[p.stop.track - 1])
        p.phone =
          !p.speed &&
          i % 3 === 0 &&
          Math.abs(p.z - timetable[p.stop.track - 1].island) < halfWidth
      } else if (p.speed && dt) advance(p, dt * p.speed, dt)
      if (
        !p.speed &&
        Math.abs(p.x - player.x) < 3 &&
        Math.abs(p.z - player.z) < 3
      )
        waiting.push(p)
      if ((!lower && p.y < height - 1.8) || Math.abs(p.x - player.x) > 73)
        continue
      if (player.y === 0 && p.y === height) continue
      let { x, z } = p
      const dx = Math.cos(p.direction),
        dz = -Math.sin(p.direction)
      const distance = Math.hypot(player.x - x, player.z - z, player.y - p.y)
      const edge = Math.abs(z - nearestIsland(z))
      // 車内と扉では乗降の経路を守る。ホームに出たら、荷物の幅も含めて片側へよける。
      const free = p.y > 0 || edge < halfWidth - 0.46
      let target = 0
      if (free && p.speed && distance < 1.9 && (p.y !== height || x > -26)) {
        const side = (x - player.x) * dx + (z - player.z) * dz
        const sign =
          Math.abs(p.offset ?? 0) > 0.13
            ? Math.sign(p.offset!)
            : side >= 0
              ? 1
              : -1
        const approach = clamp((1.9 - distance) / 1.13, 0, 1)
        const offset = sign * clamp(0.9 - side * sign, 0, 1.04) * approach
        const nx = x + dx * offset,
          nz = z + dz * offset
        const ramp = ramps.find(
          (r) =>
            Math.abs(z - r.z) < r.width / 2 &&
            Math.abs(x - (r.top + (r.sign * run) / 2)) < run / 2,
        )
        if (
          (p.y === height ||
            p.y === 0 ||
            (ramp && Math.abs(nz - ramp.z) < 1.6)) &&
          (p.y !== 0 || Math.abs(nz - nearestIsland(z)) < halfWidth - 0.45) &&
          !blocks.some(
            (b) =>
              inside(b, nx, nz, 0.35) &&
              b.bottom <= p.y &&
              b.bottom + b.h > p.y,
          )
        )
          target = offset
      }
      p.offset = free && dt ? damp(p.offset ?? 0, target, 12, dt) : target
      x += dx * p.offset
      z += dz * p.offset
      shapes.draw(p, i, time, x, z)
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
