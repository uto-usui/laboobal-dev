import { Euler, Quaternion, Vector3 } from 'three'
import { Spring } from '../../control'
import { forward, placed, type Skeleton } from './library'
import type { Glance } from './watch'

type Range = readonly [number, number]
export interface GazeOptions {
  // 頭の上向き、下向き、横への傾きを抑える範囲（ラジアン）。
  nod: { up: Range; down: Range; tilt: Range }
  // 見る先へ頭を向ける速さ。大きいほど速い。
  head: number
}
const defaults: GazeOptions = {
  nod: { up: [0.07, 0.2], down: [0.12, 0.32], tilt: [0.07, 0.2] },
  head: 8,
}

// body() が作った姿勢。回転を書き換える。
export interface Posed {
  rotations: Float32Array
  hips: Vector3
}

// 視線を移すときに目が回る速さの上限（ラジアン/秒）。
const saccade = 10.5

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
// free までは変えず、それを超えた分を most に近づくように縮める。
const soften = (v: number, [free, most]: Range) => {
  const over = Math.abs(v) - free
  if (over <= 0) return v
  const room = most - free
  return Math.sign(v) * (free + (room * over) / (room + over))
}

export function gazer(skeleton: Skeleton, options: Partial<GazeOptions> = {}) {
  const { nod, head: speed } = { ...defaults, ...options }
  const index = (n: string) => skeleton.bones.indexOf(n)
  const [neck, head] = ['neck_01', 'head'].map(index)
  const trunk = ['pelvis', 'spine_01', 'spine_02', 'spine_03'].map(index)
  // 見る割合と、目、頭、肩、腰の向き。あとのものほど遅れて付いていく。
  const heed = new Spring(),
    aim = { eyes: new Spring(), head: new Spring() },
    follow = { chest: new Spring(), hips: new Spring() }
  const joints = placed(skeleton)
  const spin = new Quaternion(),
    still = new Quaternion(),
    inverse = new Quaternion(),
    up = new Vector3(0, 1, 0),
    tip = new Euler()
  let glance = 0

  function reset() {
    for (const s of [heed, follow.chest, follow.hips]) s.reset()
    glance = 0
  }

  // 収録には、理由なく空や足元を見続けるところがある。左右の見回しは残す。
  // 頭の左右の向きを返す。
  function level({ rotations, hips: { x, y, z } }: Posed) {
    forward(skeleton, rotations, 0, { x, y, z }, joints)
    const turn = joints.rotation[head]
    tip.setFromQuaternion(turn, 'YXZ')
    const pitch = soften(tip.x, tip.x > 0 ? nod.down : nod.up),
      roll = soften(tip.z, nod.tilt)
    if (pitch === tip.x && roll === tip.z) return tip.y
    tip.set(pitch, tip.y, roll)
    spin.setFromEuler(tip)
    // 半分を首で、残りを頭で戻す。
    still.copy(turn).invert().premultiply(spin)
    inverse.identity().slerp(still, 0.5).multiply(joints.rotation[neck])
    const base = joints.rotation[skeleton.parent[neck]]
    still
      .copy(base)
      .invert()
      .multiply(inverse)
      .toArray(rotations, neck * 4)
    inverse
      .invert()
      .multiply(spin)
      .toArray(rotations, head * 4)
    return tip.y
  }

  // 見る先（watcher() の look() の値）へ、頭、肩、腰を向ける。facing は level() が返した
  // 向き、rate は見始めと見終わりの速さ。頭からさらに目を回す角度を返す。
  function regard(
    { rotations, hips: { x, y, z } }: Posed,
    seen: Glance | undefined,
    facing: number,
    dt: number,
    rate = 5,
  ) {
    if (heed.value < 0.01 && seen) {
      aim.eyes.reset(facing)
      aim.head.reset(facing)
    }
    const amount = heed.follow(seen ? 1 : 0, rate, dt)
    const { chest, hips } = follow
    chest.follow(seen ? 0.3 * seen.head : 0, 4, dt)
    hips.follow(seen ? 0.07 * seen.head : 0, 2.8, dt)
    if (seen) {
      aim.eyes.follow(seen.eyes, 45, dt)
      aim.head.follow(seen.head, speed, dt)
    }
    if (
      amount < 0.001 &&
      Math.abs(chest.value) + Math.abs(hips.value) < 0.001
    ) {
      glance = 0
      return glance
    }
    const extra = amount * wrap(aim.head.value - facing)
    forward(skeleton, rotations, 0, { x, y, z }, joints)
    // 骨ごとに、体の縦の軸まわりに合わせて何ラジアン回すか。
    const turns = new Map([
      [trunk[0], hips.value],
      [trunk[1], hips.value + 0.4 * chest.value],
      [trunk[2], hips.value + 0.7 * chest.value],
      [trunk[3], hips.value + chest.value],
      [neck, (hips.value + chest.value + extra) / 2],
      [head, extra],
    ])
    for (const [bone, angle] of turns) {
      const parent = skeleton.parent[bone]
      if (parent < 0) spin.identity()
      else spin.copy(joints.rotation[parent]).invert()
      const base = turns.get(parent) ?? 0
      spin
        .multiply(still.setFromAxisAngle(up, angle - base))
        .multiply(joints.rotation[bone])
        .toArray(rotations, bone * 4)
    }
    const turned =
      amount * clamp(wrap(aim.eyes.value - facing - extra), -0.5, 0.5)
    glance += clamp(turned - glance, -saccade * dt, saccade * dt)
    return glance
  }

  return { level, regard, reset }
}
