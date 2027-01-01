// 操作から位置と向きを決める。control.ts の controller() と同じ形で、
// 逆のキーが入ったときだけ、足を踏み替える時間をとって向き直る。

interface Turn {
  time: number
  span: number
  // 回り始めの速度と向き。angle は回る量で、符号が回る側を表す。
  vx: number
  vz: number
  yaw: number
  angle: number
  // 向き直ったあとの速度と、その変わる速さ。途中で入力が変わっても 1 コマで跳ばさない。
  x: number
  z: number
  ax: number
  az: number
}

export interface State {
  vx: number
  vz: number
  ax: number
  az: number
  yaw: number
  rate: number
  turn: Turn | null
  // 壁や人に沿って滑っているときの、実際に進む向き。
  slide: number | null
  // 階段とエスカレーターでは、向き直る時間をとらない。
  ramp: boolean
}

export interface Feel {
  start: number
  stop: number
  // 直角に曲がるときに速度が追いつく速さ。
  corner: number
  // 走りの加速と、走りから歩きへの減速。今の足運びに合わせた値。
  run: number
  face: number
  // 歩きと走りで、逆のキーから向き直り終わるまでの秒数。
  walkTurn: number
  runTurn: number
  // 向き直ったあと元の速さに戻るまでの、上の秒数に対する比。
  regain: number
}

export const feel: Feel = {
  start: 23,
  stop: 23,
  corner: 23,
  run: 17,
  face: 8,
  walkTurn: 0.8,
  runTurn: 1,
  regain: 1.3,
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const ease = (a: number) => a * a * (3 - 2 * a)

function spring(
  value: number,
  slope: number,
  goal: number,
  rate: number,
  dt: number,
) {
  const error = value - goal
  const c = slope + rate * error
  const decay = Math.exp(-rate * dt)
  return [goal + (error + c * dt) * decay, (slope - rate * c * dt) * decay]
}

export function advance(s: State, x: number, z: number, dt: number, f: Feel) {
  const goal = Math.hypot(x, z)
  const speed = Math.hypot(s.vx, s.vz)
  const along = goal && speed ? (x * s.vx + z * s.vz) / (goal * speed) : 1
  if (s.turn) {
    const end = s.turn.yaw + s.turn.angle
    // 向き直る途中で止まるか、別の向きのキーが入ったら、今の姿勢と速度から続ける。
    if (!goal || Math.cos(Math.atan2(x, z) - end) < 0.7) s.turn = null
  }
  if (s.ramp) s.turn = null
  else if (!s.turn && goal && (speed > 0.5 ? along < -0.5 : true)) {
    const angle = wrap(Math.atan2(x, z) - s.yaw)
    // 止まっているときも、後ろへ歩き出すには向き直る時間がいる。
    if (Math.abs(angle) > 1.8)
      s.turn = {
        time: 0,
        span:
          f.walkTurn +
          (f.runTurn - f.walkTurn) * Math.min(1, Math.max(0, (speed - 2) / 2)),
        vx: s.vx,
        vz: s.vz,
        yaw: s.yaw,
        angle,
        x,
        z,
        ax: 0,
        az: 0,
      }
  }
  const { turn } = s
  if (turn) {
    turn.time += dt
    const u = Math.min(1, turn.time / turn.span)
    const { vx, vz, yaw } = s
    // 減速はキーを押したコマから始める。
    const blend =
      1 -
      (1 - Math.min(1, turn.time / turn.span / f.regain)) ** (1.35 * f.regain)
    const rate = Math.max(goal, speed) > 2.6 ? f.run : f.corner
    ;[turn.x, turn.ax] = spring(turn.x, turn.ax, x, rate, dt)
    ;[turn.z, turn.az] = spring(turn.z, turn.az, z, rate, dt)
    s.vx = turn.vx + (turn.x - turn.vx) * blend
    s.vz = turn.vz + (turn.z - turn.vz) * blend
    const w = Math.min(1, Math.max(0, (u - 0.12) / 0.88))
    s.yaw = turn.yaw + turn.angle * (0.55 * w + 0.45 * ease(w))
    s.ax = (s.vx - vx) / dt
    s.az = (s.vz - vz) / dt
    s.rate = (s.yaw - yaw) / dt
    if (turn.time >= turn.span * Math.max(1, f.regain)) s.turn = null
    return
  }
  const rate = !goal
    ? f.stop
    : Math.max(goal, speed) > 2.6 && along > 0
      ? f.run
      : f.corner + (f.start - f.corner) * Math.min(1, Math.max(0, along))
  ;[s.vx, s.ax] = spring(s.vx, s.ax, x, rate, dt)
  ;[s.vz, s.az] = spring(s.vz, s.az, z, rate, dt)
  const face = goal
    ? s.yaw + wrap((s.slide ?? Math.atan2(x, z)) - s.yaw)
    : s.yaw
  ;[s.yaw, s.rate] = spring(s.yaw, s.rate, face, s.ramp ? 12 : f.face, dt)
}

export function drive(heading: number, f: Feel = feel) {
  const state: State = {
    vx: 0,
    vz: 0,
    ax: 0,
    az: 0,
    yaw: heading,
    rate: 0,
    turn: null,
    slide: null,
    ramp: false,
  }
  let still = false
  return {
    state,
    feel: f,
    get x() {
      return state.vx
    },
    get z() {
      return state.vz
    },
    get heading() {
      return state.yaw
    },
    stop() {
      Object.assign(state, {
        vx: 0,
        vz: 0,
        ax: 0,
        az: 0,
        rate: 0,
        turn: null,
        slide: null,
      })
    },
    steer(x: number, z: number, dt: number, reduced: boolean) {
      still = reduced
      if (!reduced) {
        advance(state, x, z, dt, f)
        state.slide = null
        return
      }
      Object.assign(state, { vx: x, vz: z, ax: 0, az: 0, rate: 0, turn: null })
      if (Math.hypot(x, z) > 0.001)
        state.yaw += wrap(Math.atan2(x, z) - state.yaw)
    },
    // 動きを減らす設定で動かしている。
    get reduced() {
      return still
    },
    // 向きは steer() で決める。運ばれている間と、壁や人に沿って滑っている間は、
    // 実際に進む向きに合わせる。
    face(x: number, z: number, dt: number, reduced: boolean) {
      still = reduced
      if (Math.hypot(state.vx, state.vz) > 0.001) {
        const way = Math.atan2(x, z)
        if (
          Math.hypot(x, z) > 0.4 * dt &&
          Math.abs(wrap(way - Math.atan2(state.vx, state.vz))) > 0.15
        )
          state.slide = way
        return state.yaw
      }
      const goal = state.yaw + wrap(Math.atan2(x, z) - state.yaw)
      if (reduced) state.yaw = goal
      else [state.yaw, state.rate] = spring(state.yaw, state.rate, goal, 12, dt)
      return state.yaw
    },
    // 今のキーを押し続けたときの、先の位置（今からの差）と向き。
    predict(x: number, z: number, times: number[]) {
      const s: State = { ...state, turn: state.turn && { ...state.turn } }
      const dt = 1 / 30
      let px = 0,
        pz = 0,
        t = 0
      return times.map((end) => {
        for (; t < end - 1e-6; t += dt) {
          advance(s, x, z, dt, f)
          px += s.vx * dt
          pz += s.vz * dt
        }
        return { x: px, z: pz, yaw: s.yaw }
      })
    },
  }
}
export type Drive = ReturnType<typeof drive>
