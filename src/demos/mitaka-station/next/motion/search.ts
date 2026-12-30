import { Vector3 } from 'three'
import { forward, placed, type Clip, type Skeleton } from './library'

export const horizons = [1 / 3, 2 / 3, 1]
// 未来の位置と向き（4 × 3）、両足の位置と速度（12）、腰の速度（2）、向きの変わる速さ。
export const size = horizons.length * 4 + 15
export type Feature = Float32Array

const degree = 180 / Math.PI
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

// 操作に合っていても選びたくない姿勢の不利。値は近さの 2 乗に足す量。
export interface Taste {
  // 着いた脚の膝が深く曲がっている。
  knee: number
  // うつむいている。
  head: number
  // まっすぐ歩いているのに腕が振れていない。
  arm: number
}
export const taste: Taste = { knee: 0.5, head: 1, arm: 1 }

export interface Database {
  clips: Clip[]
  // 右足、左足の足首の位置。根から見た値。
  feet: Float32Array[]
  // 着いている脚の、腿の付け根から足首までの長さの平均（m）。
  tall: number[]
  search(
    query: Feature[],
    current: { clip: number; frame: number } | undefined,
    keep: number,
    price: number[],
    skip: Set<number>,
    narrow: number,
  ): { clip: number; frame: number; cost: number; variant: number }
  feature(clip: number, frame: number): Feature
  // 場面どうしの遠さ。調べるときに使う。
  compare(clip: number, frame: number, query: Feature): number
}

export function database(
  clips: Clip[],
  skeleton: Skeleton,
  liking: Taste = taste,
): Database {
  const index = (n: string) => skeleton.bones.indexOf(n)
  const sides = ['r', 'l'].map((s) => ({
    thigh: index(`thigh_${s}`),
    calf: index(`calf_${s}`),
    foot: index(`foot_${s}`),
    hand: index(`hand_${s}`),
  }))
  const head = index('head')
  const upper = new Vector3(),
    lower = new Vector3(),
    face = new Vector3()
  // コマごとの、着いた脚の膝の角度、顔の下向き、両手の前後の位置。
  const looks = clips.map((c) => ({
    knee: new Float32Array(c.frames),
    down: new Float32Array(c.frames),
    hands: [new Float32Array(c.frames), new Float32Array(c.frames)],
  }))
  const tall = clips.map(() => 0)
  const legs = ['foot_r', 'foot_l'].map((n) => skeleton.bones.indexOf(n))
  const joints = placed(skeleton)
  const feet = clips.map((clip, c) => {
    const out = new Float32Array(clip.frames * 6)
    let long = 0,
      planted = 0
    for (let f = 0; f < clip.frames; f++) {
      const [x, y, z] = clip.hips.subarray(f * 3, f * 3 + 3)
      forward(
        skeleton,
        clip.rotations,
        f * skeleton.bones.length * 4,
        { x, y, z },
        joints,
      )
      const { position: p, rotation: q } = joints
      const look = looks[c]
      let bend = 0,
        down = 0
      sides.forEach(({ thigh, calf, foot, hand }, i) => {
        look.hands[i][f] = p[hand].z - p[0].z
        if (!clip.contact[i][f]) return
        upper.subVectors(p[calf], p[thigh])
        lower.subVectors(p[foot], p[calf])
        bend += upper.angleTo(lower)
        long += p[foot].distanceTo(p[thigh])
        planted++
        down++
      })
      look.knee[f] = down ? (bend / down) * degree : 0
      look.down[f] =
        -Math.asin(Math.min(1, face.set(0, 0, 1).applyQuaternion(q[head]).y)) *
        degree
      legs.forEach((j, i) => {
        joints.position[j].toArray(out, f * 6 + i * 3)
      })
    }
    tall[c] = long / Math.max(1, planted)
    return out
  })

  function write(c: number, f: number, out: Float32Array, at: number) {
    const clip = clips[c]
    const { x, z, yaw, frames, fps } = clip
    const sin = Math.sin(yaw[f]),
      cos = Math.cos(yaw[f])
    let k = at
    const e = frames - 1,
      tail = Math.max(0, e - 10)
    for (const h of horizons) {
      const t = f + Math.round(h * fps)
      const g = Math.min(e, t)
      // 収録の終わりより先は、終わり際の速さのまま進むとみなす。
      const over = (t - g) / (e - tail)
      const dx = x[g] - x[f] + (x[e] - x[tail]) * over,
        dz = z[g] - z[f] + (z[e] - z[tail]) * over,
        dy = yaw[g] - yaw[f]
      out[k++] = dx * cos - dz * sin
      out[k++] = dz * cos + dx * sin
      out[k++] = Math.sin(dy)
      out[k++] = Math.cos(dy)
    }
    const a = Math.max(0, f - 1),
      b = Math.min(frames - 1, f + 1),
      rate = fps / (b - a)
    const foot = feet[c]
    for (let i = 0; i < 6; i++) out[k + i] = foot[f * 6 + i]
    k += 6
    // 足の速度は床から見た値。床に着いている足は 0 に近くなる。
    const world = (g: number, i: number) => {
      const s = Math.sin(yaw[g]),
        co = Math.cos(yaw[g])
      const px = foot[g * 6 + i * 3],
        pz = foot[g * 6 + i * 3 + 2]
      return [x[g] + px * co + pz * s, z[g] + pz * co - px * s]
    }
    for (let i = 0; i < 2; i++) {
      const p = world(a, i),
        q = world(b, i)
      const dx = (q[0] - p[0]) * rate,
        dz = (q[1] - p[1]) * rate
      out[k++] = dx * cos - dz * sin
      out[k++] = (foot[b * 6 + i * 3 + 1] - foot[a * 6 + i * 3 + 1]) * rate
      out[k++] = dz * cos + dx * sin
    }
    const dx = (x[b] - x[a]) * rate,
      dz = (z[b] - z[a]) * rate
    out[k++] = dx * cos - dz * sin
    out[k++] = dz * cos + dx * sin
    out[k++] = wrap(yaw[b] - yaw[a]) * rate
  }

  const refs: number[] = []
  const starts: number[] = []
  clips.forEach((clip, c) => {
    starts.push(refs.length / 2)
    for (let f = 1; f < clip.frames - 9; f++) refs.push(c, f)
  })
  const count = refs.length / 2
  const table = new Float32Array(count * size)
  for (let r = 0; r < count; r++)
    write(refs[r * 2], refs[r * 2 + 1], table, r * size)

  const groups: [number[], number][] = [
    [[0, 1, 4, 5, 8, 9], 1.5],
    [[2, 3, 6, 7, 10, 11], 1.5],
    [[12, 13, 14, 15, 16, 17], 1],
    [[18, 19, 20, 21, 22, 23], 0.8],
    [[24, 25], 1],
    [[26], 0.6],
  ]
  const weight = new Float32Array(size)
  for (const [columns, amount] of groups) {
    let sum = 0
    for (const k of columns) {
      let mean = 0,
        square = 0
      for (let r = 0; r < count; r++) {
        const v = table[r * size + k]
        mean += v / count
        square += (v * v) / count
      }
      sum += Math.sqrt(Math.max(0, square - mean * mean)) / columns.length
    }
    for (const k of columns) weight[k] = amount / sum
  }
  for (let r = 0; r < count; r++)
    for (let k = 0; k < size; k++) table[r * size + k] *= weight[k]

  const over = (v: number, limit: number, unit: number) =>
    (Math.max(0, v - limit) / unit) ** 2
  // 選んだあとの 0.4 秒の姿勢で決める。腕の振りは前後あわせて約 1 秒の幅で見る。
  const dislike = new Float32Array(count)
  for (let r = 0; r < count; r++) {
    const c = refs[r * 2],
      f = refs[r * 2 + 1]
    const clip = clips[c],
      look = looks[c],
      e = clip.frames - 1
    const until = Math.min(e, f + Math.round(0.4 * clip.fps))
    let knee = 0,
      down = 0
    for (let g = f; g <= until; g++) {
      knee += look.knee[g] / (until - f + 1)
      down += look.down[g] / (until - f + 1)
    }
    const a = Math.max(0, f - clip.fps / 3),
      b = Math.min(e, f + (clip.fps * 2) / 3)
    const pace =
      (Math.hypot(clip.x[b] - clip.x[a], clip.z[b] - clip.z[a]) * clip.fps) /
      (b - a)
    let swing = 1
    if (pace > 0.9 && Math.abs(clip.yaw[b] - clip.yaw[a]) < 0.35)
      swing = Math.min(
        ...look.hands.map((h) => {
          const part = h.subarray(a, b + 1)
          return Math.max(...part) - Math.min(...part)
        }),
      )
    dislike[r] =
      liking.knee * over(knee, 24, 10) +
      liking.head * over(down, 18, 10) +
      liking.arm * over(-swing, -0.45, 0.2)
  }

  // 選んだあとの 0.5 秒に、両足が横へいちばん開く幅で決める。
  const broad = new Float32Array(count)
  for (let r = 0; r < count; r++) {
    const c = refs[r * 2],
      f = refs[r * 2 + 1]
    const until = Math.min(clips[c].frames - 1, f + 0.5 * clips[c].fps)
    let most = 0
    for (let g = f; g <= until; g++)
      most = Math.max(most, Math.abs(feet[c][g * 6 + 3] - feet[c][g * 6]))
    broad[r] = over(most, 0.35, 0.1)
  }

  const scaled = new Float32Array(size)
  const ends = clips.map((_, c) => starts[c + 1] ?? count)
  function search(
    queries: Feature[],
    current: { clip: number; frame: number } | undefined,
    keep: number,
    price: number[],
    skip: Set<number>,
    narrow: number,
  ) {
    let best = Infinity,
      at = 0,
      variant = 0
    queries.forEach((query, v) => {
      for (let k = 0; k < size; k++) scaled[k] = query[k] * weight[k]
      const cost = (r: number, limit: number) => {
        let sum = price[v] + dislike[r] + narrow * broad[r]
        for (let k = 0, i = r * size; k < size; k++, i++) {
          const d = table[i] - scaled[k]
          sum += d * d
          if (sum > limit) return sum
        }
        return sum
      }
      if (current) {
        const r = starts[current.clip] + Math.round(current.frame) - 1
        if (r < count && refs[r * 2] === current.clip) {
          const c = cost(r, best / keep) * keep
          if (c < best) {
            best = c
            at = r
            variant = v
          }
        }
      }
      for (let i = 0; i < clips.length; i++) {
        if (skip.has(i)) continue
        for (let r = starts[i]; r < ends[i]; r++) {
          const c = cost(r, best)
          if (c < best) {
            best = c
            at = r
            variant = v
          }
        }
      }
    })
    return {
      clip: refs[at * 2],
      frame: refs[at * 2 + 1],
      cost: Math.sqrt(best),
      variant,
    }
  }
  return {
    clips,
    feet,
    tall,
    search,
    compare(clip, frame, query) {
      const r = (starts[clip] + frame - 1) * size
      let sum = 0
      for (let k = 0; k < size; k++)
        sum += (table[r + k] - query[k] * weight[k]) ** 2
      return Math.sqrt(sum)
    },
    feature(clip, frame) {
      const out = new Float32Array(size)
      write(clip, frame, out, 0)
      return out
    },
  }
}
