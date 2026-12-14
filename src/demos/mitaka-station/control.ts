// 臨界減衰の解析解。毎フレーム加速度を積分しないので、描画間隔が変わっても追従時間が変わらない。
export class Spring {
  velocity = 0
  value: number
  constructor(initial = 0) {
    this.value = initial
  }
  reset(value = 0) {
    this.value = value
    this.velocity = 0
    return value
  }
  follow(target: number, rate: number, dt: number) {
    const error = this.value - target
    const c = this.velocity + rate * error
    const decay = Math.exp(-rate * dt)
    this.velocity = (this.velocity - rate * c * dt) * decay
    this.value = target + (error + c * dt) * decay
    return this.value
  }
}

export function controller(initialHeading: number) {
  const x = new Spring(),
    z = new Spring(),
    yaw = new Spring(initialHeading)
  return {
    get x() {
      return x.value
    },
    get z() {
      return z.value
    },
    get heading() {
      return yaw.value
    },
    stop() {
      x.reset()
      z.reset()
      yaw.reset(yaw.value)
    },
    steer(dx: number, dz: number, dt: number, reduced: boolean) {
      if (reduced) {
        x.reset(dx)
        z.reset(dz)
        return
      }
      // 指を離した後に惰性で進みすぎないよう、停止と切り返しだけは早く追いつく。
      const rate = dx * x.value + dz * z.value <= 0 ? 23 : 17
      x.follow(dx, rate, dt)
      z.follow(dz, rate, dt)
    },
    face(dx: number, dz: number, dt: number, reduced: boolean) {
      const turn = Math.atan2(dx, dz) - yaw.value
      const target = yaw.value + Math.atan2(Math.sin(turn), Math.cos(turn))
      return reduced ? yaw.reset(target) : yaw.follow(target, 26, dt)
    },
  }
}
