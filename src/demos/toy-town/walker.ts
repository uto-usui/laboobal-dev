import { Vector2, Vector3, Quaternion } from 'three'
import { damp, clamp } from '../../shared/math'
import type { Play } from './sound'
import type { Models } from './models'

/** ときどき目を閉じる。返す値は目の開き具合。 */
export const blink = (time: number, seed: number) =>
  (time * 0.29 + seed * 0.37) % 1 < 0.036 ? 0.12 : 1

export class Walker {
  position = new Vector2(0.75, -1.8)
  velocity = new Vector2()
  angle = 0.12
  stride = 0
  swing = 0

  height = 0
  rise = 0
  squash = 0
  spring = 0
  landed = true
  speed = 0
  /** 着地の強さ。0 から 1。 */
  impact = 0
  play: Play = () => {}

  private held = false
  private buffer = 0
  private grace = 0
  private boosted = false
  private blocked = false
  private lean = 0
  private hat = 0
  blink = 1
  private readonly tilt = new Quaternion()
  private readonly axis = new Vector3(1, 0, 0)
  private readonly intended = new Vector2()
  reduced = false

  jump(boost = false) {
    if (!boost) this.held = true
    if (!boost && !this.landed && this.grace <= 0) {
      this.buffer = 0.12
      return
    }
    this.buffer = this.grace = 0
    this.boosted = boost
    this.rise = boost ? 12 : 8.95
    this.landed = false
    this.spring = this.reduced ? 0 : -1.7
    this.play(boost ? 'spring' : 'jump')
  }

  release() {
    this.held = false
  }

  fall(dt: number, floor: number) {
    // 上昇中に離したら早く頂点に達する。落下中の重さは指を離す時刻によらない。
    this.rise -= dt * (this.rise > 0 && !this.held && !this.boosted ? 48 : 21)
    this.height += this.rise * dt
    if (this.height <= floor) {
      if (!this.landed) {
        this.spring = -Math.min(4, Math.abs(this.rise) * 0.39)
        this.impact = Math.min(1, Math.abs(this.rise) / 12)
        this.play('land')
      }
      this.height = floor
      this.rise = 0
      this.landed = true
      if (this.buffer > 0) {
        const pressed = this.held
        this.jump()
        this.held = pressed
      }
    } else {
      if (this.landed) this.grace = 0.09
      this.landed = false
    }
    this.grace = Math.max(0, this.grace - dt)
    this.buffer = Math.max(0, this.buffer - dt)
    this.spring -= dt * (this.squash * 270 + this.spring * 17)
    this.squash += dt * this.spring
    if (this.reduced) this.spring = this.squash = 0
  }

  steer(goal: Vector2, dt: number) {
    const moving = goal.lengthSq() > 0
    let opposition = 0
    if (moving) {
      const diff = Math.atan2(goal.x, goal.y) - this.angle
      const turn = Math.atan2(Math.sin(diff), Math.cos(diff))
      opposition = Math.max(0, -Math.cos(turn))
      this.angle += damp(0, turn, 17 + 5 * Math.abs(turn), dt)
    }
    if (this.reduced) this.velocity.copy(goal)
    else {
      this.intended.copy(goal).multiplyScalar(1 - 0.56 * opposition)
      this.velocity.lerp(
        this.intended,
        1 - Math.exp(-dt * (moving ? 17 + opposition * 18 : 34)),
      )
    }
    if (this.velocity.lengthSq() < 0.0025) this.velocity.set(0, 0)
  }

  pose(dt: number, motion: Vector2, reduced: boolean) {
    const distance = motion.length()
    const speed = distance / (dt || 1)
    const blocked = this.velocity.length() > 0.57 && speed < 0.1
    if (blocked && !this.blocked && !reduced) {
      this.lean = -0.16
      this.spring = -1.6
    }
    this.blocked = blocked
    if (distance > 0.00001 && this.landed) {
      const last = Math.floor(this.stride)
      this.stride += distance / 0.78
      if (Math.floor(this.stride) !== last) this.play('step')
    }
    if (!reduced && this.landed)
      this.spring -= 0.23 * Math.abs(speed - this.speed)
    this.lean = reduced ? 0 : damp(this.lean, 0.023 * speed, 14, dt)
    this.speed = speed
    // 落ちる間、帽子は体より少し遅れて付いてくる。
    this.hat = reduced
      ? 0
      : damp(
          this.hat,
          this.landed ? 0 : clamp(-this.rise * 0.03, 0, 0.24),
          18,
          dt,
        )
    this.swing = damp(this.swing, Math.min(1, speed * 2.5), 24, dt)
    if (this.swing < 0.001) this.swing = 0
  }

  draw(
    { at, rotate, place, contact }: Models,
    p = this.position,
    sitting = false,
  ) {
    const { angle, stride, swing } = this
    const phase = stride % 1
    const side = Math.floor(stride) % 2 ? 1 : -1
    const step = this.landed ? side * (1 - 2 * phase) * swing : 0.67
    const bounce = this.reduced ? 0 : Math.sin(phase * Math.PI) * 0.083 * swing
    const scale = 1 + clamp(this.squash, -0.15, 0.08)
    const red = 0xf14338
    const shorts = 0x76503b
    const stripe = 0x216450
    const skin = 0xffb677
    const brown = 0x432638
    const cream = 0xfff5de
    at(p.x, 0, p.y, angle)
    const shadow = 1 / (1 + 0.26 * this.height)
    contact(
      0,
      0,
      1.1 * shadow,
      0.84 * shadow,
      this.landed ? this.height + 0.035 : 0.035,
    )
    at(p.x, this.height, p.y, angle, scale)
    for (const s of [-1, 1]) {
      if (sitting) {
        place(
          'tube',
          shorts,
          0.16 * s,
          0.68,
          0.145,
          0.26,
          0.39,
          0.29,
          Math.PI / 2,
        )
        place('tube', skin, 0.16 * s, 0.418, 0.406, 0.176, 0.45, 0.18)
        place('egg', brown, 0.16 * s, 0.21, 0.46, 0.31, 0.21, 0.44)
        continue
      }
      // 接地している靴を、体が進んだ距離だけ後ろに送る。
      const lift = this.landed
        ? s === side
          ? 0
          : 0.19 * Math.sin(phase * Math.PI) * swing
        : s > 0
          ? 0.14
          : 0.045
      place(
        'tube',
        skin,
        0.16 * s,
        0.33 + lift * 0.62,
        step * s * 0.25,
        0.185,
        0.45 + bounce,
        0.21,
        -step * s * 0.63,
      )
      place(
        'tube',
        shorts,
        0.16 * s,
        0.53 + lift * 0.37,
        step * s * 0.102,
        0.29,
        0.26 + bounce,
        0.32,
        -step * s * 0.48,
      )
      place(
        'egg',
        brown,
        0.16 * s,
        0.135 + lift,
        step * s * 0.39 + 0.055,
        0.32,
        0.28,
        0.48,
      )
    }
    at(p.x, this.height + bounce + (sitting ? 0.2 : 0), p.y, angle, scale)
    rotate(this.tilt.setFromAxisAngle(this.axis, this.lean))
    place('egg', shorts, 0, 0.642, 0, 0.69, 0.33, 0.56)
    place('tube', cream, 0, 0.96, 0, 0.72, 0.56, 0.58)
    for (let i = 0; i < 3; i++)
      place('tube', stripe, 0, 0.766 + i * 0.16, 0, 0.733, 0.069, 0.599)
    place('egg', 0xe7a433, 0, 0.965, -0.318, 0.59, 0.58, 0.31)
    for (const s of [-1, 1]) {
      place(
        'egg',
        cream,
        s * 0.392,
        0.97,
        -s * step * 0.15,
        0.245,
        0.42,
        0.27,
        step * s * 0.86,
      )
      place(
        'egg',
        skin,
        s * 0.425,
        0.77 + step * step * 0.15,
        -s * step * 0.34,
        0.225,
        0.24,
        0.24,
      )
    }
    place('egg', brown, 0, 1.53, -0.09, 0.96, 0.95, 0.92)
    place('egg', skin, 0, 1.5, 0.1, 0.937, 0.92, 0.907)
    for (const s of [-1, 1]) {
      place(
        'egg',
        brown,
        s * 0.184,
        1.525,
        0.515,
        0.075,
        0.138 * this.blink,
        0.059,
      )
      place('egg', 0xf48d72, s * 0.3, 1.4, 0.462, 0.17, 0.1, 0.07, 0, s * 0.5)
      place('egg', skin, s * 0.49, 1.47, 0.045, 0.17, 0.21, 0.17)
    }
    const { hat } = this
    place('egg', red, 0, 1.92 + hat, -0.036, 1.072, 0.66, 1.055)
    place('tube', red, 0, 1.84 + hat, 0, 1.12, 0.142, 1.118)
    place('egg', red, 0, 2.21 + hat, -0.04, 0.188, 0.174, 0.188)
  }
}
