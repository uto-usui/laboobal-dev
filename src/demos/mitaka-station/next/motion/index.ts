import { Quaternion, Vector3, type Bone, type SkinnedMesh } from 'three'
import type { HeroOptions, Motion, Rig } from '../hero'
import type { Clip, Frame } from '../types'
import { body, type Shown } from './body'
import { drive, type Drive } from './drive'
import { inertia } from './ease'
import { orient } from './feet'
import { handoff, resume } from './handoff'
import { legs } from './legs'
import { decode, forward, placed, type Info, type Skeleton } from './library'
import { plant } from './plant'
import { database } from './search'
import info from './matching.json'
import dataUrl from './matching.bin?url'

const dt = 1 / 60
// これより速い操作は走りとして、今の足運びに任せる（m/s）。
const running = 2.6
// 今の足運びへ移ったあと、姿勢の差を消し終えるまでの秒数。
const fade = 0.7

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const smooth = (t: number) => t * t * (3 - 2 * t)

let clips: Promise<ReturnType<typeof decode>> | undefined
async function load() {
  const res = await fetch(dataUrl)
  if (!res.ok) throw Error('収録した動きを読み込めませんでした')
  return decode(await res.arrayBuffer(), info as Info)
}

function rest(bones: Bone[]): Skeleton {
  return {
    bones: info.bones,
    parent: bones.map((b) => bones.indexOf(b.parent as Bone)),
    rest: bones.map((b) => b.position.clone()),
  }
}

export async function setup(): Promise<
  Pick<HeroOptions, 'motion' | 'controller' | 'create'>
> {
  const library = await (clips ??= load())
  let control: Drive | undefined
  let motion: Motion | undefined
  const started = () => {
    if (!motion) throw Error('主人公を作る前に動きが呼ばれました')
    return motion
  }
  return {
    controller(heading) {
      control = drive(heading)
      return control
    },
    create(create) {
      const actor = create()
      const bones = info.bones.map(
        (name) => actor.root.getObjectByName(name) as Bone,
      )
      if (!control) throw Error('操作を先に用意してください')
      motion = connect(library, rest(bones), bones, control)
      return actor
    },
    motion: {
      select: (frame, rig) => started().select(frame, rig),
      blend: (frame, rig) => started().blend(frame, rig),
      look: (frame, rig) => started().look(frame, rig),
      pin: (frame, rig) => started().pin(frame, rig),
    },
  }
}

function connect(
  library: ReturnType<typeof decode>,
  skeleton: Skeleton,
  bones: Bone[],
  control: Drive,
): Motion {
  const count = bones.length
  const person = body(database(library, skeleton), skeleton, control)
  const limbs = legs(skeleton)
  const hold = plant(limbs)
  const necks = ['neck_01', 'head'].map((n) => skeleton.bones.indexOf(n))
  const elbows = ['lowerarm_r', 'lowerarm_l'].map((n) =>
    skeleton.bones.indexOf(n),
  )
  const make = (): Shown => ({
    root: { x: 0, y: 0, z: 0, yaw: 0 },
    pose: new Float32Array(count * 4 + 3),
  })
  // 画面に出した姿勢と、裏で動かしている今の足運びの姿勢。どちらも今と 1 コマ前。
  const shown = [make(), make()],
    plain = [make(), make()]
  const out = make()
  const planted = [true, true]
  const toes = [0, 0]
  const ease = inertia(count, 0.09)
  // 今の足運びへ移ったときの、根・足首・つま先の差。
  const shift = { x: 0, z: 0, yaw: 0 }
  const reach = [0, 1].map(() => ({
    turn: new Quaternion(),
    toe: 0,
  }))
  const joints = placed(skeleton)
  const heading = new Quaternion(),
    inverse = new Quaternion(),
    spin = new Quaternion(),
    still = new Quaternion(),
    up = new Vector3(0, 1, 0),
    ankle = new Vector3()
  let matching = false,
    // 切り替えてからの秒数。
    since = Infinity,
    // 走りや斜面を終えてからの秒数。
    calm = Infinity,
    look = 0,
    turning = 0,
    left: Clip | null = null,
    ready = false,
    folds: { set(v: number): void }[][] | undefined

  const swap = (pair: Shown[]) => {
    pair.reverse()
    return pair[0]
  }
  function read(to: Shown, root: Shown['root']) {
    Object.assign(to.root, root)
    bones.forEach((b, i) => {
      b.quaternion.toArray(to.pose, i * 4)
    })
    bones[0].position.toArray(to.pose, count * 4)
  }
  function morphs(rig: Rig) {
    const find = (name: string) =>
      [...rig.materials.keys()].flatMap((mesh: SkinnedMesh) => {
        const index = mesh.morphTargetDictionary?.[name]
        const values = mesh.morphTargetInfluences
        if (index === undefined || !values) return []
        return { set: (v: number) => void (values[index] = v) }
      })
    return ['Knee_r', 'Knee_l', 'Elbow_r', 'Elbow_l'].map(find)
  }
  const clip = (): Clip => {
    const { id, time, rate, mirrored } = person.info
    return { id, time, rate, mirrored }
  }

  function select(frame: Frame, rig: Rig) {
    const { actor } = rig
    const { state } = actor
    folds ??= morphs(rig)
    if (!ready) {
      for (const pair of [shown, plain])
        for (const one of pair)
          read(one, {
            x: state.x,
            y: actor.root.position.y,
            z: state.z,
            yaw: state.heading,
          })
      ready = true
    }
    const speed = Math.hypot(control.x, control.z)
    const goal = Math.hypot(frame.target.x, frame.target.z)
    const busy =
      Boolean(frame.ramp) ||
      control.reduced ||
      goal > running ||
      speed > running
    control.state.ramp = Boolean(frame.ramp)
    // 走り終えて両足が着くか、歩きが続くまで、収録に戻さない。
    const resting = speed < 0.05 && state.legs.every((leg) => leg.planted)
    const settled = !busy && !control.state.turn && (resting || goal > 0.5)
    calm = settled ? calm + dt : 0
    since += dt
    const jumped = Math.hypot(frame.x - state.x, frame.z - state.z) > 0.8
    // 移動する前の姿勢から収録を始めないように、着いてから待つ。
    if (jumped) calm = 0

    let started = false
    if (matching && (busy || jumped)) {
      matching = false
      started = true
      since = 0
      left = clip()
      if (!jumped) handoff(state, person.feet, person.root.y)
    }
    if (!matching) resume(state, dt)
    actor.update(
      frame.x,
      frame.y,
      frame.z,
      frame.heading,
      dt,
      frame.ramp ?? undefined,
      frame.travel,
    )
    read(swap(plain), {
      x: frame.x,
      y: frame.y,
      z: frame.z,
      yaw: frame.heading,
    })
    if (jumped) {
      since = Infinity
      left = null
      hold.reset()
    } else if (started) leave(actor.feet, rig)
    if (!matching && !busy && calm > 0.3 && since > fade) {
      matching = true
      since = 0
      person.enter(shown[0], shown[1], planted, dt)
    }
    if (matching) person.select(frame, dt)
    return {
      current: matching ? clip() : null,
      previous: matching ? person.info.previous : since < fade ? left : null,
      blend: matching ? person.info.blend : Math.min(1, since / fade),
      fallback: !matching,
    }
  }

  // 画面に出していた姿勢と、今の足運びの姿勢の差を取る。
  function leave(ends: readonly Bone[], rig: Rig) {
    const [now, before] = shown
    const [next, last] = plain
    // 階段に入ると今の足運びの位相が飛ぶので、飛んだあとの姿勢だけを見る。
    const from = control.state.ramp ? next : last
    ease.start(now.pose, before.pose, from.pose, next.pose, dt)
    shift.x = now.root.x - last.root.x
    shift.z = now.root.z - last.root.z
    shift.yaw = wrap(now.root.yaw - last.root.yaw)
    reach.forEach((r, i) => {
      const f = person.feet[i]
      ends[i].getWorldPosition(ankle)
      ends[i].getWorldQuaternion(spin)
      const { planted: down, swing } = rig.actor.state.legs[i]
      hold.start(i, ankle.subVectors(f.position, ankle), down ? 0 : swing)
      orient(f, r.turn).multiply(spin.invert())
      r.toe = toes[i] - toe(rig, i).rotation.x
    })
  }
  const toe = (rig: Rig, i: number) => rig.bones.get(i ? 'ball_l' : 'ball_r')!

  function blend() {
    if (matching) {
      person.mix(dt)
      out.pose.set(person.rotations)
      person.hips.toArray(out.pose, count * 4)
    } else if (since < fade) ease.apply(plain[0].pose, out.pose, dt)
    else out.pose.set(plain[0].pose)
  }

  // 曲がる先へ、体より少し早く顔を向ける。
  function gaze(frame: Frame) {
    const goal = Math.hypot(frame.target.x, frame.target.z)
    const [ahead] = control.predict(frame.target.x, frame.target.z, [0.35])
    const want =
      matching && goal > 0.1
        ? 0.45 * clamp(wrap(ahead.yaw - person.root.yaw), -0.9, 0.9)
        : 0
    const c = turning + 10 * (look - want),
      decay = Math.exp(-10 * dt)
    turning = (turning - 10 * c * dt) * decay
    look = want + (look - want + c * dt) * decay
    if (!matching) return
    for (const [k, part] of [0.55, 0.45].entries()) {
      const at = necks[k] * 4
      spin
        .fromArray(person.rotations, at)
        .multiply(still.setFromAxisAngle(up, look * part))
        .toArray(person.rotations, at)
    }
  }

  function write(rig: Rig, root: Shown['root'], pose: Float32Array) {
    rig.actor.root.position.set(root.x, root.y, root.z)
    rig.actor.root.rotation.y = root.yaw
    bones.forEach((b, i) => {
      b.quaternion.fromArray(pose, i * 4)
    })
    bones[0].position.fromArray(pose, count * 4)
  }
  function crease(bends: number[]) {
    bends.forEach((bend, i) => {
      for (const f of folds![i]) f.set(clamp(bend / 1.2, 0, 1))
      const x = Math.abs(bones[elbows[i]].quaternion.x)
      for (const f of folds![i + 2]) f.set(clamp(0.32 + x * 2, 0, 1))
    })
  }

  function pin(frame: Frame, rig: Rig): readonly [boolean, boolean] {
    if (matching) {
      person.pin(dt)
      const pose = out.pose
      pose.set(person.rotations)
      person.hips.toArray(pose, count * 4)
      write(rig, person.root, pose)
      person.feet.forEach((f, i) => {
        toe(rig, i).rotation.x = -Math.max(0, f.pitch) * (f.planted ? 1 : 0.35)
        planted[i] = f.planted
      })
      crease(person.bends)
      read(swap(shown), person.root)
    } else {
      const root = { ...plain[0].root }
      rig.actor.state.legs.forEach((leg, i) => {
        planted[i] = leg.planted
      })
      const steady = control.reduced || Boolean(frame.ramp)
      if (since < fade || !steady || hold.busy()) settle(frame, rig, root)
      else hold.reset()
      read(swap(shown), root)
    }
    for (const i of [0, 1]) toes[i] = toe(rig, i).rotation.x
    return [planted[0], planted[1]]
  }

  // 今の足運びの姿勢に、切り替えの残りと、足を床に留める補正を加える。
  function settle(frame: Frame, rig: Rig, root: Shown['root']) {
    const left = 1 - smooth(clamp(since / fade, 0, 1))
    const { actor } = rig
    const ends = actor.feet.map((f) => ({
      place: f.getWorldPosition(new Vector3()),
      turn: f.getWorldQuaternion(new Quaternion()),
    }))
    root.x += shift.x * left
    root.z += shift.z * left
    root.yaw += shift.yaw * left
    const { pose } = out
    const [x, y, z] = pose.subarray(count * 4)
    forward(skeleton, pose, 0, { x, y, z }, joints)
    heading.setFromAxisAngle(up, root.yaw)
    inverse.copy(heading).invert()
    const rest = (t: number) => 1 - smooth(clamp(t / 0.3, 0, 1))
    const quick = rest(since)
    ends.forEach((end, i) => {
      end.turn.premultiply(still.identity().slerp(reach[i].turn, quick))
    })
    const { sink, raise, ...held } = hold.step(
      ends,
      actor.state.legs,
      joints,
      root,
      heading,
      frame.y,
      !frame.ramp && !control.reduced
        ? null
        : quick
          ? quick / rest(since - dt)
          : Math.exp(-12 * dt),
      dt,
    )
    pose[count * 4 + 1] += sink
    const bends = ends.map((end, i) => {
      ankle.set(
        end.place.x - root.x,
        end.place.y - root.y,
        end.place.z - root.z,
      )
      ankle.applyQuaternion(inverse)
      end.turn.premultiply(inverse)
      return limbs.solve(i, joints, sink, ankle, end.turn, pose, 0.06 * left)
    })
    write(rig, root, pose)
    for (const i of [0, 1]) {
      planted[i] = held.planted[i]
      toe(rig, i).rotation.x +=
        reach[i].toe * quick - raise[i] * (planted[i] ? 1 : 0.35)
    }
    crease(bends)
  }

  return { select, blend, look: gaze, pin }
}
