import { Vector2 } from 'three'
import { Ball } from './ball'
import { type Block, plan } from './district'
import { half, waterfront, size, contains, pt } from './lanes'
import { distance, gap } from './fixtures'
import { strike, tumble } from './toys'
import { animateResidents } from './residents'
import { approach } from './cat'
import { visit } from './neighbors'
import type { Play } from './sound'
import type { Footing } from './traces'

export class Town {
  play: Play = () => {}
  time = 0
  moving = false
  mat = false
  launch = false

  blocks: Block[] = []
  balls: Ball[] = []
  origin = new Vector2()

  readonly size = size
  districtAt(i: number, j: number) {
    return this.blocks.find((b) => b.i === i && b.j === j) ?? plan(i, j)
  }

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
        const localX = x * size
        const localZ = z * size
        if (block) {
          if (block.i !== i || block.j !== j) Object.assign(block, plan(i, j))
          block.x = localX
          block.z = localZ
        } else {
          this.blocks[slot] = { ...plan(i, j), x: localX, z: localZ }
        }
        const ball = this.balls[slot]
        const tile = this.blocks[slot]
        const bx = localX + tile.xBall
        const bz = localZ + tile.zBall
        const enabled = tile.ball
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
    const water = waterfront(
      this.origin.x * size + p.x,
      this.origin.y * size + p.y,
    )
    if (
      Math.abs(water.offset) < 5 + r &&
      (!water.bridge || Math.abs(water.dz) > water.width - r)
    ) {
      if (water.bridge && Math.abs(water.offset) < 5)
        p.y -= water.dz - Math.sign(water.dz) * (water.width - r)
      else p.x += Math.sign(water.offset) * (5 + r) - water.offset
    }
    for (const b of this.blocks) {
      if (Math.abs(p.x - b.x) > half + 6 || Math.abs(p.y - b.z) > half + 6)
        continue
      for (const s of b.fixtures) {
        if (feet >= s.top - 0.001) continue
        const delta = gap(s, p.x - b.x, p.y - b.z)
        this.push(p, delta.x, delta.z, r + s.r)
      }
      for (const person of b.population) {
        if (person.role === 'boat' || person.role === 'rest' || feet > 1.6)
          continue
        this.push(
          p,
          p.x - b.x - person.x,
          p.y - b.z - person.z,
          r + (person.role === 'cart' ? 0.58 : 0.29),
        )
      }
      if (b.cat && feet < 1.85)
        this.push(p, p.x - b.x - b.cat.x, p.y - b.z - b.cat.z, r + 0.48)
      const a = b.animal
      if (a && feet < (a.dog ? 1.42 : 0.79) && a.flight < 0.71)
        this.push(
          p,
          p.x - b.x - a.homeX - a.x,
          p.y - b.z - a.homeZ - a.z,
          r + (a.dog ? 0.42 : 0.27),
        )
    }
  }

  level(p: Vector2) {
    for (const b of this.blocks) {
      const x = p.x - b.x,
        z = p.y - b.z
      if (Math.max(Math.abs(x), Math.abs(z)) > 36) continue
      for (const surface of b.ground.surfaces)
        if (surface.edge && contains(surface.poly, pt(x, z))) return 0
    }
    return -0.17
  }

  /** 足元が草か、板か、石か。 */
  footing(p: Vector2): Footing {
    const water = waterfront(
      this.origin.x * size + p.x,
      this.origin.y * size + p.y,
    )
    if (Math.abs(water.offset) < 5.4) return 'wood'
    for (const b of this.blocks) {
      const x = p.x - b.x,
        z = p.y - b.z
      if (Math.max(Math.abs(x), Math.abs(z)) > 36) continue
      for (const surface of b.ground.surfaces)
        if (surface.kind === 2 && contains(surface.poly, pt(x, z)))
          return 'grass'
    }
    return 'stone'
  }

  floor(p: Vector2, feet: number) {
    let height = 0
    for (const b of this.blocks) {
      const x = p.x - b.x,
        z = p.y - b.z
      if (Math.abs(x) > half + 6 || Math.abs(z) > half + 6) continue
      for (const t of b.toys)
        if (
          t.kind === 'parcel' &&
          feet >= 0.87 &&
          Math.hypot(t.x - x, t.z - z) < 0.68
        )
          height = Math.max(height, 0.88)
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
      if (Math.abs(x) > half + 1 || Math.abs(z) > half + 1) continue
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
      for (const tree of b.trees) {
        const hit = Math.hypot(x - tree.x, z - tree.z) < 0.64
        if (hit && !tree.hit && !reduced) tree.shake = 1
        tree.hit = hit
        if (tree.shake > 0) {
          tree.shake = reduced ? 0 : Math.max(0, tree.shake - dt / 1.15)
          this.moving = true
        }
      }
      for (const park of b.parks) {
        const u = x - park.px,
          v = z - park.pz
        const d = Math.hypot(u, v)

        const active = d < 3.35
        if (active && !park.active) {
          this.play(park.kind === 'fountain' ? 'splash' : 'bell')
          park.spin = 5
          park.burst = reduced ? 0 : 2.4
        }
        park.active = active
        if (park.kind === 'fountain') {
          park.burst = Math.max(0, park.burst - dt)
          if (park.burst) this.moving = true
          park.jet += ((active ? 1 : 0) - park.jet) * (1 - Math.exp(-8 * dt))
          if (Math.abs(park.jet - Number(active)) > 0.002) this.moving = true
        } else if (park.spin > 0.01) {
          const angle = park.spin * dt
          if (Math.abs(feet - 0.57) < 0.01 && d < 2.3) {
            p.x = b.x + park.px + u * Math.cos(angle) + v * Math.sin(angle)
            p.y = b.z + park.pz + v * Math.cos(angle) - u * Math.sin(angle)
          }
          park.turn += angle
          park.spin *= Math.exp(-1.4 * dt)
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

  neighbors(p: Vector2, dt: number, reduced: boolean, stopped = false) {
    if (!reduced) this.time += dt
    let changed = false
    for (const b of this.blocks) {
      if (
        b.cat &&
        !reduced &&
        approach(
          b.cat,
          Math.hypot(b.x + b.cat.x - p.x, b.z + b.cat.z - p.y),
          stopped,
          dt,
        )
      )
        changed = true
      if (animateResidents(b, p, dt, reduced)) changed = true
      if (
        !b.animal ||
        Math.hypot(b.x + b.animal.homeX - p.x, b.z + b.animal.homeZ - p.y) > 23
      )
        continue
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
