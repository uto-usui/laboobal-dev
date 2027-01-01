import * as T from 'three'

const digits = ['index', 'middle', 'ring', 'pinky', 'thumb']
// 人差し指から小指へ、内転、ひねり、付け根、第2関節、第1関節の角度。
// 握りを深くしても指の腹どうしが交わらないよう、短い小指は軸を内側へ向ける。
const pose = [
  [0.337, -0.053, 0.15, 0.465, 0.151],
  [0.003, 0.015, 0.258, 0.523, 0.206],
  [-0.07, 0.242, 0.224, 0.606, 0.242],
  [-0.31, 0.392, 0.214, 0.524, 0.208],
]

// 持ち手は小指側が高く、二本合わせて約 20 mm。人差し指と親指で
// 包む位置を基準に、手のひら側へ巻き込む角度と軸を指ごとに合わせる。
const hold = [
  [0.386, -0.346, 0.485, 1.251, 0.634],
  [0.092, -0.089, 0.756, 1.357, 0.772],
  [-0.13, 0.202, 0.702, 1.3, 0.735],
  [-0.354, 0.148, 0.488, 0.918, 0.524],
]

// 右手は端末の背に人差し指を伸ばし、肩紐のときは縁に指を回す。
// 素手と同じ関節を中心に、親指だけを残りの四指と向かい合わせる。
function rightGrip(fingers: number[][], thumb: number[][]) {
  const rotations = fingers.flatMap(
    ([adduct, twist, knuckle, second, first], i) => [
      [adduct, twist, knuckle],
      [0.025 - i * 0.011, 0, second],
      [0, 0, first],
    ],
  )
  return rotations
    .concat(thumb)
    .map(([x, y, z]) =>
      new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'ZXY')),
    )
}

const strap = rightGrip(
  [
    [0.288, 0.044, 0.25, 0.93, 0.52],
    [0.018, -0.012, 0.348, 1.041, 0.6],
    [-0.077, -0.212, 0.34, 1.02, 0.55],
    [-0.284, -0.275, 0.28, 0.88, 0.48],
  ],
  [
    [0.196, -0.055, -0.19],
    [0.094, 0, -0.085],
    [0.095, 0.083, 0],
  ],
)
// 端末の背と左右の縁に指を当てる。手首の座標で位置を決めておくと、
// 腕の上げ下げの途中で端末が指を横切らない。
export const handsetSize = [0.072, 0.148, 0.009] as const
export function attachPhone(hand: T.Bone, shell: T.Object3D) {
  shell.position.set(0.04189, -0.10603, 0.00768)
  shell.quaternion.set(0.56032, 0.39895, 0.6908, 0.22289).normalize()
  hand.add(shell)
  // 描く物に続かない骨は、乗客を作ったときに非表示にしてある。
  shell.traverseAncestors((node) => {
    if (node instanceof T.Bone) node.visible = true
  })
}

const mobile = rightGrip(
  [
    [0.406, 0.038, 0.14, 0, 0.141],
    [0.13, 0.054, 0.358, 0.447, 0.255],
    [0.046, -0.25, 0.58, 0.292, 0.114],
    [-0.177, -0.339, 0.526, 0.468, 0.144],
  ],
  [
    [0.195, 0.172, -0.153],
    [0.046, 0.015, -0.042],
    [0.188, -0.118, -0.224],
  ],
)

export function rightFingers(joint: (name: string) => T.Bone) {
  const bones = digits.flatMap((name) =>
    [1, 2, 3].map((i) => joint(`${name}_0${i}_r`)),
  )
  return (reading: number, grasp: number, clock: number) => {
    if (reading <= 0.001 && grasp <= 0.001) return
    // 端末が現れるところで握り終える。腕を上げる途中でも指が画面を横切らない。
    const amount = T.MathUtils.smoothstep(reading, 0, 0.12)
    for (const [i, bone] of bones.entries()) {
      bone.quaternion.slerp(strap[i], grasp).slerp(mobile[i], amount)
    }
    const thumb = bones.at(-1)!
    thumb.rotateX((0.016 * amount + 0.042 * grasp) * Math.sin(clock * 4))
  }
}

// 共通の骨格に袖の幅や手の大きさが異なる肌を着せている。指を骨の
// 原点で曲げると長さが変わるため、親子の重みが交わる断面の中心を測る。
export function fingerCenters(skin: T.SkinnedMesh) {
  const { position, skinIndex, skinWeight } = skin.geometry.attributes
  const { bones, boneInverses } = skin.skeleton
  const parents = bones.map((b) => bones.indexOf(b.parent as T.Bone))
  const joints = bones.map(() => new T.Vector3())
  const counts = new Uint32Array(bones.length)
  const p = new T.Vector3()
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) > 0.9) continue
    let a = -1
    for (let j = 0; j < 4; j++) {
      if (skinWeight.getComponent(i, j) < 0.28) continue
      const b = skinIndex.getComponent(i, j)
      if (a < 0) {
        a = b
        continue
      }
      const child = parents[a] === b ? a : parents[b] === a ? b : -1
      if (child >= 0) {
        joints[child].add(p.fromBufferAttribute(position, i))
        counts[child]++
      }
      a = b
    }
  }
  const offset = new Map<string, T.Vector3>()
  // 顔の部品と基準体では、同じ指でも GLB 内の骨番号が違うことがある。
  const positions = new Map<string, T.Vector3>()
  for (const [i, joint] of joints.entries()) {
    if (counts[i]) {
      joint.divideScalar(counts[i])
      positions.set(bones[i].name, joint)
      offset.set(bones[i].name, joint.clone().applyMatrix4(boneInverses[i]))
    }
  }
  return { offset, positions }
}

// 手のひらを腿へ向ける角度と、指の曲がりの倍率。GLB に書いた人物だけに使う。
export type Rest = { turn: number; curl: number }

export function relaxedHands(
  find: (name: string) => T.Bone,
  centers: Map<string, T.Vector3>,
  seed: number,
  scale: number,
  grip?: 'l' | 'r',
  settle: Rest = { turn: -0.16, curl: 1 },
) {
  const bones: T.Bone[] = []
  const shifted = new Map<T.Bone, T.Vector3>()
  const hands = (['r', 'l'] as const).map((side) => {
    const wrist = find(`hand_${side}`)
    // 取っ手と手首を共有する鞄では、両手とも元の大きさを保つ。
    if (!grip) wrist.scale.setScalar(scale)
    bones.push(wrist)
    const rest = 0.036 * Math.sin(seed * 37 + (side === 'l' ? 1 : -1))
    const fingers = digits.map((digit) =>
      [1, 2, 3].map((i) => {
        const bone = find(`${digit}_0${i}_${side}`)
        bones.push(bone)
        const pivot = centers.get(bone.name)
        if (pivot) shifted.set(bone, pivot)
        return bone
      }),
    )
    return {
      wrist,
      fingers,
      rest,
      sign: side === 'l' ? 1 : -1,
      carrying: side === grip,
    }
  })
  const correction = new T.Vector3()
  return {
    bones,
    pose(time: number, phase: number, weight: number, run: number) {
      for (const { wrist, fingers, rest: bias, sign, carrying } of hands) {
        // 腕の振りから少し遅れて手首を返す。走るときにも拳は握り込まない。
        const swing = sign * weight * Math.cos(phase * 2 * Math.PI - 0.63)
        const rest = (1 - weight) * Math.sin(time * 1.83 + seed * 17 + sign)
        const flex =
          settle.curl + bias + 0.14 * swing + 0.049 * rest + 0.49 * run
        if (!carrying) {
          wrist.rotateY(
            sign *
              (settle.turn +
                bias +
                0.19 * weight -
                0.093 * swing +
                0.041 * rest),
          )
          wrist.rotateX(0.016 + 0.061 * swing + 0.041 * run)
          wrist.rotateZ(sign * (0.126 - 0.035 * swing))
        }
        // 人差し指と小指を中指へ寄せ、隣り合う指先をずらして重ねる。
        for (let i = 0; i < 4; i++) {
          const [base, middle, tip] = fingers[i]
          const bend = -sign * (carrying ? 1 : flex)
          const [adduct, twist, knuckle, second, first] = carrying
            ? hold[i]
            : pose[i]
          base.rotation.set(adduct, sign * twist, bend * knuckle, 'ZXY')
          middle.rotation.set(0.025 - i * 0.011, 0, bend * second)
          tip.rotation.set(0, 0, bend * first)
        }
        const [thumb, middle, tip] = fingers[4]
        if (carrying) {
          thumb.rotation.set(0.112, 0.03 * sign, 0.102 * sign, 'ZXY')
          middle.rotation.set(0.305, -0.285 * sign, -0.039 * sign, 'ZXY')
          tip.rotation.set(0.512, -0.312 * sign, -0.145 * sign, 'ZXY')
        } else {
          thumb.rotation.set(0.25, 0.052 * sign, sign * (0.27 + 0.062 * flex))
          middle.rotation.set(0.094 * flex, 0, 0.085 * sign)
          tip.rotation.set(0.095 * flex, -0.083 * sign, 0)
        }
      }
    },
    // スマホと肩紐を握る姿勢に混ぜた後の角度で、回転中心の差を打ち消す。
    align() {
      for (const [bone, pivot] of shifted) {
        correction.copy(pivot).applyQuaternion(bone.quaternion)
        bone.position.add(pivot).sub(correction)
      }
    },
  }
}
