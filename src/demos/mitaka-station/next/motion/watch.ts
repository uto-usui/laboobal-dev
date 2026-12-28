import { service } from '../../traffic'
import { height, nearestIsland, halfWidth } from '../../layout'

// 動いている電車の、どこを見るかを決める。通り過ぎる車両を少し追い、
// 追えなくなったら後ろから来る車両へ視線を戻す。最後尾は遠くなるまで見送る。

const tracks = [1, 2, 3, 4, 5, 6]
const limit = {
  // これより遅い電車は目で追わない（m/s）。
  slow: 2,
  // 線路までの横の距離（m）。
  side: 12,
  // 目で追える速さ（ラジアン/秒）。
  turn: 2.2,
  // 体の正面から左右に見てよい角度（ラジアン）。
  yaw: 1.2,
  // 車両を追う距離と、先頭や最後尾を見る距離（m）。
  near: 14,
  far: 70,
  // 続けて眺める秒数。このあとは、最後尾が近づくまで見ない。
  long: 9,
}
// 編成の半分の長さ（m）。traffic.ts と同じ値。
const half = (track: number) => (track < 3 ? 100 : 120)

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export interface Glance {
  // 目を向ける先と、頭を向ける先。体の正面からの角度。
  eyes: number
  head: number
}

export function watcher() {
  let part: { from: number; kind: 'car' | 'front' | 'rear' } | undefined
  let trip = '',
    spent = 0

  // 主人公から見た電車の位置。体の後ろや遠くにあって目で追えないときは undefined。
  function trace(
    track: number,
    time: number,
    p: { x: number; z: number },
    facing: number,
    dt: number,
  ) {
    const now = service(track, time),
      next = service(track, time + dt)
    const v = (next.x - now.x) / dt,
      side = now.z - p.z
    // 折り返しで位置が飛ぶコマは数えない。
    if (Math.abs(v) < limit.slow || Math.abs(v) > 30) return
    if (Math.abs(side) > limit.side) return
    const way = Math.sign(v)
    // 電車の進む向きに測った位置。
    const middle = (now.x - p.x) * way,
      rear = middle - half(track),
      front = middle + half(track)
    const angle = (along: number) =>
      wrap(Math.atan2(along * way, side) - facing)
    const seen = (along: number, reach: number) =>
      Math.abs(along) <= reach &&
      Math.abs(angle(along)) <= limit.yaw &&
      Math.abs(v * side) / (along * along + side * side) <= limit.turn
    // 新しく車両を見始められる場所。電車の進む向きに順に調べる。
    let entry: number | undefined
    for (let a = -limit.near, open = false; a < limit.near - 3; a += 0.5) {
      const ok = seen(a, limit.near)
      if (ok && !open && a >= rear && a <= front)
        if (entry === undefined || Math.abs(angle(a)) < Math.abs(angle(entry)))
          entry = a
      open = ok
    }
    const key = `${track}/${now.trip}/${way}`
    const visible =
      entry !== undefined ||
      seen(rear, limit.far) ||
      seen(front, limit.far) ||
      (key === trip && part && seen(part.from + middle, limit.near))
    return visible
      ? { key, side, middle, rear, front, entry, angle, seen }
      : undefined
  }

  function look(
    time: number,
    p: { x: number; y: number; z: number },
    facing: number,
    dt: number,
  ): Glance | undefined {
    if (p.y > height / 2 || Math.abs(p.z - nearestIsland(p.z)) > halfWidth) {
      part = undefined
      return
    }
    const views = tracks
      .flatMap((track) => trace(track, time, p, facing, dt) ?? [])
      .sort((a, b) => Math.abs(a.side) - Math.abs(b.side))
    // 見ている電車が見えている間は、近くに別の電車が来ても移らない。
    const best = views.find((v) => v.key === trip) ?? views[0]
    if (!best) {
      part = undefined
      return
    }
    const { key, middle, rear, front, entry, angle, seen } = best
    if (key !== trip) {
      trip = key
      spent = 0
      part = undefined
    }
    const at = part && part.from + middle
    if (
      !part ||
      at === undefined ||
      !seen(
        at,
        part.kind === 'rear' || (part.kind === 'front' && entry === undefined)
          ? limit.far
          : limit.near,
      )
    ) {
      part = undefined
      if (entry !== undefined) part = { from: entry - middle, kind: 'car' }
      else
        for (const [kind, a] of [
          ['rear', rear],
          ['front', front],
        ] as const)
          if (!part && seen(a, limit.far)) part = { from: a - middle, kind }
    }
    if (!part) return
    spent += dt
    if (spent > limit.long && (rear < -25 || rear > limit.far)) return
    const eyes = angle(part.from + middle)
    // 頭は目ほど往復させず、次の車両が来る側へ残す。
    const head = entry === undefined ? eyes : (eyes + angle(entry)) / 2
    return { eyes, head }
  }
  return {
    look,
    reset() {
      part = undefined
      trip = ''
      spent = 0
    },
  }
}
