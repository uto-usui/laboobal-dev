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
  // 前のコマに描いた位置と傾き、そのコマで動いた量と回った量。
  last: Vector3
  was: { pitch: number; yaw: number }
  pace: Vector3
  whirl: { pitch: number; yaw: number }
  // 行き先が 1 コマで動く量と、前のコマで行き先が飛んだか。
  trend: Vector3
  leapt: boolean
  // 収録で次に着くまでの秒数。
  landing: number
  // 振り出しの間、靴底を床から離しておく高さ。
  gap: number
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
  was: { pitch: 0, yaw: 0 },
  whirl: { pitch: 0, yaw: 0 },
  pace: new Vector3(),
  trend: new Vector3(),
  leapt: true,
  landing: 0,
  gap: 0,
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
// 踵から着いた靴の、つま先を下ろす速さを上げてよい加速（rad/s²）。
const slap = 180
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
// 浮いた足の速さと向きが変わる割合の上限（m/s²）。
const steer = 86
// 行き先で止まるときの減速（m/s²）。steer より小さくして、向きを変える余裕を残す。
const halt = 69
const smooth = (v: number) => {
  const t = Math.min(1, Math.max(0, v))
  return t * t * (3 - 2 * t)
}

export function clear(f: Foot) {
  f.offset.set(0, 0, 0)
  f.turn = f.tip = f.lean = f.step = f.held = f.fall = f.gap = 0
  f.planted = f.early = f.ahead = f.near = false
  f.leapt = true
  f.trend.set(0, 0, 0)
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
  // ホームの縁の内側へ戻す量（z）。
  brink: (z: number) => number,
  dt: number,
) {
  f.pace.subVectors(f.position, f.last)
  const { x: ago, z: gone } = f.pace
  f.last.copy(f.position)
  f.whirl = { pitch: f.pitch - f.was.pitch, yaw: wrap(f.yaw - f.was.yaw) }
  f.was = { pitch: f.pitch, yaw: f.yaw }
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
  // 行き先が、前のコマの動きから外れて飛んだか。
  slip.subVectors(wanted, f.wanted)
  const leap = f.leapt ? slip.length() > 0.1 : slip.distanceTo(f.trend) > 0.03
  if (!leap) f.trend.copy(slip)
  f.leapt = leap
  f.wanted.copy(wanted)
  f.aim = { pitch, yaw, roll }
  // 向かう先が変わったら、今の足の位置から改めて寄せる。
  // 今の速さのまま動かし始めないと、足が 1 コマだけ止まるか、逆へ動く。
  if (!f.planted && (leap || ahead !== f.ahead)) {
    aside(f)
    coast(f)
  }
  f.ahead = ahead
  // 立ち姿では収録の足が離れないので、ここで戻さないと着けなくなる。
  if (!contact || near) f.early = false
  // 収録の足がすぐ着き直すときは、離さない。
  if (f.planted && !contact && f.held > 0.08 && landing > 0.1) {
    release(f)
  }
  if (!f.planted) {
    f.held += dt
    f.since += dt
    // 寄せきる前に着くと、足の間隔が狭いまま残る。もう片方の足で立っているので、着くのを待つ。
    const waiting = near && !hurry && Math.hypot(f.offset.x, f.offset.z) > 0.01
    if (waiting) landing = Math.max(landing, 0.08)
    f.landing = landing
    // 差は、次に着くまでに消しきる。
    // 離した直後は床に近いので、ゆっくり寄せ始める。行き先が変わったときも同じ。
    const ease = Math.min(1, f.since / 0.05)
    const fade = Math.exp(
      (-dt * ease) / Math.min(0.09, Math.max(0.03, landing / 3)),
    )
    const far = f.offset.length()
    // 遠くへ離れた足を、1 コマで飛ばさない。
    f.offset.multiplyScalar(far ? Math.max(fade, 1 - (4 * dt * ease) / far) : 0)
    f.turn = ebb(f.turn, fade, dt)
    f.tip = ebb(f.tip, fade, dt)
    f.lean *= fade
    f.step = Math.max(0, f.step - dt)
    f.position.copy(wanted).add(f.offset)
    f.yaw = yaw + f.turn
    avoid(f, beside, side, facing, reach, veer, rush, shun, brink, dt)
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
    // 速さを急に変えないので、行き先で止まれる速さを超えると、外へ行きすぎてから戻る。
    // 行き先も動いているので、その動きとの差で比べる。
    bypass(f, wanted, beside, side, facing, reach, shun, brink)
    const left = slip.add(wanted).sub(f.last).sub(f.trend).setY(0).length()
    slip.subVectors(f.position, f.last).sub(f.trend).setY(0)
    const going = slip.length(),
      safe =
        Math.max(0, Math.sqrt(2 * halt * left) * dt - 0.5 * halt * dt * dt) +
        0.002
    if (going > safe) {
      slip.multiplyScalar(safe / going - 1)
      f.position.add(slip)
      f.offset.add(slip)
    }
    // 縁へ向かう足も、縁の手前で止まれる速さまでにする。away は縁までの距離で、1 m より
    // 遠ければ 1。
    const way = Math.sign(f.position.z - f.last.z),
      away = Math.max(0, 1 - Math.abs(brink(f.last.z + way)))
    const quick =
      Math.abs(f.position.z - f.last.z) -
      Math.max(0, Math.sqrt(2 * halt * away) * dt - 0.5 * halt * dt * dt)
    if (quick > 0) {
      f.position.z -= way * quick
      f.offset.z -= way * quick
    }
    // 逆向きにも、1 コマで動きを変えない。
    slip.subVectors(f.last, f.position).setY(0)
    slip.x += ago
    slip.z += gone
    const swerve = slip.length(),
      bend = steer * dt * dt
    if (swerve > bend) {
      slip.multiplyScalar(1 - bend / swerve)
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
    const gap = clearance * Math.sin(Math.PI * swing) ** 0.7
    // 振り出しの後半では、着くまでの時間が延びても上げ直さない。
    const up = swing > 0.5 && f.gap > 0 ? 0 : 0.9 * dt
    f.gap += Math.min(up, Math.max(-0.6 * dt, gap - f.gap))
    const above = level + f.gap
    let low = bottom(f)
    const height =
      low < above
        ? above + (level - above) * f.fall
        : low + (level - low) * f.fall
    f.position.y += height - low
    heel.y += height - low
    ball.y += height - low
    low = height
    // 離した直後に収録が切り替わっても、すぐには着き直さない。
    if (
      contact &&
      f.held > 0.2 &&
      !waiting &&
      !off &&
      (hurry || (!f.early && !f.step)) &&
      low < level + 0.018 &&
      Math.abs(level - here) < 0.02
    ) {
      f.planted = true
      f.early = false
      // 残すと、収録の足が離れても離さなくなる。
      f.step = 0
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
  const flat = Math.abs(next) < 0.035 ? 0 : next - Math.sign(next) * 0.035
  // 着いた足のつま先は、下ろし始めたら上げ直さない。
  const goal = Math.max(flat, Math.min(0, f.pitch))
  // 踵が着いてから靴底が平らになるまでを、1 コマで飛ばさない。つま先を下ろす速さも急に
  // 上げない。体に合わせて踵を上げた足に掛けると、踏み直しが遅れる。
  const quick =
    f.pitch < 0 ? Math.max(0, f.whirl.pitch) + slap * dt * dt : Infinity
  const most = Math.min(9 * dt, quick)
  if (end !== f.end && Math.abs(f.pitch) > most)
    f.pitch -= Math.sign(f.pitch) * most
  else {
    const left = end === f.end ? most : most - Math.abs(f.pitch)
    swap(f, end)
    f.pitch += Math.min(left, Math.max(-left, goal - f.pitch))
  }
  f.roll *= Math.exp(-dt / 0.04)
  // 体が大きく回ったら、支点の上で靴を回す。踵を上げ始めると許すずれが狭くなるので、
  // その差を 1 コマで回さない。
  const twist = wrap(yaw - f.yaw)
  const slack = f.pitch > 0.12 ? 0.25 : 0.6
  const held = f.yaw
  if (Math.abs(twist) > slack)
    f.yaw += Math.min(Math.abs(twist) - slack, 6 * dt) * Math.sign(twist)
  f.pivot.y += (floor + f.rise - f.pivot.y) * (1 - Math.exp(-dt / 0.03))
  settle(f)
  // 段の手前で回すと、足首が段の中へ入ることがある。そのときは回さない。
  if (
    f.yaw !== held &&
    under(f.position.x, f.position.z) > floor + f.rise + 0.02
  ) {
    f.yaw = held
    settle(f)
  }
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
  f.was = { pitch: f.pitch, yaw: f.yaw }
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
  // 着いている足は、体に合わせて踵を上げ直していることがある。描いた姿から離さないと、
  // 伸びた脚の膝が 1 コマだけ大きく動く。
  f.position.copy(f.last).add(f.pace)
  f.pitch = f.was.pitch + f.whirl.pitch
  f.yaw = f.was.yaw + f.whirl.yaw
  f.planted = false
  f.held = f.since = f.gap = 0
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

// 足が at にあるとき、着いている足 other と段を避けて動く量を、slip に入れる。
function bypass(
  f: Foot,
  at: Vector3,
  other: Foot | null,
  side: number,
  facing: number,
  reach: number,
  shun: (x: number, z: number, yaw: number) => number,
  brink: (z: number) => number,
) {
  slip.set(0, 0, 0)
  if (other) {
    const sin = Math.sin(other.yaw),
      cos = Math.cos(other.yaw)
    let most = 0
    const x = at.x - other.position.x,
      y = at.z - other.position.z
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
  }
  // 段にかかると、靴の先が段の中を通るか、着けずに宙で待つことになる。下の段から
  // 戻す足は、寄せると段の角を通り抜ける。
  if (f.from > -0.01) slip.x += shun(at.x + slip.x, at.z + slip.z, f.yaw)
  slip.z += brink(at.z + slip.z)
}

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
  brink: (z: number) => number,
  dt: number,
) {
  bypass(f, f.position, other, side, facing, reach, shun, brink)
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

// 向きの差を消す。1 コマに回す角度には上限を付ける。
const ebb = (a: number, fade: number, dt: number) =>
  a - Math.min(Math.abs(a) * (1 - fade), swivel * dt) * Math.sign(a)
const swivel = 5

// 行き先との差を、足が前のコマと同じだけ動いた所から取る。
function coast(f: Foot) {
  f.offset.add(f.pace)
  f.since = 0
}

function aside(f: Foot) {
  f.offset.subVectors(f.position, f.wanted).sub(f.dodge)
  f.offset.y -= lift(f) + f.rise
  f.turn = wrap(f.yaw - f.aim.yaw)
  f.tip = f.pitch - f.aim.pitch
  f.lean = f.roll - f.aim.roll
}
