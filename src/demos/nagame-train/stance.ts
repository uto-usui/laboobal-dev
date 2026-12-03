import { smooth, wrap } from './palette.ts'
import type { Route } from './route.ts'

// 場面の長さを通常の速さでの秒に換算する。手で送っても同じ構えになる。
export class Stance {
  private readonly seconds = new Float64Array(145)
  private readonly land = new Float64Array(5)
  private number = Infinity
  private start = 0
  private duration = 0
  private step = 0
  private direction = 0

  readonly route: Route
  readonly forced: number | undefined

  constructor(route: Route, forced?: number) {
    this.route = route
    this.forced = forced
  }

  at(s: number, bayView = 0) {
    if (this.forced !== undefined) return this.forced
    if (bayView > 0) return 0.51 * bayView
    if (!this.route.start && s < 300) return 0
    const reach = this.route.at(s)
    if (reach.number !== this.number) {
      this.number = reach.number
      this.start = reach.start
      this.duration = 0
      this.direction = reach.scene === 4 ? -1 : 1
      // 高い構えは1回で180秒まで。間を10分以上空ける。
      const place = wrap(reach.number, 10)
      const high = (reach.scene === 0 || reach.scene === 2) && place < 2
      const earlier =
        high && place === 1 ? this.route.at(reach.start - 0.001) : undefined
      const reserved =
        earlier !== undefined &&
        ((earlier.scene === 0 && earlier.length >= 1320) ||
          (earlier.scene === 2 && earlier.length >= 1320))
      if (this.direction === -1 || (high && !reserved)) {
        this.step = reach.length / (this.seconds.length - 1)
        for (let i = 1; i < this.seconds.length; i++) {
          const at = this.start + (i - 0.5) * this.step
          this.route.sample(at, this.land, reach)
          this.duration +=
            this.step / this.route.targetSpeed(at, this.land[2], reach)
          this.seconds[i] = this.duration
        }
      }
    }
    if (this.duration < 120) return 0
    const step = Math.min(
      (s - this.start) / this.step,
      this.seconds.length - 1.00001,
    )
    const before = Math.floor(step)
    const elapsed =
      this.seconds[before] +
      (this.seconds[before + 1] - this.seconds[before]) * (step - before)
    const ascent = this.direction === 1 ? Math.max(0, this.duration - 180) : 0
    return (
      this.direction *
      smooth(Math.min(elapsed - ascent, this.duration - elapsed) / 40)
    )
  }
}
