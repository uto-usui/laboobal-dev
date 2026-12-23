import { clamp, damp, lerp } from '../../shared/math'
import walking from './people/passenger.json' with { type: 'json' }
import running from './people/run.json' with { type: 'json' }
import {
  along,
  stairIndex,
  stairDistance,
  stairLevel,
  run,
  type Ramp,
} from './layout'

// 収録の一周期は同じ側の着地から次の着地まで。速度差を回転数と歩幅に分ける。
// 走りではピッチの増加を抑え、歩きより大きく歩幅を伸ばす。
function cycle(clip: { distance: number[]; fps: number }, cadence: number) {
  const length = clip.distance[clip.distance.length - 1]
  const period = (clip.distance.length - 1) / clip.fps
  return (speed: number) => {
    const ratio = (speed * period) / length
    return length * ratio ** (1 - cadence)
  }
}

const walkCycle = cycle(walking, 0.66)
const runCycle = cycle(running, 0.28)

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
}

function leg(side: number) {
  return {
    side,
    planted: false,
    phase: 0,
    release: 0,
    anchorX: 0,
    anchorZ: 0,
    facing: 0,
    hipX: 0,
    hipZ: 0,
    x: 0,
    y: 0,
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
    pivot: 0,
    stairs: false,
    phase: seed % 1,
    stepLength: 0,
    rhythm: 0,
    distance: seed * 29,
    speed: 0,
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
    0.078 +
    (lerp(level(support), lerp(level(start), level(start + 2), u), amount) +
      0.178 * Math.sin(Math.PI * swing) * amount -
      y) /
      body.scale
  foot.x = foot.side * 0.079
  foot.pitch = foot.yaw = 0
  foot.planted = cycle < 1 || !amount
}

// 床についた足は駅の座標で覚える。歩幅が変わったり、斜めによけたりしても、
// その位置から毎フレーム膝を解き直す。足を振り出す間だけ次の接地点へ補間する。
function floorFoot(
  foot: Foot,
  pose: Pose,
  body: Build,
  x: number,
  z: number,
  yaw: number,
  step: number,
  contact: number,
  reset: boolean,
) {
  const { amount, run: running } = pose
  const a = (pose.phase + (foot.side < 0 ? 0.5 : 0)) % 1
  // 減速中に支持時間を延ばすと、蹴った足が地面に戻り腰を引き下げる。
  // 次の着地までは離す時点を前へ動かすだけにする。
  if (reset || !amount || a < foot.phase) foot.release = contact
  else foot.release = Math.min(foot.release, contact)
  foot.phase = a
  const support = a < foot.release
  const swing = clamp((a - foot.release) / (1 - foot.release), 0, 1)
  // 足を前に出し切る時期を少し遅らせ、着地前に腰が急に下がるのを防ぐ。
  const u = ease(swing) - 1.48 * (1 - swing) ** 2 * swing ** 4
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw)
  const lateral =
    foot.side * lerp(0.102, 0.064 - 0.024 * running, amount) * body.width
  // 走るときは足を腰の近くで着く。踵を前に出しすぎると腰が着地直前にもう一度沈む。
  const reach =
    (contact - 2 * a) * step - (0.083 + 0.062 * running) * body.depth
  if (reset || (support && !foot.planted) || amount === 0) {
    foot.anchorX = x + cos * lateral + sin * reach
    foot.anchorZ = z - sin * lateral + cos * reach
    foot.facing = yaw
  }
  // 落下地点までに進む距離を含めると、離地・着地の前後で靴の速度が連続する。
  const landing = reach + 2 * step
  const dx = lerp(foot.anchorX - x, cos * lateral + sin * landing, u)
  const dz = lerp(foot.anchorZ - z, -sin * lateral + cos * landing, u)
  const localX = (dx * cos - dz * sin) / body.width
  const localZ = (dz * cos + dx * sin) / body.depth
  const rise = Math.sin(Math.PI * swing)
  // 踵で着き、後ろ足の踵を早めに上げて両脚支持の間も腰に余裕を残す。
  const heel = lerp(-0.31, -0.072, running)
  const toe = 0.84 + 0.34 * running
  const push = 0.42 - 0.05 * running
  // 踵で着地し、つま先を残して蹴り出す。回転の中心を靴底に移す。
  let pitch = support
    ? heel * (1 - ease(clamp(a / 0.102, 0, 1))) +
      toe * ease(clamp((a / foot.release - (1 - push)) / push, 0, 1))
    : lerp(toe, heel, ease(swing)) + (0.24 - 0.14 * running) * rise
  const shoe = body.shoe
  // ハイヒールは最初から踵が上がっている。蹴り出しでさらに立てる量を抑える。
  if (shoe) pitch *= 0.49
  const pivot = pitch < 0 ? (shoe?.heel ?? -0.064) : (shoe?.ball ?? 0.12)
  const ankle = 0.078 + (shoe?.rise ?? 0)
  const c = Math.cos(pitch),
    s = Math.sin(pitch)
  const lift =
    rise *
    (1 - 0.55 * pose.pivot) *
    (0.051 + 0.233 * running) *
    (1 + 0.39 * Math.cos(Math.PI * swing))
  const footYaw = angle(foot.facing - yaw) * (1 - u)
  const shift = ankle * s + pivot * (1 - c)
  foot.x = lerp(
    (0.093 + (body.lead ?? 0) * 0.22) * foot.side,
    localX + shift * Math.sin(footYaw),
    amount,
  )
  foot.z = lerp(
    (0.032 + (body.lead ?? 0)) * foot.side,
    localZ + shift * Math.cos(footYaw),
    amount,
  )
  foot.y = 0.078 + amount * (lift + ankle * (c - 1) + pivot * s)
  foot.pitch = pitch * amount
  foot.yaw = footYaw * amount
  foot.planted = support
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

export function stride(
  pose: Pose,
  body: Build,
  x: number,
  y: number,
  z: number,
  yaw: number,
  dt: number,
  ramp?: Ramp,
  travel?: number,
  initialSpeed = 0,
) {
  const delta = Math.hypot(x - pose.x, z - pose.z)
  const reset = !(delta < 0.8)
  const distance = travel ?? (reset ? 0 : delta)
  pose.x = x
  pose.z = z
  // 急に切り返すと、以前の着地点が反対の腰の外まで回り込む。
  // 小さく一歩踏み直し、向きが落ち着くにつれて元の歩幅に戻す。
  const turn = Math.abs(angle(yaw - pose.heading))
  pose.heading = yaw
  const pivot =
    !reset && dt > 0 && !ramp ? ease(clamp((turn / dt - 2.5) / 3, 0, 1)) : 0
  pose.pivot = reset || ramp ? 0 : Math.max(pivot, pose.pivot - dt * 3.8)
  const speed = dt ? distance / dt : initialSpeed
  pose.speed = reset || !dt ? initialSpeed : damp(pose.speed, speed, 18, dt)
  const scale = body.scale
  const pace = pose.speed / scale
  pose.amount = ease(clamp((pace - 0.02) / 0.93, 0, 1))
  pose.run = ease(clamp((pace - 1.8) / 1.15, 0, 1))
  const length = lerp(
    clamp(walkCycle(pace), 0.9, 1.54),
    clamp(runCycle(pace), 1.48, 2.94),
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
    (1 - 0.46 * pose.pivot) *
    (body.paceScale ?? 1) *
    (1 + (body.variation ?? 0.018) * pose.rhythm)
  pose.stepLength = step / scale
  const contact = lerp(
    clamp(0.6 - (pace - 1.1) * 0.07, 0.55, 0.62),
    clamp(0.37 - (pace - 2.3) * 0.035, 0.29, 0.38),
    pose.run,
  )
  const stairs = ramp?.belt ? undefined : ramp
  const at = stairs ? stairIndex(stairs, along(stairs, x)) : 0
  const facing = stairs ? stairs.sign * Math.sign(Math.sin(yaw)) : 1
  if (stairs) pose.phase = (facing * at) / 2 - Math.floor((facing * at) / 2)
  else pose.phase = (pose.phase + distance / (2 * step)) % 1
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
  for (const foot of pose.legs) {
    if (stairs) stair(foot, stairs, at, facing, y, body, pose.amount)
    else {
      floorFoot(
        foot,
        pose,
        body,
        x,
        z,
        yaw,
        step,
        contact,
        reset || pose.stairs || pivot > 0 || (!!ramp?.belt && !distance),
      )
    }
    if (ramp?.belt && !pose.amount) foot.planted = true
    foot.hipX = pose.sway + foot.side * 0.094 * Math.cos(pose.twist)
    foot.hipZ = -foot.side * 0.094 * Math.sin(pose.twist)
    const reach = Math.sqrt(
      Math.max(
        0.37,
        0.829 ** 2 - (foot.x - foot.hipX) ** 2 - (foot.z - foot.hipZ) ** 2,
      ),
    )
    // 振り出す脚が伸びきる直前は足を上げ、接地した足だけが腰の高さを決める。
    if (foot.planted || stairs)
      pose.waist = Math.min(pose.waist, foot.y + reach)
    else foot.y = Math.max(foot.y, pose.waist - reach)
  }
  pose.stairs = !!stairs
  for (const foot of pose.legs) solve(foot, pose)
}
