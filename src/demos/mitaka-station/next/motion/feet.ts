import { Euler, Quaternion, Vector3 } from 'three'

export const shoe = { ankle: 0.078, heel: -0.064, ball: 0.12 }

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const euler = new Euler()
const turn = new Quaternion()

export interface Foot {
  planted: boolean
  // 床に固定している点の世界座標と、踵なら heel、母指球なら ball。
  pivot: Vector3
  end: number
  position: Vector3
  yaw: number
  pitch: number
  roll: number
  // 収録の足との差。振り出しの間に消す。
  offset: Vector3
  // 収録での足首の位置と、靴の傾き・向き。
  wanted: Vector3
  aim: { pitch: number; yaw: number; roll: number }
  turn: number
  tip: number
  lean: number
  held: number
  // 踏み直しの残り（秒）。
  step: number
  forced: number
  // 収録より早く離した。急いで下ろすとき以外は、収録の足が離れるまで着き直さない。
  early: boolean
  // 急いで下ろしている割合。
  fall: number
  // 収録の足ではなく、次に着く位置へ向かっている。
  ahead: boolean
  // もう片方の足に寄せているかと、そのために行き先を動かしている量。
  near: boolean
  shift: Vector3
  // もう片方の靴を避けて、横へ寄せている量。
  dodge: Vector3
  drift: Vector3
  // 行き先が変わってからの秒数。
  since: number
  // 前のコマの位置。
  last: Vector3
  // 体のいる床から見た、足の下の床の高さと、床を離したときのその高さ。
  rise: number
  from: number
}

export const foot = (): Foot => ({
  planted: false,
  pivot: new Vector3(),
  end: shoe.ball,
  position: new Vector3(),
  yaw: 0,
  pitch: 0,
  roll: 0,
  offset: new Vector3(),
  wanted: new Vector3(),
  aim: { pitch: 0, yaw: 0, roll: 0 },
  turn: 0,
  tip: 0,
  lean: 0,
  held: 0,
  step: 0,
  forced: 0,
  early: false,
  fall: 0,
  ahead: false,
  near: false,
  shift: new Vector3(),
  dodge: new Vector3(),
  drift: new Vector3(),
  since: 0,
  last: new Vector3(),
  rise: 0,
  from: 0,
})

export const orient = (f: Foot, out: Quaternion) =>
  out.setFromEuler(euler.set(f.pitch, f.yaw, f.roll, 'YXZ'))

function sole(f: Foot, end: number, out: Vector3) {
  return out
    .set(0, -shoe.ankle, end)
    .applyQuaternion(orient(f, turn))
    .add(f.position)
}

// 靴底のいちばん低い所の高さ。
export const bottom = (f: Foot) =>
  Math.min(sole(f, shoe.heel, heel).y, sole(f, shoe.ball, ball).y)

const heel = new Vector3(),
  ball = new Vector3(),
  arm = new Vector3(),
  slip = new Vector3(),
  none = new Vector3()

export const restep = 0.3
const clearance = 0.022
// 足首から靴の中央まで（m）。
export const middle = (shoe.heel + shoe.ball) / 2
// 靴を載せる床の高さ。x、z は靴の中央。段の角をまたぐときは高いほうに載せ、靴が角に
// 入らないようにする。
export function support(
  under: (x: number, z: number) => number,
  x: number,
  z: number,
  yaw: number,
) {
  const dx = grip * Math.sin(yaw),
    dz = grip * Math.cos(yaw)
  return Math.max(under(x - dx, z - dz), under(x + dx, z + dz))
}
// 中央から前後にこれだけの範囲が段に掛かっていれば、その段に載る（m）。
const grip = 0.045
// 足の下の床の高さを、次の床に合わせる速さの上限（m/s）。
const climb = 1.2
// 浮いた足が速くなる割合の上限（m/s²）。
const brisk = 120
const smooth = (v: number) => {
  const t = Math.min(1, Math.max(0, v))
  return t * t * (3 - 2 * t)
}

export function clear(f: Foot) {
  f.offset.set(0, 0, 0)
  f.turn = f.tip = f.lean = f.step = f.held = f.fall = 0
  f.planted = f.early = f.ahead = f.near = false
  f.shift.set(0, 0, 0)
  f.dodge.set(0, 0, 0)
  f.drift.set(0, 0, 0)
}

// wanted は収録どおりに置いたときの足首。contact は収録で足が床に着いているか。
export function place(
  f: Foot,
  wanted: Vector3,
  rotation: Quaternion,
  contact: boolean,
  // 収録で次に足が着くまでの秒数。
  landing: number,
  hurry: boolean,
  ahead: boolean,
  // もう片方の足に寄せる量。寄せないときは null。
  shift: Vector3 | null,
  // 避けて通る、着いている足。避けないときは null。side は、その足から見た左右（左が 1）。
  beside: Foot | null,
  side: number,
  // 体の向き。
  facing: number,
  reach: number,
  veer: number,
  rush: number,
  // 体のいる床の高さ、次に着く場所の床の高さ、足の下の床の高さを返す関数。
  floor: number,
  coming: number,
  under: (x: number, z: number) => number,
  // ここに着くと段や縁にかかる量（x）。
  shun: (x: number, z: number, yaw: number) => number,
  dt: number,
) {
  const ago = f.position.x - f.last.x,
    gone = f.position.z - f.last.z
  f.last.copy(f.position)
  euler.setFromQuaternion(rotation, 'YXZ')
  const { x: pitch, y: yaw, z: roll } = euler
  // 寄せ始めと寄せ終わりで行き先が飛ぶ分は、差に移して少しずつ消す。
  const near = shift !== null
  if (near !== f.near) {
    slip.copy(shift ?? none).sub(f.shift)
    f.offset.sub(slip)
    f.wanted.add(slip)
    f.since = 0
  }
  f.near = near
  f.shift.copy(shift ?? none)
  const leap = f.wanted.distanceTo(wanted) > 0.1
  f.wanted.copy(wanted)
  f.aim = { pitch, yaw, roll }
  // 向かう先が変わったら、今の足の位置から改めて寄せる。
  if (!f.planted && (leap || ahead !== f.ahead)) aside(f)
  f.ahead = ahead
  if (!contact) f.early = false
  if (f.planted && !contact && f.held > 0.08) release(f)
  if (!f.planted) {
    f.held += dt
    f.since += dt
    // 寄せきる前に着くと、足の間隔が狭いまま残る。もう片方の足で立っているので、着くのを待つ。
    const waiting = near && !hurry && Math.hypot(f.offset.x, f.offset.z) > 0.01
    if (waiting) landing = Math.max(landing, 0.08)
    // 差は、次に着くまでに消しきる。
    // 離した直後は床に近いので、ゆっくり寄せ始める。行き先が変わったときも同じ。
    const ease = Math.min(1, f.since / 0.05)
    const fade = Math.exp(
      (-dt * ease) / Math.min(0.09, Math.max(0.03, landing / 3)),
    )
    const far = f.offset.length()
    // 遠くへ離れた足を、1 コマで飛ばさない。
    f.offset.multiplyScalar(far ? Math.max(fade, 1 - (4 * dt * ease) / far) : 0)
    f.turn *= fade
    f.tip *= fade
    f.lean *= fade
    f.step = Math.max(0, f.step - dt)
    f.position.copy(wanted).add(f.offset)
    f.yaw = yaw + f.turn
    avoid(f, beside, side, facing, reach, veer, rush, shun, dt)
    // 行き先が飛んだときに足を急に動かさない。届かない分は差に移す。
    slip.subVectors(f.position, f.last).setY(0)
    const moved = slip.length()
    // 前のコマの動きのうち、今の向きに沿った分。
    const along = moved ? (ago * slip.x + gone * slip.z) / moved : 0
    const most = Math.max(0, along) + brisk * dt * dt
    if (moved > most) {
      slip.multiplyScalar(most / moved - 1)
      f.position.add(slip)
      f.offset.add(slip)
    }
    f.pitch = pitch + f.tip
    f.roll = roll + f.lean
    // 次の床が低いときは遅めに下ろし、高いときは早めに上げて、段の角を越える。
    const swing = Math.min(1, f.held / (f.held + landing))
    // 先に着く踵か母指球から、靴が平らになったときの中央を求める。
    const edge = f.pitch < 0 ? shoe.heel : shoe.ball
    const { x, z } = sole(f, edge, heel)
    const here = support(
      under,
      x + (middle - edge) * Math.sin(f.yaw),
      z + (middle - edge) * Math.cos(f.yaw),
      f.yaw,
    )
    // 急いで下ろす足は、行き先より手前で着く。
    const off = Math.abs(shun(f.position.x, f.position.z, f.yaw)) >= 0.02
    const landed = contact && !waiting && !off && (hurry || !f.step)
    const to = (landed ? here : coming) - floor
    const part = landed ? 1 : to < f.from ? (swing - 0.3) / 0.7 : swing / 0.7
    const path = f.from + (to - f.from) * smooth(part)
    // 下りる足は、靴が段の角を越えるまで下ろさない。
    const rise =
      to < f.from ? Math.max(path, Math.min(f.from, here - floor)) : path
    // 段から手前へ戻す足は、つま先と踵が段の角を越えるまで下ろさない。
    const corner = off
      ? Math.max(
          ...[toe, back].map((d) =>
            under(
              f.position.x + d * Math.sin(f.yaw),
              f.position.z + d * Math.cos(f.yaw),
            ),
          ),
        ) - floor
      : -Infinity
    // 下の段から戻す足は、先に上げる。
    const kept = Math.max(rise, f.rise < 0 ? corner : Math.min(f.rise, corner))
    f.rise += Math.min(climb * dt, Math.max(-climb * dt, kept - f.rise))
    const level = floor + f.rise
    f.position.y += lift(f) + f.rise
    // 立ち姿の収録には、靴底が床から 2 cm ほど浮いたものがあり、下ろさないと着かない。
    const down = hurry || (near && contact && !waiting && !f.step)
    f.fall = down ? Math.min(1, f.fall + dt / 0.1) : 0
    // 収録と靴の厚さが違うので、振り出しの間は靴底を床から離しておく。
    const above = level + clearance * Math.sin(Math.PI * swing) ** 0.7
    let low = bottom(f)
    const height =
      low < above
        ? above + (level - above) * f.fall
        : low + (level - low) * f.fall
    f.position.y += height - low
    heel.y += height - low
    ball.y += height - low
    low = height
    if (
      contact &&
      !waiting &&
      !off &&
      (hurry || (!f.early && !f.step)) &&
      low < level + 0.018 &&
      Math.abs(level - here) < 0.02
    ) {
      f.planted = true
      f.early = false
      f.rise = here - floor
      f.held = 0
      f.end = heel.y < ball.y ? shoe.heel : shoe.ball
      f.pivot.copy(f.end === shoe.heel ? heel : ball)
    }
    return
  }
  f.held += dt
  // 踵から着き、平らになり、つま先を残して離れる。平らなときに支点を移す。
  const next = pitch + f.tip
  f.tip *= Math.exp(-dt / 0.06)
  const end = next < 0 ? shoe.heel : shoe.ball
  const goal = Math.abs(next) < 0.035 ? 0 : next - Math.sign(next) * 0.035
  // 踵が着いてから靴底が平らになるまでを、1 コマで飛ばさない。
  const most = 9 * dt
  if (end !== f.end && Math.abs(f.pitch) > most)
    f.pitch -= Math.sign(f.pitch) * most
  else {
    swap(f, end)
    f.pitch += Math.min(most, Math.max(-most, goal - f.pitch))
  }
  f.roll *= Math.exp(-dt / 0.04)
  // 体が大きく回ったら、支点の上で靴を回す。踵を上げ始めると許すずれが狭くなるので、
  // その差を 1 コマで回さない。
  const twist = wrap(yaw - f.yaw)
  const slack = f.pitch > 0.12 ? 0.25 : 0.6
  if (Math.abs(twist) > slack)
    f.yaw += Math.min(Math.abs(twist) - slack, 6 * dt) * Math.sign(twist)
  f.pivot.y += (floor + f.rise - f.pivot.y) * (1 - Math.exp(-dt / 0.03))
  settle(f)
}

// 今ある場所から始める。浮いた足は、次の place() で行き先との差を取り直す。
export function seat(
  f: Foot,
  position: Vector3,
  rotation: Quaternion,
  planted: boolean,
  rise = 0,
  last = position,
) {
  clear(f)
  f.rise = f.from = rise
  euler.setFromQuaternion(rotation, 'YXZ')
  f.pitch = euler.x
  f.yaw = euler.y
  f.roll = euler.z
  f.position.copy(position)
  f.last.copy(last)
  f.wanted.copy(position).addScalar(9)
  f.planted = planted
  f.held = 0.1
  f.end = f.pitch < 0 ? shoe.heel : shoe.ball
  sole(f, f.end, f.pivot)
}

// 平らにしてから、支点を踵と母指球の間で移す。
export function swap(f: Foot, end: number) {
  if (end === f.end) return
  f.pitch = 0
  f.roll = 0
  settle(f)
  sole(f, end, f.pivot)
  f.end = end
}

export function settle(f: Foot) {
  f.position
    .copy(f.pivot)
    .sub(arm.set(0, -shoe.ankle, f.end).applyQuaternion(orient(f, turn)))
}

export function release(f: Foot, step = 0) {
  f.planted = false
  f.held = f.since = 0
  f.from = f.rise
  f.step = step
  f.dodge.set(0, 0, 0)
  f.drift.set(0, 0, 0)
  aside(f)
}

// 両足の靴が触れない、横の間隔（m）。
const room = 0.13
// 靴の前後の端が、足首からどこまであるか。
const toe = 0.17,
  back = -0.1

// 振り出している足を、着いている足 other の外側へ通す。靴を避ける量は reach（m）まで。
// 途中で前後に避けるほうへ切り替えると、足が other の反対側へ出てから戻ることになる。
function avoid(
  f: Foot,
  other: Foot | null,
  side: number,
  facing: number,
  reach: number,
  veer: number,
  rush: number,
  shun: (x: number, z: number, yaw: number) => number,
  dt: number,
) {
  slip.set(0, 0, 0)
  if (other) {
    const sin = Math.sin(other.yaw),
      cos = Math.cos(other.yaw)
    let most = 0
    const x = f.position.x - other.position.x,
      y = f.position.z - other.position.z
    for (let k = 0; k <= 6; k++) {
      const z = back + ((toe - back) * k) / 6
      const px = x + z * Math.sin(f.yaw),
        py = y + z * Math.cos(f.yaw)
      const along = px * sin + py * cos
      // 靴の前後の端に近づくにつれて避け始める。
      const near = 1 - smooth(Math.max(back - along, along - toe) / 0.06)
      most = Math.max(most, near * (room - side * (px * cos - py * sin)))
    }
    most = side * Math.min(most, reach)
    slip.set(most * cos, 0, -most * sin)
    // 靴どうしが前後に離れていても、体から見て other の反対側へは出さない。脚が
    // 交差するほうが目立つので、この分は reach を超えてよい。
    const c = Math.cos(facing),
      s = Math.sin(facing)
    const over = side * ((x + slip.x) * c - (y + slip.z) * s)
    if (over < 0) {
      slip.x -= side * over * c
      slip.z += side * over * s
    }
    // 避けた先が段にかかると、着けずに宙で待つことになる。下の段から戻す足は、
    // 寄せると段の角を通り抜ける。
    if (f.from > -0.01)
      slip.x += shun(f.position.x + slip.x, f.position.z + slip.z, f.yaw)
  }
  // 行き先のほうが外へ動いた分は、避ける量から引く。両方が足されると、足が外へ
  // 開いてから戻る。
  const out = f.dodge.length()
  if (out && !f.near) {
    const gone =
      ((f.position.x - f.last.x) * f.dodge.x +
        (f.position.z - f.last.z) * f.dodge.z) /
        out +
      out
    const spare = out - Math.max(0, slip.dot(f.dodge) / out)
    f.dodge.multiplyScalar(1 - Math.max(0, Math.min(gone, spare)) / out)
  }
  // 急に横へ飛ばないよう、速さと加速の両方に上限を付ける。
  slip.sub(f.dodge)
  const far = slip.length()
  const speed = Math.min(veer, Math.sqrt(2 * rush * far), far / dt)
  slip.multiplyScalar(far ? speed / far : 0).sub(f.drift)
  f.drift.add(slip.clampLength(0, rush * dt))
  f.dodge.addScaledVector(f.drift, dt)
  f.position.add(f.dodge)
}

// 踏み直す間、足を持ち上げる高さ。
const lift = (f: Foot) =>
  f.step ? 0.045 * Math.sin((Math.PI * f.step) / restep) : 0

function aside(f: Foot) {
  f.offset.subVectors(f.position, f.wanted).sub(f.dodge)
  f.offset.y -= lift(f) + f.rise
  f.turn = wrap(f.yaw - f.aim.yaw)
  f.tip = f.pitch - f.aim.pitch
  f.lean = f.roll - f.aim.roll
}
