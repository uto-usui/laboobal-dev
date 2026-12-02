import { Quaternion, Vector3 } from 'three'
import { clamp } from '../../shared/math'
import { BASE_INFLOW, rockSizes } from './discharge'
import {
  GRID_WIDTH,
  GRID_LENGTH,
  gridSample,
  HALF_WIDTH,
  HALF_LENGTH,
  riverCenter,
} from './terrain'

export const FLOW_SAMPLE_WIDTH = GRID_WIDTH / 2
export const FLOW_SAMPLE_LENGTH = GRID_LENGTH / 2
export const MAX_BOULDERS = 120
export const ROCK_STEP_SECONDS = 1 / 40

const ROCK_DENSITY = 2650
const WATER_DENSITY = 1000
const GRAVITY = 9.81
const DRAG = 1.5
const STATIC_FRICTION = 0.058
const ROLLING_FRICTION = 0.036
// 乾いた地面では、球の支点の傾きが 15° ほどなら踏みとどまる。
const DRY_STATIC_FRICTION = 0.27
const DRY_ROLLING_FRICTION = 0.16
const DRY_ROLLING_DAMPING = 0.095
const MIN_FLOW_DEPTH = 0.025
const STOP_SPEED = 0.045
export const VISIBLE_SPEED = 0.12
const contactOffsets = [0.09, 0.24, 0.51, 0.78].flatMap((radius) =>
  Array.from({ length: 8 }, (_, i) => {
    const angle = (i * Math.PI) / 4
    return {
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius,
      y: Math.sqrt(1 - radius * radius),
    }
  }),
)

interface Flow {
  surface: number
  x: number
  z: number
  wet: boolean
}

export interface Boulder {
  id: number
  radius: number
  inverseMass: number
  origin: { x: number; y: number; z: number; time: number }
  trail: { x: number; z: number }[]
  x: number
  y: number
  z: number
  vx: number
  vz: number
  fallSpeed?: number
  rotation: Quaternion
  moved: number
  resting: boolean
  firstDischarge?: number
}

export const boulderStats = (rock: Boulder) => ({
  id: rock.id,
  origin: rock.origin,
  y: rock.y,
  diameter: rock.radius * 2,
  x: rock.x,
  z: rock.z,
  speed: Math.hypot(rock.vx, rock.vz),
  moved: rock.moved,
  firstDischarge: rock.firstDischarge,
})

const groundSampler = (height: Float32Array) => (x: number, z: number) =>
  gridSample(height, GRID_WIDTH, GRID_LENGTH, x, z, 0, 1)

export const sphereSupport = (
  ground: ReturnType<typeof groundSampler>,
  x: number,
  z: number,
  radius: number,
) => {
  const gx = ground(x + 0.2, z) - ground(x - 0.2, z)
  const gz = ground(x, z + 0.2) - ground(x, z - 0.2)
  const tangent = radius / Math.hypot(0.4, gx, gz)
  let support = Math.max(
    ground(x, z) + radius,
    ground(x + gx * tangent, z + gz * tangent) + 0.4 * tangent,
  )
  for (const offset of contactOffsets) {
    support = Math.max(
      support,
      ground(x + offset.x * radius, z + offset.z * radius) + offset.y * radius,
    )
  }
  return support
}

const sphereVolume = (radius: number) => (4 * Math.PI * radius ** 3) / 3

export const rollingForces = (
  rock: Pick<Boulder, 'y' | 'radius' | 'vx' | 'vz' | 'inverseMass'>,
  slopeX: number,
  slopeZ: number,
  flow: Flow,
) => {
  const h = clamp(
    (flow.surface - rock.y + rock.radius) / (2 * rock.radius),
    0,
    1,
  )
  const submerged = h * h * (3 - 2 * h)
  const weight = (1 - (WATER_DENSITY / ROCK_DENSITY) * submerged) * GRAVITY
  const tangent = 1 + slopeX * slopeX + slopeZ * slopeZ
  const normal = weight / Math.sqrt(tangent)
  const relativeX = flow.x - rock.vx
  const relativeZ = flow.z - rock.vz
  const drag =
    0.5 *
    WATER_DENSITY *
    DRAG *
    Math.PI *
    rock.radius ** 2 *
    submerged *
    Math.hypot(relativeX, relativeZ) *
    rock.inverseMass
  return {
    x: (-weight * slopeX) / tangent + drag * relativeX,
    z: (-weight * slopeZ) / tangent + drag * relativeZ,
    normal,
    submerged,
  }
}

// 川底の凹凸は、小さい岩ほど相対的に大きな引っかかりになる。
const staticLimit = (radius: number, normal: number) =>
  (STATIC_FRICTION + 0.069 / radius) * normal

export const flowAt = (
  grid: Float32Array,
  rock: Pick<Boulder, 'x' | 'y' | 'z' | 'radius'>,
): Flow => {
  const { x, y, z, radius } = rock
  let height = 0
  let east = 0
  let south = 0
  let levelWeight = 0
  let wet = false
  // 岩の足元と、球の投影内の複数箇所で流れを読む。
  const addSample = (sx: number, sz: number, weight: number) => {
    const depth = gridSample(
      grid,
      FLOW_SAMPLE_WIDTH,
      FLOW_SAMPLE_LENGTH,
      sx,
      sz,
      1,
    )
    // 薄い水が残る川底も、水際と同じ摩擦で転がる。
    wet ||= depth > 0
    const share = weight * clamp((depth - MIN_FLOW_DEPTH) / 0.48, 0, 1)
    if (share === 0) return
    height +=
      gridSample(grid, FLOW_SAMPLE_WIDTH, FLOW_SAMPLE_LENGTH, sx, sz) * share
    east +=
      gridSample(grid, FLOW_SAMPLE_WIDTH, FLOW_SAMPLE_LENGTH, sx, sz, 2) * share
    south +=
      gridSample(grid, FLOW_SAMPLE_WIDTH, FLOW_SAMPLE_LENGTH, sx, sz, 3) * share
    levelWeight += share
  }
  addSample(x, z, 2)
  addSample(x - radius * 0.6, z, 1)
  addSample(x + radius * 0.6, z, 1)
  addSample(x, z - radius * 0.4, 1)
  addSample(x, z + radius * 0.4, 1)
  return levelWeight > 0
    ? {
        surface: height / levelWeight,
        x: east / levelWeight,
        z: south / levelWeight,
        wet: true,
      }
    : { surface: y - radius, x: 0, z: 0, wet }
}

export const createBoulders = (height: Float32Array, edgeScale: number) => {
  const ground = groundSampler(height)
  const rocks: Boulder[] = []
  let nextSlot = 0
  const axis = new Vector3()
  const turn = new Quaternion()
  const downstreamEdge = (
    rock: Boulder,
    x: number,
    z: number,
    sample?: Float32Array,
  ) => {
    const edge = HALF_LENGTH - rock.radius * edgeScale
    if (
      z <= edge ||
      !sample ||
      gridSample(
        sample,
        FLOW_SAMPLE_WIDTH,
        FLOW_SAMPLE_LENGTH,
        x,
        HALF_LENGTH,
        1,
      ) <= MIN_FLOW_DEPTH
    )
      return edge
    // 水が流れ出る下流の端では、岩の中心を従来と同じ位置まで通す。
    return HALF_LENGTH - (rock.id < rockSizes.length ? rock.radius : 0)
  }
  const setPosition = (
    rock: Boulder,
    x: number,
    z: number,
    sample?: Float32Array,
  ) => {
    const inset = rock.radius * edgeScale
    rock.x = clamp(x, inset - HALF_WIDTH, HALF_WIDTH - inset)
    rock.z = clamp(
      z,
      inset - HALF_LENGTH,
      downstreamEdge(rock, rock.x, z, sample),
    )
    rock.y = sphereSupport(ground, rock.x, rock.z, rock.radius)
  }
  const add = (x: number, z: number, radius: number, time = 0) => {
    const rock: Boulder = {
      id: rocks.length < MAX_BOULDERS ? rocks.length : nextSlot,
      radius,
      inverseMass: 1 / (ROCK_DENSITY * sphereVolume(radius)),
      origin: { x, y: 0, z, time },
      trail: [],
      x,
      y: 0,
      z,
      vx: 0,
      vz: 0,
      rotation: new Quaternion(),
      moved: 0,
      resting: true,
    }
    setPosition(rock, x, z)
    rock.origin = { x: rock.x, y: rock.y, z: rock.z, time }
    // 最初からある岩を残し、後から加わった岩のうち古いものを入れ替える。
    if (rocks.length === MAX_BOULDERS) {
      rocks[nextSlot] = rock
      nextSlot++
      if (nextSlot === MAX_BOULDERS) nextSlot = rockSizes.length
    } else rocks.push(rock)
    return rock
  }
  const addExamples = () =>
    rockSizes.map(({ diameter, z, xOffset }) =>
      add(riverCenter(z) + xOffset, z, diameter / 2),
    )
  let examples: Boulder[]
  const reset = () => {
    rocks.length = 0
    nextSlot = rockSizes.length
    examples = addExamples()
  }
  reset()

  const support = (x: number, z: number, radius: number) =>
    sphereSupport(ground, x, z, radius)
  const forceAt = (
    rock: Pick<
      Boulder,
      'x' | 'y' | 'z' | 'radius' | 'vx' | 'vz' | 'inverseMass'
    >,
    flow: Flow,
  ) => {
    const { x, z, radius } = rock
    // 支点が川底の縁にあるときも、球の中心が通る面の傾きを使う。
    const span = Math.max(0.25, radius * 0.2)
    const slopeX =
      (support(x + span, z, radius) - support(x - span, z, radius)) / (2 * span)
    const slopeZ =
      (support(x, z + span, radius) - support(x, z - span, radius)) / (2 * span)
    return rollingForces(rock, slopeX, slopeZ, flow)
  }

  const collide = (sample: Float32Array) => {
    for (let i = 0; i < rocks.length; i++) {
      const a = rocks[i]
      if (a.fallSpeed !== undefined) continue
      for (let j = i + 1; j < rocks.length; j++) {
        const b = rocks[j]
        if (b.fallSpeed !== undefined) continue
        const reach = a.radius + b.radius
        const dx = b.x - a.x
        const dy = b.y - a.y
        const dz = b.z - a.z
        if (Math.abs(dx) >= reach || Math.abs(dz) >= reach) continue
        const horizontal = Math.hypot(dx, dz)
        const separation = Math.sqrt(Math.max(0, reach * reach - dy * dy))
        const overlap = separation - horizontal
        if (overlap <= 0.0001) continue
        const nx = horizontal > 0 ? dx / horizontal : 1
        const nz = horizontal > 0 ? dz / horizontal : 0
        const mass = a.inverseMass + b.inverseMass
        const pushA = overlap * (a.inverseMass / mass)
        const pushB = overlap * (b.inverseMass / mass)
        setPosition(a, a.x - pushA * nx, a.z - pushA * nz, sample)
        setPosition(b, b.x + pushB * nx, b.z + pushB * nz, sample)
        const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz
        if (closing <= 0) continue
        const impulse = (1.09 * closing) / mass
        a.vx -= impulse * a.inverseMass * nx
        a.vz -= impulse * a.inverseMass * nz
        b.vx += impulse * b.inverseMass * nx
        b.vz += impulse * b.inverseMass * nz
        a.resting = b.resting = false
      }
    }
  }
  const previous = new Float64Array(MAX_BOULDERS * 3)
  const step = (dt: number, sample: Float32Array, discharge = BASE_INFLOW) => {
    for (const rock of rocks) {
      const outletEdge = downstreamEdge(rock, rock.x, rock.z, sample)
      if (rock.z > outletEdge) {
        // 水が引いて縁が閉じても、内側へ勢いをつけずに板の上へ戻す。
        setPosition(rock, rock.x, outletEdge)
        rock.vz = Math.min(rock.vz, 0)
      }
      const { x, y, z, radius } = rock
      const index = rock.id * 3
      previous[index] = x
      previous[index + 1] = y
      previous[index + 2] = z
      if (rock.fallSpeed !== undefined) {
        const nextY = y - (rock.fallSpeed + (GRAVITY * dt) / 2) * dt
        rock.y = Math.max(rock.origin.y, nextY)
        if (nextY > rock.origin.y) {
          rock.fallSpeed += GRAVITY * dt
          continue
        }
        rock.fallSpeed = undefined
      }
      const flow = flowAt(sample, rock)
      const force = forceAt(rock, flow)
      const drive = Math.hypot(force.x, force.z)
      const limit = flow.wet
        ? staticLimit(radius, force.normal)
        : DRY_STATIC_FRICTION * force.normal
      if (rock.resting && drive <= limit) continue

      const inset = radius * edgeScale
      const edgeX = HALF_WIDTH - inset
      const nextVz = rock.vz + force.z * dt
      const maxZ = downstreamEdge(rock, x, z + Math.max(0, nextVz) * dt, sample)
      const vx = clamp(
        rock.vx + force.x * dt,
        (-edgeX - x) / dt,
        (edgeX - x) / dt,
      )
      const vz = clamp(nextVz, (inset - HALF_LENGTH - z) / dt, (maxZ - z) / dt)
      const speed = Math.hypot(vx, vz)
      // 乾いた斜面では、速く転がるほど凹凸で勢いが削がれる。
      const resistance = flow.wet
        ? ROLLING_FRICTION + 0.058 / radius
        : DRY_ROLLING_FRICTION + DRY_ROLLING_DAMPING * speed
      const fraction = Math.max(
        0,
        1 - (resistance * force.normal * dt) / Math.max(speed, 1e-8),
      )
      rock.vx = vx * fraction
      rock.vz = vz * fraction
      rock.resting = speed * fraction < STOP_SPEED && drive <= limit
      if (rock.resting) rock.vx = rock.vz = 0
      setPosition(rock, x + rock.vx * dt, z + rock.vz * dt, sample)
    }

    collide(sample)
    collide(sample)
    for (const rock of rocks) {
      const index = rock.id * 3
      const dx = rock.x - previous[index]
      const dy = rock.y - previous[index + 1]
      const dz = rock.z - previous[index + 2]
      const horizontal = Math.hypot(dx, dz)
      if (horizontal < 1e-7) continue
      // 接触を解いてわずかにずれただけのときは、動き出した水量に数えない。
      if (Math.hypot(rock.vx, rock.vz) > VISIBLE_SPEED)
        rock.firstDischarge ??= discharge
      const distance = Math.hypot(horizontal, dy)
      rock.moved += distance
      axis.set(dz, 0, -dx).normalize()
      rock.rotation
        .premultiply(turn.setFromAxisAngle(axis, distance / rock.radius))
        .normalize()
      const last = rock.trail.at(-1) ?? rock.origin
      if (Math.hypot(rock.x - last.x, rock.z - last.z) >= 0.85) {
        rock.trail.push({ x: rock.x, z: rock.z })
      }
    }
  }
  const place = (x: number, z: number, diameter: number, time: number) => {
    const rock = add(x, z, diameter / 2, time)
    rock.y += rock.radius
    rock.fallSpeed = 0
  }
  return {
    rocks,
    get examples() {
      return examples
    },
    reset,
    step,
    place,
  }
}
