import * as T from 'three'
import { Spring } from '../control'
import { prepareCycle } from './cycle'
import { portrait } from './hero-material'
import { faceMaterial } from './face-material'
import { passengerDecoder } from './decoder'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { clamp } from '../../../shared/math'
import { gait, stride, type Heel } from '../gait'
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
import motion from './passenger.json'
import running from './run.json'
import type { Grip, Posture } from './outfit'

const up = new T.Vector3(0, 1, 0)
const rad = Math.PI / 180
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
    pole = new T.Vector3()
  const direction = new T.Vector3(),
    relative = new T.Quaternion(),
    orient = new T.Quaternion()
  const anchor = new T.Vector3()
  const lastStep = new T.Vector3()
  let support = false
  let settling = 0
  let liftAngle = 0
  let atRest = true
  const boot = new T.Euler(),
    axisAngle = new T.Euler()
  const shin = new T.Quaternion()
  const restThigh = calf.position.clone().normalize()
  const restCalf = foot.position.clone().normalize()
  const axis = new T.Vector3()
  let locked = false,
    facing = 0
  function prepare(
    f: Foot,
    pelvis: T.Bone,
    x: number,
    z: number,
    yaw: number,
    reset: boolean,
    stairs: boolean,
    stopped: boolean,
    turning: boolean,
    dt: number,
  ) {
    hip
      .copy(thigh.position)
      .applyQuaternion(pelvis.quaternion)
      .add(pelvis.position)
    pole
      .copy(calf.position)
      .applyQuaternion(thigh.quaternion)
      .applyQuaternion(pelvis.quaternion)
    // 停止姿勢に切り替わる瞬間に支持脚を足元へ飛ばさず、もう片足が降りてから踏み直す。
    if (reset || !stopped || stairs || !dt) settling = 0
    else if (
      !atRest &&
      locked &&
      f.planted &&
      Math.hypot(target.x - f.x, target.z - f.z) > 0.015
    ) {
      lastStep.copy(target)
      liftAngle = boot.x
      settling = 1
    }
    atRest = stopped
    target.set(f.x, f.y + rise, f.z)
    if (settling > 0) {
      settling = Math.max(0, settling - dt / 0.235)
      target.lerp(lastStep, T.MathUtils.smoothstep(settling, 0, 1))
      target.y += 0.037 * Math.sin(Math.PI * settling)
      f.planted = settling === 0
    }
    // 足を前後に開いて止まるとき、後ろの踵を先に倒すと膝が届かなくなる。
    // 支点を離すまで角度を保ち、足をそろえる間に靴底を水平に戻す。
    let pitch = f.pitch
    if (locked && f.planted && !reset && !stairs && boot.x > 0)
      pitch = Math.max(pitch, boot.x)
    if (settling > 0) pitch = liftAngle * T.MathUtils.smoothstep(settling, 0, 1)
    // ごく短い前進の繰り返しでは、同じ足が何度も支持脚になる。
    // 停止後の一歩で前の支点を引きずらない。切り返しでつま先が後ろを向いた場合も踏み直す。
    // 急な方向転換中は足首を約17度ひねったところで次の支点に移す。
    if (
      !f.planted ||
      reset ||
      stairs ||
      Math.cos(facing - yaw) < (turning ? Math.cos(17 * rad) : 0.26)
    )
      locked = false
    // 発進と停止で gait が両足を静止位置に寄せる間も、支持脚の支点は床に残す。
    if (f.planted && !stairs) {
      const pivot = pitch < 0 ? (shoe?.heel ?? -0.064) : (shoe?.ball ?? 0.12)
      const forward = ankle * Math.sin(pitch) + pivot * (1 - Math.cos(pitch))
      if (!locked) {
        facing = Math.cos(f.yaw) < 0.26 ? yaw : yaw + f.yaw
        anchor.copy(target).applyAxisAngle(up, yaw)
        anchor.x += x - forward * Math.sin(facing)
        anchor.z += z - forward * Math.cos(facing)
        locked = true
      }
      target
        .set(
          anchor.x - x + forward * Math.sin(facing),
          ankle * Math.cos(pitch) + pivot * Math.sin(pitch),
          anchor.z - z + forward * Math.cos(facing),
        )
        .applyAxisAngle(up, -yaw)
    }
    if (!stairs) {
      // 方向転換で前の着地点へ脚が届かないときは、腰を床まで下げずに靴を浮かせて引き寄せる。
      const length = Math.hypot(target.x - hip.x, target.z - hip.z)
      const reach = Math.sqrt(
        Math.max(0.01, (a + b - 0.003) ** 2 - (hip.y - target.y - 0.072) ** 2),
      )
      // 直進の支持脚は、歩幅の大きい人でも股関節を下げて届く限り接地させる。
      if (length > reach && (!f.planted || turning || length > 0.55)) {
        const lift = Math.min(1, (length - reach) * 8)
        locked = false
        target.lerp(hip, 1 - (reach * (1 - 0.17 * lift)) / length)
        target.y = f.y + rise + 0.063 * lift
      }
    }
    // 遊脚が伸び切っても、着地の直前に腰まで引き下げない。
    support = stairs || f.planted
    orient.setFromEuler(
      boot.set(pitch, locked ? facing - yaw : f.yaw, 0, 'YXZ'),
    )
    // 接地の支点は靴底の角度で求め、初期の傾きは骨にだけ加える。
    if (shoe)
      orient.setFromEuler(axisAngle.set(pitch + shoe.pitch, boot.y, 0, 'YXZ'))
    toe.rotation.x = -Math.max(0, pitch)
  }
  function hipLimit() {
    if (!support) return 0
    const span =
      (a + b - 0.002) ** 2 - (hip.x - target.x) ** 2 - (hip.z - target.z) ** 2
    return target.y + Math.sqrt(Math.max(0.01, span)) - hip.y
  }
  function solve(pelvis: T.Bone, dy: number) {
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
  const offset = Math.max(0, clearance - cross) * weight
  swing.target.x += side * offset * Math.cos(a)
  swing.target.z -= side * offset * Math.sin(a)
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
  const gltf = await model(url).catch((error) => {
    dispose()
    throw error
  })
  // FR は骨盤と脚も含めて走行収録の時刻で再生する。接地点の補正は合成後に行う。
  const times = running.height.map((_, i) => i / running.fps)
  const tracks: T.KeyframeTrack[] = [
    new T.VectorKeyframeTrack(
      'pelvis.position',
      times,
      running.height.flatMap((y) => [0, y, 0]),
    ),
  ]
  for (const [name, values] of Object.entries(running.rotation)) {
    tracks.push(
      new T.QuaternionKeyframeTrack(
        `${name}.quaternion`,
        values.length === 4 ? [0] : times,
        values.map((q) => q / 10000),
      ),
    )
  }
  const fw = T.AnimationClip.findByName(gltf.animations, 'FW')
  if (!fw) throw new Error('Missing passenger clip FW')
  const fr = new T.AnimationClip('FR', -1, tracks)
  prepareCycle(fw, motion)
  prepareCycle(fr, running)
  gltf.animations.push(fr)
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
    const build = {
      shoe,
      width: scale,
      depth: scale,
      scale,
      // 同じ速さでも一歩の長さと、立ち止まったときの足の前後を変える。
      paceScale:
        shoe?.stride ??
        (dress
          ? 1 +
            0.044 * Math.sin(seed * 41) +
            0.016 * Math.cos(seed * 91) -
            (dress.grip ? 0.025 : 0)
          : 1),
      // 進路に沿う速さを変えず、一歩が伸びる時期とその幅を乗客ごとにずらす。
      rhythmRate: dress ? 1 + 0.26 * Math.cos(seed * 57) : 1,
      variation: dress ? 0.024 + 0.011 * Math.sin(seed * 53) : 0.018,
      lead: dress ? 0.063 * Math.sin(17 * seed) : 0,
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
    const mixer = new T.AnimationMixer(root)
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
    function action(name: string) {
      const clip = T.AnimationClip.findByName(gltf.animations, name)
      if (!clip) throw new Error(`Missing passenger clip ${name}`)
      const a = mixer.clipAction(clip).play()
      a.paused = true
      return a
    }
    const idle = action('ID'),
      walk = action('FW'),
      run = action('FR')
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
      // 左右の基準角は、移植前と移植後の肩から肘への方向の差を使う。
      center: side === 'l' ? 15.5 : 13.5,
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
    const corrected = [
      ...new Set([
        ...deltas.keys(),
        ...hands.bones,
        ...joints.flatMap(({ upper, elbow }) => [upper, elbow]),
        ...(activity?.bones ?? []),
        pelvis,
        chest,
        neck,
        ...['l', 'r'].flatMap((side) =>
          ['thigh', 'calf', 'foot'].map((k) => find(`${k}_${side}`)),
        ),
      ]),
    ]
    const beforeIK = corrected.map((b) => ({
      rotation: b.quaternion.clone(),
      position: b.position.clone(),
    }))
    const response = dress ? 1 + 0.16 * Math.cos(seed * 37) : 1
    const recovery = new Spring()
    const acceleration = new Spring()
    const bank = new Spring()
    const look = new Spring()
    const runBlend = new Spring()
    const walkBlend = new Spring()
    let elapsed = 0,
      yawLast = 0
    function update(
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
      const reset = !(Math.hypot(x - state.x, z - state.z) < 0.8)
      const angle = yaw - yawLast
      const angularSpeed =
        dt && !reset ? Math.atan2(Math.sin(angle), Math.cos(angle)) / dt : 0
      const previousSpeed = state.speed
      yawLast = yaw
      root.position.set(x, y, z)
      root.rotation.y = yaw
      stride(state, build, x, y, z, yaw, dt, ramp, travel, initialSpeed)
      // 静止中に左右どちらを先に振り出すか決め、最初の支持脚は接地の中盤から始める。
      if (!ramp && !state.amount) state.phase = state.phase < 0.5 ? 0.29 : 0.79
      elapsed += dt
      idle.time =
        (elapsed + seed * idle.getClip().duration) % idle.getClip().duration
      walk.time = state.phase
      const snap = reset || !dt || !!ramp
      const target = state.stairs ? 0 : state.run
      const sprint = snap
        ? runBlend.reset(target)
        : runBlend.follow(target, 24 * response, dt)
      const weight = snap
        ? walkBlend.reset(state.amount)
        : walkBlend.follow(state.amount, 32 * response, dt)
      // 曲がり始めは視線、次に体幹が追う。加減速では支持脚の上で体を前後に預ける。
      const tilt = snap
        ? acceleration.reset()
        : acceleration.follow(
            clamp((state.speed - previousSpeed) / dt, -10, 12),
            14 * response,
            dt,
          )
      const roll = snap
        ? bank.reset()
        : bank.follow(
            clamp(-state.speed * angularSpeed * 0.041, -0.235, 0.235),
            14 * response,
            dt,
          )
      const turn = snap
        ? look.reset()
        : look.follow(clamp(angularSpeed / 1.57, -1, 1), 24, dt)
      run.time = state.phase
      idle.setEffectiveWeight(1 - weight)
      walk.setEffectiveWeight(weight * (1 - sprint))
      run.setEffectiveWeight(weight * sprint)
      // ミキサーは前回と値が同じだと書き戻さないので補正前の姿勢から毎回解く。
      corrected.forEach((bone, i) => {
        bone.quaternion.copy(beforeIK[i].rotation)
        bone.position.copy(beforeIK[i].position)
      })
      mixer.update(0)
      corrected.forEach((bone, i) => {
        beforeIK[i].rotation.copy(bone.quaternion)
        beforeIK[i].position.copy(bone.position)
      })
      // 収録の肩の平均方向を、腕を下ろした基準体に戻す。反対側の足が
      // 前に来たところで肘がいちばん曲がり、肩より少し遅れて手が返る。
      const pace = state.speed / scale
      const brisk = clamp((pace - 1.1) / 0.6, 0, 1)
      const fast = clamp((pace - 2.5) / 2.1, 0, 1)
      const walking = weight * (1 - sprint)
      const runningWeight = weight * sprint
      const swing = Math.cos(state.phase * 2 * Math.PI - 0.22)
      for (const [i, { upper, elbow, center }] of joints.entries()) {
        const side = i === 0 ? -1 : 1
        const reach = side * swing
        upper.rotateX(
          walking * (-center + reach * (brisk * 4 - 2 - side)) * rad +
            runningWeight * (reach * (6 + 7 * fast) - 5 * fast) * rad,
        )
        elbow.rotateX(
          walking * (9 - 4 * brisk + reach * (10 + brisk * 3)) * rad +
            runningWeight * (9 * reach - 4 * fast) * rad,
        )
      }
      chest.rotateX(
        (walking * (brisk - 0.5) * 2 + runningWeight * fast * 7) * rad,
      )
      neck.rotateX(-runningWeight * fast * 4 * rad)
      for (const [bone, delta] of deltas) bone.quaternion.multiply(delta)
      if (!ramp) {
        // FW の上下動は一歩ごとに約3 cm。踵が着く前から腰を下げ、支持脚が
        // 伸びきる範囲に収める。前後は収録の揺れのうち進行を妨げない分を残す。
        const angle = state.phase * Math.PI * 2
        const wave = -Math.cos(2 * angle - 0.39)
        const low = 0.854 - 0.068 * (state.stepLength - 0.64)
        const walkHeight =
          low + (0.883 - low) * (0.5 + 0.5 * wave) + 0.002 * Math.sin(angle)
        pelvis.position.y +=
          walking * (walkHeight - pelvis.position.y) -
          runningWeight * fast * 0.012
        pelvis.position.z +=
          walking *
            (-0.009 * Math.cos(2 * angle) + 0.003 * Math.sin(2 * angle)) +
          runningWeight * 0.008 * Math.cos(2 * angle)
      }
      // 踏み直しを終えて靴底を置くときも膝を伸ばしきらない。
      pelvis.position.y -=
        0.006 * (1 - weight) + 0.0026 * Math.abs(tilt) + 0.023 * Math.abs(roll)
      if (shoe) pelvis.position.y += shoe.rise
      pelvis.position.x += state.sway - 0.22 * roll
      const follow = turn * weight
      const lean =
        0.017 * tilt + weight * (0.018 + 0.017 * sprint) * state.rhythm
      const twist =
        weight * (0.049 + 0.054 * sprint) * swing +
        0.026 * state.rhythm * weight
      pelvis.rotateZ(roll * 0.19)
      chest.rotateX(lean)
      chest.rotateZ(roll * 0.81)
      chest.rotateY(twist)
      neck.rotateX(-0.82 * lean)
      neck.rotateZ(-0.8 * roll)
      neck.rotateY(-0.78 * twist)
      chest.rotateY(rad * motion.turn.chest[0] * follow)
      chest.rotateZ(rad * motion.turn.chest[2] * follow)
      neck.rotateY(rad * motion.turn.neck[0] * follow)
      if (!dress) {
        // 足を止めたときは首から小さく周囲を見て、視線に少し遅れて胸を向ける。
        const rest = 1 - weight
        const glance =
          rest *
          (0.037 * Math.sin(elapsed * 0.89) + 0.022 * Math.sin(elapsed * 1.7))
        const breath = rest * Math.sin(elapsed * 1.53)
        chest.rotateX(-0.008 * breath)
        chest.rotateY(0.24 * glance)
        neck.rotateX(0.018 * rest + 0.005 * breath)
        neck.rotateY(0.76 * glance)
      }
      hands.pose(elapsed, state.phase, weight, runningWeight)
      if (passenger) activity?.pose(passenger, time, dt, state, reset)
      hands.align()
      expression.look(
        passenger ? time : elapsed,
        (activity?.look ?? 0) + 0.62 * follow,
        activity?.tilt ?? 0,
        activity?.speaking,
      )
      sway?.(dt, state.phase, weight, turn, tilt)
      // gait の姿勢はモデルの単位。接地アンカー用の移動量も同じ単位に戻す。
      for (const [i, limb] of legs.entries()) {
        limb.prepare(
          state.legs[i],
          pelvis,
          x / scale,
          z / scale,
          yaw,
          reset,
          !!ramp,
          !state.amount,
          state.pivot > 0,
          dt,
        )
      }
      if (
        !ramp &&
        state.amount &&
        state.legs[0].planted !== state.legs[1].planted
      ) {
        const swing = state.legs[0].planted ? 1 : 0
        passSupport(legs[swing], legs[1 - swing], state.legs[swing].side)
      }
      const limit = Math.min(0, legs[0].hipLimit(), legs[1].hipLimit())
      // 止まる最後の一歩で足を浮かせても腰は徐々に静止姿勢へ戻す。
      if (snap) recovery.reset(limit)
      else if (limit < recovery.follow(0, 20, dt)) recovery.reset(limit)
      const dy = recovery.value
      pelvis.position.y += dy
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
    return {
      root,
      update,
      activity,
      feet: legs.map((l) => l.foot),
      state,
      dispose() {
        activity?.dispose()
        mixer.stopAllAction()
        mixer.uncacheRoot(root)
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
