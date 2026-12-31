import * as T from 'three'
import { Spring } from '../control'
import { portrait } from './hero-material'
import { faceMaterial } from './face-material'
import { passengerDecoder } from './decoder'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { clamp, damp } from '../../../shared/math'
import { displaced, gait, stride, type Heel } from '../gait'
import { commuter } from './commute'
import { fabric } from './fabric'
import { fingerCenters, relaxedHands } from './hands'
import { fingertips, handMaterial } from './fingertips'
import {
  attention,
  blinkMaterial,
  expressionMaterial,
  eyeProfile,
  eyelids,
} from './expression'
import { hairMotion } from './hair-motion'
import type { Passenger } from '../passengers'
import type { Ramp } from '../layout'
import baseUrl from './passenger.glb?url'
import heroUrl from './hero.glb?url'
import { manner } from './manner'
import motion from './passenger.json'
import {
  add,
  apply,
  blank,
  hips,
  joints as tracks,
  loadMotion,
  normalize,
  root as hipsAt,
  width,
} from './motion'
import type { Grip, Posture } from './outfit'

type Foot = ReturnType<typeof gait>['legs'][number]

function leg(find: (name: string) => T.Bone, side: string, shoe?: Heel) {
  const rise = shoe?.rise ?? 0,
    ankle = 0.078 + rise
  const thigh = find(`thigh_${side}`),
    calf = find(`calf_${side}`),
    foot = find(`foot_${side}`),
    toe = find(`ball_${side}`)
  const a = calf.position.length(),
    b = foot.position.length()
  const target = new T.Vector3(),
    hip = new T.Vector3(),
    pole = new T.Vector3(),
    last = new T.Vector3(),
    offset = new T.Vector3()
  const direction = new T.Vector3(),
    relative = new T.Quaternion(),
    orient = new T.Quaternion()
  let support = false
  let switching = 0
  let stepping = false
  let raised = 0
  let room = 0
  let landing = 0
  const lowest = () =>
    target.y +
    Math.sqrt(
      Math.max(
        0.25,
        (a + b - 0.005) ** 2 -
          (hip.x - target.x) ** 2 -
          (hip.z - target.z) ** 2,
      ),
    ) -
    hip.y
  let tip = 0
  let pitch = 0
  const boot = new T.Euler()
  const shin = new T.Quaternion()
  const restThigh = calf.position.clone().normalize()
  const restCalf = foot.position.clone().normalize()
  const axis = new T.Vector3()
  function prepare(
    f: Foot,
    pelvis: T.Bone,
    reset: boolean,
    changed: boolean,
    dt: number,
    drop: number,
  ) {
    hip
      .copy(thigh.position)
      .applyQuaternion(pelvis.quaternion)
      .add(pelvis.position)
    last.copy(target)
    target.set(f.x, f.y + rise, f.z)
    // 階段と床の境目や、踵を余分に上げていた足を離すときは、描いていた姿勢との差を
    // 少しずつ消す。
    const leaving = support && !f.planted && raised > 0.01
    if (reset) switching = 0
    else if (changed || leaving) {
      offset.subVectors(last, target)
      tip = changed ? 0 : pitch - f.pitch
      stepping = changed
      switching = 1
    }
    pitch = f.pitch
    if (switching > 0) {
      switching = Math.max(0, switching - dt / 0.22)
      // 床と床の間の一歩では、着くまでに差を消しきる。
      const amount =
        T.MathUtils.smoothstep(switching, 0, 1) *
        (stepping
          ? 1
          : f.planted
            ? 0
            : 1 - T.MathUtils.smoothstep(f.swing, 0.4, 0.95))
      target.addScaledVector(offset, amount)
      pitch += tip * amount
    }
    support = f.planted
    raised = 0
    const span = () => target.distanceTo(hip) - (a + b - 0.005)
    const behind = T.MathUtils.smoothstep(hip.z - target.z, 0.02, 0.16)
    landing = support ? 0 : 1 - T.MathUtils.smoothstep(f.swing, 0.5, 1)
    if (support && pitch >= 0 && behind > 0 && span() > 0) {
      // 体が先へ進んで脚が伸びきるときは、腰を落とす前に踵を上げる。
      const { x, y, z } = target
      const flat = pitch
      const ball = shoe?.ball ?? 0.12
      const raise = (p: number) => {
        const s = Math.sin(p) - Math.sin(flat),
          c = Math.cos(p) - Math.cos(flat)
        const forward = ankle * s - ball * c
        target.set(
          x + forward * Math.sin(f.yaw),
          y + ankle * c + ball * s,
          z + forward * Math.cos(f.yaw),
        )
        return span()
      }
      let low = flat,
        high = Math.min(1.05, flat + 0.5 * behind)
      for (let i = 0; i < 9; i++) {
        const mid = (low + high) / 2
        if (raise(mid) > 0) low = mid
        else high = mid
      }
      pitch = high
      raised = pitch - flat
      raise(pitch)
    }
    // 振り出した足が着く前から腰を下げておく。着いた瞬間に下げると体が落ちる。
    // 遠くに残った足に合わせて深くしゃがまないよう、下げる量は抑える。
    room = Math.max(lowest() + 0.2 * landing, support ? -0.12 : -0.05)
    if (!support) {
      // 腰はこの後で drop だけ下がる。その高さから届く範囲に収める。
      hip.y += drop
      // 蹴った直後と着く直前を除き、膝が伸びきる手前で徐々に止める。
      const free =
        T.MathUtils.smoothstep(f.swing, 0, 0.14) *
        (1 - T.MathUtils.smoothstep(f.swing, 0.7, 1))
      const full = a + b - 0.005
      const from = full * 0.92
      const range = full * (0.08 - 0.022 * free)
      const reach = target.distanceTo(hip)
      const bent =
        reach > from
          ? from + range * (1 - Math.exp((from - reach) / range))
          : reach
      const over = Math.max(reach - full, (reach - bent) * free)
      if (over > 0)
        target.addScaledVector(
          direction.subVectors(hip, target).normalize(),
          over,
        )
      hip.y -= drop
    }
    boot.set(pitch, f.yaw, 0, 'YXZ')
    orient.setFromEuler(boot)
    // 接地の支点は靴底の角度で求め、初期の傾きは骨にだけ加える。
    if (shoe) orient.setFromEuler(boot.set(pitch + shoe.pitch, f.yaw, 0, 'YXZ'))
  }
  function hipLimit() {
    return room
  }
  function solve(pelvis: T.Bone, dy: number) {
    pole
      .copy(calf.position)
      .applyQuaternion(thigh.quaternion)
      .applyQuaternion(pelvis.quaternion)
    toe.rotation.x = -Math.max(0, pitch) * (support ? 1 : 0.35)
    hip.y += dy
    direction.subVectors(target, hip)
    const d = clamp(
      direction.length(),
      Math.abs(a - b) + 0.0001,
      a + b - 0.0001,
    )
    direction.normalize()
    // 収録姿勢から膝の向きを取り、伸び切るところだけ前向きの成分を強める。
    pole.z += 0.32
    pole.x += 0.1 * Math.sin(boot.y)
    pole.addScaledVector(direction, -pole.dot(direction)).normalize()
    const along = (a * a - b * b + d * d) / (2 * d)
    pole
      .multiplyScalar(Math.sqrt(Math.max(0, a * a - along * along)))
      .addScaledVector(direction, along)
    relative.setFromUnitVectors(restThigh, axis.copy(pole).normalize())
    thigh.quaternion.copy(pelvis.quaternion).invert().multiply(relative)
    direction.multiplyScalar(d).sub(pole).normalize()
    shin.setFromUnitVectors(restCalf, direction)
    calf.quaternion.copy(relative).invert().multiply(shin)
    foot.quaternion.copy(shin).invert().multiply(orient)
    return 2 * Math.acos(Math.min(1, Math.abs(calf.quaternion.w)))
  }
  return { prepare, solve, foot, boot, target, hipLimit }
}

// 直線では左右の足首が 128 mm 離れる。曲がるときは接地した側の靴の軸で
// 幅を測り直し、すれ違う間だけ振り出す側の足を外へ回す。
function passSupport(
  swing: ReturnType<typeof leg>,
  support: ReturnType<typeof leg>,
  side: number,
) {
  const a = support.boot.y
  const dx = swing.target.x - support.target.x
  const dz = swing.target.z - support.target.z
  const cross = side * (dx * Math.cos(a) - dz * Math.sin(a))
  const along = dx * Math.sin(a) + dz * Math.cos(a)
  const weight = 1 - T.MathUtils.smoothstep(Math.abs(along), 0.19, 0.47)
  const toe = side * Math.sin(swing.boot.y - a)
  const clearance = 0.118 + Math.max(-0.171 * toe, 0.04 * toe)
  return side * Math.min(0.15, Math.max(0, clearance - cross) * weight)
}

interface Dress {
  scale: number
  grip?: Grip
  posture?: Posture
  strap?: 'both' | 'r'
  coat?: boolean
  attach?(root: T.Object3D): void
}

export async function loadPassenger(model: 'hero' | 'base' = 'hero') {
  const rig = await loadPassengerRig(model === 'hero' ? heroUrl : baseUrl)
  return { create: (seed = 0) => rig.create(seed), dispose: rig.dispose }
}

export async function loadPassengerRig(url = baseUrl) {
  const { model, dispose } = passengerDecoder()
  const [gltf, clips] = await Promise.all([model(url), loadMotion()]).catch(
    (error) => {
      dispose()
      throw error
    },
  )
  const meshes = new Set<T.BufferGeometry>(),
    materials = new Set<T.Material>(),
    textures = new Set<T.Texture>()
  const body = gltf.scene.getObjectByName('Skin') as T.SkinnedMesh
  const { offset: centers, positions: handJoints } = fingerCenters(body)
  // 袖から出る手首から中指の先まで。手の小さい設定では縮めない。
  const handScale = Math.min(
    1,
    0.18 / (motion.restHands.hand_l[1] - body.geometry.boundingBox!.min.y),
  )
  function register(scene: T.Group) {
    eyelids(scene)
    scene.traverse((obj) => {
      if (!(obj instanceof T.SkinnedMesh)) return
      meshes.add(obj.geometry)
      if (obj.name.split('__').at(-1) === 'Skin') fingertips(obj, handJoints)
      const mat = obj.material as T.MeshStandardMaterial
      materials.add(mat)
      for (const value of Object.values(mat))
        if (value instanceof T.Texture) textures.add(value)
      if (mat.name === 'HairCards') {
        const hair = new T.MeshPhysicalMaterial()
        T.MeshStandardMaterial.prototype.copy.call(hair, mat)
        if (hair.map) hair.map.anisotropy = 8
        hair.anisotropy = 0.81
        hair.anisotropyRotation = Math.PI / 2
        hair.alphaTest = mat.alphaTest
        hair.depthWrite = true
        hair.transparent = false
        obj.material = hair
        materials.add(hair)
      }
    })
  }
  register(gltf.scene)
  const surface =
    gltf.parser.json.asset.extras?.portrait?.version === 1
      ? await portrait(gltf.parser, textures).catch((error) => {
          dispose()
          for (const t of textures) t.dispose()
          throw error
        })
      : faceMaterial(textures)
  const shoe: Heel | undefined = gltf.parser.json.asset.extras?.heel
  const wrap = gltf.parser.json.materials.some(
    (m: { name: string }) => m.name === 'OatKnit',
  )
  function create(seed = 0, dress?: Dress) {
    const scale = dress?.scale ?? 1
    const style = manner(seed, dress)
    const build = {
      shoe,
      width: scale,
      depth: scale,
      scale,
      // 同じ速さでも一歩の長さと、立ち止まったときの足の前後を変える。
      paceScale: (shoe?.stride ?? 1) * style.stride,
      toe: style.toe,
      gauge: style.gauge,
      // 進路に沿う速さを変えず、一歩が伸びる時期とその幅を乗客ごとにずらす。
      rhythmRate: dress ? 1 + 0.26 * Math.cos(seed * 57) : 1,
      variation: dress ? 0.024 + 0.011 * Math.sin(seed * 53) : 0.018,
      lead: dress ? 0.063 * Math.sin(17 * seed) : 0.045,
      shoulder: 0.169,
      neck: 0,
    }
    const root = clone(gltf.scene)
    dress?.attach?.(root)
    root.scale.setScalar(scale)
    const folds = new Map<string, Array<(v: number) => void>>()
    const find = (name: string) => root.getObjectByName(name) as T.Bone
    const pelvis = find('pelvis'),
      chest = find('spine_03'),
      neck = find('neck_01')
    const state = gait(seed)
    const legs = [leg(find, 'r', shoe), leg(find, 'l', shoe)]
    const expression = attention(seed)
    let sway: ReturnType<typeof hairMotion>
    const instances = new Set<T.Material>(),
      skeletons = new Set<T.Skeleton>()
    root.traverse((obj) => {
      if (!(obj instanceof T.SkinnedMesh)) return
      obj.material = obj.material.clone()
      const profile = eyeProfile(obj.geometry)
      surface(obj.material, expression.gaze, profile)
      if (profile) blinkMaterial(obj.material, expression.gaze)
      const part = obj.name.split('__').at(-1)
      if (part === 'Skin' || part === 'OralShadow' || part === 'Brow')
        expressionMaterial(obj.material, expression.movement)
      if (part === 'HairCards') sway = hairMotion(obj, obj.material)
      fabric(obj, obj.material)
      if (obj.geometry.hasAttribute('fingertip')) handMaterial(obj.material)
      if (obj.morphTargetInfluences && obj.morphTargetDictionary) {
        const values = obj.morphTargetInfluences
        for (const [name, index] of Object.entries(obj.morphTargetDictionary)) {
          const setters = folds.get(name) ?? []
          setters.push((v) => {
            values[index as number] = v
          })
          folds.set(name, setters)
        }
      }
      instances.add(obj.material)
      skeletons.add(obj.skeleton)
      obj.frustumCulled = false
    })
    const bones = tracks.map(find)
    const pose = blank(),
      center = blank()
    const gaits = ['slow', 'walk', 'brisk', 'jog', 'run'].map((name) =>
      clips.get(name, style.mirror),
    )
    const rest = clips.get('idle', style.mirror)
    const accent = style.clip ? clips.get(style.clip, style.mirror) : undefined
    const parts = tracks.map((name) =>
      /^(upperarm|lowerarm)_[lr]$/.test(name)
        ? 'arm'
        : /^(spine_|neck_|clavicle_|head$)/.test(name)
          ? 'trunk'
          : undefined,
    )
    const spine = find('spine_01')
    const clavicles = [find('clavicle_r'), find('clavicle_l')]
    const deltas = new Map<T.Bone, T.Quaternion>()
    function rotate(name: string, x: number, y = 0, z = 0) {
      const bone = find(name)
      if (!bone) throw new Error(`Unknown joint: ${name}`)
      const rotation = deltas.get(bone) ?? new T.Quaternion()
      deltas.set(
        bone,
        rotation.multiply(
          new T.Quaternion().setFromEuler(new T.Euler(x, y, z)),
        ),
      )
    }
    for (const [name, pitch] of Object.entries(dress?.posture ?? {}))
      rotate(name, pitch)
    const palm = wrap
      ? ['r', 'l'].map((side) => find(`hand_${side}`))
      : undefined
    const wristPoint = new T.Vector3()
    if (dress?.coat) {
      // 裾が手に重ならないよう、コートのときだけ手を左右に約 3 cm 離す。
      rotate('upperarm_l', 0, 0, 0.057)
      rotate('upperarm_r', 0, 0, -0.057)
    }
    if (dress?.strap) {
      // 肩紐が脇を抜けるだけ肘を外に逃がし、手首は胴の近くに戻す。
      for (const side of dress.strap === 'both' ? ['l', 'r'] : ['r']) {
        const sign = side === 'l' ? 1 : -1
        rotate(`upperarm_${side}`, 0, 0, 0.141 * sign)
        rotate(`lowerarm_${side}`, 0, 0, -0.207 * sign)
      }
    }
    const grip = dress?.grip
    if (grip) {
      for (const k of ['upperarm', 'lowerarm', 'hand'] as const)
        rotate(`${k}_${grip.side}`, ...grip[k])
    }
    const joints = ['r', 'l'].map((side) => ({
      upper: find(`upperarm_${side}`),
      elbow: find(`lowerarm_${side}`),
      kneeFolds: folds.get(`Knee_${side}`) ?? [],
      elbowFolds: folds.get(`Elbow_${side}`) ?? [],
    }))
    const activity = dress ? commuter(root, seed, dress) : undefined
    const hands = relaxedHands(
      find,
      centers,
      seed,
      handScale,
      grip?.side,
      gltf.parser.json.asset.extras?.hands,
    )
    const fixed = [...new Set([...hands.bones, ...(activity?.bones ?? [])])]
      .filter((bone) => !bones.includes(bone))
      .map((bone) => ({ bone, rotation: bone.quaternion.clone() }))
    const placed = hands.bones.map((bone) => bone.position.clone())
    const recovery = new Spring()
    const aside = [0, 0]
    const drift = { x: new Spring(), z: new Spring() }
    const pitching = new Spring()
    const bank = new Spring()
    const look = new Spring()
    const lopsided = new Spring()
    const walkBlend = new Spring()
    const paceBlend = new Spring()
    const hip = new T.Vector3()
    let write = () => {}
    let elapsed = 0,
      yawLast = 0,
      yLast = 0,
      climb = 0,
      glide = 0,
      vx = 0,
      vz = 0
    // 足の着き方、ばね、腰の位置は前の値を使って進むので、更新のたびに求める。
    // ほかの骨は前の値を使わないので、描く直前に settle() で 1 回だけ書けばよい。
    function advance(
      x: number,
      y: number,
      z: number,
      yaw: number,
      dt: number,
      ramp?: Ramp,
      travel?: number,
      initialSpeed = 0,
      passenger?: Passenger,
      time = 0,
    ) {
      const reset = displaced(state, x, z, dt)
      const angle = yaw - yawLast
      const angularSpeed =
        dt && !reset ? Math.atan2(Math.sin(angle), Math.cos(angle)) / dt : 0
      yawLast = yaw
      root.position.set(x, y, z)
      root.rotation.y = yaw
      const onStairs = state.stairs
      stride(state, build, x, y, z, yaw, dt, ramp, travel, initialSpeed)
      elapsed += dt
      const sin = Math.sin(yaw),
        cos = Math.cos(yaw)
      const pace = reset
        ? paceBlend.reset(state.speed / scale)
        : paceBlend.follow(state.speed / scale, 13, dt)
      const going = state.walking ? clamp(pace / 0.85, 0.25, 1) : 0
      const weight = reset
        ? walkBlend.reset(going)
        : walkBlend.follow(going, going ? 15 : 8.5, dt)
      glide += state.skipped
      state.skipped = 0
      // 足が止まっても腕と胴はすぐには止まらない。直前の調子で少し振れてから収まる。
      if (state.walking) glide = damp(glide - Math.round(glide), 0, 7, dt)
      else {
        state.tempo = damp(state.tempo, 0, 3.4, dt)
        glide += state.tempo * dt
      }
      const beat = state.phase + glide

      let i = 0
      while (i < gaits.length - 2 && pace > gaits[i + 1].speed) i++
      const between = clamp(
        (pace - gaits[i].speed) / (gaits[i + 1].speed - gaits[i].speed),
        0,
        1,
      )
      const slower = gaits[i],
        faster = gaits[i + 1]
      const sprint = T.MathUtils.smoothstep(pace, 1.95, 3)
      // from から to の手前までの値だけを混ぜる。
      const blend = (from: number, to: number) => {
        pose.fill(0, from, to)
        center.fill(0, from, to)
        for (const [clip, amount] of [
          [slower, weight * (1 - between)],
          [faster, weight * between],
        ] as const) {
          add(pose, clip, beat, amount, true, from, to)
          for (let k = from; k < to; k++) center[k] += clip.mean[k] * amount
        }
        if (accent) {
          const mix = style.mix * (1 - sprint)
          for (let k = from; k < to; k++) {
            pose[k] *= 1 - mix
            center[k] = center[k] * (1 - mix) + accent.mean[k] * weight * mix
          }
          add(pose, accent, beat, weight * mix, true, from, to)
        }
        // 腕、背骨、腰の左右の振れ幅を、平均の姿勢を中心に人ごとに変える。
        for (let at = from; at < Math.min(to, hipsAt); at += 4) {
          const part = parts[at / 4]
          if (!part) continue
          if (part === 'trunk') {
            // 傾きまで強めると頭が左右に揺れる。縦の軸のひねりだけを強める。
            pose[at + 1] =
              center[at + 1] + (pose[at + 1] - center[at + 1]) * style.twist
            continue
          }
          const gain = style.arms * (1 + 0.22 * sprint)
          for (let k = at; k < at + 4; k++)
            pose[k] = center[k] + (pose[k] - center[k]) * gain
        }
        if (to > hipsAt)
          pose[hipsAt] =
            center[hipsAt] + (pose[hipsAt] - center[hipsAt]) * style.sway
        add(
          pose,
          rest,
          (elapsed * rest.fps) / rest.frames + seed * 7,
          1 - weight,
          true,
          from,
          to,
        )
        normalize(pose, from, Math.min(to, hipsAt))
      }
      const walking = weight * (1 - sprint)
      const runningWeight = weight * sprint
      // 表の先頭の骨が腰。腰だけは、足の計算に使うのでここで書く。
      blend(0, 4)
      blend(hipsAt, width)
      pelvis.quaternion.fromArray(pose)
      pelvis.position.copy(hips(pose, hip))
      const swing = Math.cos(beat * 2 * Math.PI - 0.22)
      // 体の重さ。発進では腰が足より遅れ、止まるときは前へ行き過ぎてから戻る。
      const jerk = (spring: Spring, change: number) => {
        spring.velocity -= 0.85 * change
        return spring.follow(0, 7.5, dt)
      }
      let ox = 0,
        oz = 0
      if (reset) {
        drift.x.reset()
        drift.z.reset()
      } else {
        const wx = jerk(drift.x, state.vx - vx),
          wz = jerk(drift.z, state.vz - vz)
        const size = Math.hypot(wx, wz)
        const k = size > 1e-5 ? (0.12 * Math.tanh(size / 0.12)) / size : 0
        ox = k * (wx * cos - wz * sin)
        oz = k * (wz * cos + wx * sin)
      }
      const push =
        reset || !dt ? 0 : ((state.vx - vx) * sin + (state.vz - vz) * cos) / dt
      vx = state.vx
      vz = state.vz
      const tilt = reset ? pitching.reset() : pitching.follow(push, 10, dt)
      const roll = reset
        ? bank.reset()
        : bank.follow(
            clamp(-state.speed * angularSpeed * 0.05, -0.3, 0.3),
            9,
            dt,
          )
      // 曲がり始めは視線、次に胸、腰の順に進む向きを向く。
      const course =
        state.speed > 0.4 && !state.stairs
          ? Math.atan2(
              state.vx * cos - state.vz * sin,
              state.vz * cos + state.vx * sin,
            )
          : 0
      const turn = reset
        ? look.reset()
        : look.follow(clamp(course + angularSpeed * 0.07, -1.1, 1.1), 16, dt)
      const rise =
        reset || !dt || !state.stairs ? 0 : clamp((y - yLast) / dt, 0, 1)
      climb = reset ? 0 : damp(climb, rise, 6, dt)
      yLast = y
      const lean =
        clamp(0.034 * tilt, -0.24, 0.3) +
        0.15 * climb +
        weight * (0.018 * state.rhythm + style.lean)
      pelvis.position.x += ox / scale - 0.16 * roll
      pelvis.position.z += oz / scale - 0.1 * lean
      pelvis.position.y -=
        0.05 * Math.min(1, Math.hypot(ox, oz) / 0.12) * (1 - 0.5 * weight) +
        0.02 * Math.abs(roll)
      if (shoe) pelvis.position.y += shoe.rise
      // 収録した人より膝が曲がって見えるので、支える脚を伸ばす。
      pelvis.position.y += 0.018 * walking + 0.007 * (1 - weight)
      pelvis.rotateX(0.3 * lean)
      pelvis.rotateZ(roll * 0.25)
      // 立っている間は片脚に体重を預け、7〜12 秒ごとに踏み替える。
      const turnover = elapsed / (7.4 + 4.3 * ((seed * 13.7) % 1)) + seed * 5.3
      const favour =
        (Math.floor(turnover) % 2 ? -1 : 1) *
        (0.82 + 0.18 * Math.sin(turnover * 2.1))
      const settled = ramp?.belt ? 0.35 : 1
      const lop =
        (1 - weight) *
        settled *
        (reset ? lopsided.reset(favour) : lopsided.follow(favour, 3.1, dt))
      pelvis.position.x += 0.07 * lop
      pelvis.position.y -= 0.006 * Math.abs(lop)
      pelvis.rotateZ(0.15 * lop)
      pelvis.rotateY(-0.12 * lop)
      const carry = passenger
        ? activity?.advance(passenger, time, dt, state, reset)
        : undefined
      sway?.(dt, beat, weight, turn, tilt)
      for (const [i, limb] of legs.entries())
        limb.prepare(
          state.legs[i],
          pelvis,
          reset,
          onStairs !== state.stairs,
          dt,
          recovery.value,
        )
      const passing =
        !state.stairs &&
        state.walking &&
        state.legs[0].planted !== state.legs[1].planted
      for (const [i, limb] of legs.entries()) {
        const push =
          passing && !state.legs[i].planted
            ? passSupport(limb, legs[1 - i], state.legs[i].side)
            : 0
        // 旋回の途中で支える脚が替わると、よける量が急に変わる。
        aside[i] = reset ? push : damp(aside[i], push, 26, dt)
        limb.target.x += aside[i] * Math.cos(legs[1 - i].boot.y)
        limb.target.z -= aside[i] * Math.sin(legs[1 - i].boot.y)
      }
      // 膝が伸びきる手前から腰を下げ始める。届かなくなった瞬間に下げると膝が跳ねる。
      const room = Math.min(legs[0].hipLimit(), legs[1].hipLimit())
      const limit = (room - Math.hypot(room, 0.014)) / 2
      // 止まる最後の一歩で足を浮かせても腰は徐々に静止姿勢へ戻す。
      if (reset) recovery.reset(limit)
      else {
        // 両足が浮いた後の着地で、腰を 1 コマで落とさない。
        const lowest = recovery.value - 1.1 * dt
        if (limit < recovery.follow(0, 20, dt))
          recovery.reset(Math.max(limit, lowest))
      }
      const dy = recovery.value
      pelvis.position.y += dy
      write = () => {
        blend(4, hipsAt)
        for (const { bone, rotation } of fixed) bone.quaternion.copy(rotation)
        hands.bones.forEach((bone, i) => {
          bone.position.copy(placed[i])
        })
        apply(pose, bones, 1)
        for (const [bone, delta] of deltas) bone.quaternion.multiply(delta)
        chest.rotateX(0.7 * lean)
        chest.rotateZ(roll * 0.6)
        chest.rotateY(0.3 * turn)
        neck.rotateX(-0.6 * lean)
        neck.rotateZ(-0.7 * roll)
        neck.rotateY(0.45 * turn)
        // 振り出す腕の側の肩を前へ送る。収録の鎖骨はほとんど動かない。
        for (const [i, clavicle] of clavicles.entries()) {
          const forward = (i ? -1 : 1) * swing * weight
          clavicle.rotateY((i ? -1 : 1) * 0.085 * forward)
          clavicle.rotateZ((i ? 1 : -1) * 0.03 * runningWeight)
        }
        spine.rotateZ(-0.18 * lop)
        chest.rotateZ(-0.075 * lop)
        chest.rotateY(0.08 * lop)
        neck.rotateZ(0.055 * lop)
        // 体重を預けた側の腕は下がり、反対の腕は肘が少し曲がる。
        for (const [i, joint] of joints.entries()) {
          const bend = (1 - weight) * (0.09 + 0.13 * (i ? -lop : lop))
          joint.elbow.rotateX(-Math.max(0, bend))
          // 腕は重さで垂れる。加減速で胸を傾けた分は肩で戻す。
          joint.upper.rotateX(
            0.4 * Math.max(0, bend) - 0.75 * clamp(0.034 * tilt, -0.24, 0.3),
          )
        }
        if (!dress) {
          // 足を止めたときは首から小さく周囲を見て、視線に少し遅れて胸を向ける。
          const still = 1 - weight
          const glance =
            still *
            (0.037 * Math.sin(elapsed * 0.89) + 0.022 * Math.sin(elapsed * 1.7))
          const breath = still * Math.sin(elapsed * 1.53)
          chest.rotateX(-0.008 * breath)
          chest.rotateY(0.24 * glance)
          neck.rotateX(0.018 * still + 0.005 * breath)
          neck.rotateY(0.76 * glance)
        }
        hands.pose(elapsed, beat, weight, runningWeight)
        carry?.()
        hands.align()
        expression.look(
          passenger ? time : elapsed,
          (activity?.look ?? 0) + 0.4 * turn,
          activity?.tilt ?? 0,
          activity?.speaking,
        )
        for (const [i, limb] of legs.entries()) {
          const bend = limb.solve(pelvis, dy)
          const joint = joints[i]
          for (const set of joint.kneeFolds) set(clamp(bend / 1.2, 0, 1))
        }
        if (palm) {
          // 歩幅を変えず、手首が腰の幅に入るときだけ上腕を外へ開く。
          // 骨盤の向きを基準にし、前に振った手は胴から離れるほど補正を弱める。
          for (const [i, wrist] of palm.entries()) {
            const sign = i === 0 ? -1 : 1
            pelvis.worldToLocal(wrist.getWorldPosition(wristPoint))
            const clear =
              0.239 +
              0.027 * state.amount -
              0.045 * T.MathUtils.smoothstep(Math.abs(wristPoint.z), 0.11, 0.24)
            const gap = clear - sign * wristPoint.x
            const push = 0.5 * (gap + Math.hypot(gap, 0.009))
            joints[i].upper.rotateZ(sign * clamp(push / 0.49, 0, 0.25))
          }
        }
        root.updateMatrixWorld(true)
        activity?.hold()
        for (const joint of joints)
          for (const set of joint.elbowFolds)
            set(clamp(0.32 + Math.abs(joint.elbow.quaternion.x) * 2, 0, 1))
      }
    }
    const settle = () => write()
    function update(...args: Parameters<typeof advance>) {
      advance(...args)
      settle()
    }
    return {
      root,
      update,
      advance,
      settle,
      activity,
      feet: legs.map((l) => l.foot),
      state,
      dispose() {
        activity?.dispose()
        root.removeFromParent()
        for (const m of instances) m.dispose()
        for (const s of skeletons) s.dispose()
      },
    }
  }
  return {
    create,
    register,
    model,
    dispose() {
      dispose()
      for (const g of meshes) g.dispose()
      for (const m of materials) m.dispose()
      for (const t of textures) t.dispose()
    },
  }
}
