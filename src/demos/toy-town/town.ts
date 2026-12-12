import { Vector2 } from 'three'
import { clamp } from '../../shared/math'
import { Ball } from './ball'
import { type Block, plan, size } from './street'
import { distance } from './fixtures'
import { strike, tumble } from './toys'
import { visit } from './neighbors'
import type { Play } from './sound'

export class Town {
  play: Play = () => {}
  time = 0
  moving = false
  mat = false
  launch = false

  blocks: Block[] = []
  balls: Ball[] = []
  origin = new Vector2()

  // 端を越えた列だけを反対側へ送る。斜めに越えたときも角を二重に作らない。
  rebase(p: Vector2, focus: Vector2) {
    const dx = Math.round(p.x / size)
    const dz = Math.round(p.y / size)
    if (!dx && !dz && this.blocks.length) return
    this.origin.x += dx
    this.origin.y += dz
    p.x -= dx * size
    p.y -= dz * size
    focus.x -= dx * size
    focus.y -= dz * size
    // 遠くまで押した物は、元の街区を入れ替える前に今いる街区へ渡す。
    for (const b of this.blocks) {
      for (const t of [...b.toys]) {
        if (Math.abs(t.x) < size / 2 && Math.abs(t.z) < size / 2) continue
        const dest = this.blocks.find(
          (other) =>
            Math.abs(b.x + t.x - other.x) < size / 2 &&
            Math.abs(b.z + t.z - other.z) < size / 2,
        )
        if (!dest || dest === b || dest.toys.length >= 12) continue
        t.x += b.x - dest.x
        t.z += b.z - dest.z
        b.toys.splice(b.toys.indexOf(t), 1)
        dest.toys.push(t)
      }
    }
    for (const ball of this.balls) {
      ball.position.x -= dx * size
      ball.position.y -= dz * size
    }
    for (let x = -2; x < 2; x++) {
      for (let z = -2; z < 2; z++) {
        const i = this.origin.x + x
        const j = this.origin.y + z
        // 負の街区番号も 0〜3 になるよう下位 2 ビットを取る。
        const slot = (i & 3) * 4 + (j & 3)
        const block = this.blocks[slot]
        const localX = (x + 0.5) * size
        const localZ = (z + 0.5) * size
        if (block) {
          if (block.i !== i || block.j !== j) Object.assign(block, plan(i, j))
          block.x = localX
          block.z = localZ
        } else {
          this.blocks[slot] = { ...plan(i, j), x: localX, z: localZ }
        }
        // ボールは交差点のそばに置く。見える範囲は人から最大でも約 18。
        // 遠くへ蹴ったときは画面を出た後に次の交差点へ回す。
        const ball = this.balls[slot]
        const bx = x * size + 0.51
        const bz = (z + 1) * size - 2.04
        const enabled = (i === 0 && j === -1) || this.blocks[slot].n % 5 === 0
        if (!ball) {
          this.balls[slot] = new Ball(bx, bz)
          this.balls[slot].enabled = enabled
        } else if (
          Math.max(
            Math.abs(ball.position.x - p.x),
            Math.abs(ball.position.y - p.y),
          ) > 19 &&
          Math.max(
            Math.abs(ball.position.x - bx),
            Math.abs(ball.position.y - bz),
          ) >
            size * 2
        ) {
          ball.reset(bx, bz)
          ball.enabled = enabled
        }
      }
    }
  }

  move(p: Vector2, r: number, feet = 0) {
    for (const b of this.blocks) {
      if (Math.abs(p.x - b.x) > 6 || Math.abs(p.y - b.z) > 6) continue
      for (const s of b.fixtures) {
        if (feet >= s.top - 0.001) continue
        const x = p.x - b.x - s.x
        const z = p.y - b.z - s.z
        this.push(p, x - clamp(x, -s.w, s.w), z - clamp(z, -s.d, s.d), r + s.r)
      }
      const a = b.animal
      if (a && feet < (a.dog ? 1.42 : 0.79) && a.flight < 0.71)
        this.push(
          p,
          p.x - b.x - a.x,
          p.y - b.z - a.z,
          r + (a.dog ? 0.42 : 0.27),
        )
    }
  }

  floor(p: Vector2, feet: number) {
    let height = 0
    for (const b of this.blocks) {
      const x = p.x - b.x,
        z = p.y - b.z
      if (Math.abs(x) > 6 || Math.abs(z) > 6) continue
      for (const s of b.fixtures)
        if (s.top <= feet + 0.001 && distance(s, x, z) < 0.38)
          height = Math.max(height, s.top)
    }
    return height
  }

  bumpBall(p: Vector2, r: number, feet: number) {
    for (const b of this.blocks) {
      const x = p.x - b.x,
        z = p.y - b.z
      if (Math.abs(x) > 9 || Math.abs(z) > 9) continue
      for (const t of b.toys) {
        if (Math.hypot(x - t.x, z - t.z) > 1) continue
        const radius = strike(t, x, z, r, feet, this.play, false)
        if (radius) this.push(p, x - t.x, z - t.z, r + radius)
      }
    }
  }

  update(p: Vector2, feet: number, dt: number, reduced: boolean) {
    this.moving = false
    let onMat = false
    for (const b of this.blocks) {
      const x = p.x - b.x,
        z = p.y - b.z
      const d = Math.hypot(x, z)
      if (b.garden) {
        const active = d < 3.35
        if (active && !b.active) {
          this.play(b.kind === 'fountain' ? 'splash' : 'bell')
          b.spin = 5
          b.burst = reduced ? 0 : 2.4
        }
        b.active = active
        if (b.kind === 'fountain') {
          b.burst = Math.max(0, b.burst - dt)
          if (b.burst) this.moving = true
          b.jet += ((active ? 1 : 0) - b.jet) * (1 - Math.exp(-8 * dt))
          if (Math.abs(b.jet - Number(active)) > 0.002) this.moving = true
        } else if (b.spin > 0.01) {
          const angle = b.spin * dt
          if (Math.abs(feet - 0.57) < 0.01 && d < 2.3) {
            p.x = b.x + x * Math.cos(angle) + z * Math.sin(angle)
            p.y = b.z + z * Math.cos(angle) - x * Math.sin(angle)
          }
          b.turn += angle
          b.spin *= Math.exp(-1.4 * dt)
          this.moving = true
        }
      }
      for (const t of b.toys) {
        const radius = strike(t, x, z, 0.39, feet, this.play, reduced)
        if (radius) this.push(p, x - t.x, z - t.z, 0.39 + radius)
        if (
          t.kind === 'mat' &&
          Math.hypot(t.x - x, t.z - z) < 1 &&
          (this.mat || feet < 0.31)
        )
          onMat = true
        tumble(t, b, this, dt)
        if (t.spin || t.rise || t.vx || t.vz) this.moving = true
      }
    }
    // 着地のたびに跳ね続けないよう、一度マットの外に出たら次を受け付ける。
    if (onMat && !this.mat) this.launch = true
    this.mat = onMat
    for (const ball of this.balls) {
      ball.update(dt, this, p, feet)
      if (ball.enabled && feet < ball.height + 0.84 && ball.height < feet + 1)
        this.push(p, p.x - ball.position.x, p.y - ball.position.y, 0.81)
      if (ball.velocity.lengthSq() || ball.rise) this.moving = true
    }
    this.move(p, 0.39, feet)
  }

  neighbors(p: Vector2, dt: number, reduced: boolean) {
    if (!reduced) this.time += dt
    let changed = false
    for (const b of this.blocks) {
      if (Math.abs(b.x - p.x) > 18 || Math.abs(b.z - p.y) > 18) continue
      if (visit(b, p, this.time, dt, reduced, this.play)) changed = true
    }
    return changed
  }
  push(p: Vector2, x: number, z: number, r: number) {
    const len = Math.hypot(x, z)
    if (len >= r) return
    if (!len) {
      p.x += r
      return
    }
    p.x += x * (r / len - 1)
    p.y += z * (r / len - 1)
  }
}
