import { Quaternion, Vector3 } from 'three'
import type { Drive } from './drive'
import {
  foot,
  orient,
  place,
  release,
  restep,
  settle,
  shoe,
  swap,
  clear,
} from './feet'
import { forward, placed, type Skeleton } from './library'
import { horizons, size, type Database, type Feature } from './search'

export interface Options {
  // 探し直す間隔（秒）と、今の収録を続けるときに有利にする割合。
  interval: number
  keep: number
  // 操作の位置へ寄せる時間（秒）と、寄せる速さの上限（m/s）。
  pull: number
  chase: number
  // つなぎ目の差が半分になる時間（秒）。
  half: number
  rate: [number, number]
  stride: [number, number]
  // 速さの合わない収録を使うときの不利。
  price: number
  // 後ろの足を離す、腰の下がり（m）。
  sink: number
  // 着いた足の脚をどこまで伸ばすか（脚の長さに対する比）。
  extend: number
}
export const defaults: Options = {
  interval: 0.12,
  keep: 0.75,
  pull: 0.3,
  chase: 0.3,
  half: 0.09,
  rate: [0.9, 1.15],
  stride: [0.8, 1.25],
  price: 40,
  sink: 0.025,
  extend: 0.99,
}

export interface Input {
  x: number
  y: number
  z: number
  target: { x: number; z: number }
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const smoothstep = (v: number, a: number, b: number) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
// 発進と旋回の収録は遅いので、操作の軌道を縮めたものでも探す。
const scales = [1, 0.85, 0.7]

export function body(
  db: Database,
  skeleton: Skeleton,
  drive: Drive,
  options: Partial<Options> = {},
) {
  const o = { ...defaults, ...options }
  const count = skeleton.bones.length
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

  const root = { x: 0, y: 0, z: 0, yaw: 0 }
  const rotations = new Float32Array(count * 4)
  const hips = new Vector3(0, 0.9, 0)
  const feet = [foot(), foot()]
  // 切り替え前との差（回転は軸と角度の積、最後の 3 つは腰の位置）と、その速さ。
  const gap = new Float32Array(count * 3 + 3)
  const slope = new Float32Array(count * 3 + 3)
  const shown = [
    new Float32Array(count * 4 + 3),
    new Float32Array(count * 4 + 3),
  ]
  const source = new Float32Array(count * 4 + 3)
  const ahead = new Float32Array(count * 4 + 3)
  const joints = placed(skeleton)
  const last = { x: 0, z: 0 }
  const late = [0, 0]
  // 踵を上げる角度の上限。
  const tiptoe = 1.05
  let clip = -1,
    at = 0,
    since = Infinity,
    fresh = true,
    rate = 1,
    stride = 1,
    drop = 0,
    // 支えている足が届かなくなりそうなので、浮いた足を早く下ろす。
    hurry = false,
    cost = 0,
    previous: { clip: number; at: number; rate: number } | undefined,
    blend = 1

  function sample(c: number, f: number, out: Float32Array) {
    const { rotations: q, hips: h, frames } = db.clips[c]
    const i = Math.min(frames - 1, Math.floor(f)),
      j = Math.min(frames - 1, i + 1),
      t = clamp(f - i, 0, 1)
    for (let b = 0; b < count; b++) {
      const a = (i * count + b) * 4,
        d = (j * count + b) * 4
      const sign =
        q[a] * q[d] +
          q[a + 1] * q[d + 1] +
          q[a + 2] * q[d + 2] +
          q[a + 3] * q[d + 3] <
        0
          ? -1
          : 1
      let n = 0
      for (let k = 0; k < 4; k++) {
        const v = q[a + k] * (1 - t) + sign * q[d + k] * t
        out[b * 4 + k] = v
        n += v * v
      }
      n = 1 / Math.sqrt(n)
      for (let k = 0; k < 4; k++) out[b * 4 + k] *= n
    }
    for (let k = 0; k < 3; k++)
      out[count * 4 + k] = h[i * 3 + k] * (1 - t) + h[j * 3 + k] * t
    return out
  }

  const qa = new Quaternion(),
    qb = new Quaternion()
  // a を b に対する差として、軸と角度の積で返す。
  function difference(
    a: Float32Array,
    b: Float32Array,
    k: number,
    out: number[],
  ) {
    qa.fromArray(a, k).multiply(qb.fromArray(b, k).invert())
    if (qa.w < 0) qa.set(-qa.x, -qa.y, -qa.z, -qa.w)
    const n = Math.hypot(qa.x, qa.y, qa.z)
    const s = n > 1e-7 ? (2 * Math.atan2(n, qa.w)) / n : 2
    out[0] = qa.x * s
    out[1] = qa.y * s
    out[2] = qa.z * s
  }

  function change(c: number, f: number, dt: number) {
    const [now, before] = shown
    sample(c, f, source)
    sample(c, f + dt * db.clips[c].fps, ahead)
    const a = [0, 0, 0],
      v = [0, 0, 0],
      w = [0, 0, 0]
    for (let b = 0; b < count; b++) {
      difference(now, source, b * 4, a)
      difference(now, before, b * 4, v)
      difference(ahead, source, b * 4, w)
      for (let k = 0; k < 3; k++) {
        gap[b * 3 + k] = a[k]
        slope[b * 3 + k] = clamp((v[k] - w[k]) / dt, -12, 12)
      }
    }
    for (let k = 0; k < 3; k++) {
      const i = count * 4 + k
      gap[count * 3 + k] = now[i] - source[i]
      slope[count * 3 + k] = clamp(
        (now[i] - before[i] - ahead[i] + source[i]) / dt,
        -2,
        2,
      )
    }
  }

  function ask(input: Input) {
    const { x, z } = input.target
    const sin = Math.sin(root.yaw),
      cos = Math.cos(root.yaw)
    const build = (scale: number, side: number) => {
      const q: Feature = new Float32Array(size)
      const turning = drive.state.turn
      if (turning && side) turning.angle = side * Math.abs(turning.angle)
      const path = drive.predict(x, z, horizons)
      path.forEach((p, i) => {
        const dx = (input.x + p.x - root.x) * scale,
          dz = (input.z + p.z - root.z) * scale,
          turn = wrap(p.yaw - root.yaw)
        q[i * 4] = dx * cos - dz * sin
        q[i * 4 + 1] = dz * cos + dx * sin
        q[i * 4 + 2] = Math.sin(turn)
        q[i * 4 + 3] = Math.cos(turn)
      })
      return q
    }
    const { turn } = drive.state
    // 真後ろへ向き直るときは、どちらへ回ってもよい。収録に合うほうを選ぶ。
    const free = turn && turn.time < 0.04 && Math.abs(turn.angle) > 2.6
    const sides = free ? [1, -1] : [0]
    const moving = Math.hypot(x, z) > 0.1 || Math.hypot(drive.x, drive.z) > 0.3
    const sizes = moving ? scales : [1]
    const queries = sides.flatMap((side) =>
      sizes.map((scale) => build(scale, side)),
    )
    const pose = clip < 0 ? standing() : db.feature(clip, Math.round(at))
    for (const q of queries)
      q.set(pose.subarray(horizons.length * 4), horizons.length * 4)
    const found = db.search(
      queries,
      clip < 0 ? undefined : { clip, frame: at },
      o.keep,
      sides.flatMap(() => sizes.map((scale) => o.price * (1 - scale) ** 2)),
      posed,
    )
    if (free && turn)
      turn.angle =
        sides[Math.floor(found.variant / sizes.length)] * Math.abs(turn.angle)
    cost = found.cost
    return found
  }

  function staying(c: number, f: number) {
    const { x, z, frames, fps } = db.clips[c]
    const a = Math.floor(f),
      b = Math.min(frames - 1, a + fps)
    return Math.hypot(x[b] - x[a], z[b] - z[a]) < 0.12
  }

  // その場に立ったままの収録。
  const stands = db.clips.flatMap((c, i) => {
    const wide = (a: Float32Array) => Math.max(...a) - Math.min(...a)
    return c.frames > 90 &&
      wide(c.x) < 0.3 &&
      wide(c.z) < 0.3 &&
      wide(c.yaw) < 0.7
      ? [i]
      : []
  })
  const recent: string[] = []
  // 腰に手を当てるなど、手が下りていない立ち姿には、止まりきってからだけ移る。
  const hands = ['hand_r', 'hand_l'].map(index)
  const posed = new Set(
    stands.filter((c) => {
      const { rotations: q, hips: h, frames } = db.clips[c]
      for (let f = 0; f < frames; f += 5) {
        forward(
          skeleton,
          q,
          f * count * 4,
          { x: h[f * 3], y: h[f * 3 + 1], z: h[f * 3 + 2] },
          joints,
        )
        const p = joints.position
        if (hands.some((j) => p[j].y > p[0].y + 0.02 || p[j].z < p[0].z - 0.12))
          return true
      }
      return false
    }),
  )

  // 立っている収録が終わったら、少し前に使ったものを避けて、姿勢の近いものへ移る。
  function next() {
    const pose = db.feature(
      clip,
      Math.min(db.clips[clip].frames - 12, Math.round(at)),
    )
    const { id } = db.clips[clip]
    if (!recent.includes(id)) recent.push(id)
    let best = -1,
      least = Infinity
    for (const c of stands) {
      if (recent.includes(db.clips[c].id)) continue
      const d = db.compare(c, 1, pose)
      if (d < least) [best, least] = [c, d]
    }
    if (best < 0) best = stands[0]
    recent.push(db.clips[best].id)
    if (recent.length > new Set(stands.map((c) => db.clips[c].id)).size / 2)
      recent.shift()
    cost = least
    return { clip: best, frame: 1 }
  }

  function standing() {
    const q: Feature = new Float32Array(size)
    const from = horizons.length * 4
    q.set([-0.1, shoe.ankle, 0, 0.1, shoe.ankle, 0], from)
    return q
  }

  const world = [new Vector3(), new Vector3()]
  const spin = new Quaternion(),
    heading = new Quaternion(),
    up = new Vector3(0, 1, 0)

  function advance(input: Input, dt: number) {
    const changed =
      Math.hypot(input.target.x - last.x, input.target.z - last.z) > 0.3
    last.x = input.target.x
    last.z = input.target.z
    const reset = fresh || Math.hypot(input.x - root.x, input.z - root.z) > 1.5
    if (reset) {
      root.x = input.x
      root.z = input.z
      root.yaw = drive.heading
      clip = -1
      gap.fill(0)
      slope.fill(0)
      drop = 0
      rate = stride = blend = 1
      previous = undefined
      hurry = false
      late.fill(0)
      recent.length = 0
    }
    since += dt
    const over = clip >= 0 && at > db.clips[clip].frames - 4
    // 立っている間は、いちばん近いコマに戻し続けると止まって見えるので、流したままにする。
    const stopped =
      Math.hypot(input.target.x, input.target.z, drive.x, drive.z) < 0.05
    const resting = clip >= 0 && stopped && staying(clip, at)
    if (clip < 0 || changed || over || (since >= o.interval && !resting)) {
      since = 0
      const found = resting && over && stands.length ? next() : ask(input)
      if (found.clip !== clip || Math.abs(found.frame - at) > 2.5) {
        if (clip >= 0) {
          previous = { clip, at, rate }
          blend = 0
          change(found.clip, found.frame, dt)
        }
        clip = found.clip
        at = found.frame
      }
    }
    const { x, z, yaw, fps, frames } = db.clips[clip]
    // 半秒先までに進みたい距離と、収録が進む距離の比を、再生の速さと歩幅に分ける。
    const [future] = drive.predict(input.target.x, input.target.z, [0.4])
    const f0 = Math.floor(at),
      f1 = Math.min(frames - 1, f0 + Math.round(0.4 * fps))
    const cx = x[f1] - x[f0],
      cz = z[f1] - z[f0],
      reach = Math.hypot(cx, cz)
    const spinning = root.yaw - yaw[f0]
    const wx = cx * Math.cos(spinning) + cz * Math.sin(spinning),
      wz = cz * Math.cos(spinning) - cx * Math.sin(spinning)
    const need =
      reach > 0.05
        ? ((input.x + future.x - root.x) * wx +
            (input.z + future.z - root.z) * wz) /
          reach
        : 0
    const ratio =
      reach > 0.05 ? clamp((need + 0.06) / (reach + 0.06), 0.5, 1.6) : 1
    const tempo = clamp(Math.sqrt(ratio), ...o.rate)
    const k = 1 - Math.exp(-dt / 0.1)
    rate += (tempo - rate) * k
    stride += (clamp(ratio / rate, ...o.stride) - stride) * k

    const from = at
    at = Math.min(frames - 1.001, at + dt * fps * rate)
    const read = (a: Float32Array, f: number) => {
      const i = Math.floor(f)
      return a[i] + (a[Math.min(frames - 1, i + 1)] - a[i]) * (f - i)
    }
    if (!reset) {
      const local = root.yaw - read(yaw, from)
      const dx = (read(x, at) - read(x, from)) * stride,
        dz = (read(z, at) - read(z, from)) * stride
      root.x += dx * Math.cos(local) + dz * Math.sin(local)
      root.z += dz * Math.cos(local) - dx * Math.sin(local)
      root.yaw += read(yaw, at) - read(yaw, from)
      // 両足が着いている間に寄せると、脚だけが引っ張られる。
      const free = feet[0].planted && feet[1].planted ? 0.35 : 1
      const gone = Math.hypot(input.x - root.x, input.z - root.z)
      // 速く寄せると足が追いつかず、体の後ろにばかり着いて、遅れが増え続ける。
      const pull = Math.min(
        1 - Math.exp((-dt * free) / o.pull),
        gone ? (o.chase * dt) / gone : 1,
      )
      root.x += (input.x - root.x) * pull
      root.z += (input.z - root.z) * pull
      root.yaw += wrap(drive.heading - root.yaw) * pull * 0.8
    }
    root.y = input.y

    sample(clip, at, source)
    const y = (2 * Math.LN2) / o.half,
      decay = Math.exp(-y * dt)
    for (let i = 0; i < gap.length; i++) {
      const j = slope[i] + gap[i] * y
      gap[i] = decay * (gap[i] + j * dt)
      slope[i] = decay * (slope[i] - j * y * dt)
    }
    blend = Math.min(1, blend + dt / (o.half * 3))
    for (let b = 0; b < count; b++) {
      const gx = gap[b * 3],
        gy = gap[b * 3 + 1],
        gz = gap[b * 3 + 2],
        n = Math.hypot(gx, gy, gz)
      const s = n > 1e-7 ? Math.sin(n / 2) / n : 0.5
      qa.set(gx * s, gy * s, gz * s, Math.cos(n / 2))
        .multiply(qb.fromArray(source, b * 4))
        .normalize()
        .toArray(rotations, b * 4)
    }
    hips.set(
      source[count * 4] + gap[count * 3],
      source[count * 4 + 1] + gap[count * 3 + 1],
      source[count * 4 + 2] + gap[count * 3 + 2],
    )
    const [now, before] = shown
    before.set(now)
    now.set(rotations)
    hips.toArray(now, count * 4)
    if (reset) before.set(now)
    fresh = false
    return reset
  }

  const hip = new Vector3(),
    knee = new Vector3(),
    ankle = new Vector3(),
    pole = new Vector3(),
    span = new Vector3(),
    relative = new Quaternion(),
    shin = new Quaternion(),
    inverse = new Quaternion()

  // 足を床に留め、脚を合わせ直す。
  function pin(dt: number, reset: boolean) {
    forward(skeleton, rotations, 0, hips, joints)
    heading.setFromAxisAngle(up, root.yaw)
    const { contact, frames, fps, x, z, yaw } = db.clips[clip]
    const f = Math.min(frames - 1, Math.round(at))
    // 歩幅の倍率は、進む向きにだけ掛ける。
    const g = Math.min(frames - 1, f + 3),
      e = Math.max(0, f - 3)
    const vx = ((x[g] - x[e]) * fps) / (g - e),
      vz = ((z[g] - z[e]) * fps) / (g - e),
      v = Math.hypot(vx, vz)
    const c = Math.cos(yaw[f]),
      s = Math.sin(yaw[f])
    const ux = v ? (vx * c - vz * s) / v : 0,
      uz = v ? (vz * c + vx * s) / v : 0
    const extra = (stride - 1) * smoothstep(v, 0.2, 0.6)
    if (reset) feet.forEach(clear)
    limbs.forEach((limb, i) => {
      let n = f
      const { early, step, planted } = feet[i]
      // 早く離した足は、収録で着いている間を飛ばして、その次に着くところを見る。
      if (early || step || (hurry && !planted))
        while (n < frames - 1 && contact[i][n]) n++
      while (n < frames - 1 && !contact[i][n]) n++
      // 踏み直すときと早く下ろすときは、体の前の、次に着く位置へ踏み出す。
      const ahead = !planted && v > 0.4 && (step > 0 || hurry)
      const p = ahead
        ? knee.fromArray(db.feet[clip], n * 6 + i * 3).setY(shoe.ankle)
        : joints.position[limb.foot]
      const along = (p.x - hips.x) * ux + (p.z - hips.z) * uz
      world[i]
        .set(p.x + ux * along * extra, p.y, p.z + uz * along * extra)
        .applyQuaternion(heading)
      world[i].x += root.x
      world[i].y += root.y
      world[i].z += root.z
      if (ahead) spin.copy(heading)
      else spin.multiplyQuaternions(heading, joints.rotation[limb.foot])
      // 歩いている間は、もう片方が着くまで床の足を離さない。
      late[i] = contact[i][f] || !feet[i].planted ? 0 : late[i] + dt
      const wait = !feet[1 - i].planted && late[i] < 0.4
      place(
        feet[i],
        world[i],
        spin,
        contact[i][f] === 1 || hurry || step > 0 || (planted && wait),
        hurry ? 0.05 : Math.max(feet[i].step, (n - f) / fps / rate),
        hurry,
        ahead,
        root.y,
        dt,
      )
    })
    // 体から離れすぎた足は、もう片方が着いているときに踏み直す。
    const strain = feet.map((p, i) =>
      p.planted
        ? Math.hypot(p.position.x - world[i].x, p.position.z - world[i].z)
        : 0,
    )
    for (const [i, p] of feet.entries()) {
      if (
        strain[i] > 0.2 &&
        feet[1 - i].planted &&
        strain[i] >= strain[1 - i] &&
        p.held > 0.1
      ) {
        release(p, restep)
        p.forced++
      }
    }
    // 着いた足が届くところまで腰を下げる。後ろの足は先に踵を上げ、それでも腰が
    // 沈むなら、もう片方が着いているときに離す。
    let low = 0
    limbs.forEach((limb, i) => {
      const p = feet[i]
      hip.copy(joints.position[limb.thigh]).applyQuaternion(heading)
      hip.x += root.x
      hip.y += root.y
      hip.z += root.z
      const limit = full * o.extend
      if (!p.planted) return
      const behind =
        (hip.x - p.position.x) * Math.sin(p.yaw) +
        (hip.z - p.position.z) * Math.cos(p.yaw)
      if (behind > 0.05 && p.pitch >= 0 && hip.distanceTo(p.position) > limit) {
        swap(p, shoe.ball)
        const start = p.pitch
        const most = Math.max(
          start,
          Math.min(start + 9 * dt, tiptoe * smoothstep(behind, 0.05, 0.25)),
        )
        let a = start,
          b = most
        for (let n = 0; n < 8; n++) {
          p.pitch = (a + b) / 2
          settle(p)
          if (hip.distanceTo(p.position) > limit) a = p.pitch
          else b = p.pitch
        }
        p.pitch = b
        settle(p)
      }
      const flat = (hip.x - p.position.x) ** 2 + (hip.z - p.position.z) ** 2
      const need =
        p.position.y + Math.sqrt(Math.max(0.25, limit * limit - flat)) - hip.y
      if (need < -o.sink && feet[1 - i].planted && p.held > 0.08) {
        // 収録でももうすぐ離れるなら、そのまま振り出しに入る。まだ先なら踏み直す。
        const soon = !contact[i][Math.min(frames - 1, f + 5)]
        if (behind > 0.15 && soon) {
          release(p)
          p.early = true
        } else {
          release(p, restep)
          p.forced++
        }
        return
      }
      low = Math.min(low, need)
    })
    // 支えている足に届かないときは、足を引きずらず、体を引き留める。
    const most = 0.06
    hurry = low < -0.7 * most && feet[0].planted !== feet[1].planted
    if (low < -most) {
      limbs.forEach((limb, i) => {
        const p = feet[i]
        if (!p.planted) return
        hip.copy(joints.position[limb.thigh]).applyQuaternion(heading)
        const dx = hip.x + root.x - p.position.x,
          dz = hip.z + root.z - p.position.z,
          down = hip.y + root.y - most - p.position.y
        const far = Math.hypot(dx, dz),
          near = Math.sqrt(Math.max(0.01, (full * o.extend) ** 2 - down * down))
        if (far <= near) return
        root.x -= dx * (1 - near / far)
        root.z -= dz * (1 - near / far)
      })
      low = -most
    }
    if (reset) drop = low
    else if (low < drop) drop = low
    else drop += (low - drop) * (1 - Math.exp(-dt / 0.09))
    hips.y += drop
    limbs.forEach((limb, i) => {
      const p = feet[i]
      const pelvis = joints.rotation[0]
      hip.copy(joints.position[limb.thigh])
      hip.y += drop
      // 根から見た足首。
      ankle.set(
        p.position.x - root.x,
        p.position.y - root.y,
        p.position.z - root.z,
      )
      ankle.applyQuaternion(inverse.copy(heading).invert())
      // 膝の向きは、収録で膝が曲がっている向きに合わせる。膝の位置から決めると、足を
      // 留めた分だけ脚が傾いたときに、膝が後ろへ折れる。
      span
        .subVectors(joints.position[limb.foot], joints.position[limb.thigh])
        .normalize()
      pole.subVectors(joints.position[limb.calf], joints.position[limb.thigh])
      pole.addScaledVector(span, -pole.dot(span))
      const fore = knee.set(0, 0, 1).applyQuaternion(pelvis)
      pole.addScaledVector(fore, 0.06 + Math.max(0, -pole.dot(fore)))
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
      qa.copy(pelvis)
        .invert()
        .multiply(relative)
        .toArray(rotations, limb.thigh * 4)
      span.multiplyScalar(d).sub(knee).normalize()
      shin.setFromUnitVectors(limb.shin, span)
      qa.copy(relative)
        .invert()
        .multiply(shin)
        .toArray(rotations, limb.calf * 4)
      orient(p, spin).premultiply(inverse)
      qa.copy(shin)
        .invert()
        .multiply(spin)
        .toArray(rotations, limb.foot * 4)
    })
  }

  return {
    root,
    rotations,
    hips,
    feet,
    advance,
    pin,
    get info() {
      return {
        id: db.clips[clip].id,
        mirrored: db.clips[clip].mirrored,
        time: at / db.clips[clip].fps,
        rate,
        stride,
        cost,
        drop,
        blend,
        previous,
      }
    },
  }
}
