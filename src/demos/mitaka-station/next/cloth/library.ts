// scripts/mitaka-passenger/hero/cloth/pack.py が書き出した布を読む。
export interface Info {
  rate: number
  verts: number
  shown: number
  components: number
  mean: number
  basis: number[]
  coef: number[]
  // 名前ごとの、先頭のバイト位置と要素の数。
  parts: Record<
    | 'mean'
    | 'coef'
    | 'rest'
    | 'tris'
    | 'bind'
    | 'share'
    | 'basis'
    | 'grid'
    | 'rows'
    | 'joints'
    | 'weights',
    [number, number]
  >
  // パンツまでの距離の格子。low と step は m、unit は距離 1 目盛り、each は頂点ごとの骨の数。
  field: {
    low: number[]
    size: number[]
    step: number
    unit: number
    each: number
    names: string[]
  }
  clips: {
    id: string
    mirrored: boolean
    start: number
    first: number
    frames: number
  }[]
}

export function decode(buffer: ArrayBuffer, info: Info) {
  const { parts, components, verts } = info
  const mean = Float32Array.from(
    new Int16Array(buffer, ...parts.mean),
    (v) => v * info.mean,
  )
  const basis = new Int8Array(buffer, ...parts.basis)
  const coef = new Int16Array(buffer, ...parts.coef)
  const rest = new Float32Array(buffer, ...parts.rest)
  const tris = new Uint16Array(buffer, ...parts.tris)
  const moved = new Float32Array(verts * 3)
  // 1 つの収録に、計算した範囲が何か所かあることがある。
  const clips = new Map<string, Info['clips']>()
  const name = (id: string, mirrored: boolean) => `${id}${mirrored ? '-m' : ''}`
  for (const c of info.clips) {
    const key = name(c.id, c.mirrored)
    clips.set(key, [...(clips.get(key) ?? []), c])
  }
  const outside = (c: Info['clips'][number], time: number) =>
    Math.max(c.start - time, time - c.start - (c.frames - 1) / info.rate, 0)

  return {
    components,
    verts,
    bind: new Uint16Array(buffer, ...parts.bind),
    share: new Uint16Array(buffer, ...parts.share),
    rest,
    field: info.field,
    grid: new Int8Array(buffer, ...parts.grid),
    rows: new Uint16Array(buffer, ...parts.rows),
    joints: new Uint8Array(buffer, ...parts.joints),
    weights: new Uint16Array(buffer, ...parts.weights),
    // 収録の時刻に対応する係数。計算した範囲の外は、近いほうの端の形で止める。
    read(id: string, mirrored: boolean, time: number, out: Float32Array) {
      const ranges = clips.get(name(id, mirrored))
      if (!ranges) return false
      let clip = ranges[0]
      for (const c of ranges)
        if (outside(c, time) < outside(clip, time)) clip = c
      const f = Math.min(
        clip.frames - 1,
        Math.max(0, (time - clip.start) * info.rate),
      )
      const i = Math.min(clip.frames - 2, Math.floor(f))
      const t = f - i
      const a = (clip.first + i) * components
      for (let k = 0; k < components; k++)
        out[k] =
          (coef[a + k] * (1 - t) + coef[a + components + k] * t) * info.coef[k]
      return true
    },
    // 粗い布の、初期姿勢からの差。amount を 0 にすると、骨だけに付いた形に戻る。
    shape(c: Float32Array, amount: number, out: Float32Array) {
      const n = out.length
      for (let i = 0; i < n; i++) out[i] = mean[i] * amount
      // 4 個ずつまとめて足す。1 個ずつ書き戻すより速い。
      for (let k = 0; k < components; k += 4) {
        const at = k * n,
          s0 = c[k] * info.basis[k] * amount,
          s1 = k + 1 < components ? c[k + 1] * info.basis[k + 1] * amount : 0,
          s2 = k + 2 < components ? c[k + 2] * info.basis[k + 2] * amount : 0,
          s3 = k + 3 < components ? c[k + 3] * info.basis[k + 3] * amount : 0
        const a1 = s1 ? at + n : at,
          a2 = s2 ? at + n * 2 : at,
          a3 = s3 ? at + n * 3 : at
        for (let i = 0; i < n; i++)
          out[i] +=
            basis[at + i] * s0 +
            basis[a1 + i] * s1 +
            basis[a2 + i] * s2 +
            basis[a3 + i] * s3
      }
    },
    normals(shape: Float32Array | null, out: Float32Array) {
      const n = out.length
      for (let i = 0; i < n; i++) {
        out[i] = 0
        moved[i] = shape ? rest[i] + shape[i] : rest[i]
      }
      for (let k = 0; k < tris.length; k += 3) {
        const a = tris[k] * 3,
          b = tris[k + 1] * 3,
          c = tris[k + 2] * 3
        const ax = moved[a],
          ay = moved[a + 1],
          az = moved[a + 2]
        const ux = moved[b] - ax,
          uy = moved[b + 1] - ay,
          uz = moved[b + 2] - az
        const vx = moved[c] - ax,
          vy = moved[c + 1] - ay,
          vz = moved[c + 2] - az
        const x = uy * vz - uz * vy,
          y = uz * vx - ux * vz,
          z = ux * vy - uy * vx
        out[a] += x
        out[a + 1] += y
        out[a + 2] += z
        out[b] += x
        out[b + 1] += y
        out[b + 2] += z
        out[c] += x
        out[c + 1] += y
        out[c + 2] += z
      }
      for (let i = 0; i < out.length; i += 3) {
        const x = out[i],
          y = out[i + 1],
          z = out[i + 2]
        const l = Math.sqrt(x * x + y * y + z * z) || 1
        out[i] /= l
        out[i + 1] /= l
        out[i + 2] /= l
      }
    },
  }
}

export type Library = ReturnType<typeof decode>
