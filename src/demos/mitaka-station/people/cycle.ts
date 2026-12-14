import type { AnimationClip } from 'three'

// 収録時の水平移動を一周期分の距離に換算する。再生時は足と同じ位相で引ける。
export function prepareCycle(
  clip: AnimationClip,
  source: { distance: number[]; fps: number },
) {
  const { distance, fps } = source
  const last = distance.length - 1
  const count = 128
  const times = Float32Array.from({ length: count + 1 }, (_, i) => i / count)
  for (const track of clip.tracks) {
    if (track.times.length < 2) continue
    track.times = track.times.map(
      (t) => distance[Math.min(last, Math.round(t * fps))] / distance[last],
    )
    // 接地の拘束がない上体は、ループの両端をまたいで細かな角速度の段差を落とす。
    // 同じクリップを全員で使うので、読み込み時に一度だけ計算する。
    if (!/^(pelvis|spine_|neck_|head)/.test(track.name)) continue
    const rotation = track.name.endsWith('.quaternion')
    const stride = track.getValueSize()
    const sampler = track.InterpolantFactoryMethodLinear()
    const samples = Array.from({ length: count }, (_, i) =>
      sampler.evaluate(i / count).slice(),
    )
    const values = new Float32Array((count + 1) * stride)
    for (let i = 0; i < count; i++) {
      const offset = i * stride
      let total = 0
      for (let j = -12; j <= 12; j++) {
        const sample = samples[(i + j + count) % count]
        const weight = Math.exp((-j * j) / 50)
        total += weight
        for (let k = 0; k < stride; k++)
          values[offset + k] += sample[k] * weight
      }
      // 骨の回転は基準姿勢からの小角度で、四元数は同じ半球に収まる。
      if (rotation)
        total = Math.hypot(
          values[offset],
          values[offset + 1],
          values[offset + 2],
          values[offset + 3],
        )
      for (let k = 0; k < stride; k++) values[offset + k] /= total
    }
    values.set(values.subarray(0, stride), count * stride)
    track.times = times
    track.values = values
  }
  clip.duration = 1
}
