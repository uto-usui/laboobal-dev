import { Quaternion } from 'three'

const qa = new Quaternion(),
  qb = new Quaternion()
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

// a を b に対する差として、軸と角度の積で返す。
function difference(
  a: ArrayLike<number>,
  b: ArrayLike<number>,
  k: number,
  out: number[],
) {
  qa.set(a[k], a[k + 1], a[k + 2], a[k + 3]).multiply(
    qb.set(b[k], b[k + 1], b[k + 2], b[k + 3]).invert(),
  )
  if (qa.w < 0) qa.set(-qa.x, -qa.y, -qa.z, -qa.w)
  const n = Math.hypot(qa.x, qa.y, qa.z)
  const s = n > 1e-7 ? (2 * Math.atan2(n, qa.w)) / n : 2
  out[0] = qa.x * s
  out[1] = qa.y * s
  out[2] = qa.z * s
}

// 動きを切り替えたときの姿勢の差を持ち、時間とともに消す。姿勢は骨の回転（四元数）を
// 並べ、最後に腰の位置を置いた配列。half は差が半分になる秒数。
export function inertia(count: number, half: number) {
  const gap = new Float32Array(count * 3 + 3)
  const slope = new Float32Array(count * 3 + 3)
  const a = [0, 0, 0],
    v = [0, 0, 0],
    w = [0, 0, 0]
  return {
    gap,
    clear() {
      gap.fill(0)
      slope.fill(0)
    },
    // now と before は画面に出した今と 1 コマ前、source と ahead は切り替え先の今と 1 コマ後。
    start(
      now: ArrayLike<number>,
      before: ArrayLike<number>,
      source: ArrayLike<number>,
      ahead: ArrayLike<number>,
      dt: number,
    ) {
      for (let b = 0; b < count; b++) {
        difference(now, source, b * 4, a)
        difference(now, before, b * 4, v)
        difference(ahead, source, b * 4, w)
        for (let k = 0; k < 3; k++) {
          gap[b * 3 + k] = a[k]
          slope[b * 3 + k] = clamp((v[k] - w[k]) / dt, -12, 12)
        }
      }
      for (let k = 0; k < 3; k++) {
        const i = count * 4 + k
        gap[count * 3 + k] = now[i] - source[i]
        slope[count * 3 + k] = clamp(
          (now[i] - before[i] - ahead[i] + source[i]) / dt,
          -2,
          2,
        )
      }
    },
    apply(
      source: ArrayLike<number>,
      out: Float32Array,
      dt: number,
      time = half,
    ) {
      const y = (2 * Math.LN2) / time,
        decay = Math.exp(-y * dt)
      for (let i = 0; i < gap.length; i++) {
        const j = slope[i] + gap[i] * y
        gap[i] = decay * (gap[i] + j * dt)
        slope[i] = decay * (slope[i] - j * y * dt)
      }
      for (let b = 0; b < count; b++) {
        const gx = gap[b * 3],
          gy = gap[b * 3 + 1],
          gz = gap[b * 3 + 2],
          n = Math.hypot(gx, gy, gz)
        const s = n > 1e-7 ? Math.sin(n / 2) / n : 0.5
        qa.set(gx * s, gy * s, gz * s, Math.cos(n / 2))
          .multiply(qb.fromArray(source, b * 4))
          .normalize()
          .toArray(out, b * 4)
      }
      for (let k = 0; k < 3; k++)
        out[count * 4 + k] = source[count * 4 + k] + gap[count * 3 + k]
    },
  }
}
