/** 崩れたかけらと床の石の当たり判定。かけらは球、岩は look.ts の rockGeometry と同じ式の形として扱う */
import * as THREE from 'three'
import { clamp } from '../../shared/math'
import { ROCK_POWER, rockRadius } from './look'

/** 置いた岩。z だけは、奥行きの番号 row の升の真ん中からのずれで持つ */
export interface Rock {
  x: number
  y: number
  z: number
  row: number
  scale: number
  turn: THREE.Quaternion
  /** rockGeometry に渡した形の番号 */
  shape: number
}
export type RockAt = (x: number, y: number, row: number) => Rock | undefined

/** 大きさ 1 のかけらを、半径いくつの球とみなすか */
export const CHIP_RADIUS = 0.56

const GRAVITY = 7.5
/** この角度（タンジェント）より緩い坂では滑らない */
const GRIP = 0.65
/** 入口側へ転がっている間のこすれにくさと、触れている間の減速。いつもの値のままだと、面の前に積み上がる */
const ROLL_GRIP = 0.1
const ROLL_DRAG = 0.6
/** 1 回の計算の長さ（秒） */
const STEP = 1 / 120
/** これより遅い状態がしばらく続いたら止める（m/秒） */
const CALM = 0.06
/** これより深くめり込んでいる間は止めない（m） */
const DEEP = 0.004
/** めり込みを戻す速さの上限（m/秒）。一度に戻すと弾け飛ぶ */
const PUSH = 1.2

const local = new THREE.Vector3()
const back = new THREE.Quaternion()
export interface Touch {
  /** 表面までの長さ。めり込むとマイナス */
  gap: number
  nx: number
  ny: number
  nz: number
}

/** 岩の表面から p までの長さと向き。z は岩の升の真ん中から測る */
const toRock = (rock: Rock, x: number, y: number, z: number): Touch => {
  local.set(x - rock.x, y - rock.y, z - rock.z).divideScalar(rock.scale)
  local.applyQuaternion(back.copy(rock.turn).conjugate())
  const { x: a, y: b, z: c } = local
  const size = Math.max(
    1e-3,
    (Math.abs(a) ** ROCK_POWER +
      Math.abs(b) ** ROCK_POWER +
      Math.abs(c) ** ROCK_POWER) **
      (1 / ROCK_POWER),
  )
  const surface = rockRadius(rock.shape, a / size, b / size, c / size)
  const slope = (v: number) =>
    Math.sign(v) * (Math.abs(v) / size) ** (ROCK_POWER - 1)
  local.set(slope(a), slope(b), slope(c))
  const steep = local.length()
  local.divideScalar(steep).applyQuaternion(rock.turn)
  return {
    gap: ((size - surface) / steep) * rock.scale,
    nx: local.x,
    ny: local.y,
    nz: local.z,
  }
}

/** 岩は升から少しはみ出すので、その分だけ広く探す */
const SPILL = 0.16
/** 近くの岩との当たりを集める。deep は入口側を正にした奥行き（row の升は -row - 1 から -row） */
export const touches = (
  rockAt: RockAt,
  x: number,
  y: number,
  deep: number,
  radius: number,
  margin: number,
) => {
  const found: Touch[] = []
  const reach = radius + margin + SPILL
  const cells = (v: number) => [Math.floor(v - reach), Math.floor(v + reach)]
  const [x0, x1] = cells(x)
  const [y0, y1] = cells(y)
  const [z0, z1] = cells(deep)
  for (let i = x0; i <= x1; i++)
    for (let j = y0; j <= y1; j++)
      for (let k = z0; k <= z1; k++) {
        const rock = rockAt(i + 0.5, j + 0.5, -k - 1)
        if (!rock) continue
        const touch = toRock(rock, x, y, deep - (k + 0.5))
        touch.gap -= radius
        if (touch.gap < margin) found.push(touch)
        // 角の丸い岩の継ぎ目には奥にすき間がある。小さなかけらが挟まらないよう、升の境目でも止める
        const from = [x - i, y - j, deep - k].map((v) =>
          v < 0 ? v : v > 1 ? v - 1 : 0,
        )
        const beside = from.filter(Boolean)
        if (beside.length !== 1) continue
        const gap = Math.abs(beside[0]) - radius * 0.5
        if (gap >= margin) continue
        const [nx, ny, nz] = from.map(Math.sign)
        found.push({ gap, nx, ny, nz })
      }
  return found
}

export interface Chip {
  at: THREE.Vector3
  speed: THREE.Vector3
  turn: THREE.Quaternion
  /** 回る向きと速さ（ラジアン/秒） */
  spin: THREE.Vector3
  size: number
  color: THREE.Color
  seed: number
  /** 石の種類。崩れる前の岩と同じ */
  kind: number
  /** 遅い状態が続いている秒数 */
  calm: number
  asleep: boolean
  /** 入口側へ転がり続ける残りの秒数と、流す力（m/s²） */
  roll: number
  pull: THREE.Vector3
}

const gripOf = ({ roll }: Chip) => (roll > 0 ? ROLL_GRIP : GRIP)

/** はじめから床にある石。かけらからは動かない球に見える */
export interface Pebble {
  at: THREE.Vector3
  size: number
}

/** 動かない角材。向きのそろった箱として扱う */
export interface Block {
  at: THREE.Vector3
  half: THREE.Vector3
}
const near = new THREE.Vector3()
/** 箱の表面から球までの長さと向き */
export const toBlock = (
  { at, half }: Block,
  p: THREE.Vector3,
  radius: number,
) => {
  near.subVectors(p, at)
  const { x, y, z } = near
  near.set(
    x - clamp(x, -half.x, half.x),
    y - clamp(y, -half.y, half.y),
    z - clamp(z, -half.z, half.z),
  )
  const d = near.length()
  if (d > 1e-4) {
    near.divideScalar(d)
    return { gap: d - radius, nx: near.x, ny: near.y, nz: near.z }
  }
  // 球の真ん中が箱の中にあるときは、いちばん近い面へ出す
  const room = [x, y, z].map((v, i) => half.getComponent(i) - Math.abs(v))
  const side = room.indexOf(Math.min(...room))
  near.set(0, 0, 0).setComponent(side, Math.sign([x, y, z][side]) || 1)
  return { gap: -room[side] - radius, nx: near.x, ny: near.y, nz: near.z }
}

const axis = new THREE.Vector3()
const roll = new THREE.Quaternion()

/** 重い方があまり動かないように分ける。止まっているものは動かさない */
const share = (a: number, b: number, bFixed: boolean) =>
  bFixed ? 1 : b ** 3 / (a ** 3 + b ** 3)

const step = (
  chips: Chip[],
  pebbles: readonly Pebble[],
  blocks: readonly Block[],
  rockAt: RockAt,
  origin: number,
  h: number,
) => {
  const radius = chips.map((chip) => chip.size * CHIP_RADIUS)
  const planes: (Touch & { px: number; py: number; pz: number })[][] = []
  chips.forEach((chip, i) => {
    planes[i] = []
    if (chip.asleep) return
    chip.speed.y -= GRAVITY * h
    if (chip.roll > 0) {
      chip.roll -= h
      chip.speed.addScaledVector(chip.pull, h)
    }
    chip.at.addScaledVector(chip.speed, h)
    const { x, y, z } = chip.at
    planes[i] = touches(rockAt, x, y, z - origin, radius[i], 0.02).map(
      (touch) => ({ ...touch, px: x, py: y, pz: z }),
    )
    for (const { at, size } of pebbles) {
      const reach = radius[i] + size * CHIP_RADIUS
      const d = at.distanceTo(chip.at)
      if (d > reach + 0.02 || d < 1e-4) continue
      planes[i].push({
        gap: d - reach,
        nx: (x - at.x) / d,
        ny: (y - at.y) / d,
        nz: (z - at.z) / d,
        px: x,
        py: y,
        pz: z,
      })
    }
    for (const block of blocks) {
      const touch = toBlock(block, chip.at, radius[i])
      if (touch.gap < 0.02) planes[i].push({ ...touch, px: x, py: y, pz: z })
    }
  })

  const pairs: [number, number][] = []
  for (let i = 0; i < chips.length; i++)
    for (let j = i + 1; j < chips.length; j++) {
      const a = chips[i]
      const b = chips[j]
      if (a.asleep && b.asleep) continue
      const reach = radius[i] + radius[j] + 0.02
      const dz = a.at.z - b.at.z
      if (Math.abs(dz) > reach) continue
      const dx = a.at.x - b.at.x
      const dy = a.at.y - b.at.y
      if (dx * dx + dy * dy + dz * dz > reach * reach) continue
      pairs.push([i, j])
    }

  const touched = new Set<number>()
  const deep = new Set<number>()
  const ROUNDS = 5
  for (let round = 0; round < ROUNDS; round++) {
    const last = round === ROUNDS - 1
    for (let i = 0; i < chips.length; i++) {
      const { at, speed, spin, asleep } = chips[i]
      if (asleep) continue
      const grip = gripOf(chips[i])
      for (const { gap, nx, ny, nz, px, py, pz } of planes[i]) {
        const now = gap + (at.x - px) * nx + (at.y - py) * ny + (at.z - pz) * nz
        if (now > 0) continue
        touched.add(i)
        if (last && now < -DEEP) deep.add(i)
        const push = Math.min(-now, (PUSH * h) / ROUNDS)
        at.x += nx * push
        at.y += ny * push
        at.z += nz * push
        const into = speed.x * nx + speed.y * ny + speed.z * nz
        if (into >= 0) continue
        const bounce = -into * (into < -0.6 ? 1.25 : 1)
        let tx = speed.x - into * nx
        let ty = speed.y - into * ny
        let tz = speed.z - into * nz
        const slide = Math.hypot(tx, ty, tz)
        const keep = slide > 1e-6 ? Math.max(0, 1 - (grip * -into) / slide) : 0
        tx *= keep
        ty *= keep
        tz *= keep
        const out = into + bounce
        speed.set(tx + nx * out, ty + ny * out, tz + nz * out)
        // 転がる向きに回す
        spin.set(ny * tz - nz * ty, nz * tx - nx * tz, nx * ty - ny * tx)
        spin.divideScalar(Math.max(0.02, radius[i]))
      }
    }
    for (const [i, j] of pairs) {
      const a = chips[i]
      const b = chips[j]
      axis.subVectors(a.at, b.at)
      const d = axis.length()
      const gap = d - radius[i] - radius[j]
      if (gap > 0 || d < 1e-4) continue
      axis.divideScalar(d)
      const into =
        (a.speed.x - b.speed.x) * axis.x +
        (a.speed.y - b.speed.y) * axis.y +
        (a.speed.z - b.speed.z) * axis.z
      if (gap < -DEEP || into < -0.25) {
        a.asleep = false
        b.asleep = false
      }
      if (last && gap < -DEEP) deep.add(i).add(j)
      touched.add(i).add(j)
      const toA = a.asleep ? 0 : share(radius[i], radius[j], b.asleep)
      const toB = b.asleep ? 0 : 1 - toA
      const push = Math.min(-gap, (PUSH * h) / ROUNDS)
      a.at.addScaledVector(axis, push * toA)
      b.at.addScaledVector(axis, -push * toB)
      if (into >= 0) continue
      const bounce = -into * (into < -0.6 ? 1.15 : 1)
      a.speed.addScaledVector(axis, bounce * toA)
      b.speed.addScaledVector(axis, -bounce * toB)
      // こすれて止まる
      axis
        .multiplyScalar(-(into + bounce))
        .add(a.speed)
        .sub(b.speed)
      const slide = axis.length()
      if (slide < 1e-6) continue
      const drag = Math.min(1, (Math.min(gripOf(a), gripOf(b)) * -into) / slide)
      a.speed.addScaledVector(axis, -drag * toA)
      b.speed.addScaledVector(axis, drag * toB)
    }
  }

  chips.forEach((chip, i) => {
    if (chip.asleep) return
    if (touched.has(i))
      chip.speed.multiplyScalar(Math.exp((chip.roll > 0 ? -ROLL_DRAG : -3) * h))
    const slow =
      touched.has(i) && !deep.has(i) && chip.speed.lengthSq() < CALM * CALM
    chip.calm = slow ? chip.calm + h : 0
    if (chip.calm > 0.15) {
      chip.asleep = true
      chip.speed.setScalar(0)
      chip.spin.setScalar(0)
      return
    }
    const turning = chip.spin.length()
    if (turning > 0.5)
      chip.turn.premultiply(
        roll.setFromAxisAngle(
          axis.copy(chip.spin).divideScalar(turning),
          Math.min(turning, 14) * h,
        ),
      )
  })
}

export const moveChips = (
  chips: Chip[],
  pebbles: readonly Pebble[],
  blocks: readonly Block[],
  rockAt: RockAt,
  origin: number,
  dt: number,
) => {
  if (chips.every(({ asleep }) => asleep)) return
  const steps = Math.min(6, Math.ceil(dt / STEP - 0.01))
  for (let i = 0; i < steps; i++)
    step(
      chips,
      pebbles,
      blocks,
      rockAt,
      origin,
      Math.min(dt / steps, STEP * 1.5),
    )
}

/** 岩がなくなった升のまわりで、止まっていたかけらを起こす */
export const wakeNear = (chips: Chip[], x: number, y: number, z: number) => {
  for (const chip of chips)
    if (Math.hypot(chip.at.x - x, chip.at.y - y, chip.at.z - z) < 1.4) {
      chip.asleep = false
      chip.calm = 0
    }
}

/** 球が岩にもほかの球にも当たらずに入れるか */
export const isFree = (
  at: THREE.Vector3,
  radius: number,
  others: readonly { at: THREE.Vector3; size: number }[],
  rockAt: RockAt,
  origin: number,
) =>
  others.every(
    (other) => other.at.distanceTo(at) >= radius + other.size * CHIP_RADIUS,
  ) && !touches(rockAt, at.x, at.y, at.z - origin, radius, 0).length

/** 床の上に落ち着く所まで、石を下ろす */
export const settle = (
  at: THREE.Vector3,
  radius: number,
  rockAt: RockAt,
  origin: number,
) => {
  const push = () => {
    for (const { gap, nx, ny, nz } of touches(
      rockAt,
      at.x,
      at.y,
      at.z - origin,
      radius,
      0,
    )) {
      at.x -= nx * gap
      at.y -= ny * gap
      at.z -= nz * gap
    }
  }
  for (let i = 0; i < 14; i++) {
    at.y -= 0.03
    push()
  }
  for (let i = 0; i < 4; i++) push()
}
