import { clamp, damp, lerp } from '../../shared/math'
import footwork from './people/footwork.json' with { type: 'json' }
import {
  along,
  stairIndex,
  stairDistance,
  stairLevel,
  run,
  type Ramp,
} from './layout'

const { slow, walk, brisk, jog, run: dash } = footwork

// 速さが収録と違うときは、差を回転数と歩幅に分ける。
// 走りではピッチの増加を抑え、歩きより大きく歩幅を伸ばす。
function cycle(clip: { length: number; period: number }, cadence: number) {
  return (speed: number) =>
    clip.length * ((speed * clip.period) / clip.length) ** (1 - cadence)
}

const walkCycle = cycle(brisk, 0.6)
const runCycle = cycle(dash, 0.28)

type Track = 'stance' | 'pitch' | 'travel' | 'lift'
const between = (a: number, b: number, v: number) =>
  clamp((v - a) / (b - a), 0, 1)

// 収録した足の運びを 33 点の表から引く。stance は着地から離地まで、
// ほかの 3 つは離地から次の着地まで。
function curve(name: Track, at: number, pace: number, running: number) {
  const x = clamp(at, 0, 1) * 32
  const i = Math.min(31, Math.floor(x))
  const read = (clip: Record<Track, number[]>) =>
    lerp(clip[name][i], clip[name][i + 1], x - i)
  const w =
    pace < walk.speed
      ? lerp(read(slow), read(walk), between(slow.speed, walk.speed, pace))
      : lerp(read(walk), read(brisk), between(walk.speed, brisk.speed, pace))
  // 収録した人の靴より底が厚いので、着地前につま先を上げる分だけ抑える。
  const soft = (v: number) =>
    v < 0 && (name === 'pitch' || name === 'stance') ? v * 0.7 : v
  if (!running) return soft(w)
  const r = lerp(read(jog), read(dash), between(jog.speed, dash.speed, pace))
  return soft(lerp(w, r, running))
}

// 靴の基準姿勢で測った足首の傾き、底の高さ、踵と前足の支点。
export interface Heel {
  pitch: number
  rise: number
  heel: number
  ball: number
  stride: number
}

export interface Build {
  shoe?: Heel
  scale: number
  width: number
  depth: number
  shoulder: number
  neck: number
  paceScale?: number
  rhythmRate?: number
  variation?: number
  lead?: number
  // つま先の開き（ラジアン）と、左右の足の間隔の倍率。
  toe?: number
  gauge?: number
}

function leg(side: number) {
  return {
    side,
    planted: false,
    // 振り出している間は 0 から 1。床についている間は -1。
    swing: -1,
    begin: 0,
    rate: 0,
    fromX: 0,
    fromZ: 0,
    fromY: 0,
    fromPitch: 0,
    fromYaw: 0,
    // 着地の目標が急に変わったときの差。残りの振り出しの間に消す。
    changed: false,
    // 切り返したときに着く寸前だった足は、目標を追わずにその場へ下ろす。
    settling: false,
    changedAt: 0,
    restX: 0,
    restZ: 0,
    toX: 0,
    lastY: 0.078,
    lastPitch: 0,
    toZ: 0,
    offset: [0, 0, 0, 0],
    // 踏み直した足が着いた位相。歩調どおりに着いた足は 0。
    landed: 0,
    // 前のコマの位相。戻っていれば、この足の着地を過ぎている。
    cycle: 0,
    anchorX: 0,
    anchorZ: 0,
    facing: 0,
    worldX: 0,
    worldZ: 0,
    hipX: 0,
    hipZ: 0,
    x: 0,
    y: 0.078,
    z: 0,
    pitch: 0,
    yaw: 0,
    thigh: 0,
    shin: 0,
    roll: 0,
  }
}

export function gait(seed = 0) {
  return {
    x: NaN,
    z: NaN,
    heading: NaN,
    stairs: false,
    walking: false,
    phase: seed % 1,
    // 位相が 1 秒に進む量。止まった後に腕の振りを惰性で返すのに使う。
    tempo: 0,
    // 位相を飛ばした量。姿勢はこの分を戻してから、少しずつ追いつく。
    skipped: 0,
    // 床の足が体の横へ回り込み、浮いた足の着地を待っている。
    hurry: false,
    stepLength: 0,
    rhythm: 0,
    distance: seed * 29,
    speed: 0,
    vx: 0,
    vz: 0,
    // 直前までの勢い。止まるときにどれだけ前へ踏み込むかを決める。
    momentum: 0,
    moved: 0,
    // このコマで体が回った量（ラジアン、絶対値）。
    spun: 0,
    // 床の足の傾きが 1 コマに変わってよい量（ラジアン）。
    tilt: Infinity,
    waist: 0.89,
    sway: 0,
    twist: 0,
    turn: 0,
    stride: 0,
    run: 0,
    amount: 0,
    legs: [leg(-1), leg(1)],
  }
}

type Pose = ReturnType<typeof gait>
type Foot = ReturnType<typeof leg>
const ankleHeight = 0.078
const ease = (a: number) => a * a * (3 - 2 * a)
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

// 踏面の中央に支持脚を置き、もう片方の足を2段先に運ぶ。上りも同じ曲線を逆向きにたどる。
function stair(
  foot: Foot,
  ramp: Ramp,
  step: number,
  facing: number,
  y: number,
  body: Build,
  amount: number,
) {
  const distance = (index: number) => stairDistance(ramp, index)
  const cycle = (step + (foot.side < 0 ? 0 : 1)) % 2
  const swing = Math.max(0, cycle - 1)
  const start = step - cycle + 0.5
  // 停止時は振り出す脚も支持脚と同じ段へ下ろす。
  const u = ease(swing)
  const support = Math.floor(step) + 0.5
  const level = (at: number) => stairLevel(ramp, clamp(distance(at), 0, run))
  const center = lerp(support, start + 2 * u, amount)
  foot.z = ((distance(center) - distance(step)) * facing) / body.depth - 0.052
  foot.y =
    ankleHeight +
    (lerp(level(support), lerp(level(start), level(start + 2), u), amount) +
      0.178 * Math.sin(Math.PI * swing) * amount -
      y) /
      body.scale
  foot.x = foot.side * 0.079
  foot.pitch = foot.yaw = 0
  foot.planted = cycle < 1 || !amount
}

// 踵で着き、つま先を残して蹴り出す。回転の中心は靴底にあるので、
// 足首は靴の角度に応じて前と上へ動く。
function roll(shoe: Heel | undefined, pitch: number) {
  const ankle = ankleHeight + (shoe?.rise ?? 0)
  const pivot = pitch < 0 ? (shoe?.heel ?? -0.064) : (shoe?.ball ?? 0.12)
  const c = Math.cos(pitch),
    s = Math.sin(pitch)
  return {
    forward: ankle * s + pivot * (1 - c),
    up: ankle * (c - 1) + pivot * s,
  }
}

// ハイヒールは最初から踵が上がっている。蹴り出しでさらに立てる量を抑える。
const rocker = (body: Build) => (body.shoe ? 0.49 : 1)

function lift(foot: Foot, begin: number, rate = 0) {
  foot.swing = 0
  foot.begin = begin
  foot.rate = rate
  foot.planted = false
  foot.fromX = foot.worldX
  foot.fromZ = foot.worldZ
  foot.fromY = foot.y
  foot.fromPitch = foot.pitch
  foot.fromYaw = foot.facing
  foot.changed = false
  foot.settling = false
  foot.offset.fill(0)
}

function plant(foot: Foot, x: number, z: number, facing: number, landed = 0) {
  foot.landed = landed
  foot.settling = false
  foot.swing = -1
  foot.planted = true
  foot.anchorX = x
  foot.anchorZ = z
  foot.facing = facing
}

// 床についた足は駅の座標で覚え、体が進んでも向きを変えても動かさない。
// 離した足は、進む向きと速さから着く場所を毎フレーム予測して運ぶ。
function travel(
  foot: Foot,
  pose: Pose,
  body: Build,
  x: number,
  z: number,
  yaw: number,
  to: { x: number; z: number; yaw: number },
  release: number,
  phase: number,
) {
  const pace = pose.speed / body.scale
  // 踏み直しの一歩は、歩くときほど踵を蹴り上げない。
  const strolling = pose.walking && !foot.rate ? 1 : 0.5
  const { run: running } = pose
  if (foot.swing < 0) {
    // 体を大きくひねったときは、つま先を床に残して踵を回す。
    const twist = angle(foot.facing - to.yaw)
    const limit = 0.62
    if (Math.abs(twist) > limit) {
      const ball = (body.shoe?.ball ?? 0.12) * body.depth
      const next = to.yaw + Math.sign(twist) * limit
      foot.anchorX += ball * (Math.sin(foot.facing) - Math.sin(next))
      foot.anchorZ += ball * (Math.cos(foot.facing) - Math.cos(next))
      foot.facing = next
    }
    // 踏み直した足は平らに着くので、残りの時間で蹴り出しまで持っていく。
    const { landed } = foot
    const progress = (phase - landed) / Math.max(0.08, release - landed)
    const rolling = curve('stance', progress, pace, running) * rocker(body)
    const pitch = pose.walking ? (landed ? Math.max(0, rolling) : rolling) : 0
    // 立ち止まるときや歩調を飛ばしたときに、踵を急に上げ下げしない。
    foot.pitch = pose.walking
      ? foot.pitch + clamp(pitch - foot.pitch, -pose.tilt, pose.tilt)
      : foot.pitch * 0.82
    const { forward, up } = roll(body.shoe, foot.pitch)
    foot.worldX = foot.anchorX + forward * body.depth * Math.sin(foot.facing)
    foot.worldZ = foot.anchorZ + forward * body.depth * Math.cos(foot.facing)
    foot.y = ankleHeight + up
    foot.yaw = angle(foot.facing - yaw)
  } else {
    const s = foot.swing
    const land =
      curve('stance', 0, pace, running) * rocker(body) * (2 * strolling - 1)
    const end = roll(body.shoe, land)
    // 床に残っていた足が、離れた瞬間に最高速にならないようにする。
    const u =
      curve('travel', s, pace, running) *
      ease(clamp(s / lerp(0.24, 0.1, running), 0, 1))
    const start = (1 - s) ** 2 * (1 + 2 * s),
      finish = s ** 2 * (3 - 2 * s)
    foot.worldX = lerp(
      foot.fromX,
      to.x + end.forward * body.depth * Math.sin(to.yaw),
      u,
    )
    foot.worldZ = lerp(
      foot.fromZ,
      to.z + end.forward * body.depth * Math.cos(to.yaw),
      u,
    )
    const amount = strolling * rocker(body)
    foot.pitch =
      curve('pitch', s, pace, running) * amount +
      (foot.fromPitch - curve('pitch', 0, pace, running) * amount) * start +
      (land - curve('pitch', 1, pace, running) * amount) * finish
    foot.y =
      ankleHeight +
      curve('lift', s, pace, running) * strolling +
      (foot.fromY - ankleHeight - curve('lift', 0, pace, running) * strolling) *
        start +
      (end.up - curve('lift', 1, pace, running) * strolling) * finish
    // 靴底のどこも床に潜らない高さを保つ。
    foot.y = Math.max(
      foot.y,
      ankleHeight +
        roll(body.shoe, foot.pitch).up +
        0.014 * Math.sin(Math.PI * s),
    )
    foot.yaw = angle(
      foot.fromYaw + angle(to.yaw - foot.fromYaw) * ease(s) - yaw,
    )
  }
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw)
  const place = (px: number, pz: number) => [
    ((px - x) * cos - (pz - z) * sin) / body.width,
    ((pz - z) * cos + (px - x) * sin) / body.depth,
  ]
  const now = [...place(foot.worldX, foot.worldZ), foot.y, foot.pitch]
  // 横へ進む間は、床の足も脚が届くところまで引き寄せる。
  const wide = 0.2 * clamp(pose.momentum - 2, 0, 1)
  const excess =
    now[0] - foot.side * clamp(now[0] * foot.side, -0.24 - wide, 0.27 + wide)
  if (excess && foot.swing < 0) {
    now[0] -= excess
    const shift = excess * body.width
    foot.anchorX -= shift * cos
    foot.anchorZ += shift * sin
    foot.worldX -= shift * cos
    foot.worldZ += shift * sin
  }
  const target = place(to.x, to.z)
  if (foot.swing >= 0) {
    // 着地の目標は体と一緒に滑らかに動く。急に跳ぶのは、歩きと立ち止まりが
    // 切り替わったときだけなので、その差を体から見た位置で持って消していく。
    const jump = Math.hypot(target[0] - foot.toX, target[1] - foot.toZ)
    if (
      foot.swing > 0 &&
      (foot.changed || jump > 0.1 + 1.5 * pose.moved + pose.spun)
    ) {
      foot.changedAt = Math.min(foot.swing, 0.97)
      const last = [foot.x, foot.z, foot.lastY, foot.lastPitch]
      foot.offset = now.map((v, i) => last[i] - v)
    }
    const fade = ease(clamp((1 - foot.swing) / (1 - foot.changedAt), 0, 1))
    for (let i = 0; i < 4; i++) now[i] += foot.offset[i] * fade
    now[0] = clamp(now[0], -0.28 - wide, 0.28 + wide)
    foot.worldX = x + now[1] * body.depth * sin + now[0] * body.width * cos
    foot.worldZ = z + now[1] * body.depth * cos - now[0] * body.width * sin
  }
  foot.changed = false
  foot.toX = target[0]
  foot.toZ = target[1]
  ;[foot.x, foot.z, foot.y, foot.pitch] = now
  foot.lastY = foot.y
  foot.lastPitch = foot.pitch
  foot.planted = foot.swing < 0
}

const others = (pose: Pose, foot: Foot) =>
  pose.legs.some((other) => other !== foot && other.swing >= 0)

// 振り向くと、床に残した足が体の真横へ回り込む。脚が開く前に離して踏み直す。
// もう片方が浮いている間は離せないので、そちらの着地を急がせる。
function crowded(foot: Foot, pose: Pose, turned: number) {
  if (Math.abs(turned) < 0.02) return
  const out = foot.x * foot.side
  if (out > -0.03 && out < 0.16) return
  // 後ろの足を残したまま前の足を上げ直すと、腰が深く落ちる。
  if (pose.legs.some((other) => other.swing < 0 && foot.z - other.z > 0.25))
    return
  // 走って引き返すときは、前に着いた足がそのまま蹴り出す足になる。
  if (!others(pose, foot)) lift(foot, 0, 1 / 0.2)
  else if (pose.momentum < 2.6) pose.hurry = true
  else if (foot.z < -0.25 && Math.abs(foot.x) > 0.4) lift(foot, foot.cycle)
}

function skip(pose: Pose, phase: number) {
  pose.skipped += pose.phase - phase
  pose.phase = phase
  for (const foot of pose.legs)
    foot.cycle = (phase + (foot.side < 0 ? 0.5 : 0)) % 1
}

function stroll(
  pose: Pose,
  body: Build,
  x: number,
  z: number,
  yaw: number,
  step: number,
  contact: number,
  reset: boolean,
  dt: number,
  turned: number,
) {
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw)
  const { run: running } = pose
  const pace = pose.speed / body.scale
  // 真横や後ろへ動き出した直後は、体の向きではなく進む向きへ足を出す。
  const v = Math.hypot(pose.vx, pose.vz)
  // 真後ろへ切り返すと向きが一瞬で裏返る。ごく遅い間は歩幅ごと縮めてつなぐ。
  const ux = pose.vx / Math.max(v, 0.45),
    uz = pose.vz / Math.max(v, 0.45)
  const hurry = pose.hurry
  pose.hurry = false
  for (const foot of pose.legs) {
    let a = (pose.phase + (foot.side < 0 ? 0.5 : 0)) % 1
    const lateral =
      foot.side * lerp(0.068, 0.036, running) * body.width * (body.gauge ?? 1)
    const back = lerp(0.1, 0.15, running) * body.depth
    // 立った姿勢からの一歩目は小さく出す。
    const first = foot.swing >= 0 && foot.begin > 0.7 ? 0.87 : 1
    const reach = (contact - 2 * a) * step
    // 体の向きが進む向きに追いつくまでは、真横へ大きく踏み出さない。
    const across = ux * cos - uz * sin,
      along = uz * cos + ux * sin
    const spot = (ahead: number) => {
      const side =
        foot.side *
        body.width *
        clamp((foot.side * (across * ahead + lateral)) / body.width, 0.01, 0.19)
      const front = along * ahead - back
      return {
        x: x + sin * front + cos * side,
        z: z + cos * front - sin * side,
        yaw: yaw + foot.side * (body.toe ?? 0.11) * (1 - 0.7 * running),
      }
    }
    if (hurry && foot.swing >= 0 && !foot.settling) {
      // 振り出した直後の足は、遠くの目標まで急がせずに体の下へ短く置く。
      const near = foot.swing < 0.6 ? spot(0.3 * step) : undefined
      foot.settling = true
      foot.changed = true
      foot.restX = near ? near.x : foot.worldX
      foot.restZ = near ? near.z : foot.worldZ
    }
    const to = foot.settling
      ? {
          x: foot.restX,
          z: foot.restZ,
          yaw: yaw + foot.side * (body.toe ?? 0.11),
        }
      : spot(
          a < contact && (foot.swing < 0 || foot.rate)
            ? reach
            : (reach + 2 * step) * first,
        )
    if (reset) {
      const { x: ax, z: az } = spot(a < contact ? reach : -contact * step)
      plant(foot, ax, az, to.yaw)
      travel(foot, pose, body, x, z, yaw, to, contact, Math.min(a, contact))
      if (a >= contact) lift(foot, contact)
    }
    if (foot.swing < 0) {
      // 歩きでは、もう片方が着くまで床の足を離さない。走りは両足が浮いてよい。
      const alone = pose.momentum < 2.6 && others(pose, foot)
      if (a >= contact) {
        if (alone) pose.hurry = true
        else lift(foot, a > contact + 0.05 ? Math.min(a, 0.88) : contact)
      } else if (!reset) {
        // 切り返すと、床の足が体の後ろや前に取り残される。腰を落とす前に離す。
        const far = alone ? 0.55 : lerp(0.47, 0.68, running)
        if (foot.z < -far || foot.z > far - 0.06) {
          if (alone) pose.hurry = true
          else lift(foot, 0, 1 / 0.24)
        } else crowded(foot, pose, turned)
      }
    } else if (!foot.rate && a < contact && foot.cycle > a) {
      // 着いた瞬間の a は 0 をわずかに過ぎている。その間に進んだ分も戻す。
      // 向きを変えている途中で目標から離れていたら、今ある場所に下ろす。
      const at = spot(reach * first)
      const gap = Math.hypot(foot.worldX - at.x, foot.worldZ - at.z)
      if (gap < 0.1 + 3 * pose.speed * dt) plant(foot, at.x, at.z, at.yaw)
      else plant(foot, foot.worldX, foot.worldZ, foot.yaw + yaw)
    }
    if (foot.swing >= 0 && foot.rate) {
      foot.swing = Math.min(1, foot.swing + foot.rate * dt)
      if (a >= contact - 0.16 && a > 0.2 && foot.swing < 0.9) {
        // 踏み直しの途中で離地の時刻が来たら、そのまま次の一歩につなぐ。
        foot.begin = (a - foot.swing) / (1 - foot.swing)
        foot.rate = 0
        foot.changed = true
      } else if (foot.swing === 1) {
        const at = spot(reach)
        plant(foot, at.x, at.z, at.yaw, a)
      }
    } else if (foot.swing >= 0) {
      // 切り返して進まない間も、足を宙に止めずに下ろす。
      const rush = foot.settling ? 8 : 3 * clamp(1 - pace / 0.6, 0, 1)
      foot.swing = Math.min(
        1,
        Math.max(
          foot.swing + rush * dt,
          clamp((a - foot.begin) / (1 - foot.begin), 0, 1),
        ),
      )
      if (rush && foot.swing === 1) {
        // 体の下や後ろに着いた足は、その分だけ早く離す。
        const ahead =
          ((foot.worldX - x) * pose.vx + (foot.worldZ - z) * pose.vz) /
            Math.max(v, 0.1) +
          back
        a = clamp((contact - ahead / step) / 2, 0, contact - 0.1)
        plant(foot, foot.worldX, foot.worldZ, foot.yaw + yaw, a)
        skip(pose, (a + (foot.side < 0 ? 0.5 : 0)) % 1)
      }
    }
    foot.cycle = a
    travel(foot, pose, body, x, z, yaw, to, contact, a)
  }
  return pace
}

// 立っている間は、体から離れすぎた足だけを一歩ずつ置き直す。
// 着いた場所が少し前後にずれていても、そのまま立つ。
function stand(
  pose: Pose,
  body: Build,
  x: number,
  z: number,
  yaw: number,
  dt: number,
  reset: boolean,
  tight: boolean,
  turned: number,
) {
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw)
  const lead = body.lead ?? 0.02
  const pair = pose.legs.map((foot) => {
    const dx = foot.anchorX - x,
      dz = foot.anchorZ - z
    return { across: dx * cos - dz * sin, ahead: dz * cos + dx * sin }
  })
  const home = pose.legs.map((foot, i) => {
    const other = pair[1 - i]
    // 先に着く足は勢いの分だけ前で受け、後の足はその少し後ろにそろえる。
    let ahead = lead * foot.side
    if (!tight && !reset) {
      if (pose.legs[1 - i].swing < 0 && foot.swing < 0 && other.ahead > 0.05)
        ahead = Math.min(other.ahead, 0.19) - 0.13
      else if (foot.swing >= 0)
        ahead =
          other.ahead > 0.05
            ? Math.min(other.ahead, 0.19) - 0.13
            : 0.055 * Math.min(2.4, pose.momentum)
    }
    const across = foot.side * 0.102 * body.width * (body.gauge ?? 1)
    return {
      ahead,
      across,
      x: x + sin * ahead * body.depth + cos * across,
      z: z + cos * ahead * body.depth - sin * across,
      yaw: yaw + foot.side * (body.toe ?? 0.11) * (foot.side > 0 ? 2.1 : 1),
    }
  })
  if (reset) {
    pose.legs.forEach((foot, i) => {
      foot.pitch = 0
      plant(foot, home[i].x, home[i].z, home[i].yaw)
    })
  }
  if (!pose.legs.some((foot) => foot.swing >= 0) && dt) {
    let worst = 0,
      next = -1
    pose.legs.forEach((foot, i) => {
      const gap = Math.max(
        Math.abs(pair[i].ahead - home[i].ahead) / (tight ? 0.05 : 0.11),
        Math.abs(pair[i].across - home[i].across) / 0.05,
        Math.abs(angle(foot.facing - home[i].yaw)) / 0.5,
      )
      if (gap > 1 && gap > worst) {
        worst = gap
        next = i
      }
    })
    if (next >= 0)
      lift(pose.legs[next], 0, 1 / (tight ? 0.24 : lerp(0.42, 0.34, pose.run)))
  }
  pose.legs.forEach((foot, i) => {
    if (foot.swing < 0 && !reset) crowded(foot, pose, turned)
    if (foot.swing >= 0) {
      foot.swing = Math.min(
        1,
        foot.swing + (pose.hurry ? 8 : foot.rate || 2.6) * dt,
      )
      if (foot.swing === 1) {
        foot.pitch = 0
        plant(foot, home[i].x, home[i].z, home[i].yaw)
        pose.hurry = false
      }
    }
    travel(foot, pose, body, x, z, yaw, home[i], 1, 0)
  })
}

// 止まった姿勢から歩き出すときは、進む向きから見て後ろに残った足を先に出す。
function depart(pose: Pose, yaw: number, contact: number) {
  const { legs, vx, vz } = pose
  let first = legs.findIndex((foot) => foot.swing >= 0)
  const begin = Math.max(contact + 0.05, 0.72)
  if (first < 0) {
    const [r, l] = legs.map((foot) => foot.worldX * vx + foot.worldZ * vz)
    const v = Math.hypot(vx, vz)
    const side = vx * Math.cos(yaw) - vz * Math.sin(yaw)
    first =
      Math.abs(r - l) > 0.035 * v ? (r < l ? 0 : 1) : side > 0.3 * v ? 1 : 0
    lift(legs[first], begin)
  } else {
    // 踏み直しの途中なら、その足をそのまま次の一歩にする。
    legs[first].begin = begin
    legs[first].rate = 0
    legs[first].changed = true
    if (legs[first].swing > 0.55) {
      legs[first].settling = true
      legs[first].restX = legs[first].worldX
      legs[first].restZ = legs[first].worldZ
    }
  }
  const a = begin + Math.max(0, legs[first].swing) * (1 - begin)
  skip(pose, (a + (first === 0 ? 0.5 : 0)) % 1)
}

// 大腿とすねの長さを等しくし、左右のずれを含む平面内で膝の位置を解く。
function solve(foot: Foot, pose: Pose) {
  const side = foot.x - foot.hipX
  const forward = foot.z - foot.hipZ
  const down = pose.waist - foot.y
  const span = Math.hypot(side, down)
  const bend = Math.acos(clamp(Math.hypot(span, forward) / 0.83, 0, 1))
  foot.roll = Math.atan2(side, down)
  foot.thigh = -Math.atan2(forward, span) - bend
  foot.shin = foot.thigh + 2 * bend
}

// 画面の外で更新を止めていた人が戻ると、1 コマで何歩も進む。速さと取り違えずに置き直す。
export function displaced(pose: Pose, x: number, z: number, dt: number) {
  const moved = Math.hypot(x - pose.x, z - pose.z)
  return !(moved < 0.8) || (dt > 0 && moved > 0.15 && moved > 12 * dt)
}

export function stride(
  pose: Pose,
  body: Build,
  x: number,
  y: number,
  z: number,
  yaw: number,
  dt: number,
  ramp?: Ramp,
  travelled?: number,
  initialSpeed = 0,
) {
  const mx = x - pose.x,
    mz = z - pose.z
  const delta = Math.hypot(mx, mz)
  const reset = displaced(pose, x, z, dt)
  const distance = travelled ?? (reset ? 0 : delta)
  const turned = reset ? 0 : angle(yaw - pose.heading)
  if (turned) {
    // 浮いている足は骨盤と一緒に回る。駅の座標に残すと、振り向くときに脚が開く。
    const c = Math.cos(turned),
      s = Math.sin(turned)
    for (const foot of pose.legs) {
      if (foot.swing < 0) continue
      const dx = foot.fromX - pose.x,
        dz = foot.fromZ - pose.z
      foot.fromX = pose.x + dx * c + dz * s
      foot.fromZ = pose.z + dz * c - dx * s
      foot.fromYaw += turned
    }
  }
  pose.x = x
  pose.z = z
  pose.heading = yaw
  if (reset) {
    pose.vx = initialSpeed * Math.sin(yaw)
    pose.vz = initialSpeed * Math.cos(yaw)
  } else if (dt) {
    // 速さではなく速度をならす。真後ろへ切り返すと、いったん 0 を通って踏み直しになる。
    const rate = delta > 1e-6 ? distance / delta / dt : 0
    pose.vx = damp(pose.vx, mx * rate, 24, dt)
    pose.vz = damp(pose.vz, mz * rate, 24, dt)
  }
  pose.speed = Math.hypot(pose.vx, pose.vz)
  pose.moved = reset ? 0 : delta
  pose.spun = Math.abs(turned)
  pose.tilt = reset || !dt ? Infinity : 15 * dt
  const scale = body.scale
  const pace = pose.speed / scale
  pose.momentum = reset ? pace : Math.max(pace, damp(pose.momentum, 0, 3.2, dt))
  pose.amount = ease(clamp((pace - 0.02) / 0.93, 0, 1))
  pose.run = ease(clamp((pace - 1.95) / 1.05, 0, 1))
  const length = lerp(
    clamp(walkCycle(pace), 0.86, 1.72),
    clamp(runCycle(pace), 1.62, 2.94),
    pose.run,
  )
  // 二つの長い周期を重ねる。足が着く度に乱数で歩幅を選ぶと接地直前に靴が跳ぶ。
  pose.distance += (distance / scale) * (body.rhythmRate ?? 1)
  pose.rhythm =
    0.62 * Math.sin(pose.distance * 1.63) +
    0.38 * Math.sin(pose.distance * 0.81 + 0.6)
  const step =
    0.5 *
    length *
    scale *
    (body.paceScale ?? 1) *
    (1 + (body.variation ?? 0.018) * pose.rhythm)
  pose.stepLength = step / scale
  const contact = lerp(
    clamp(0.6 - (pace - 1.1) * 0.08, 0.545, 0.62),
    clamp(0.37 - (pace - 2.3) * 0.035, 0.29, 0.38),
    pose.run,
  )
  const stairs = ramp?.belt ? undefined : ramp
  const at = stairs ? stairIndex(stairs, along(stairs, x)) : 0
  const facing = stairs ? stairs.sign * Math.sign(Math.sin(yaw)) : 1
  // 立ち止まったまま運ばれるときは、足も踏段と一緒に動かす。
  const riding = !!ramp?.belt && !distance
  if (stairs) {
    // 下りは同じ側の足が着いてから半周期ずれる。上りは曲線を逆向きにたどる分で合う。
    const t = (facing * at + (facing > 0 ? 1 : 0)) / 2
    pose.phase = t - Math.floor(t)
    pose.walking = pose.amount > 0
  } else {
    const wake = pose.walking ? 0.22 : 0.3
    const walking = !riding && pace > wake
    if (reset) {
      pose.walking = walking
    } else {
      if (pose.stairs) {
        for (const foot of pose.legs) {
          if (foot.planted) plant(foot, foot.worldX, foot.worldZ, foot.facing)
          else lift(foot, contact)
        }
      }
      if (riding) {
        for (const foot of pose.legs) {
          foot.anchorX += mx
          foot.anchorZ += mz
          foot.fromX += mx
          foot.fromZ += mz
        }
      }
      if (walking && !pose.walking) depart(pose, yaw, contact)
      if (!walking && pose.walking)
        for (const foot of pose.legs) {
          foot.rate = Math.max(
            foot.rate,
            1 /
              (ramp?.belt
                ? 0.24
                : lerp(0.44, 0.3, clamp(pose.momentum - 1.7, 0, 1))),
          )
          foot.changed = foot.swing >= 0
        }
      pose.walking = walking
    }
    const advance = walking && !reset ? distance / (2 * step) : 0
    pose.phase = (pose.phase + advance) % 1
    if (walking && dt) pose.tempo = damp(pose.tempo, advance / dt, 14, dt)
  }
  const wave = pose.phase * 2 * Math.PI
  const swing = stairs
    ? -Math.cos(Math.PI * at) * facing
    : Math.cos(wave - 0.14)
  pose.stride = swing * pose.amount
  pose.twist = -pose.stride * (0.078 + 0.051 * pose.run)
  pose.turn = pose.stride * (0.097 + 0.092 * pose.run)
  pose.sway = pose.amount * (0.028 - 0.016 * pose.run) * Math.sin(wave)
  const bounce = Math.sin(wave - 0.23 - 0.59 * pose.run) ** 2
  pose.waist =
    0.891 +
    pose.amount *
      (-0.041 +
        0.047 * bounce +
        pose.run * (0.042 * bounce - 0.044) -
        (stairs ? 0.025 : 0))
  if (stairs) {
    for (const foot of pose.legs) {
      stair(foot, stairs, at, facing, y, body, pose.amount)
      foot.facing = yaw
      foot.worldX =
        x +
        foot.z * body.depth * Math.sin(yaw) +
        foot.x * body.width * Math.cos(yaw)
      foot.worldZ =
        z +
        foot.z * body.depth * Math.cos(yaw) -
        foot.x * body.width * Math.sin(yaw)
    }
  } else if (pose.walking)
    stroll(pose, body, x, z, yaw, step, contact, reset, dt, turned)
  else stand(pose, body, x, z, yaw, dt, reset, !!ramp?.belt, turned)
  for (const foot of pose.legs) {
    foot.hipX = pose.sway + foot.side * 0.094 * Math.cos(pose.twist)
    foot.hipZ = -foot.side * 0.094 * Math.sin(pose.twist)
    const reach = Math.sqrt(
      Math.max(
        0.37,
        0.829 ** 2 - (foot.x - foot.hipX) ** 2 - (foot.z - foot.hipZ) ** 2,
      ),
    )
    // 接地した足だけが腰の高さを決める。浮いた足は届くところまで脚を伸ばす。
    if (foot.planted || stairs)
      pose.waist = Math.min(pose.waist, foot.y + reach)
  }
  pose.stairs = !!stairs
  for (const foot of pose.legs) solve(foot, pose)
}
