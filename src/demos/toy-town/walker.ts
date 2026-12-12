import { Vector2 } from 'three'
import { damp } from '../../shared/math'
import type { Models } from './models'

export class Walker {
  position = new Vector2(-0.65, -2.9)
  velocity = new Vector2()
  angle = 0.12
  stride = 0
  swing = 0

  pose(dt: number, motion: Vector2, reduced: boolean) {
    const distance = motion.length()
    if (distance > 0.00001) {
      const turn = Math.atan2(motion.x, motion.y) - this.angle
      this.angle += damp(0, Math.atan2(Math.sin(turn), Math.cos(turn)), 21, dt)
      this.stride += (distance * Math.PI) / 0.92
    }
    this.swing = damp(this.swing, Math.min(1, distance / (dt || 1) / 3), 18, dt)
    if (this.swing < 0.001 || reduced) this.swing = 0
  }

  draw({ at, place, contact }: Models) {
    const { position: p, angle, stride, swing } = this
    const step = Math.sin(stride) * swing
    const bounce = Math.abs(Math.cos(stride)) * 0.08 * swing
    const red = 0xfc3127
    const blue = 0x2458b9
    const skin = 0xffb677
    const brown = 0x432638
    const cream = 0xfff5de
    at(p.x, 0, p.y, angle)
    contact(0, 0, 1.1, 0.84)
    for (const s of [-1, 1]) {
      const lift = 0.18 * Math.max(0, s * Math.cos(stride)) * swing
      place(
        'tube',
        blue,
        0.16 * s,
        0.39 + lift / 2,
        step * s * 0.14,
        0.24,
        0.48,
        0.26,
        -step * s * 0.63,
      )
      place(
        'egg',
        brown,
        0.16 * s,
        0.135 + lift,
        step * s * 0.3 + 0.055,
        0.32,
        0.28,
        0.48,
      )
    }
    at(p.x, bounce, p.y, angle)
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
