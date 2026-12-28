import { Quaternion, Vector3 } from 'three'
import { shoe } from './feet'
import type { legs } from './legs'
import type { Placed } from './library'

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const smooth = (t: number) => t * t * (3 - 2 * t)

// 腰を上下に動かしてよい量と、下げずに保つ腰の高さ（m）、踵を上げてよい角度（ラジアン）。
// speed は、描く足首が動いてよい速さ（m/s）。今の足運びは、歩調を合わせ直すときに足が跳ぶ。
export const limits = {
  drop: 0.05,
  waist: 0.79,
  tiptoe: 1.05,
  speed: 12,
}
// 階段で足を合わせ直す一歩の、平均の速さ（m/s）、短いときと長いときの時間（秒）、
// 0.24 秒かけるときに足を上げる高さ、踏み直さずに待つ距離、
// 床に残した足のために腰を下げてよい量（m）。
const catching = {
  speed: 3.2,
  span: [0.1, 0.24],
  rise: 0.07,
  near: 0.1,
  sink: 0.06,
}

export interface End {
  place: Vector3
  turn: Quaternion
}
interface Stance {
  planted: boolean
  swing: number
}
interface Root {
  x: number
  y: number
  z: number
}

// 今の足運びが描く足首を、着いた場所に留める。走って引き返すと、着いたあとに足が
// 横へ戻ったり、届かなくなった足が床を引きずったりする。
export function plant({ full, limbs }: ReturnType<typeof legs>) {
  const feet = [0, 1].map(() => ({
    // 描いた足首と、今の足運びの足首の差。
    gap: new Vector3(),
    // 描いた踵と母指球の位置。
    ends: [new Vector3(), new Vector3()],
    // 描いた足首の位置。
    last: null as Vector3 | null,
    down: false,
    // 今の足運びでは着いているが、届かないので離した。
    free: false,
    swing: 0,
    raise: 0,
    // 階段の足に合わせ直す一歩の残り。hold は、もう片方が着くまで床に残している。
    catch: null as null | 'hold' | 'step',
    time: 0,
    span: 0,
    from: { place: new Vector3(), turn: new Quaternion() },
  }))
  const flat = new Vector3(),
    hip = new Vector3(),
    point = new Vector3(),
    fore = new Vector3(),
    base = new Vector3(),
    first = new Vector3(),
    right = new Vector3(1, 0, 0),
    tip = new Quaternion(),
    sole = new Quaternion()
  let sink = 0
  const under = (z: number, turn: Quaternion, out: Vector3) =>
    out.set(0, -shoe.ankle, z).applyQuaternion(turn)
  const offsets = [shoe.heel, shoe.ball]

  function reset() {
    sink = 0
    for (const f of feet) {
      f.gap.set(0, 0, 0)
      f.last = null
      f.down = f.free = false
      f.swing = f.raise = 0
      f.catch = null
    }
  }
  // 階段では、どの段にどちらの足を置くかが位置で決まる。歩いてきた足と左右が逆のときや
  // 遠いときは、浮いた足から順に一歩ずつ合わせる。now は画面に出している足。
  function align(now: (End & { planted: boolean })[]) {
    now.forEach((end, i) => {
      const f = feet[i]
      f.from.place.copy(end.place)
      f.from.turn.copy(end.turn)
      f.catch = end.planted ? 'hold' : 'step'
      f.time = 0
    })
  }
  // 別の姿勢から移るとき、その足首との差から始める。
  function start(i: number, gap: Vector3, swing: number) {
    const f = feet[i]
    f.gap.copy(gap)
    f.last = null
    f.down = f.free = false
    f.swing = swing
    f.raise = 0
    f.catch = null
    sink = 0
  }

  // ends を書き換え、腰を下げる量と、足が床に着いているかを返す。
  function step(
    ends: End[],
    stances: readonly Stance[],
    joints: Placed,
    root: Root,
    heading: Quaternion,
    ground: number,
    // 階段などで足を留めないときに、差を 1 コマで残す割合。留めるときは null。
    keep: number | null,
    dt: number,
  ) {
    const hold = keep === null
    const waist = joints.position[0].y + root.y - ground - limits.waist
    const drop = clamp(waist, 0, limits.drop)
    // 今の足運びは、離した足にも届くように腰を下げている。その分を戻す。
    let low = hold ? clamp(-waist, 0, limits.drop) : 0
    const planted = [false, false]
    // 合わせ直す足が、今の足運びの足にどれだけ寄ったか。
    const follow = [1, 1]
    const away = feet.map(({ from }, i) => {
      flat.subVectors(from.place, ends[i].place)
      return Math.hypot(flat.x, flat.z) + Math.abs(flat.y)
    })
    ends.forEach(({ place, turn }, i) => {
      const f = feet[i],
        stance = stances[i]
      base.copy(place)
      hip
        .copy(joints.position[limbs[i].thigh])
        .applyQuaternion(heading)
        .add(root as Vector3)
      const need = () => {
        flat.subVectors(place, hip).setY(0)
        const tall = Math.sqrt(
          Math.max(0.09, (full - 0.003) ** 2 - flat.lengthSq()),
        )
        return place.y + tall - hip.y
      }
      // 着く前の足は、跳ばない範囲で、脚が届くところに置く。
      const near = () => {
        if (f.last) {
          flat.subVectors(place, f.last).setY(0)
          const far = flat.length() - limits.speed * dt
          if (far > 0) place.addScaledVector(flat.normalize(), -far)
        }
        flat.subVectors(place, hip).setY(0)
        const tall = Math.min(full - 0.004, hip.y - drop - place.y)
        const far =
          flat.length() -
          Math.sqrt(Math.max(0, (full - 0.004) ** 2 - tall ** 2))
        if (far > 0) place.addScaledVector(flat.normalize(), -far)
      }
      if (!stance.planted || !hold) f.free = false
      else if (f.free) {
        // 体の前で離した足は、届くようになったら着き直す。
        fore.set(0, 0, 1).applyQuaternion(turn)
        flat.subVectors(place, hip)
        const ahead = flat.x * fore.x + flat.z * fore.z
        if (ahead > 0 && need() > 0) f.free = false
      }
      if (hold) f.catch = null
      const before = f.raise
      let on = stance.planted && !f.free
      if (on && hold) {
        if (!f.down) {
          place.add(f.gap)
          near()
        }
        first.subVectors(place, base)
        fore.set(0, 0, 1).applyQuaternion(turn)
        const end = fore.y > 0.01 ? 0 : 1
        const put = (raise: number) => {
          tip.setFromAxisAngle(right, raise)
          sole.copy(turn).multiply(tip)
          under(offsets[end], turn, point).add(base)
          const { y } = point
          if (f.down) point.copy(f.ends[end])
          else point.add(first)
          point.y = y
          place.copy(point).sub(under(offsets[end], sole, flat))
        }
        const pitch = Math.asin(clamp(-fore.y, -1, 1))
        put(0)
        let raise = 0
        flat.subVectors(place, hip)
        const behind = flat.x * fore.x + flat.z * fore.z < 0
        if (end === 1 && behind && need() < 0) {
          let a = 0,
            b = Math.max(0, limits.tiptoe - pitch)
          for (let k = 0; k < 9; k++) {
            put((a + b) / 2)
            if (need() < 0) a = (a + b) / 2
            else b = (a + b) / 2
          }
          raise = b
        }
        f.raise = clamp(raise, before - 9 * dt, before + 9 * dt)
        if (end === 0) f.raise = 0
        put(f.raise)
        if (need() < -Math.max(drop, 0.015)) {
          f.free = true
          on = false
          f.raise = before
          place.copy(base)
        } else {
          low = Math.min(low, need())
          turn.copy(sole)
        }
      }
      if (!hold && f.catch) {
        const other = feet[1 - i],
          { from } = f
        follow[i] = 0
        if (f.catch === 'hold') {
          const far = away[i] > catching.near
          const first = other.catch !== 'hold' || away[i] >= away[1 - i]
          place.copy(from.place)
          if (
            (other.catch !== 'step' && first && (far || !stance.planted)) ||
            need() < -catching.sink
          )
            f.catch = 'step'
          else {
            turn.copy(from.turn)
            low = Math.min(low, need())
          }
        }
        on = f.catch === 'hold'
        if (f.catch === 'step') {
          f.time += dt
          if (f.time === dt)
            f.span = clamp(
              from.place.distanceTo(base) / catching.speed,
              catching.span[0],
              catching.span[1],
            )
          const u = Math.min(1, f.time / f.span),
            k = smooth(u)
          follow[i] = k
          place.copy(from.place).lerp(base, k)
          place.y +=
            catching.rise * (f.span / catching.span[1]) * Math.sin(Math.PI * u)
          tip.copy(turn)
          turn.copy(from.turn).slerp(tip, k)
          if (u === 1) {
            f.catch = null
            on = stance.planted
          }
        }
        f.raise = 0
      } else if (!on || !hold) {
        if (!hold) f.gap.multiplyScalar(keep)
        else if (f.free) {
          const slow = Math.exp(-6 * dt)
          f.gap.x *= slow
          f.gap.z *= slow
          f.gap.y += (0.03 - f.gap.y) * (1 - Math.exp(-12 * dt))
        } else {
          // 振り出しの終わりに向けて差を消す。残りが短いときは、残したまま着く。
          const rest = (s: number) => 1 - smooth(clamp(s / 0.85, 0, 1))
          const last = f.down || f.swing > stance.swing ? 0 : f.swing
          const size = f.gap.length()
          const left = rest(stance.swing) / Math.max(1e-6, rest(last))
          if (size > 1e-6)
            f.gap.multiplyScalar(
              Math.max(clamp(left, 0, 1), 1 - (1.5 * dt) / size, 0),
            )
        }
        f.raise = before * Math.exp(-10 * dt)
        turn.multiply(tip.setFromAxisAngle(right, f.raise))
        place.add(f.gap)
        if (hold) {
          near()
          const bottom = Math.min(
            ...offsets.map((z) => under(z, turn, point).y + place.y),
          )
          place.y += Math.max(0, ground - bottom)
        }
        if (on) low = Math.min(low, need())
      }
      f.swing = stance.planted ? 0 : stance.swing
      f.down = on && hold
      f.gap.subVectors(place, base)
      f.last = (f.last ?? new Vector3()).copy(place)
      offsets.forEach((z, k) => {
        under(z, turn, f.ends[k]).add(place)
      })
      planted[i] = on
    })
    if (low < sink) sink = Math.max(low, sink - 1.5 * dt)
    else sink += (low - sink) * (1 - Math.exp(-12 * dt))
    if (hold) sink = Math.max(sink, -drop)
    return { sink, planted, follow, raise: feet.map((f) => f.raise) }
  }
  // 今の足運びの足との差が残っている。
  const busy = () =>
    Math.abs(sink) > 1e-4 ||
    feet.some((f) => f.catch || f.gap.length() > 1e-4 || f.raise > 1e-3)
  return { reset, start, align, step, busy }
}
