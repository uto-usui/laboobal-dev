import { Vector2 } from 'three'
import { damp, clamp } from '../../shared/math'
import type { Play } from './sound'
import type { Models } from './models'

export class Walker {
  position = new Vector2(-0.65, -2.9)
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
  play: Play = () => {}

  jump(boost = false) {
    if (!this.landed && !boost) return
    this.rise = boost ? 12 : 8.8
    this.landed = false
    this.spring = -1.7
    this.play(boost ? 'spring' : 'jump')
  }

  fall(dt: number, floor: number) {
    this.rise -= dt * 21
    this.height += this.rise * dt
    if (this.height <= floor) {
      if (!this.landed) {
        this.spring = -Math.min(4, Math.abs(this.rise) * 0.39)
        this.play('land')
      }
      this.height = floor
      this.rise = 0
      this.landed = true
    } else this.landed = false
    this.spring -= dt * (this.squash * 270 + this.spring * 17)
    this.squash += dt * this.spring
  }

  pose(dt: number, motion: Vector2, reduced: boolean) {
    const distance = motion.length()
    if (distance > 0.00001) {
      const turn = Math.atan2(motion.x, motion.y) - this.angle
      this.angle += damp(0, Math.atan2(Math.sin(turn), Math.cos(turn)), 21, dt)
      if (this.landed) {
        const last = Math.floor(this.stride)
        this.stride += distance / 0.78
        if (Math.floor(this.stride) !== last) this.play('step')
      }
    }
    const speed = distance / (dt || 1)
    if (!reduced && this.landed)
      this.spring -= 0.25 * Math.abs(speed - this.speed)
    this.speed = speed
    this.swing = damp(this.swing, Math.min(1, speed * 2.5), 22, dt)
    if (this.swing < 0.001 || reduced) this.swing = 0
  }

  draw({ at, place, contact }: Models) {
    const { position: p, angle, stride, swing } = this
    const phase = stride % 1
    const side = Math.floor(stride) % 2 ? 1 : -1
    const step = this.landed ? side * (1 - 2 * phase) * swing : 0.67
    const bounce = Math.sin(phase * Math.PI) * 0.083 * swing
    const scale = 1 + clamp(this.squash, -0.15, 0.08)
    const red = 0xfc3127
    const blue = 0x2458b9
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
        blue,
        0.16 * s,
        0.39 + lift / 2,
        step * s * 0.171,
        0.24,
        0.48 + bounce,
        0.26,
        -step * s * 0.63,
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
    at(p.x, this.height + bounce, p.y, angle, scale)
    place('egg', cream, 0, 0.92, 0, 0.74, 0.78, 0.57)
    place('egg', blue, 0, 0.71, 0, 0.77, 0.59, 0.63)
    place('egg', 0xffa313, 0, 0.94, -0.33, 0.68, 0.74, 0.38)
    for (const s of [-1, 1]) {
      place('box', blue, 0.2 * s, 1, 0.21, 0.105, 0.36, 0.08, -0.28)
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
    place('egg', brown, 0, 1.53, -0.09, 1.03, 0.98, 0.96)
    place('egg', skin, 0, 1.5, 0.1, 0.995, 0.886, 0.934)
    for (const s of [-1, 1]) {
      place('egg', brown, s * 0.184, 1.525, 0.531, 0.075, 0.138, 0.059)
      place('egg', skin, s * 0.49, 1.47, 0.045, 0.17, 0.21, 0.17)
    }
    place('egg', red, 0, 1.88, -0.05, 1.14, 0.76, 1.13)
    place('egg', 0xe6221c, 0, 1.833, 0.364, 1.06, 0.105, 0.76, -0.14)
    place('egg', cream, 0, 2.26, -0.05, 0.142, 0.09, 0.142)
  }
}
