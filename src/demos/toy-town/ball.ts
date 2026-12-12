import { Quaternion, Vector2, Vector3 } from 'three'
import type { Models } from './models'
import type { Town } from './town'

const axis = new Vector3()
const rotation = new Quaternion()
const normal = new Vector2()
const before = new Vector2()
const panels = [0xff5a32, 0xfffbdb, 0x227be1, 0xfffbdb, 0xffbc11, 0xfffbdb]
const radius = 0.42

export class Ball {
  enabled = true
  position = new Vector2()
  velocity = new Vector2()
  orientation = new Quaternion()
  height = 0
  rise = 0

  constructor(x: number, z: number) {
    this.reset(x, z)
  }

  reset(x: number, z: number) {
    this.position.set(x, z)
    this.velocity.set(0, 0)
    this.orientation.setFromAxisAngle(axis.set(0, 0, 1), 0.34)
    this.height = this.rise = 0
  }

  update(dt: number, town: Town, player: Vector2, feet = 0) {
    if (!this.enabled) return
    const p = this.position
    const v = this.velocity
    const distance = normal.subVectors(p, player).length()
    if (
      distance < 0.84 &&
      distance > 0 &&
      this.height < feet + 1 &&
      feet < this.height + 0.84
    ) {
      normal.divideScalar(distance)
      p.addScaledVector(normal, 0.84 - distance)
      if (v.dot(normal) < 4.8) {
        v.addScaledVector(normal, 7.8 - v.dot(normal))
        this.rise = 3.8
        town.play('kick')
      }
    }
    if (!v.lengthSq() && !this.rise) return
    this.rise -= dt * 16
    this.height += dt * this.rise
    if (this.height < 0) {
      this.height = 0
      this.rise = this.rise < -1 ? -this.rise * 0.48 : 0
    }
    p.addScaledVector(v, dt)
    before.copy(p)
    town.move(p, radius)
    town.bumpBall(p, radius, this.height)
    normal.subVectors(p, before).normalize()
    if (v.dot(normal) < 0) v.addScaledVector(normal, -1.74 * v.dot(normal))
    axis.set(v.y, 0, -v.x).normalize()
    rotation.setFromAxisAngle(axis, (v.length() * dt) / radius)
    this.orientation.premultiply(rotation).normalize()
    v.multiplyScalar(Math.exp(-dt * (this.height ? 0.4 : 1.7)))
    if (v.lengthSq() < 0.01) v.set(0, 0)
  }

  draw(m: Models) {
    if (!this.enabled) return
    const { x, y: z } = this.position
    m.at(x, 0, z)
    m.contact(0, 0, 0.87, 0.86)
    m.at(x, radius + this.height, z)
    m.rotate(this.orientation)
    for (const [i, color] of panels.entries())
      m.place(
        'panel',
        color,
        0,
        0,
        0,
        radius * 2,
        radius * 2,
        radius * 2,
        0,
        (i * Math.PI) / 3,
      )
  }
}
