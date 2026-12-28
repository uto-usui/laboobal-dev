import { Quaternion, Vector3, type Bone, type SkinnedMesh } from 'three'
import type { HeroOptions, Motion, Rig } from '../hero'
import type { Clip, Frame } from '../types'
import { body, type Shown } from './body'
import { drive, type Drive } from './drive'
import { inertia } from './ease'
import { gazer } from './gaze'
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
import { shoe } from './feet'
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
// 眼球の中心から瞳までの長さ（m）。
const eyeball = 0.011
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

const spring = () => ({ value: 0, speed: 0 })
function follow(s: ReturnType<typeof spring>, goal: number, rate: number) {
  const far = s.value - goal,
    c = s.speed + rate * far,
    decay = Math.exp(-rate * dt)
  s.speed = (s.speed - rate * c * dt) * decay
  s.value = goal + (far + c * dt) * decay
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
  // 階段の途中で止まったときに、体を足の上へ移す量と、靴底を平らにする割合。
  const perch = { x: spring(), y: spring(), z: spring(), flat: spring() }
  const clear = () => {
    for (const s of Object.values(perch)) s.value = s.speed = 0
  }
  const watch = watcher()
  const eyes = gazer(skeleton)
  const joints = placed(skeleton)
  const heading = new Quaternion(),
    inverse = new Quaternion(),
    spin = new Quaternion(),
    still = new Quaternion(),
    up = new Vector3(0, 1, 0),
    ankle = new Vector3()
  let matching = false,
    // 切り替えてからの秒数。階段で足を合わせ直すときにも 0 に戻す。
    since = Infinity,
    // 収録から今の足運びへ移ってからの秒数。
    gone = Infinity,
    // 走りや斜面を終えてからの秒数。
    calm = Infinity,
    look = 0,
    turning = 0,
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
      clear()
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
      // 体を足の上へ移した高さが残っていたら、腰の位置に移して、実際の床から始める。
      for (const { root, pose } of shown) {
        pose[count * 4 + 1] += root.y - frame.y
        root.y = frame.y
      }
      clear()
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
    shift.x = now.root.x - last.root.x - perch.x.value
    shift.z = now.root.z - last.root.z - perch.z.value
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
      eyes.reset()
      return
    }
    // 立っている間は、横を通る電車を目で追う。
    const standing = goal < 0.1 && Math.hypot(frame.vx, frame.vz) < 0.3
    const facing = eyes.level(person)
    const seen = standing
      ? watch.look(frame.time, person.root, person.root.yaw, dt)
      : undefined
    if (!standing) watch.reset()
    const glance = eyes.regard(person, seen, facing, dt, standing ? 5 : 9)
    if (rig.gaze) rig.gaze.x += eyeball * Math.sin(glance)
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
      stances(rig).forEach((leg, i) => {
        planted[i] = leg.planted
      })
      const steady = control.reduced || Boolean(frame.ramp)
      rise(frame, rig)
      const moved = Object.values(perch).some(
        (s) => Math.abs(s.value) > 1e-4 || Math.abs(s.speed) > 1e-3,
      )
      if (since < fade || !steady || rig.flipped || hold.busy() || moved)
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

  // 階段では、体が段の中心を結ぶ斜めの線の上にあり、足は踏面の中央に着く。止まると体が
  // 足より前や上に残り、踵を上げないと届かない。体のほうを足の上へ移す。
  function rise(frame: Frame, rig: Rig) {
    const { state } = rig.actor
    const still =
      climbing &&
      Math.hypot(frame.target.x, frame.target.z) < 0.1 &&
      state.speed < 0.4
    const [a, b] = state.legs
    // 立ったときの足首は、体の中心より少し後ろにある。
    const ahead = still ? (a.z + b.z) / 2 + 0.05 : 0
    const yaw = frame.heading
    // 歩き出したら早く戻す。残っていると、次の足が着くときに腰が大きく落ちる。
    const rate = still ? 9 : 13
    follow(perch.x, ahead * Math.sin(yaw), rate)
    follow(perch.z, ahead * Math.cos(yaw), rate)
    follow(perch.y, still ? (a.y + b.y) / 2 - shoe.ankle : 0, rate)
    follow(perch.flat, still ? 1 : 0, 14)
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
    const flat = clamp(perch.flat.value, 0, 1)
    if (flat)
      for (const { place, turn } of ends) {
        // つま先側を床に残したまま、踵を下ろす。
        place.add(ankle.set(0, -shoe.ankle, shoe.ball).applyQuaternion(turn))
        turn.slerp(spin.setFromAxisAngle(up, root.yaw), flat)
        place.sub(ankle.set(0, -shoe.ankle, shoe.ball).applyQuaternion(turn))
      }
    root.x += shift.x * left + perch.x.value
    root.y += perch.y.value
    root.z += shift.z * left + perch.z.value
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
    const {
      sink,
      raise,
      follow: near,
      ...held
    } = hold.step(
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
      rotation.x *= 1 - flat
      if (near[i] < 1)
        rotation.x = reach[i].last + (rotation.x - reach[i].last) * near[i]
      else
        rotation.x += reach[i].toe * quick - raise[i] * (planted[i] ? 1 : 0.35)
    }
    crease(bends)
  }

  return { select, blend, look: gaze, pin }
}
