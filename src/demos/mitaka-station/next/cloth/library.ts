// scripts/mitaka-passenger/hero/cloth/pack.py が書き出した布を読む。
export interface Info {
  rate: number
  verts: number
  shown: number
  components: number
  mean: number
  basis: number[]
  coef: number[]
  // 表示用の頂点の厚みを、初期姿勢から取るか。布が服の一部だけの服では、布の無い所がずれるので使わない。
  restThickness?: boolean
  // 名前ごとの、先頭のバイト位置と要素の数。袖の輪切りは、袖のある服だけが持つ。
  parts: Record<
    | 'mean'
    | 'coef'
    | 'rest'
    | 'tris'
    | 'bind'
    | 'share'
    | 'basis'
    | 'joints'
    | 'weights'
    | 'edge'
    | 'lean'
    | 'pants'
    | 'pantsJoints'
    | 'pantsWeights',
    [number, number]
  > &
    Partial<Record<'sleeve' | 'ring' | 'along' | 'girth', [number, number]>>
  // パンツの包みの格子と作り方（m）。each は頂点ごとの骨の数。
  hull: {
    turns: number
    steps: number
    low: number
    high: number
    axis: number
    slope: number
    reach: number
    flat: number
    again: number
    aside?: number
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
  // 1 つの収録に、計算した範囲が何か所かあることがある。
  const clips = new Map<string, Info['clips']>()
  const {
    sleeve = [0, 0],
    ring = [0, 0],
    along = [0, 0],
    girth = [0, 0],
  } = parts
  const name = (id: string, mirrored: boolean) => `${id}${mirrored ? '-m' : ''}`
  for (const c of info.clips) {
    const key = name(c.id, c.mirrored)
    clips.set(key, [...(clips.get(key) ?? []), c])
  }
  for (const ranges of clips.values()) ranges.sort((a, b) => a.start - b.start)

  return {
    components,
    verts,
    bind: new Uint16Array(buffer, ...parts.bind),
    share: new Uint16Array(buffer, ...parts.share),
    rest,
    tris,
    restThickness: info.restThickness ?? false,
    hull: info.hull,
    // 押し出す頂点。lean は 3 個で 1 組で、混ぜる向き x, z と、パンツから離す距離。
    edge: new Uint16Array(buffer, ...parts.edge),
    lean: new Float32Array(buffer, ...parts.lean),
    pants: {
      rest: new Float32Array(buffer, ...parts.pants),
      joints: new Uint8Array(buffer, ...parts.pantsJoints),
      weights: new Uint16Array(buffer, ...parts.pantsWeights),
    },
    // 袖の輪切り。along は 2 個で 1 組で、次の輪切りの割合と、太さを戻す割合。girth は輪切りごとの太さの下限。
    sleeve: {
      at: new Uint16Array(buffer, ...sleeve),
      ring: new Uint8Array(buffer, ...ring),
      along: new Float32Array(buffer, ...along),
      girth: new Float32Array(buffer, ...girth),
    },
    joints: new Uint8Array(buffer, ...parts.joints),
    weights: new Uint16Array(buffer, ...parts.weights),
    // 収録の時刻に対応する係数。計算した範囲と範囲のあいだは、両端の形をつなぐ。最初より前と最後より後は、端の形で止める。
    read(id: string, mirrored: boolean, time: number, out: Float32Array) {
      const ranges = clips.get(name(id, mirrored))
      if (!ranges) return false
      const row = (c: Info['clips'][number]) =>
        Math.min(c.frames - 1, Math.max(0, (time - c.start) * info.rate))
      const next = ranges.findIndex(
        (c) => time <= c.start + (c.frames - 1) / info.rate,
      )
      const b = ranges.at(next)!,
        a = next > 0 && time < b.start ? ranges[next - 1] : b
      let from: number, to: number, t: number
      if (a === b) {
        const f = row(b)
        from = b.first + Math.min(b.frames - 2, Math.floor(f))
        to = from + 1
        t = f - (from - b.first)
      } else {
        const end = a.start + (a.frames - 1) / info.rate
        from = a.first + a.frames - 1
        to = b.first
        t = (time - end) / (b.start - end)
      }
      from *= components
      to *= components
      for (let k = 0; k < components; k++)
        out[k] = (coef[from + k] * (1 - t) + coef[to + k] * t) * info.coef[k]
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
    normals(at: Float32Array, out: Float32Array) {
      out.fill(0)
      for (let k = 0; k < tris.length; k += 3) {
        const a = tris[k] * 3,
          b = tris[k + 1] * 3,
          c = tris[k + 2] * 3
        const ax = at[a],
          ay = at[a + 1],
          az = at[a + 2]
        const ux = at[b] - ax,
          uy = at[b + 1] - ay,
          uz = at[b + 2] - az
        const vx = at[c] - ax,
          vy = at[c + 1] - ay,
          vz = at[c + 2] - az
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
