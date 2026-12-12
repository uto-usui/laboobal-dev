import { Vector2 } from 'three'
import { clamp } from '../../shared/math'
import { Ball } from './ball'
import { type Block, plan, size } from './street'

export class Town {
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
        if (!ball) this.balls[slot] = new Ball(bx, bz)
        else if (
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
        }
      }
    }
  }

  move(p: Vector2, r: number) {
    for (const b of this.blocks) {
      const x = p.x - b.x
      const z = p.y - b.z
      if (Math.abs(x) > 5 || Math.abs(z) > 5) continue
      if (b.park) {
        this.push(p, x + 1, z + 1, r + 0.21)
        this.push(p, x - 2, z - 1, r + 0.15)
        this.push(p, x + 2.57, z - 2, r + 0.16)
      } else {
        this.push(p, x - clamp(x, -2.92, 2.92), z - clamp(z, -2.68, 2.74), r)
        this.push(p, x - 3.83, z - 3, r + 0.12)
      }
    }
  }
  push(p: Vector2, x: number, z: number, r: number) {
    const len = Math.hypot(x, z)
    if (len >= r || !len) return
    p.x += x * (r / len - 1)
    p.y += z * (r / len - 1)
  }
}
