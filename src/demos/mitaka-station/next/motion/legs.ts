import { Quaternion, Vector3 } from 'three'
import type { Placed, Skeleton } from './library'

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

// 足首の位置と靴の向きに合わせて、太ももから足首までの回転を求める。
export function legs(skeleton: Skeleton) {
  const index = (name: string) => skeleton.bones.indexOf(name)
  const limbs = ['r', 'l'].map((s) => {
    const [thigh, calf, foot] = ['thigh', 'calf', 'foot'].map((n) =>
      index(`${n}_${s}`),
    )
    return {
      thigh,
      calf,
      foot,
      down: skeleton.rest[calf].clone().normalize(),
      shin: skeleton.rest[foot].clone().normalize(),
    }
  })
  const upper = skeleton.rest[limbs[0].calf].length()
  const lower = skeleton.rest[limbs[0].foot].length()
  const full = upper + lower
  const knee = new Vector3(),
    pole = new Vector3(),
    span = new Vector3(),
    hip = new Vector3()
  const relative = new Quaternion(),
    shin = new Quaternion(),
    local = new Quaternion()

  // joints は脚を合わせる前の姿勢、drop は腰を動かす高さ。ankle と sole は根から見た値。
  // 戻り値は膝の曲がり（ラジアン）。
  function solve(
    i: number,
    joints: Placed,
    drop: number,
    ankle: Vector3,
    sole: Quaternion,
    rotations: Float32Array,
    // 膝を前へ向ける強さ。
    bias = 0.06,
  ) {
    const limb = limbs[i]
    const pelvis = joints.rotation[0]
    hip.copy(joints.position[limb.thigh])
    hip.y += drop
    // 膝の向きは、収録で膝が曲がっている向きに合わせる。膝の位置から決めると、足を
    // 留めた分だけ脚が傾いたときに、膝が後ろへ折れる。
    span
      .subVectors(joints.position[limb.foot], joints.position[limb.thigh])
      .normalize()
    pole.subVectors(joints.position[limb.calf], joints.position[limb.thigh])
    pole.addScaledVector(span, -pole.dot(span))
    const fore = knee.set(0, 0, 1).applyQuaternion(pelvis)
    pole.addScaledVector(fore, bias + Math.max(0, -pole.dot(fore)))
    span.subVectors(ankle, hip)
    const d = clamp(span.length(), 0.2, full - 0.002)
    span.normalize()
    pole.addScaledVector(span, -pole.dot(span)).normalize()
    const along = (upper * upper - lower * lower + d * d) / (2 * d)
    knee
      .copy(pole)
      .multiplyScalar(Math.sqrt(Math.max(0, upper * upper - along * along)))
      .addScaledVector(span, along)
    relative.setFromUnitVectors(limb.down, pole.copy(knee).normalize())
    local
      .copy(pelvis)
      .invert()
      .multiply(relative)
      .toArray(rotations, limb.thigh * 4)
    span.multiplyScalar(d).sub(knee).normalize()
    shin.setFromUnitVectors(limb.shin, span)
    local
      .copy(relative)
      .invert()
      .multiply(shin)
      .toArray(rotations, limb.calf * 4)
    const bend = 2 * Math.acos(Math.min(1, Math.abs(local.w)))
    local
      .copy(shin)
      .invert()
      .multiply(sole)
      .toArray(rotations, limb.foot * 4)
    return bend
  }
  // 股関節から足首までが span の脚で、膝をさらに turn だけ曲げたときの長さ。
  const fold = (span: number, turn: number) => {
    const both = upper * upper + lower * lower,
      twice = 2 * upper * lower
    const d = clamp(span, 0.2, full - 0.002)
    const bend = Math.acos(clamp((d * d - both) / twice, -1, 1))
    return Math.sqrt(both + twice * Math.cos(Math.min(Math.PI, bend + turn)))
  }
  return { limbs, full, solve, fold }
}
