import type { Vector2 } from 'three'
import type { Models } from './models'

export type Footing = 'stone' | 'grass' | 'wood'
type Puff = {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  age: number
  life: number
  size: number
  color: number
  blade: boolean
}

/** 歩いた跡の土ぼこりと草の葉。踏んだ場所で飛ぶものが変わる。 */
export class Traces {
  private readonly puffs: Puff[] = []
  private ring = 1
  private ringAt = { x: 0, y: 0, z: 0 }

  get active() {
    return this.puffs.length > 0 || this.ring < 1
  }

  private throw(
    p: Vector2,
    y: number,
    angle: number,
    speed: number,
    size: number,
    ground: Footing,
  ) {
    if (this.puffs.length > 44) this.puffs.shift()
    const blade = ground === 'grass'
    const n = Math.random()
    this.puffs.push({
      x: p.x + Math.sin(angle) * 0.2,
      y: y + 0.08,
      z: p.y + Math.cos(angle) * 0.2,
      vx: Math.sin(angle) * speed,
      vy: blade ? 2 + n * 1.6 : 0.5 + n * 0.5,
      vz: Math.cos(angle) * speed,
      age: 0,
      life: (blade ? 0.5 : 0.42) + n * 0.24,
      size: size * (0.75 + n * 0.5),
      color: blade
        ? [0x8cc152, 0xb4d468, 0xffd76a][Math.floor(n * 3)]
        : ground === 'wood'
          ? 0xf1c48f
          : 0xf3dcc8,
      blade,
    })
  }

  /** 一歩ごとに、進む向きの後ろへ少し。 */
  step(p: Vector2, y: number, angle: number, speed: number, ground: Footing) {
    if (speed < 2.4) return
    for (let k = 0; k < (ground === 'grass' ? 3 : 2); k++)
      this.throw(
        p,
        y,
        angle + Math.PI + (Math.random() - 0.5) * 1.5,
        0.5 + Math.random() * 0.7,
        ground === 'grass' ? 0.17 : 0.26,
        ground,
      )
  }

  /** 着地したところから輪に広がる。 */
  land(p: Vector2, y: number, force: number, ground: Footing) {
    for (let k = 0; k < 9; k++)
      this.throw(
        p,
        y,
        (k * Math.PI * 2) / 9 + Math.random() * 0.4,
        1.5 + force * 1.5,
        ground === 'grass' ? 0.2 : 0.36,
        ground,
      )
    this.ring = 0
    this.ringAt = { x: p.x, y, z: p.y }
  }

  shift(x: number, z: number) {
    for (const q of this.puffs) {
      q.x += x
      q.z += z
    }
    this.ringAt.x += x
    this.ringAt.z += z
  }

  clear() {
    this.puffs.length = 0
    this.ring = 1
  }

  update(dt: number) {
    this.ring = Math.min(1, this.ring + dt / 0.34)
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const q = this.puffs[i]
      q.age += dt
      if (q.age > q.life) {
        this.puffs.splice(i, 1)
        continue
      }
      const drag = Math.exp(-dt * (q.blade ? 2 : 5))
      q.vx = q.vx * drag + dt * 0.7
      q.vz = q.vz * drag + dt * 0.3
      q.vy -= dt * (q.blade ? 11 : 0.4)
      q.x += q.vx * dt
      q.y = Math.max(0.05, q.y + q.vy * dt)
      q.z += q.vz * dt
    }
  }

  draw(m: Models) {
    m.at(0, 0, 0)
    // 人のあとに描く。先に描くと、隠れた人を示す網点が土ぼこりに出る。
    m.detailLayer(true)
    for (const q of this.puffs) {
      const t = q.age / q.life
      const s =
        q.size * (q.blade ? 1 - t * t : Math.sin(Math.PI * Math.sqrt(t)))
      if (q.blade)
        m.place(
          'leaf',
          q.color,
          q.x,
          q.y,
          q.z,
          s * 0.5,
          0.03,
          s,
          t * 6,
          q.vx,
          t * 5,
        )
      else m.place('puff', q.color, q.x, q.y, q.z, s, s * 0.66, s, 0, t)
    }
    if (this.ring < 1) {
      const { x, y, z } = this.ringAt
      const r = 0.9 + 1.5 * (1 - (1 - this.ring) ** 2)
      m.place(
        'rim',
        0xfff3dc,
        x,
        y + 0.05,
        z,
        r,
        r,
        1.3 * (1 - this.ring),
        Math.PI / 2,
      )
    }
    m.detailLayer(false)
  }
}

/** 引いた向きと強さを足元に示す。指の下に隠れない所で返事をする。 */
export function drawPull(
  m: Models,
  p: Vector2,
  y: number,
  angle: number,
  strength: number,
) {
  m.at(p.x, y, p.y, angle)
  for (let k = 0; k < 3; k++) {
    const on = Math.min(1, Math.max(0, strength * 3 - k))
    if (!on) continue
    for (const s of [-1, 1])
      m.place(
        'mark',
        0xfff6df,
        s * 0.13 * on,
        0.05,
        0.82 + k * 0.27,
        0.36 * on,
        0.02,
        0.1 * on,
        0,
        s * 0.75,
      )
  }
}
