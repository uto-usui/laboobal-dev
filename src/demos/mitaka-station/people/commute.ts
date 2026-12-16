import * as T from 'three'
import { clamp, damp, lerp } from '../../../shared/math'
import { strapGrip, toteClearance } from './luggage'
import { height, nearestIsland } from '../layout'
import type { Passenger } from '../passengers'
import type { gait } from '../gait'

type Rig = ReturnType<typeof gait>
type Load = { strap?: 'r' | 'both'; grip?: { side: 'l' | 'r' } }
const smooth = T.MathUtils.smoothstep
const handset = new T.BoxGeometry(0.072, 0.148, 0.009)
const screen = new T.PlaneGeometry(0.065, 0.135)

// 待っている間だけ手元を読む。手から離れないよう、画面の中心は手首の骨に置く。
function phone(hand: T.Bone) {
  const shell = new T.Mesh(
    handset,
    new T.MeshStandardMaterial({
      color: 0x20242a,
      metalness: 0.42,
      roughness: 0.26,
    }),
  )
  const glass = new T.Mesh(screen, new T.MeshBasicMaterial({ color: 0x7d9caf }))
  glass.position.z = 0.005
  shell.add(glass)
  shell.position.set(0.021, -0.093, 0.006)
  hand.add(shell)
  const inverse = new T.Quaternion()
  const facing = new T.Quaternion().setFromEuler(
    new T.Euler(-0.46, 2.83, -0.12, 'YXZ'),
  )
  return {
    update(root: T.Object3D) {
      hand.getWorldQuaternion(inverse).invert()
      shell.quaternion.copy(inverse).multiply(root.quaternion).multiply(facing)
    },
    show(visible: boolean) {
      shell.visible = visible
    },
    dispose() {
      shell.material.dispose()
      glass.material.dispose()
    },
  }
}

export function commuter(root: T.Object3D, seed: number, load: Load) {
  const bones: T.Bone[] = []
  const joint = (name: string) => {
    const bone = root.getObjectByName(name) as T.Bone
    bones.push(bone)
    return bone
  }
  const chest = joint('spine_03'),
    neck = joint('neck_01'),
    head = joint('head'),
    pelvis = joint('pelvis')
  const arms = (['r', 'l'] as const).map((side, i) => ({
    sign: i ? 1 : -1,
    shoulder: joint(`clavicle_${side}`),
    upper: joint(`upperarm_${side}`),
    lower: joint(`lowerarm_${side}`),
    wrist: joint(`hand_${side}`),
    strap: load.strap === 'both' || load.strap === side,
    grip: load.grip?.side === side,
  }))
  const tote =
    load.grip?.side === 'l'
      ? toteClearance(root, arms[1].upper, arms[1].wrist)
      : undefined
  const right = arms[0]
  const gripStrap = load.strap
    ? strapGrip(
        root,
        load.strap === 'both',
        right.upper,
        right.lower,
        right.wrist,
      )
    : undefined
  const fingers = ['index', 'middle', 'ring', 'pinky'].map((f) =>
    [1, 2, 3].map((i) => joint(`${f}_0${i}_r`)),
  )
  const thumb = joint('thumb_01_r')
  let mobile: ReturnType<typeof phone> | undefined
  const phase = seed * 2 * Math.PI
  const energy = 0.5 + 0.5 * Math.sin(phase * 11 + 0.72)
  const lean = Math.sin(phase * 7 + 0.6)
  const lead = seed < 0.5 ? -1 : 1
  let look = 0,
    tilt = 0,
    reading = 0,
    talk = 0,
    reach = 0,
    grasp = 0
  const target = new T.Quaternion(),
    angles = new T.Euler()
  function aim(
    bone: T.Bone,
    amount: number,
    pitch: number,
    yaw: number,
    roll: number,
  ) {
    if (amount <= 0.001) return
    target.setFromEuler(angles.set(pitch, yaw, roll, 'YXZ'))
    bone.quaternion.slerp(target, amount)
  }

  function pose(
    p: Passenger,
    time: number,
    dt: number,
    state: Rig,
    reset: boolean,
  ) {
    const { x, y, z, direction } = p
    const clock = time * (0.78 + 0.37 * energy) + phase * 2
    const rest = 1 - state.amount
    const pulse = (offset: number, period: number, span: number) => {
      const t = (clock + offset) % period
      return smooth(t, 0, 0.47) * (1 - smooth(t, span, span + 0.57))
    }
    const approach = (last: number, value: number, rate = 6) =>
      reset || !dt ? value : damp(last, value, rate, dt)
    // 正面から外れすぎた案内は振り返って追わない。
    let yaw = 0.055 * Math.sin(clock * 0.83),
      pitch = 0.04 + 0.067 * lean
    const glance = (tx: number, ty: number, tz: number, weight: number) => {
      const delta = Math.atan2(tx - x, tz - z) - direction
      const angle = Math.atan2(Math.sin(delta), Math.cos(delta))
      const attention = weight * (1 - smooth(Math.abs(angle), 1.2, 1.96))
      yaw = lerp(yaw, clamp(angle, -0.88, 0.88), attention)
      pitch = lerp(
        pitch,
        clamp(
          Math.atan2(y + 1.56 - ty, Math.hypot(tx - x, tz - z)),
          -0.42,
          0.54,
        ),
        attention,
      )
    }
    const idle = rest * Number(!p.speed)
    let gesture = 0,
      hold = 0
    if (p.companion) {
      // 同じ時刻を使って話す番と相づちをずらす。
      const reply = p.companion === 'listen'
      const t = (time + (reply ? 4 : 0)) % 8
      const speaking = smooth(t, 0.3, 1) * (1 - smooth(t, 2.7, 3.7))
      gesture = speaking * (0.78 + 0.21 * Math.sin(t * 4))
      yaw = (reply ? 1 : -1) * (0.1 + 0.14 * speaking) + 0.07 * Math.sin(clock)
      pitch =
        (reply ? -0.17 : 0.16) +
        0.14 * Math.sin(6 * t) * smooth(t, 4.4, 5) * (1 - smooth(t, 5.5, 6))
    } else if (state.stairs) {
      pitch = 0.19 + 0.07 * energy
    } else if (y === height) {
      if (x < -22) {
        // 改札の手前で右側の読み取り面を見て、腕を前に出す。
        const near =
          (1 - smooth(Math.abs(x + 27.65), 0.14, 1.33)) *
          Number(Math.abs(z) < 7)
        pitch += 0.43 * near
        hold = near
      } else if (x < -12)
        glance(-22, 9.2, z < 0 ? -4.7 : 4.7, 0.6 + 0.4 * pulse(2, 8, 2))
      else if (x > 2 && Math.abs(z) > 7)
        glance(10, 7.12, z < 0 ? -12.15 : 6, 0.86)
      else if (energy > 0.42)
        glance(
          Math.sin(direction) > 0 ? 7 : -8,
          9,
          nearestIsland(z),
          0.45 + 0.55 * pulse(1, 6, 2.4),
        )
      else if (Math.abs(z) > 3) glance(7.2, 7.3, z < 0 ? -14 : 9, 0.8)
    } else if (p.stop && !p.speed) {
      // ホームでは列車が来る側に顔を向け、時々走行方向を確かめる。
      const sign = p.stop.track % 2 ? 1 : -1
      yaw = sign * (0.23 + 0.66 * pulse(1, 9, 3.9) - 0.41 * pulse(5, 9, 1.2))
      pitch = -0.08 + 0.11 * Math.sin(clock * 0.67)
    } else if (y === 0 && energy > 0.46)
      glance(
        x + Math.sign(Math.sin(direction)) * 4,
        3.16,
        nearestIsland(z),
        pulse(0, 8, 2),
      )
    reading = approach(
      reading,
      p.phone ? idle * (0.94 + 0.05 * Math.cos(clock)) : 0,
    )
    // 手元を確認した人は腕を下ろす前にもう一度案内に目を戻す。
    const focus = reading * (1 - pulse(3, 11, 1.9))
    look = approach(look, lerp(yaw, -0.14, focus), 8)
    tilt = approach(tilt, lerp(pitch, 0.78, focus), 7)
    talk = approach(talk, gesture)
    reach = approach(reach, hold, 11)
    grasp = approach(
      grasp,
      load.strap && !p.companion
        ? pulse(1.5, 9, 2.4) * (1 - reading) * (1 - reach) * (1 - state.run)
        : 0,
    )
    // 腕の振りと体重移動を同じ歩調に乗せる。荷物の側は肩を動かす量を抑える。
    const stride =
      state.amount * Math.cos(state.phase * 2 * Math.PI - 0.14 - 0.26 * lean)
    const shift = idle * (0.65 * lead + 0.35 * Math.sin(clock * 0.88))
    pelvis.position.x += 0.038 * shift + 0.006 * lean * stride
    pelvis.rotateZ(0.052 * shift)
    chest.rotateZ(
      -0.076 * shift + lean * 0.025 + 0.018 * stride * (energy - 0.5),
    )
    chest.rotateY(0.23 * look + 0.105 * talk * lead)
    chest.rotateX(
      0.031 +
        0.05 * energy +
        reading * 0.092 +
        (load.strap === 'both' ? 0.069 : 0),
    )
    neck.rotateX(tilt * 0.46)
    neck.rotateY(look * 0.32)
    head.rotateX(tilt * 0.54 - 0.045)
    head.rotateY(look * 0.45)
    head.rotateZ(0.03 * Math.sin(clock) + 0.055 * talk * lead)

    for (const [i, arm] of arms.entries()) {
      const { upper, lower, sign, wrist } = arm
      const free = !arm.grip && !arm.strap
      // 速さによる腕振りは基準体に含まれる。荷物の側だけ振りを抑える。
      const swing =
        stride *
        sign *
        (free ? 0.11 * (energy - 0.5) + 0.031 * state.rhythm : -0.055)
      arm.shoulder.rotateZ(
        sign * (arm.strap ? 0.082 : arm.grip ? -0.075 : 0.02 * lean),
      )
      upper.rotateX(swing + 0.054 * lean)
      if (free) lower.rotateX(-0.12 * energy - 0.085 * Math.cos(clock) * idle)
      if (arm.grip) {
        upper.rotateZ(sign * 0.027)
        upper.rotateX(-0.092 * stride * sign)
      }
      if (i === 0) {
        aim(upper, grasp, 0.12, 0.04, -0.095)
        aim(lower, grasp, -2.24, 0.39, -0.16)
        aim(wrist, grasp, -0.38, 0.12, 0.1)
        aim(upper, reach, -0.92, -0.15, -0.18)
        aim(lower, reach, -0.27, 0.087, 0)
        aim(wrist, reach, 0.54, 0.78, 0.2)
        aim(upper, talk, -0.32 + 0.12 * Math.sin(clock * 3), 0.15, -0.19)
        aim(lower, talk, -1.73 + 0.24 * Math.cos(clock * 2), 0.16, 0.093)
        aim(wrist, talk, -0.23, 0.61 + 0.28 * Math.cos(clock), 0.04)
        aim(upper, reading, -0.37, 0.12, -0.04)
        aim(lower, reading, -1.59, 0.35, 0.01)
        aim(wrist, reading, -0.28, -0.81, 0.15)
      }
    }
    const curl = Math.max(reading, grasp)
    if (curl > 0.001) {
      for (const finger of fingers) {
        aim(finger[0], curl, 0, 0, 0.39)
        aim(finger[1], curl, 0, 0, 0.87)
        aim(finger[2], curl, 0, 0, 0.54)
      }
      aim(thumb, curl, 0.26 + 0.076 * Math.sin(clock * 4), 0, 0.11)
    }
    if (reading > 0.12) {
      mobile ??= phone(arms[0].wrist)
      mobile.update(root)
    }
    mobile?.show(reading > 0.12)
  }
  return {
    bones,
    pose,
    hold() {
      gripStrap?.(grasp)
      tote?.()
    },
    show(alpha: number, level: number) {
      mobile?.show(alpha > 0.85 && reading > 0.12 && level < 3)
    },
    dispose() {
      mobile?.dispose()
    },
  }
}
