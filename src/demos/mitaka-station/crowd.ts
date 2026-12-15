import * as T from 'three'
import { clamp, damp } from '../../shared/math'
import { along, rampHeight, halfWidth, height, ramps, run } from './layout'
import { passBy, type Walker, type Obstacle } from './movement'
import { passengers, walk } from './passengers'
import { spacing } from './spacing'
import { service } from './traffic'
import type { Enqueue } from './people/prepare'
import type { ActorFactory } from './people/actor'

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
  create: ActorFactory,
  enqueue?: Enqueue,
) {
  const people = passengers()
  const separate = spacing(people)
  const headings = new Float64Array(people.length)
  const capacity = people.length
  const actors: ReturnType<ActorFactory>[] = []
  const preparing = new Set<number>()
  const matrix = new T.Matrix4()
  const view = new T.Frustum()
  const body = new T.Sphere(new T.Vector3(), 1.19)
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
  return (
    dt: number,
    time: number,
    player: Walker,
    lower: boolean,
    vx: number,
    vz: number,
  ) => {
    camera.updateMatrixWorld()
    view.setFromProjectionMatrix(
      matrix.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
    )
    shadow.count = 0
    for (const actor of actors) if (actor) actor.root.visible = false
    waiting.length = 0
    const timetable = Array.from({ length: 6 }, (_, i) => service(i + 1, time))
    for (const [i, p] of people.entries()) {
      walk(p, dt, timetable, time, player)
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
      headings[i] = p.ramp ? p.direction : passBy(p, player, dt, vx, vz)
    }
    separate(dt, player)
    for (const [i, p] of people.entries()) {
      if ((!lower && p.y < height - 1.8) || Math.abs(p.x - player.x) > 73)
        continue
      if (player.y === 0 && p.y === height) continue
      const facing = p.ramp ? p.direction : headings[i] + (p.spaceTurn ?? 0)
      const x = p.ramp ? p.x : p.x + (p.offsetX ?? 0) + (p.spaceX ?? 0),
        z = p.ramp ? p.z : p.z + (p.offsetZ ?? 0) + (p.spaceZ ?? 0)
      const ramp =
        p.y > 0 && p.y < height
          ? ramps.find(
              (r) =>
                !r.belt &&
                Math.abs(p.z - r.z) < r.width / 2 &&
                along(r, p.x) >= 0 &&
                along(r, p.x) <= run,
            )
          : undefined
      // 階段に入った直後に横よけの分が残っていても、靴の高さは実際の位置で求める。
      const y = ramp ? rampHeight(ramp, clamp(along(ramp, x), 0, run)) : p.y
      const footing = p.ramp ?? (y > 0 && y < height ? ramp : undefined)
      const alpha = visibility(camera.position, player, x, y, z)
      if (!alpha) continue
      body.center.set(x, y + 0.9, z)
      const distance = camera.position.distanceTo(body.center)
      // 画面の外でも、近くの人がホームへ落とす影は残す。
      if (
        !view.intersectsSphere(body) &&
        (player.y === height || distance > 12)
      )
        continue
      if (player.y === height && p.y === 0 && distance > 12) continue
      let actor = actors[i]
      if (!actor) {
        if (preparing.has(i)) continue
        const build = (fitting?: (() => void)[]) =>
          create((i * 0.347) % 1, i, fitting)
        const accept = (person: ReturnType<ActorFactory>) => {
          preparing.delete(i)
          actors[i] = person
          scene.add(person.root)
        }
        if (enqueue) {
          preparing.add(i)
          enqueue({ distance, build, accept })
          continue
        }
        actor = build()
        accept(actor)
      }
      const standing = p.ramp && !p.beltRoute?.walking
      actor.update(
        x,
        y,
        z,
        facing,
        dt,
        footing,
        standing ? 0 : undefined,
        standing ? 0 : p.speed,
        p,
        time,
      )
      actor.show(distance, alpha)
      if (y === 0 || y === height) {
        matrix.makeRotationY(facing).setPosition(x, y + 0.046, z)
        shadow.setMatrixAt(shadow.count++, matrix)
      }
    }
    shadow.instanceMatrix.needsUpdate = true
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
