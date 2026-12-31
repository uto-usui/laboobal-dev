import { Euler, Quaternion, Vector3 } from 'three'
import { move, type Obstacle, type Walker } from '../../movement'
import type { Drive } from './drive'
import {
  bottom,
  clear,
  foot,
  type Foot,
  middle,
  orient,
  place,
  release,
  restep,
  settle,
  shoe,
  support,
  swap,
  seat,
} from './feet'
import { inertia } from './ease'
import { back, brink, ground, shun } from './ground'
import { legs } from './legs'
import { forward, placed, type Skeleton, type Stand } from './library'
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
  // 下の段へ下りる足に合わせて、着く前に腰を下げる速さの上限（m/s）。
  sag: number
  // 着いた足の脚をどこまで伸ばすか（脚の長さに対する比）。
  extend: number
  // 浮いた足の膝が曲がる速さの上限（ラジアン/秒）。
  flex: number
  // 支えている脚が収録より縮むときに、腰を上げてよい量（m）。
  lift: number
  // 足が着くこれだけ前から、届くように腰を下げ始める（秒）。
  ready: number
  // 着いた足が届いているときに、上げた腰を戻す速さの上限（m/s）。
  lower: number
  // 腰が下がる速さを、1 コマで増やしてよい量（m）。
  plunge: number
  // 下げた腰を戻し始める加速の上限（m/s²）。
  spring: number
  // 収録ごとに違う膝の曲がり方を揃えるときの、支えている脚の長さの目安（脚の長さに対する比）。
  tall: number
  // 支える足が収録と左右逆のまま、これだけ続いたら収録を選び直す（秒）。
  sync: number
  // 立ち姿で踏み替えるときの、両足の横と前後の間隔の上限（m）。
  wide: number
  fore: number
  // 立ち姿で、両足の横の間隔がこれより狭いか、前後を合わせた間隔がこれより
  // 広ければ踏み直す（m）。
  narrow: number
  apart: number
  // 両足が着いて 1 秒を過ぎたあとの、narrow の代わり（m）。間隔は体の向きから測るので、
  // 立っている間に向きが少し変わるだけで、narrow を下回ることがある。
  close: number
  // 立ち姿で踏み直すとき、もう片方もこれより離れていたら続けて踏み直す（m）。
  stray: number
  // 止まってから brief 秒までは、つま先の向きがこれよりずれて着いた足も踏み直す
  // （ラジアン）。feet.ts がずれを 0.6 までに抑えるので、それより小さくする。
  bent: number
  brief: number
  // 止まったあと、片足が着いてからもう片方を踏み直すまでの間（秒）。
  pause: number
  // 止まるときに着く足の、つま先の向きの範囲。体が最後に向く向きから外へ測る（ラジアン）。
  toes: [number, number]
  // 続けて踏み直す 1 歩目で、両足の横と前後の間隔をどこまで開けてよいか（m）。
  far: number
  // 止まるときに、もう片方の靴を横へ避けてよい量（m）。
  reach: number
  // その避ける動きの、速さ（m/s）と加速（m/s²）の上限。
  veer: number
  rush: number
  // 止まるとき、両足の真ん中へ体を横に寄せてよい量（m）と、寄せる加速の上限（m/s²）。
  sway: number
  heave: number
  // 片足で立っている間、浮いた足も入れた両足の真ん中から、体が横に離れてよい量（m）。
  poise: number
  // 歩き出したあと、寄せていた分を戻す速さの目安（秒）。
  ease: number
  // 脚が届かずに引き留めた体を、また進めるときの加速の上限（m/s²）。
  resume: number
  // 縁の外や柱の中へ出た体を戻す速さの目安（秒）と、加速の上限（m/s²）。
  edge: number
  brake: number
  // 縁や柱があって体を寄せられないとき、両足の真ん中が体から横にこれ（m）より離れていたら
  // 踏み直す。もう片方の足が free（m）よりずれているなら、その足のそばへは寄せない。
  astray: number
  free: number
  // 立ち姿で、腰が両足の真ん中から横へ寄ってよい量（m）。
  tilt: number
  // 立ち姿で、腰が両足の真ん中から前と後ろへ寄ってよい量（m）。
  lead: number
  trail: number
  // 止まるときに、足を横へ広く開く収録を選ぶ不利。
  broad: number
  // 止まるとき、両足の真ん中へ体を前後に寄せてよい量（m）。
  bow: number
  // 止まるとき、両足の横の間隔がこれより広くなるなら、浮いた足の行き先を内側へ寄せる（m）。
  // 少しずつ寄せるので、一時的に超えることはある。
  span: number
  // 立ったまましぐさを入れるまでの間隔（秒）。
  wave: number
  // 止まってから立ち姿へ移るまで（秒）。まだ進む収録を流しているときは、linger 秒待ってから
  // 数え始める。soft は立ち姿どうしのつなぎの時間（秒）。
  settle: number
  linger: number
  soft: number
  // 次に使う立ち姿を、db.clips の番号で決める。立ったまま使い始めるときに 1 回（first が
  // true）と、立っている間に収録が終わるたびに呼ぶ。undefined を返すと、近い姿勢から選ぶ。
  // 歩いて止まるときの最初の立ち姿は、検索が選んで、呼ばないことがある。
  next?: (first: boolean) => number | undefined
}
export const defaults: Options = {
  interval: 0.12,
  keep: 0.75,
  pull: 0.3,
  chase: 0.32,
  half: 0.09,
  rate: [0.9, 1.15],
  stride: [0.8, 1.25],
  price: 40,
  sink: 0.025,
  sag: 1.2,
  extend: 0.995,
  flex: 14,
  lift: 0.05,
  ready: 0.25,
  lower: 0.35,
  plunge: 0.013,
  spring: 20,
  tall: 0.985,
  sync: 0.02,
  wide: 0.2,
  fore: 0.08,
  narrow: 0.15,
  apart: 0.25,
  close: 0.12,
  stray: 0.12,
  bent: 0.35,
  brief: 1.5,
  pause: 0.1,
  toes: [0.1, 0.45],
  far: 0.35,
  reach: 0.22,
  veer: 3,
  rush: 80,
  sway: 0.45,
  heave: 17,
  poise: 0.06,
  edge: 0.05,
  brake: 30,
  astray: 0.11,
  free: 0.05,
  ease: 0.15,
  resume: 70,
  tilt: 0.05,
  lead: 0.05,
  trail: 0.05,
  broad: 3,
  bow: 0.2,
  span: 0.38,
  wave: 12,
  settle: 0.35,
  linger: 0.8,
  soft: 0.22,
}

export interface Input {
  x: number
  y: number
  z: number
  target: { x: number; z: number }
  // 壁や人に当たったあとの、実際の速度。
  vx: number
  vz: number
  // 主人公がよける、待っている人。
  waiting?: Obstacle[]
}

// 画面に出した姿勢。回転と腰の位置は shown と同じ並び。
export interface Shown {
  root: { x: number; y: number; z: number; yaw: number }
  pose: Float32Array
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
  const { limbs, full, solve, fold } = legs(skeleton)

  const root = { x: 0, y: 0, z: 0, yaw: 0 }
  const rotations = new Float32Array(count * 4)
  const hips = new Vector3(0, 0.9, 0)
  const feet = [foot(), foot()]
  const gap = inertia(count, o.half)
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
    // 位置が飛んだコマ。差を消さずに置き直す。
    settling = false,
    halting = false,
    paused = 0,
    rate = 1,
    stride = 1,
    drop = 0,
    // 前のコマで腰の下げ幅が変わった量。
    bob = 0,
    // 段にかかった足に合わせて腰を動かす量。
    dip = 0,
    // 支えている足が届かなくなりそうなので、浮いた足を早く下ろす。
    hurry = false,
    cost = 0,
    previous: { clip: number; at: number; rate: number } | undefined,
    blend = 1,
    // 収録を切り替えてからの秒数。
    passed = Infinity,
    // 別の動きから移ってきたときの、足と体の特徴。
    entry: Feature | undefined,
    // 支える足が、収録と左右逆になっている秒数。
    crossed = 0,
    // 止まってからの秒数と、最後のしぐさからの秒数。
    rested = 0,
    waited = 0,
    // 立ち姿から立ち姿へ移っている。
    slow = false
  // ひとつ前のコマの足首の位置と、そこからの秒数。
  const trail = [new Vector3(), new Vector3()]
  let lapse = 1 / 60
  // 当たって進めない向き。
  const wall = { x: 0, z: 0 }
  // 縁の外や柱の中へ出た体を戻す速度。
  const push = { x: 0, z: 0 }
  // 前のコマの体の位置と、そこから進んだ距離。tied は、脚が届かずに引き留められたか。
  const prior = { x: 0, z: 0 }
  let pace = 0,
    tied = false
  // 縁や柱があって、両足の真ん中まで体を寄せられない。
  let caught = false
  // 操作の位置が、まもなく階段に入る。入らないときは、段に足を載せない。
  let entering = false,
    // 上の見通しが、このコマで変わった。
    turned = false
  // 足に合わせて腰を上げてよい量（m）。
  let roof = o.lift

  // 壁や人に当たっている間は、進めない向きの分を除いた、先の位置。
  function path(input: Input, times: number[]) {
    const { x, z } = input.target
    return drive.predict(x, z, times).map((p) => {
      const over = Math.max(0, p.x * wall.x + p.z * wall.z)
      return { x: p.x - wall.x * over, z: p.z - wall.z * over, yaw: p.yaw }
    })
  }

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

  function change(c: number, f: number, dt: number) {
    const [now, before] = shown
    sample(c, f, source)
    sample(c, f + dt * db.clips[c].fps, ahead)
    gap.start(now, before, source, ahead, dt)
  }

  function enters(input: Input) {
    const [p] = path(input, [0.7])
    const spot: Walker = { x: input.x, y: input.y, z: input.z }
    // 手すりの端では、一度に進める長さで当たるかどうかが変わる。歩く 1 コマに合わせる。
    const n = Math.ceil(Math.hypot(p.x, p.z) / 0.03)
    for (let i = 0; i < n && !spot.ramp; i++)
      move(spot, p.x / n, p.z / n, input.waiting)
    return !!spot.ramp
  }

  function still(input: Input) {
    const [p] = path(input, [0.4])
    return Math.hypot(p.x, p.z) < 0.02 && Math.hypot(input.vx, input.vz) < 0.05
  }

  function ask(input: Input) {
    const sin = Math.sin(root.yaw),
      cos = Math.cos(root.yaw)
    const build = (scale: number, side: number) => {
      const q: Feature = new Float32Array(size)
      const turning = drive.state.turn
      if (turning && side) turning.angle = side * Math.abs(turning.angle)
      path(input, horizons).forEach((p, i) => {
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
    const moving = !still(input)
    const sizes = moving ? scales : [1]
    const queries = sides.flatMap((side) =>
      sizes.map((scale) => build(scale, side)),
    )
    const pose =
      entry ??
      (clip < 0
        ? standing()
        : crossed
          ? real()
          : db.feature(clip, Math.round(at)))
    for (const q of queries)
      q.set(pose.subarray(horizons.length * 4), horizons.length * 4)
    const found = db.search(
      queries,
      clip < 0 ? undefined : { clip, frame: at },
      crossed ? 1 : o.keep,
      sides.flatMap(() => sizes.map((scale) => o.price * (1 - scale) ** 2)),
      posed,
      halting ? o.broad : 0,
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

  const kinds = (kind: Stand) =>
    db.clips.flatMap((c, i) => (c.stand === kind ? [i] : []))
  const calm = kinds('calm'),
    gestures = kinds('gesture')
  // しぐさには、立ち続けてからだけ移る。
  const posed = new Set(gestures)
  // 立ち姿の収録を最後に使った順番。
  const used = new Map<string, number>()

  // 立っている収録が終わったら、いちばん長く使っていないもののうち、姿勢の近いものへ移る。
  function next() {
    const pose = db.feature(
      clip,
      Math.min(db.clips[clip].frames - 12, Math.round(at)),
    )
    const wave = waited > o.wave && db.clips[clip].stand === 'calm'
    if (wave) waited = 0
    const choices = wave ? gestures : calm
    const last = (c: number) => used.get(db.clips[c].id) ?? 0
    const oldest = Math.min(...choices.map(last))
    let best = choices[0],
      least = Infinity
    for (const c of choices) {
      if (last(c) > oldest) continue
      const d = db.compare(c, 1, pose)
      if (d < least) [best, least] = [c, d]
    }
    cost = least
    return { clip: best, frame: 1 }
  }

  function standing() {
    const q: Feature = new Float32Array(size)
    const from = horizons.length * 4
    q.set([-0.1, shoe.ankle, 0, 0.1, shoe.ankle, 0], from)
    return q
  }

  // 画面の足から作った特徴。早く踏み替えたあとは、収録の足とは位置も左右も違う。
  function real() {
    const q = db.feature(clip, Math.round(at))
    const sin = Math.sin(root.yaw),
      cos = Math.cos(root.yaw)
    const from = horizons.length * 4
    feet.forEach(({ position: p, planted }, i) => {
      const dx = p.x - root.x,
        dz = p.z - root.z
      q.set(
        [dx * cos - dz * sin, p.y - root.y, dz * cos + dx * sin],
        from + i * 3,
      )
      const vx = planted ? 0 : (p.x - trail[i].x) / lapse,
        vy = planted ? 0 : (p.y - trail[i].y) / lapse,
        vz = planted ? 0 : (p.z - trail[i].z) / lapse
      q.set([vx * cos - vz * sin, vy, vz * cos + vx * sin], from + 6 + i * 3)
    })
    return q
  }

  const world = [new Vector3(), new Vector3()]
  // 足の行き先を段の手前に戻す量（x）。靴は体と違う向きで着くことがある。
  const retreat = ({ x, z }: Vector3, i: number) => {
    const a = shun(x, root.y, z, root.yaw, i ? 1 : -1),
      b = shun(x, root.y, z, feet[i].yaw)
    return Math.abs(a) > Math.abs(b) ? a : b
  }
  const vacant = ({ x, z }: Vector3, yaw: number, slack: number) =>
    entering || Math.abs(shun(x, root.y, z, yaw)) < slack
  // 階段に入らないのに、段に載ったまま残っている足。
  const stranded = (p: Foot) => !entering && Math.abs(p.rise) > 0.01
  const euler = new Euler(),
    twist = new Quaternion()
  const spin = new Quaternion(),
    heading = new Quaternion(),
    up = new Vector3(0, 1, 0)

  // 使う収録と時刻を選び、根を進める。
  function select(input: Input, dt: number) {
    const changed =
      Math.hypot(input.target.x - last.x, input.target.z - last.z) > 0.3
    last.x = input.target.x
    last.z = input.target.z
    const reset = fresh || Math.hypot(input.x - root.x, input.z - root.z) > 1.5
    if (reset) {
      root.x = input.x
      root.z = input.z
      root.yaw = drive.heading
      aside.set(0, 0, 0)
      drift.x = drift.z = 0
      push.x = push.z = 0
      trims.fill(0)
      caught = walked = false
      paused = 0
      clip = -1
      gap.clear()
      drop = dip = bob = 0
      rate = stride = blend = 1
      passed = Infinity
      previous = undefined
      hurry = tied = false
      late.fill(0)
    }
    prior.x = root.x
    prior.z = root.z
    const bx = drive.x - input.vx,
      bz = drive.z - input.vz,
      blocked = Math.hypot(bx, bz)
    wall.x = blocked > 0.05 ? bx / blocked : 0
    wall.z = blocked > 0.05 ? bz / blocked : 0
    if (previous) {
      const { frames, fps } = db.clips[previous.clip]
      previous.at = Math.min(frames - 1, previous.at + dt * fps * previous.rate)
    }
    const soon = enters(input)
    turned = soon !== entering
    entering = soon
    since += dt
    if (clip >= 0) {
      const { contact, frames } = db.clips[clip]
      const f = Math.min(frames - 1, Math.round(at))
      const [a, b] = feet
      crossed =
        a.planted !== b.planted &&
        contact[0][f] !== contact[1][f] &&
        a.planted !== (contact[0][f] === 1)
          ? crossed + dt
          : 0
    }
    const over = clip >= 0 && at > db.clips[clip].frames - 4
    // 立っている間は、いちばん近いコマに戻し続けると止まって見えるので、流したままにする。
    const stopped = still(input)
    halting = Math.hypot(input.target.x, input.target.z) < 0.05
    paused = stopped ? paused + dt : 0
    const resting =
      clip >= 0 &&
      stopped &&
      (!!db.clips[clip].stand || staying(clip, at) || paused > o.linger)
    rested = resting ? rested + dt : 0
    waited = resting ? waited + dt : 0
    // 歩きの収録を流し続けると、止まったあとの次の動作まで出てしまう。
    const leave = rested > o.settle && !db.clips[clip].stand && calm.length > 0
    if (
      clip < 0 ||
      changed ||
      over ||
      leave ||
      (since >= o.interval && !resting) ||
      (crossed > o.sync && since > o.sync && !resting)
    ) {
      since = 0
      const first = clip < 0
      const ended = resting && (over || leave)
      const picked = ended || (first && stopped) ? o.next?.(first) : undefined
      const found =
        picked !== undefined
          ? { clip: picked, frame: 1 }
          : ended && calm.length
            ? next()
            : ask(input)
      if (found.clip !== clip || Math.abs(found.frame - at) > 2.5) {
        if (clip >= 0 || entry) {
          previous = entry ? undefined : { clip, at, rate }
          blend = passed = 0
          change(found.clip, found.frame, dt)
          slow = resting
        }
        clip = found.clip
        at = found.frame
        entry = undefined
        const { id, stand } = db.clips[clip]
        if (stand) used.set(id, Math.max(0, ...used.values()) + 1)
      }
    }
    const { x, z, yaw, fps, frames } = db.clips[clip]
    // 半秒先までに進みたい距離と、収録が進む距離の比を、再生の速さと歩幅に分ける。
    const [future] = path(input, [0.4])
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
      const mx = dx * Math.cos(local) + dz * Math.sin(local),
        mz = dz * Math.cos(local) - dx * Math.sin(local)
      // 当たっている間は、体だけが壁や人の中へ進まないようにする。
      const lead =
        (root.x + mx - input.x) * wall.x + (root.z + mz - input.z) * wall.z
      const into = Math.min(
        Math.max(0, lead),
        Math.max(0, mx * wall.x + mz * wall.z),
      )
      root.x += mx - wall.x * into
      root.z += mz - wall.z * into
      root.yaw += read(yaw, at) - read(yaw, from)
      // 両足が着いている間に寄せると、脚だけが引っ張られる。
      const free = feet[0].planted && feet[1].planted ? 0.35 : 1
      const gone = Math.hypot(input.x - root.x, input.z - root.z)
      // 速く寄せると足が追いつかず、体の後ろにばかり着いて、遅れが増え続ける。
      const pull = Math.min(
        1 - Math.exp((-dt * free) / o.pull),
        gone ? (o.chase * dt) / gone : 1,
      )
      sway(input, dt)
      root.x += (input.x + aside.x - root.x) * pull
      root.z += (input.z + aside.z - root.z) * pull
      root.yaw += wrap(drive.heading - root.yaw) * pull * 0.8
      keep(input, dt)
      if (tied) resume(dt)
    }
    root.y = input.y

    sample(clip, at, source)
    settling = reset
    // 差の減り方に合わせる（ease.ts と同じ臨界減衰）。
    passed += dt
    const y = ((2 * Math.LN2) / (slow ? o.soft : o.half)) * passed
    blend = y < 20 ? 1 - (1 + y) * Math.exp(-y) : 1
    if (blend > 0.99) {
      blend = 1
      previous = undefined
    }
  }

  // 操作の位置から歩いて、縁や柱や人に当たらずに届く所。
  function reachable({ x, y, z, waiting }: Input, dx: number, dz: number) {
    // 階段には、操作の位置が入るまで体も入れない。段の高さは操作の位置で決まる。
    const n = Math.ceil(Math.hypot(dx, dz) / 0.01)
    let spot: Walker = { x, y, z }
    for (let i = 0; i < n; i++) {
      const next = { ...spot }
      move(next, dx / n, dz / n, waiting)
      if (next.ramp) {
        next.x = spot.x
        next.ramp = undefined
        next.y = y
      }
      spot = next
    }
    return spot
  }

  // 体が、操作の位置から歩いて届かない所（縁の外や柱の中）へ出た分を戻す。曲がったときや
  // 止まったときは当たっていないので、wall では止まらない。
  function keep(input: Input, dt: number) {
    const spot = reachable(input, root.x - input.x, root.z - input.z)
    if (!entering) spot.x += back(spot.x, root.y, spot.z)
    const dx = spot.x - root.x,
      dz = spot.z - root.z
    // 柱の角では、戻す先が急に変わる。
    const k = (1 - Math.exp(-dt / o.edge)) / dt
    const ax = dx * k - push.x,
      az = dz * k - push.z
    const cut = Math.min(1, (o.brake * dt) / (Math.hypot(ax, az) || 1))
    push.x += ax * cut
    push.z += az * cut
    root.x += push.x * dt
    root.z += push.z * dt
  }

  // 引き留められている間も、遅れを取り戻す速さは残っている。足が届いたコマでその速さに
  // 戻すと、体が一度に進む。
  function resume(dt: number) {
    const dx = root.x - prior.x,
      dz = root.z - prior.z
    const far = Math.hypot(dx, dz),
      most = pace + o.resume * dt * dt
    tied = far > most
    if (!tied) return
    root.x = prior.x + (dx * most) / far
    root.z = prior.z + (dz * most) / far
  }

  // 止まるときは、着いた両足の真ん中へ体を横に寄せる。操作の位置に体を戻すと、足だけが
  // 片側に残り、体が斜めに立つか、着いた足の向こうへ踏み直すことになる。
  function sway(input: Input, dt: number) {
    if (!halting) {
      walked = true
      aside.multiplyScalar(Math.exp(-dt / o.ease))
      drift.x = drift.z = 0
      caught = false
      return
    }
    const down = [0, 1].filter((i) => feet[i].planted)
    if (!down.length) return
    const cos = Math.cos(root.yaw),
      sin = -Math.sin(root.yaw)
    const mean = (far: (i: number) => number) =>
      down.reduce((sum, i) => sum + far(i), 0) / down.length
    const dx = root.x - input.x,
      dz = root.z - input.z
    const now = dx * cos + dz * sin,
      along = dz * cos - dx * sin
    let want = now + mean(beside)
    // 着いた足だけに合わせると、浮いた足が着いたときに体が片側へ残る。
    if (down.length < 2) {
      const [a, b] = feet.map(
        ({ position: p }) => (p.x - root.x) * cos + (p.z - root.z) * sin,
      )
      const rest = (a + b) / 2 - (want - now)
      want += Math.sign(rest) * Math.max(0, Math.abs(rest) - o.poise)
    }
    const to = clamp(want, -o.sway, o.sway),
      // 止まりかけはまだ前へ進んでいるので、前後には立ち姿に入ってから寄せる。
      on =
        walked && db.clips[clip].stand
          ? clamp(along + mean(before), -o.bow, o.bow)
          : 0
    const spot = reachable(input, to * cos - on * sin, to * sin + on * cos)
    const sx = spot.x - input.x,
      sz = spot.z - input.z
    const side = sx * cos + sz * sin,
      front = on && sz * cos - sx * sin
    caught ||= Math.abs(side - want) > 0.01
    const both = down.length > 1
    // 着いた足が体の反対側に残ったまま片足で立つと、倒れかけて見える。
    const closer = side * now >= 0 && Math.abs(side) <= Math.abs(now)
    if (!both && closer && !drift.x && !drift.z) return
    if (both) aside.set(side * cos - front * sin, 0, side * sin + front * cos)
    const across = side - now,
      step = both && on ? front - along : 0
    // 体を急に動かさないよう、加速に上限を付け、行き先で止まれる速さまでにする。
    const x = across * cos - step * sin,
      z = across * sin + step * cos,
      far = Math.hypot(x, z),
      speed = Math.min(far / 0.03, Math.sqrt(1.4 * o.heave * far))
    const ax = (far && (x / far) * speed) - drift.x,
      az = (far && (z / far) * speed) - drift.z
    const cut = Math.min(1, (o.heave * dt) / (Math.hypot(ax, az) || 1))
    drift.x += ax * cut
    drift.z += az * cut
    root.x += drift.x * dt
    root.z += drift.z * dt
  }

  // 別の動きの途中から始める。姿勢の差は切り替えと同じように消し、床の足は残す。
  function enter(now: Shown, last: Shown, planted: boolean[], dt: number) {
    Object.assign(root, now.root)
    const q: Feature = new Float32Array(size)
    const spots = [last, now].map(({ pose, root: r }) => {
      const [x, y, z] = pose.subarray(count * 4)
      forward(skeleton, pose, 0, { x, y, z }, joints)
      heading.setFromAxisAngle(up, r.yaw)
      return limbs.map(({ foot: j }) => ({
        local: joints.position[j].clone(),
        world: joints.position[j]
          .clone()
          .applyQuaternion(heading)
          .add(new Vector3(r.x, r.y, r.z)),
        turn: heading.clone().multiply(joints.rotation[j]),
      }))
    })
    const sin = Math.sin(root.yaw),
      cos = Math.cos(root.yaw)
    let k = horizons.length * 4
    for (const { local } of spots[1]) {
      local.toArray(q, k)
      k += 3
    }
    const speed = (dx: number, dz: number) => [
      (dx * cos - dz * sin) / dt,
      (dz * cos + dx * sin) / dt,
    ]
    limbs.forEach((_, i) => {
      const a = spots[0][i].world,
        b = spots[1][i].world
      const [side, front] = speed(b.x - a.x, b.z - a.z)
      q.set([side, (b.y - a.y) / dt, front], k)
      k += 3
      const { y, yaw } = now.root
      seat(feet[i], b, spots[1][i].turn, planted[i], 0, a)
      aims[i].copy(b)
      // 段の端では、靴の中央が下の段の上にあっても、つま先で上の床に立っていることがある。
      const rise =
        support(
          below,
          b.x + middle * Math.sin(yaw),
          b.z + middle * Math.cos(yaw),
          yaw,
        ) - y
      const height = bottom(feet[i]) - y
      if (Math.abs(height - rise) < Math.abs(height))
        feet[i].rise = feet[i].from = rise
    })
    q.set(speed(now.root.x - last.root.x, now.root.z - last.root.z), k)
    q[k + 2] = wrap(now.root.yaw - last.root.yaw) / dt
    shown[0].set(now.pose)
    shown[1].set(last.pose)
    entry = q
    limbs.forEach(({ thigh, foot: j }, i) => {
      spans[i] = joints.position[thigh].distanceTo(joints.position[j])
    })
    clip = -1
    fresh = hurry = tied = false
    paused = 0
    loose.fill(false)
    hugs.fill(0)
    aside.set(0, 0, 0)
    drift.x = drift.z = 0
    push.x = push.z = 0
    trims.fill(0)
    dues.fill(false)
    caught = false
    walked ||=
      Math.hypot(now.root.x - last.root.x, now.root.z - last.root.z) > 1e-3
    drop = dip = bob = 0
    rate = stride = 1
    late.fill(0)
  }

  function mix(dt: number) {
    const [now, before] = shown
    before.set(now)
    gap.apply(source, now, dt, slow ? o.soft : o.half)
    rotations.set(now.subarray(0, count * 4))
    hips.fromArray(now, count * 4)
    if (settling) before.set(now)
    fresh = false
  }

  const hip = new Vector3(),
    knee = new Vector3(),
    ankle = new Vector3(),
    inverse = new Quaternion()
  // 前のコマの、股関節から足首までの長さ。
  const spans = [0, 0]
  const bends = [0, 0],
    nudge = new Vector3(),
    draw = new Vector3(),
    land = new Vector3()
  const below = (x: number, z: number) => ground(x, z, root.y)
  // 立ち姿では、収録の立ち幅を狭めた足の位置。ほかでは収録の足の位置。
  const aims = [new Vector3(), new Vector3()]
  // 歩いたか。歩かずに立っている間の前後の揺れは、そのまま残す。
  let walked = false
  // 操作の位置から見た、体を寄せる先。
  const aside = new Vector3()
  // 体を寄せている速さ（m/s）。
  const drift = { x: 0, z: 0 }
  const away = (i: number) =>
    Math.hypot(feet[i].position.x - aims[i].x, feet[i].position.z - aims[i].z)
  // 足が、体から見て横にずれている量。
  const beside = (i: number) =>
    (feet[i].position.x - aims[i].x) * Math.cos(root.yaw) -
    (feet[i].position.z - aims[i].z) * Math.sin(root.yaw)
  // 足が、体から見て前にずれている量。
  const before = (i: number) =>
    (feet[i].position.z - aims[i].z) * Math.cos(root.yaw) +
    (feet[i].position.x - aims[i].x + shifts[i]) * Math.sin(root.yaw)
  // 立ち姿の足の位置を段の手前に戻した量。体を寄せるときは、戻す前の位置と比べる。
  const shifts = [0, 0]
  // 足の行き先を段の手前に戻した量。near は、もう片方の足へ寄せる量に含めた分。
  const pulls = [0, 1].map(() => ({ rest: 0, near: 0 }))
  // 開きすぎないように、行き先をもう片方の足へ寄せている量（m）。
  const hugs = [0, 0]
  // 止まるときに、つま先の向きを直したい量と、浮いた足で直している量（ラジアン）。
  const skews = [0, 0],
    trims = [0, 0]
  // 止まるための踏み直しで浮いている足。収録の足が着くのを待つと、片足で止まって見える。
  const dues = [false, false]
  // 寄せすぎずに着いた足。もう片方が続けて踏み直すまで残す。
  const loose = [false, false]

  // 足を床に留め、脚を合わせ直す。
  function pin(dt: number) {
    const reset = settling
    settling = false
    lapse = dt
    feet.forEach((p, i) => trail[i].copy(p.position))
    forward(skeleton, rotations, 0, hips, joints)
    heading.setFromAxisAngle(up, root.yaw)
    const sin = Math.sin(root.yaw),
      cos = Math.cos(root.yaw)
    const { contact, frames, fps, x, z, yaw, stand } = db.clips[clip]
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
    const dx = (n: number) => x[n] - x[f],
      dz = (n: number) => z[n] - z[f]
    const extra = (stride - 1) * smoothstep(v, 0.2, 0.6)
    // 収録には足を大きく開いて立つものがある。片足だけを寄せると体が片側へ寄るので、
    // 両足の真ん中を保ったまま狭める。
    const standing = stand && !reset
    if (standing) {
      const [r, l] = limbs.map(({ foot }) => joints.position[foot])
      const across = l.x - r.x,
        front = l.z - r.z
      const a = (clamp(across, 0.16, o.wide) - across) / 2,
        b = (clamp(front, -o.fore, o.fore) - front) / 2
      draw.set(a * cos + b * sin, 0, b * cos - a * sin)
      // 足幅を狭めたぶん、収録のままの寄りでは腰が足の外へ出て、体が斜めに見える。
      const lean = hips.x - (l.x + r.x) / 2,
        over = lean - clamp(lean, -o.tilt, o.tilt)
      const tip = hips.z - (l.z + r.z) / 2,
        fore = walked ? tip - clamp(tip, -o.trail, o.lead) : 0
      for (const [i, p] of [r, l].entries())
        aims[i]
          .copy(p)
          .applyQuaternion(heading)
          .add(hip.set(root.x, root.y, root.z))
          .addScaledVector(draw, i ? 1 : -1)
          .add(nudge.set(over * cos + fore * sin, 0, fore * cos - over * sin))
    } else loose.fill(false)
    limbs.forEach((limb, i) => {
      let n = f
      if (reset) clear(feet[i])
      const { early, step, planted } = feet[i]
      // 早く離した足は、収録で着いている間を飛ばして、その次に着くところを見る。
      if (early || step || (hurry && !planted))
        while (n < frames - 1 && contact[i][n]) n++
      while (n < frames - 1 && !contact[i][n]) n++
      // 踏み直すときと早く下ろすときは、体の前の、次に着く位置へ踏み出す。
      if (planted || !halting || reset) dues[i] = false
      const due = dues[i]
      const ahead =
        !reset &&
        !planted &&
        ((v > 0.4 && (step > 0 || hurry)) || (due && !contact[i][f]))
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
      // 収録のつなぎ目では、つま先が内を向いたまま着くことがある。体は着いたあとも操作の
      // 向きへ回るので、その向きから測る。
      const final = root.yaw + clamp(wrap(drive.heading - root.yaw), -0.6, 0.6)
      const out =
        (i ? 1 : -1) * wrap(euler.setFromQuaternion(spin, 'YXZ').y - final)
      skews[i] =
        halting && !reset ? (i ? 1 : -1) * (clamp(out, ...o.toes) - out) : 0
      // 着いた足は床の上で回さない。
      trims[i] = planted
        ? 0
        : trims[i] + (skews[i] - trims[i]) * (1 - Math.exp(-dt / 0.05))
      spin.premultiply(twist.setFromAxisAngle(up, trims[i]))
      if (reset) {
        const rise =
          support(
            below,
            world[i].x + middle * sin,
            world[i].z + middle * cos,
            root.yaw,
          ) - root.y
        world[i].y += rise
        seat(feet[i], world[i], spin, contact[i][f] === 1, rise)
        world[i].y -= rise
      }
      const side = i ? 1 : -1
      if (!standing) aims[i].copy(world[i])
      const rim = reset ? 0 : brink(aims[i].z, root.y)
      aims[i].z += rim
      if (!standing) world[i].z += rim
      const kept = pulls[i],
        pull = { rest: 0, near: 0 }
      shifts[i] = 0
      if (!entering && !reset) {
        const x = retreat(aims[i], i)
        aims[i].x += x
        if (standing) shifts[i] = x
        if (standing) pull.near = x
        else {
          pull.rest = x
          world[i].x += x
        }
      }
      const other = feet[1 - i]
      const near = standing && !planted && other.planted
      if (near) {
        // もう片方も離れているなら、そちらも続けて踏み直すので、寄せすぎない。
        if (!feet[i].near)
          loose[i] =
            away(1 - i) > o.stray ||
            (caught && Math.abs(beside(1 - i)) > o.free)
        const dx = aims[i].x - other.position.x,
          dz = aims[i].z - other.position.z
        const across = dx * cos - dz * sin,
          front = dz * cos + dx * sin
        const wide = loose[i] ? o.far : o.wide,
          fore = loose[i] ? o.far : o.fore
        const a = side * clamp(side * across, 0.16, wide) - across,
          b = clamp(front, -fore, fore) - front
        nudge.set(a * cos + b * sin, 0, b * cos - a * sin)
        nudge.add(aims[i])
        nudge.z += brink(nudge.z, root.y)
        if (!entering) {
          const x = retreat(nudge, i)
          nudge.x += x
          pull.near += x
        }
        nudge.sub(world[i])
        world[i].add(nudge)
      }
      // 曲がってすぐ止まると、着いた足が外に残ったまま、もう片方を反対側へ踏み出して大きく開く。
      const apart =
        side *
        ((world[i].x - other.position.x) * cos -
          (world[i].z - other.position.z) * sin)
      const over =
        halting && !standing && !planted && other.planted
          ? Math.max(0, apart - o.span)
          : 0
      hugs[i] = reset
        ? 0
        : hugs[i] + (over - hugs[i]) * (1 - Math.exp(-dt / 0.05))
      if (!planted) {
        world[i].x -= side * hugs[i] * cos
        world[i].z += side * hugs[i] * sin
      }
      // 行き先が段の手前と段の上とで入れ替わる分は、差に移して少しずつ消す。もう片方の足へ
      // 寄せ始めるときと寄せ終わるときの分は、place() が移す。
      if (turned && !planted) {
        const x =
          pull.rest -
          kept.rest +
          (near && feet[i].near ? pull.near - kept.near : 0)
        feet[i].offset.x -= x
        feet[i].wanted.x += x
      }
      pulls[i] = pull
      // 次に着く場所の、靴の中央。
      land.copy(world[i])
      if (!ahead && !near && !contact[i][f]) {
        const turn = root.yaw - yaw[f]
        land
          .fromArray(db.feet[clip], n * 6 + i * 3)
          .applyAxisAngle(up, root.yaw + yaw[n] - yaw[f])
        land.x +=
          root.x + stride * (dx(n) * Math.cos(turn) + dz(n) * Math.sin(turn))
        land.z +=
          root.z + stride * (dz(n) * Math.cos(turn) - dx(n) * Math.sin(turn))
      }
      if (!entering) land.x += shun(land.x, root.y, land.z, root.yaw)
      land.x += middle * sin
      land.z += middle * cos
      // 歩いている間は、もう片方が着くまで床の足を離さない。
      late[i] = contact[i][f] || !feet[i].planted ? 0 : late[i] + dt
      const wait = !feet[1 - i].planted && late[i] < 0.4
      // 段の手前に、もう片方の足を避けて着く幅が無い。
      const cramped =
        feet[i].held > 0.45 && !vacant(feet[i].position, feet[i].yaw, 1e-3)
      place(
        feet[i],
        world[i],
        spin,
        contact[i][f] === 1 || hurry || due || step > 0 || (planted && wait),
        hurry
          ? 0.05
          : Math.max(feet[i].step, due ? 0.03 : (n - f) / fps / rate),
        hurry,
        ahead,
        near ? nudge : null,
        halting && other.planted && !stranded(other) && !cramped ? other : null,
        side,
        root.yaw,
        o.reach,
        o.veer,
        o.rush,
        root.y,
        support(below, land.x, land.z, root.yaw),
        below,
        (x, z, yaw) => (reset || entering ? 0 : shun(x, root.y, z, yaw)),
        (z) => (reset ? 0 : brink(z, root.y)),
        dt,
      )
      if (reset) trail[i].copy(feet[i].position)
    })
    // 体から離れすぎた足は、もう片方が着いているときに踏み直す。
    const strain = feet.map((p, i) => (p.planted ? away(i) : 0))
    // 寄せすぎずに着いた足があれば、次はもう片方の番。ずれの大きさだけで選ぶと、
    // 同じ足を同じ所へ踏み直し続けることがある。
    const paired = loose.findIndex((l, i) => l && strain[1 - i] > o.stray)
    const bent = feet.map((p, i) =>
      halting && rested < o.brief && p.planted
        ? Math.abs(wrap(p.yaw - p.aim.yaw - skews[i]))
        : 0,
    )
    const askew = Math.max(...bent) > o.bent
    const [a, b] = askew ? bent : strain
    const stuck = feet.map(
      (p) => p.planted && (stranded(p) || !vacant(p.position, p.yaw, 0.05)),
    )
    // 着いたばかりの足で立ったまま、次の足をすぐに離すと、片足で止まって見える。
    // 段に載ったままの足と、脚が届かなくなった足は待たない。
    const pause = halting ? o.pause : 0
    const turn =
      stuck[0] !== stuck[1]
        ? +stuck[1]
        : paired < 0
          ? a >= b
            ? 0
            : 1
          : 1 - paired
    for (const [i, p] of feet.entries()) {
      if (
        (strain[i] > 0.2 || askew || stuck[i]) &&
        feet[1 - i].planted &&
        feet[1 - i].held >= (stranded(p) ? 0 : pause) &&
        i === turn &&
        p.held > 0.1
      ) {
        release(p, restep)
        dues[i] = true
        p.forced++
        loose[1 - i] = false
      }
    }
    // 曲がった直後に止まると、体の向きだけが変わって、足が近すぎるか開きすぎたまま残る。
    // 近すぎる足は、立ち姿に変わるのを待つと靴が重なり続けるので、先に踏み直す。
    const idle = halting && Math.min(feet[0].held, feet[1].held) > 0.2
    if ((stand || idle) && feet[0].planted && feet[1].planted) {
      const dx = feet[1].position.x - feet[0].position.x,
        dz = feet[1].position.z - feet[0].position.z
      const settled = Math.min(feet[0].held, feet[1].held) > 1
      const close = dx * cos - dz * sin < (settled ? o.close : o.narrow)
      // 段の手前に戻される足は、踏み直しても外へ出られない。間を空けるときは、もう片方を動かす。
      const [mine, others] = [turn, 1 - turn].map((k) =>
        Math.abs(pulls[k].near),
      )
      const i = close && mine > others + 0.03 ? 1 - turn : turn
      const p = feet[i]
      const middle =
        ((feet[0].position.x + feet[1].position.x) / 2 - root.x) * cos -
        ((feet[0].position.z + feet[1].position.z) / 2 - root.z) * sin
      const off =
        close ||
        (stand &&
          (Math.hypot(dx, dz) > o.apart ||
            (loose[1 - i] && strain[i] > o.stray) ||
            (caught && Math.abs(middle) > o.astray)))
      if (off && p.held > 0.1 && feet[1 - i].held >= Math.max(0.06, pause)) {
        release(p, restep)
        dues[i] = true
        p.forced++
        loose[1 - i] = false
      }
    }
    // 段にかかった足があるときは、腰を低いほうの足に合わせる。下の段に着く前に
    // 下げておかないと、着いた瞬間に腰が落ちる。
    const level = Math.min(feet[0].rise, feet[1].rise)
    dip += (level - dip) * (1 - Math.exp(-dt / 0.06))
    if (Math.abs(level - dip) < 1e-5) dip = level
    // 脚が届かないときに、腰を下げてよい量（m）。
    const most = 0.06
    // 着いた足が届くところまで腰を下げる。後ろの足は先に踵を上げ、それでも腰が
    // 沈むなら、もう片方が着いているときに離す。
    let low = 0
    // 片足だけ段に載っている間に腰を上げると、もう片方が床に着くときに一度に下がる。
    const uneven = !entering && Math.abs(feet[0].rise - feet[1].rise) > 0.01
    roof += ((uneven ? 0 : o.lift) - roof) * (1 - Math.exp(-dt / 0.06))
    limbs.forEach((limb, i) => {
      const p = feet[i]
      hip.copy(joints.position[limb.thigh]).applyQuaternion(heading)
      hip.x += root.x
      hip.y += root.y + dip
      hip.z += root.z
      const limit = full * o.extend
      if (!p.planted) return
      const behind =
        (hip.x - p.position.x) * Math.sin(p.yaw) +
        (hip.z - p.position.z) * Math.cos(p.yaw)
      const raise = (more: number) => {
        let a = p.pitch,
          b = Math.max(
            a,
            Math.min(more, tiptoe * smoothstep(behind, 0.05, 0.25)),
          )
        for (let n = 0; n < 8; n++) {
          p.pitch = (a + b) / 2
          settle(p)
          if (hip.distanceTo(p.position) > limit) a = p.pitch
          else b = p.pitch
        }
        p.pitch = b
        settle(p)
      }
      const lifts = behind > 0.05 && p.pitch >= 0
      if (lifts && hip.distanceTo(p.position) > limit) {
        swap(p, shoe.ball)
        // 踵を急に上げ始めると、膝が 1 コマだけ逆へ動く。遅らせた分をまとめて上げると、
        // 踵が跳ぶ。moved は、このコマで place() がもう上げた分。
        const moved = Math.max(0, p.pitch - p.was.pitch)
        raise(p.pitch + Math.max(0, Math.min(moved + 0.05, 7.2 * dt - moved)))
        // 腰を下げても届かない分は、前のコマの踵の高さから続けて上げる。place() が毎コマ
        // 平らへ戻すので、上の分だけでは踵が上がらず、後ろの足が体を引き留める。わずかに
        // 届かないだけのときも上げると、階段のそばで止まったあとの踏み直しが増える。
        const deep = most + 0.01
        hip.y -= deep
        if (hip.distanceTo(p.position) > limit)
          raise(
            p.was.pitch + Math.min(Math.max(0, p.whirl.pitch) + 0.05, 7.2 * dt),
          )
        hip.y += deep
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
          // 足首が前の位置に残ると、膝が 1 コマだけ伸びて戻る。一度に
          // 脚が届く所まで引くと足が跳ぶので、3 割だけ引く。
          const far = hip.distanceTo(p.position)
          if (far > limit) {
            ankle.copy(p.position).lerp(hip, (1 - limit / far) * 0.3)
            p.offset.add(ankle).sub(p.position)
            p.position.copy(ankle)
          }
        } else {
          release(p, restep)
          dues[i] = true
          p.forced++
          loose[1 - i] = false
        }
        return
      }
      low = Math.min(low, need)
    })
    // 支えている足に届かないときは、足を引きずらず、体を引き留める。
    hurry =
      !standing && low < -0.7 * most && feet[0].planted !== feet[1].planted
    if (low < -most) {
      limbs.forEach((limb, i) => {
        const p = feet[i]
        if (!p.planted) return
        hip.copy(joints.position[limb.thigh]).applyQuaternion(heading)
        const dx = hip.x + root.x - p.position.x,
          dz = hip.z + root.z - p.position.z,
          down = hip.y + root.y + dip - most - p.position.y
        const far = Math.hypot(dx, dz),
          near = Math.sqrt(Math.max(0.01, (full * o.extend) ** 2 - down * down))
        if (far <= near) return
        root.x -= dx * (1 - near / far)
        root.z -= dz * (1 - near / far)
        tied = true
      })
      low = -most
    }
    pace = Math.hypot(root.x - prior.x, root.z - prior.z)
    // 足首が高さ y にあるとき、脚が届くところまで腰を上げられる量。
    const headroom = (i: number, y: number, long = full * o.extend) => {
      hip.copy(joints.position[limbs[i].thigh]).applyQuaternion(heading)
      const flat =
        (hip.x + root.x - feet[i].position.x) ** 2 +
        (hip.z + root.z - feet[i].position.z) ** 2
      return (
        y + Math.sqrt(Math.max(0.25, long * long - flat)) - hip.y - root.y - dip
      )
    }
    // 足を留めると、腰の上下と足の運びの時刻が収録からずれ、足が真下に来たときに
    // 膝が深く曲がる。支えている脚の長さが収録と同じになるまで腰を上げる。
    if (low === 0) {
      let rise = Infinity
      const upright = 1 - smoothstep(v, 0.1, 0.4)
      limbs.forEach((limb, i) => {
        const p = feet[i]
        if (!p.planted) return
        hip.copy(joints.position[limb.thigh])
        // 収録の人は立っていても膝が 20〜30 度曲がっている。立ち姿では伸ばす。
        const own =
          hip.distanceTo(joints.position[limb.foot]) +
          clamp(full * o.tall - db.tall[clip], 0, 0.02)
        const long = Math.min(
          full * o.extend,
          own + (full * o.extend - own) * upright,
        )
        rise = Math.min(rise, headroom(i, p.position.y, long))
      })
      if (rise < Infinity) low = clamp(rise, 0, roof)
    }
    // もうすぐ着く足に届くように、着く前から腰を下げる。
    feet.forEach((p, i) => {
      // 離したばかりの足は、着くまでの時間がまだ決まっていない。
      if (reset || entering || p.planted || !p.held) return
      const need = headroom(i, root.y + p.rise + shoe.ankle)
      // 踏み直しでは収録の足が着いたままなので、残りの時間で見る。
      const left = contact[i][f] && !p.early ? p.step : p.landing
      if (need < low)
        low +=
          (Math.max(-most, need) - low) * (1 - smoothstep(left, 0.02, o.ready))
    })
    // 下の段へ下りる足には、着く前から届くように腰を下げる。着いてから下げると、
    // 1 コマで腰が落ちる。
    feet.forEach((p, i) => {
      if (reset || !entering || p.planted || p.rise >= 0) return
      const need = headroom(i, p.position.y)
      const ready =
        low + (Math.max(-most, need) - low) * smoothstep(-p.rise, 0, 0.06)
      // 途中から急に下げない。
      low = Math.min(low, Math.max(ready, Math.min(low, drop) - o.sag * dt))
    })
    // 着いた足が届く間は、上げていた腰を 1 コマで戻さない。
    let reachable = Infinity
    feet.forEach((p, i) => {
      if (p.planted) reachable = Math.min(reachable, headroom(i, p.position.y))
    })
    const high = reset ? low : drop
    if (reset) drop = low
    else if (low < drop) {
      const goal = Math.max(low, Math.min(reachable, drop - o.lower * dt))
      // 1 コマで急に下げると、頭まで落ちて見える。脚が伸びきるまでの余裕の分だけ待つ。
      const held = drop + Math.min(0, bob) - o.plunge
      drop = Math.max(goal, Math.min(held, reachable + full * (1 - o.extend)))
    } else
      drop += Math.min(
        (low - drop) * (1 - Math.exp(-dt / 0.09)),
        Math.max(0, bob) + o.spring * dt * dt,
      )
    bob = drop - high
    hips.y += drop + dip
    inverse.copy(heading).invert()
    feet.forEach((p, i) => {
      hip.copy(joints.position[limbs[i].thigh]).applyQuaternion(heading)
      hip.x += root.x
      hip.y += root.y + drop
      hip.z += root.z
      // 伸びきった脚は、足首が数 cm 近づくだけで膝が大きく曲がる。浮いた足で曲がる速さが
      // 上限を超えるときは、足を前のコマの位置に近いところで止める。
      const shortest = fold(spans[i], o.flex * dt)
      if (!reset && !p.planted && hip.distanceTo(p.position) < shortest) {
        ankle.copy(p.position)
        let a = 0,
          b = 1
        for (let n = 0; n < 8; n++) {
          const m = (a + b) / 2
          p.position.lerpVectors(trail[i], ankle, m)
          if (hip.distanceTo(p.position) < shortest) b = m
          else a = m
        }
        p.position.lerpVectors(trail[i], ankle, a)
        // 靴の傾きは今のコマのままなので、位置だけを戻すと靴底が床に入ることがある。
        p.position.y += Math.max(0, root.y + p.rise - bottom(p))
        p.offset.add(p.position).sub(ankle)
      }
      spans[i] = hip.distanceTo(p.position)
      ankle
        .set(
          p.position.x - root.x,
          p.position.y - root.y,
          p.position.z - root.z,
        )
        .applyQuaternion(inverse)
      orient(p, spin).premultiply(inverse)
      bends[i] = solve(i, joints, drop + dip, ankle, spin, rotations)
    })
  }

  return {
    root,
    rotations,
    hips,
    feet,
    bends,
    enter,
    select,
    mix,
    pin,
    get info() {
      const label = (c: number, f: number, speed: number) => ({
        id: db.clips[c].id,
        mirrored: db.clips[c].mirrored,
        time: f / db.clips[c].fps,
        rate: speed,
      })
      return {
        ...label(clip, at, rate),
        stride,
        cost,
        drop,
        blend,
        previous: previous
          ? label(previous.clip, previous.at, previous.rate)
          : null,
      }
    },
  }
}
