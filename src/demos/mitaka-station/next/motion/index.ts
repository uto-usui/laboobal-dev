import { Euler, Quaternion, Vector3, type Bone, type SkinnedMesh } from 'three'
import type { HeroOptions, Motion, Rig } from '../hero'
import type { Clip, Frame } from '../types'
import { body, type Shown } from './body'
import { drive, type Drive } from './drive'
import { inertia } from './ease'
import { handoff, resume, unflip } from './handoff'
import { legs } from './legs'
import {
  decode,
  forward,
  placed,
  twins,
  type Info,
  type Skeleton,
} from './library'
import { plant } from './plant'
import { database } from './search'
import { watcher } from './watch'
import { Spring } from '../../control'
import { displaced } from '../../gait'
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
// free までは変えず、それを超えた分を most に近づくように縮める。
const soften = (v: number, [free, most]: readonly [number, number]) => {
  const over = Math.abs(v) - free
  if (over <= 0) return v
  const room = most - free
  return Math.sign(v) * (free + (room * over) / (room + over))
}
// 眼球の中心から瞳までの長さ（m）。
const eyeball = 0.011
// 視線を移すときに目が回る速さの上限（ラジアン/秒）。
const saccade = 10.5
// 頭の上向き、下向き、横への傾きを抑える範囲（ラジアン）。
const nod = { up: [0.07, 0.2], down: [0.12, 0.32], tilt: [0.07, 0.2] } as const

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
  const trunk = ['pelvis', 'spine_01', 'spine_02', 'spine_03'].map((n) =>
    skeleton.bones.indexOf(n),
  )
  const elbows = ['lowerarm_r', 'lowerarm_l'].map((n) =>
    skeleton.bones.indexOf(n),
  )
  const twin = twins(skeleton.bones)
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
  // 画面に出している足首。
  const ankles = [0, 1].map(() => ({
    place: new Vector3(),
    turn: new Quaternion(),
  }))
  const ease = inertia(count, 0.09)
  // 今の足運びへ移ったときの、根・足首・つま先の差。
  const shift = { x: 0, z: 0, yaw: 0 }
  const reach = [0, 1].map(() => ({
    turn: new Quaternion(),
    toe: 0,
    // 階段で合わせ直す前のつま先。
    last: 0,
  }))
  const watch = watcher()
  // 電車を見る割合と、目、頭、肩、腰の向き。あとのものほど遅れて付いていく。
  const heed = new Spring(),
    aim = { eyes: new Spring(), head: new Spring() },
    follow = { chest: new Spring(), hips: new Spring() }
  const joints = placed(skeleton)
  const heading = new Quaternion(),
    inverse = new Quaternion(),
    spin = new Quaternion(),
    still = new Quaternion(),
    up = new Vector3(0, 1, 0),
    ankle = new Vector3(),
    tip = new Euler()
  let matching = false,
    // 切り替えてからの秒数。階段で足を合わせ直すときにも 0 に戻す。
    since = Infinity,
    // 収録から今の足運びへ移ってからの秒数。
    gone = Infinity,
    // 走りや斜面を終えてからの秒数。
    calm = Infinity,
    look = 0,
    turning = 0,
    glance = 0,
    left: Clip | null = null,
    ready = false,
    climbing = false,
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
      mark(rig)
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
    gone += dt
    const jumped = displaced(state, frame.x, frame.z, dt)
    // 移動する前の姿勢から収録を始めないように、着いてから待つ。
    if (jumped) calm = 0

    let started = false
    if (matching && (busy || jumped)) {
      matching = false
      started = true
      since = gone = 0
      left = clip()
      if (!jumped) handoff(state, person.feet, person.root.y)
    }
    // 階段の足運びは、どの段にどちらの足を置くかが位置だけで決まる。
    // 途中で動きを減らす設定になっても、合わせた足のまま階段を終える。
    const stairs =
      Boolean(frame.ramp && !frame.ramp.belt) &&
      ((climbing && !jumped) || !control.reduced)
    // 曲がるときの体の傾きまで逆になるので、平地の走りでは反転したままにしない。
    const upright =
      rig.flipped &&
      !stairs &&
      !jumped &&
      (goal > running || speed > running || control.reduced)
    if (upright) unflip(state)
    if (upright || jumped || matching) rig.flipped = false
    if (!matching) resume(state, dt)
    const before = state.legs.map((leg) => [leg.worldX, leg.worldZ])
    actor.update(
      frame.x,
      frame.y,
      frame.z,
      frame.heading,
      dt,
      frame.ramp ?? undefined,
      frame.travel,
    )
    // 入るときや上り下りを変えるときに、画面の足と合うほうを選ぶ。
    const leap = state.legs.some(
      (leg, i) =>
        Math.hypot(leg.worldX - before[i][0], leg.worldZ - before[i][1]) >
        0.1 + 3 * state.speed * dt,
    )
    const align = stairs && !jumped && (!climbing || leap)
    // 平地では足を留める処理が引き継ぐ。それが無いところでは、床に残した足を離す。
    const loose = climbing && !stairs && (frame.ramp || control.reduced)
    climbing = stairs
    if (align) rig.flipped = crossed(rig, frame.heading)
    if (rig.flipped) flip(rig)
    read(swap(plain), {
      x: frame.x,
      y: frame.y,
      z: frame.z,
      yaw: frame.heading,
    })
    if (align || ((upright || loose) && !started)) {
      since = 0
      started = true
    }
    if (jumped) {
      since = gone = Infinity
      hold.reset()
    } else if (started) leave(actor.feet, rig, upright)
    if (align) {
      hold.align(ankles.map((a, i) => ({ ...a, planted: planted[i] })))
      reach.forEach((r, i) => {
        r.last = toes[i]
      })
    }
    if (!matching && !busy && calm > 0.3 && since > fade) {
      matching = true
      rig.flipped = false
      since = 0
      person.enter(shown[0], shown[1], planted, dt)
    }
    if (matching) person.select(frame, dt)
    return {
      current: matching ? clip() : null,
      previous: matching ? person.info.previous : gone < fade ? left : null,
      blend: matching ? person.info.blend : Math.min(1, gone / fade),
      fallback: !matching,
    }
  }

  const stances = (rig: Rig) => {
    const [right, left] = rig.actor.state.legs
    return rig.flipped ? [left, right] : [right, left]
  }
  // 左右反転したほうが、画面に出している足に近いか。
  function crossed(rig: Rig, yaw: number) {
    const { feet, state, root } = rig.actor
    const at = feet.map((f) => f.getWorldPosition(new Vector3()))
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw)
    const cost = (swapped: boolean) =>
      ankles.reduce((sum, { place }, i) => {
        const k = swapped ? 1 - i : i
        ankle.copy(at[k])
        if (swapped) {
          const { x, z } = root.position
          const side = (ankle.x - x) * cos - (ankle.z - z) * sin
          ankle.x -= 2 * side * cos
          ankle.z += 2 * side * sin
        }
        const same = state.legs[k].planted === planted[i]
        return (
          sum +
          ankle.distanceTo(place) * (planted[i] ? 2 : 1) +
          (same ? 0 : 0.15)
        )
      }, 0)
    return cost(true) < cost(false)
  }
  // 今の足運びの姿勢を左右反転する。
  function flip(rig: Rig) {
    const turns = bones.map((b) => b.quaternion.clone())
    bones.forEach((b, i) => {
      b.quaternion.copy(turns[twin[i]])
      b.quaternion.y *= -1
      b.quaternion.z *= -1
    })
    bones[0].position.x *= -1
    const [right, left] = [0, 1].map((i) => toe(rig, i).rotation)
    ;[right.x, left.x] = [left.x, right.x]
  }

  // 画面に出していた姿勢と、今の足運びの姿勢の差を取る。
  function leave(ends: readonly Bone[], rig: Rig, turned: boolean) {
    const [now, before] = shown
    const [next, last] = plain
    // 階段に入ると今の足運びの位相が飛ぶので、飛んだあとの姿勢だけを見る。
    const from = control.state.ramp || turned ? next : last
    ease.start(now.pose, before.pose, from.pose, next.pose, dt)
    shift.x = now.root.x - last.root.x
    shift.z = now.root.z - last.root.z
    shift.yaw = wrap(now.root.yaw - last.root.yaw)
    reach.forEach((r, i) => {
      const last = ankles[i]
      ends[i].getWorldPosition(ankle)
      ends[i].getWorldQuaternion(spin)
      const { planted: down, swing } = stances(rig)[i]
      hold.start(i, ankle.subVectors(last.place, ankle), down ? 0 : swing)
      r.turn.copy(last.turn).multiply(spin.invert())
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
  function gaze(frame: Frame, rig: Rig) {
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
    if (!matching) {
      watch.reset()
      for (const s of [heed, follow.chest, follow.hips]) s.reset()
      glance = 0
      return
    }
    const facing = level()
    regard(frame, rig, facing, goal)
    for (const [k, part] of [0.55, 0.45].entries()) {
      const at = necks[k] * 4
      spin
        .fromArray(person.rotations, at)
        .multiply(still.setFromAxisAngle(up, look * part))
        .toArray(person.rotations, at)
    }
  }

  // 収録には、理由なく空や足元を見続けるところがある。左右の見回しは残す。
  function level() {
    const { rotations } = person
    const { x, y, z } = person.hips
    forward(skeleton, rotations, 0, { x, y, z }, joints)
    const [neck, head] = necks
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

  // 立っている間、横を通る電車を目で追う。facing は収録の頭の左右の向き。
  function regard(frame: Frame, rig: Rig, facing: number, goal: number) {
    const standing = goal < 0.1 && Math.hypot(frame.vx, frame.vz) < 0.3
    const seen = standing
      ? watch.look(frame.time, person.root, person.root.yaw, dt)
      : undefined
    if (!standing) watch.reset()
    if (heed.value < 0.01 && seen) {
      aim.eyes.reset(facing)
      aim.head.reset(facing)
    }
    const amount = heed.follow(seen ? 1 : 0, standing ? 5 : 9, dt)
    const { chest, hips } = follow
    chest.follow(seen ? 0.3 * seen.head : 0, 4, dt)
    hips.follow(seen ? 0.07 * seen.head : 0, 2.8, dt)
    if (seen) {
      aim.eyes.follow(seen.eyes, 45, dt)
      aim.head.follow(seen.head, 8, dt)
    }
    if (
      amount < 0.001 &&
      Math.abs(chest.value) + Math.abs(hips.value) < 0.001
    ) {
      glance = 0
      return
    }
    const head = amount * wrap(aim.head.value - facing)
    const { rotations } = person
    const { x, y, z } = person.hips
    forward(skeleton, rotations, 0, { x, y, z }, joints)
    // 骨ごとに、体の縦の軸まわりに合わせて何ラジアン回すか。
    const turns = new Map([
      [trunk[0], hips.value],
      [trunk[1], hips.value + 0.4 * chest.value],
      [trunk[2], hips.value + 0.7 * chest.value],
      [trunk[3], hips.value + chest.value],
      [necks[0], (hips.value + chest.value + head) / 2],
      [necks[1], head],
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
    if (!rig.gaze) return
    const turned =
      amount * clamp(wrap(aim.eyes.value - facing - head), -0.5, 0.5)
    glance += clamp(turned - glance, -saccade * dt, saccade * dt)
    rig.gaze.x += eyeball * Math.sin(glance)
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
      stances(rig).forEach((leg, i) => {
        planted[i] = leg.planted
      })
      const steady = control.reduced || Boolean(frame.ramp)
      if (since < fade || !steady || rig.flipped || hold.busy())
        settle(frame, rig, root)
      else hold.reset()
      read(swap(shown), root)
    }
    mark(rig)
    return [planted[0], planted[1]]
  }
  function mark(rig: Rig) {
    rig.actor.feet.forEach((f, i) => {
      toes[i] = toe(rig, i).rotation.x
      f.getWorldPosition(ankles[i].place)
      f.getWorldQuaternion(ankles[i].turn)
    })
  }

  // 今の足運びの姿勢に、切り替えの残りと、足を床に留める補正を加える。
  function settle(frame: Frame, rig: Rig, root: Shown['root']) {
    const left = 1 - smooth(clamp(since / fade, 0, 1))
    const { actor } = rig
    const ends = actor.feet.map((f) => ({
      place: f.getWorldPosition(new Vector3()),
      turn: f.getWorldQuaternion(new Quaternion()),
    }))
    // passenger.ts は、階段に入ってから 0.22 秒かけて足首を段まで寄せる。その間に
    // 着いた足が滑らないように、寄せ終わる場所を足運びの計算から読む。
    if (climbing && since < 0.3) {
      const early = 1 - smooth(clamp((since - 0.22) / 0.08, 0, 1))
      const sin = Math.sin(root.yaw),
        cos = Math.cos(root.yaw)
      stances(rig).forEach((leg, i) => {
        const side = rig.flipped ? -leg.x : leg.x
        ankle.set(
          root.x + side * cos + leg.z * sin,
          root.y + leg.y,
          root.z + leg.z * cos - side * sin,
        )
        ends[i].place.lerp(ankle, early)
      })
    }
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
    const { sink, raise, follow, ...held } = hold.step(
      ends,
      stances(rig),
      joints,
      root,
      heading,
      frame.y,
      !frame.ramp && (!control.reduced || since < fade)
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
      const { rotation } = toe(rig, i)
      if (follow[i] < 1)
        rotation.x = reach[i].last + (rotation.x - reach[i].last) * follow[i]
      else
        rotation.x += reach[i].toe * quick - raise[i] * (planted[i] ? 1 : 0.35)
    }
    crease(bends)
  }

  return { select, blend, look: gaze, pin }
}
