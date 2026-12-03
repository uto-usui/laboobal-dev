import type { SoundState } from './sound'

// 窓の外でふだん鳴っている音。効果音の音量調整の手前に足す。
type Kit = {
  ctx: BaseAudioContext
  R: () => number
  G: (v: number, to?: AudioNode) => GainNode
  F: (
    type: BiquadFilterType,
    f: number,
    q: number,
    to?: AudioNode,
  ) => BiquadFilterNode
  glide: (p: AudioParam, v: number, t: number, tau: number) => void
  noise: AudioBuffer
  dry: AudioNode
  verb: AudioNode
}

const smooth = (x: number) => {
  x = Math.min(1, Math.max(0, x))
  return x * x * (3 - 2 * x)
}
// 時刻 p が a〜b の間なら 1。1 日の切れ目をまたいでよい。
const bandAt = (p: number, a: number, b: number, e: number) =>
  smooth((p - a) / e) * smooth((b - p) / e)
const band = (p: number, a: number, b: number, e: number) =>
  Math.max(bandAt(p - 1, a, b, e), bandAt(p, a, b, e), bandAt(p + 1, a, b, e))
const AXLES = [0, 2.1, 13.8, 15.9]
const SONG_START = [0.8, 1.15, 1, 0, 1.1]
const SONG_END = [1.15, 0.8, 1, 0, 0.9]

export function createAmbience({ ctx, R, G, F, glide, noise, dry, verb }: Kit) {
  const set = (p: AudioParam, v: number, t: number, tau: number) =>
    glide(p, +v.toPrecision(2), t, tau)
  const P = (to: AudioNode, spread = 1.4) => {
    const p = ctx.createStereoPanner()
    p.pan.value = (R() - 0.5) * spread
    p.connect(to)
    return p
  }
  const src = (rate: number, to: AudioNode, t = 0, end = 0) => {
    const s = ctx.createBufferSource()
    s.buffer = noise
    s.loop = true
    s.playbackRate.value = rate
    s.connect(to)
    s.start(t, R() * 1.9)
    if (end) s.stop(end)
  }
  const osc = (
    f: number,
    to: AudioNode,
    t: number,
    end: number,
    type: OscillatorType = 'sine',
  ) => {
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.value = f
    o.connect(to)
    o.start(t)
    o.stop(end)
    return o
  }
  const pulse = (g: GainNode, t: number, v: number, len: number) => {
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(v, t + Math.min(0.02, len / 3))
    g.gain.setTargetAtTime(0, t + len * 0.7, len / 5)
  }

  // 窓越しなので高い音を落とす。トンネルではここを閉じる。
  const outside = G(0, F('lowpass', 4200, 0.6, F('lowpass', 4200, 0.6, dry)))
  outside.connect(G(0.15, verb))
  const [sea, frogs, birds, insects, hum, river] = [0, 0, 0, 0, 0, 0].map(() =>
    G(0, outside),
  )
  birds.gain.value = 1
  // 継ぎ目の音は車内で聞く鈍い音にする。ノイズの高い裾を残さない。
  const joints = F('lowpass', 2500, 0.7, dry)
  src(0.55, F('bandpass', 320, 0.6, hum))
  src(1.1, F('bandpass', 1000, 0.8, river))
  const winds = [0, 1].map((i) => {
    const g = G(0, P(outside))
    const f = F('bandpass', 700, 0.9, g)
    src(0.95 + i * 0.1, f)
    return { g, f }
  })

  const w = { sea: 0, frog: 0, bird: 0, valley: 0, town: 0, insect: 0, wind: 0 }
  const next: Record<string, number> = {}
  let tCur = 0
  let sPos = 0
  let chorus = 0.6

  // 小鳥の歌は最大 8 節。ふるえを 5 音に分けるので、一度に 40 音まで入る。
  type Note = [at: number, duration: number, from: number, to: number]
  const notes = Array.from({ length: 8 * 5 }, (): Note => [0, 0, 0, 0])
  let noteCount = 0
  const addNote = (at: number, duration: number, from: number, to = from) => {
    const note = notes[noteCount++]
    note[0] = at
    note[1] = duration
    note[2] = from
    note[3] = to
  }
  // ためた音程を 1 本の正弦波で鳴らし、次の声に同じ配列を使う。
  const whistle = (t: number, v: number, to: AudioNode = P(birds)) => {
    const g = G(0, to)
    const [a, len] = notes[noteCount - 1]
    const o = osc(notes[0][2], g, t, t + a + len + 0.4)
    for (let i = 0; i < noteCount; i++) {
      const [at, d, f0, f1] = notes[i]
      o.frequency.setValueAtTime(f0, t + at)
      o.frequency.linearRampToValueAtTime(f1, t + at + d)
      pulse(g, t + at, v, d)
    }
    noteCount = 0
    return t + a + len
  }
  // 1 羽ずつ声の高さと持ち歌（3 曲）が違い、何曲か歌うと別の 1 羽に入れ替わる。
  type Phrase = [shape: number, pitch: number, duration: number]
  type Bird = {
    f: number
    to: AudioNode
    v: number
    songs: { count: number; phrases: Phrase[] }[]
    last: number
    left: number
  }
  const flock = Array.from(
    { length: 4 },
    (): Bird => ({
      f: 0,
      to: birds,
      v: 0,
      songs: Array.from({ length: 3 }, () => ({
        count: 0,
        phrases: Array.from({ length: 8 }, (): Phrase => [0, 0, 0]),
      })),
      last: 0,
      left: 0,
    }),
  )
  let flockSize = 0
  const song = (t: number, b: Bird) => {
    // 同じ曲を続けがちで、ときどき持ち歌を替える。
    if (R() < 0.3) b.last = Math.floor(R() * 3)
    const { count, phrases } = b.songs[b.last]
    let at = 0
    for (let i = 0; i < count; i++) {
      const [shape, k, len] = phrases[i]
      const f = b.f * k * (0.97 + R() * 0.06)
      // 0 上がる、1 下がる、2 平ら、3 ふるえ、4 短く跳ねる。
      if (shape === 3)
        for (let j = 0; j < 5; j++) addNote(at + j * 0.045, 0.03, f)
      else
        addNote(
          at,
          shape > 3 ? 0.035 : len,
          f * SONG_START[shape],
          f * SONG_END[shape],
        )
      at += (shape === 3 ? 0.25 : len) + 0.03 + R() * 0.05
    }
    return whistle(t, b.v, b.to)
  }
  const songbird = (t: number) => {
    if (flockSize < 2 || (flockSize < flock.length && R() < 0.1)) {
      const bird = flock[flockSize++]
      for (const melody of bird.songs) {
        melody.count = Math.floor(3 + R() * 6)
        for (let i = 0; i < melody.count; i++) {
          const phrase = melody.phrases[i]
          phrase[0] = Math.floor(R() * 5)
          phrase[1] = 0.85 + R() * 0.4
          phrase[2] = 0.05 + R() * 0.12
        }
      }
      bird.f = 1700 + R() * 1300
      bird.to = P(birds, 1.6)
      bird.v = 0.006 + R() * 0.01
      bird.last = 0
      bird.left = 4 + R() * 10
    }
    const index = Math.floor(R() * flockSize)
    const bird = flock[index]
    if (--bird.left < 0) {
      // 残る鳥の順を保ち、空いた枠を次の鳥に使う。
      flock.copyWithin(index, index + 1, flockSize)
      flock[--flockSize] = bird
    }
    return song(t, bird)
  }
  const uguisu = (t: number) => {
    const b = 820 + R() * 120
    if (R() < 0.25) {
      // 谷渡り（ケキョケキョ…）
      for (let i = 0; i < 6 + R() * 8; i++) {
        addNote(i * 0.22, 0.09, b * 1.9, b * 1.5)
        addNote(i * 0.22 + 0.1, 0.08, b * 1.7)
      }
      return whistle(t, 0.014)
    }
    const ho = 0.8 + R() * 0.8
    addNote(0, ho, b, b * (1 + R() * 0.12))
    addNote(ho + 0.15, 0.12, b * 2, b * 1.6)
    addNote(ho + 0.31, 0.1, b * 1.5)
    addNote(ho + 0.45, 0.35, b * 2.1, b * 1.7)
    return whistle(t, 0.018)
  }
  const cuckoo = (t: number) => {
    const to = P(birds)
    const k = 0.95 + R() * 0.1
    let u = t
    for (let i = 0; i < 2 + R() * 5; i++, u += 0.85 + R() * 0.25) {
      addNote(0, 0.22, 680 * k, 665 * k)
      addNote(0.32, 0.38, 565 * k, 550 * k)
      whistle(u, 0.016, to)
    }
    return u
  }
  // トビ（ピーヒョロロ）
  const kite = (t: number) => {
    const f = 2000 + R() * 300
    addNote(0, 0.9 + R() * 0.5, f, f * 0.93)
    for (let i = 0; i < 5; i++)
      addNote(
        1.5 + i * 0.13,
        0.11,
        f * (0.82 - i * 0.03),
        f * (0.74 - i * 0.03),
      )
    return whistle(t, 0.016)
  }
  const sparrows = (t: number) => {
    const to = P(birds)
    let u = t
    for (let i = 0; i < 2 + R() * 6; i++, u += 0.15 + R() * 0.35) {
      addNote(0, 0.06, 3000, 2500 + R() * 300)
      whistle(u, 0.011, to)
    }
    return u
  }
  const frog = (t: number) => {
    const g = G(0, P(frogs))
    const f = 380 + R() * 280
    const count = 3 + Math.floor(R() * 8)
    const rate = 12 + R() * 9
    const o = osc(
      f,
      F('bandpass', 900 + R() * 500, 2, g),
      t,
      t + count / rate + 0.2,
      'triangle',
    )
    o.frequency.linearRampToValueAtTime(f * 0.93, t + count / rate)
    const v = 0.03 + R() * 0.03
    for (let i = 0; i < count; i++) pulse(g, t + i / rate, v, 0.02)
  }
  // 草むらの虫（初夏の夜のケラ）。長く続く低めのジー。
  const insect = (t: number) => {
    const len = 4 + R() * 14
    const g = G(0, P(insects))
    // 細かいふるえ（0〜1）をかけてから、全体の出入りをかける。
    const trill = G(0.5, g)
    osc(40 + R() * 25, G(0.5), t, t + len + 1).connect(trill.gain)
    osc(2300 + R() * 500, trill, t, t + len + 1)
    g.gain.setTargetAtTime(1, t, 0.4)
    g.gain.setTargetAtTime(0, t + len, 0.4)
    return t + len * (0.5 + R())
  }

  const fire: Record<string, (t: number) => number> = {
    wave(t) {
      // 7 回に 1 回ほど、大きめの波が来る。
      const big = +(R() < 0.15)
      if (w.sea > 0.02) {
        const g = G(0, P(sea, 0.6))
        src(0.5, F('lowpass', 500 + R() * 500 + big * 300, 0.5, g), t, t + 16)
        g.gain.setValueAtTime(0, t)
        g.gain.setTargetAtTime(
          (0.05 + R() * 0.04) * (1 + big * 0.5),
          t,
          0.9 + big * 0.4,
        )
        g.gain.setTargetAtTime(0, t + 2.2 + R() + big, 1.4)
      }
      return t + 5 + R() * 6 - big * 2
    },
    frog(t) {
      chorus = Math.min(1, Math.max(0, chorus + (R() - 0.48) * 0.08))
      // 合唱はときどきいっせいに止む。
      if (R() < 0.004) return t + 3 + R() * 8
      if (R() < w.frog * (0.35 + chorus)) frog(t)
      return t + 0.12 + R() * 0.5
    },
    bird(t) {
      let r = R() * (w.bird * (1 + w.sea * 0.6) + w.valley + w.town)
      if (r < 0.03) return t + 3
      const end =
        (r -= w.valley) < 0
          ? R() < 0.6
            ? uguisu(t)
            : cuckoo(t)
          : (r -= w.town) < 0
            ? sparrows(t)
            : (r -= w.bird) < 0
              ? songbird(t)
              : kite(t)
      return end + (1 + R() * 4.5) / (0.4 + w.bird + w.valley * 0.5)
    },
    insect: (t) => (w.insect > 0.03 ? insect(t) : t + 4),
    wind(t) {
      for (const x of winds) {
        x.g.gain.setTargetAtTime((0.02 + R() * 0.03) * w.wind, t, 1.6)
        x.f.frequency.setTargetAtTime(450 + R() * 600, t, 2)
      }
      return t + 2 + R() * 3
    },
  }

  return {
    update(state: SoundState, t: number) {
      const { land, phase: p, rain, tunnel } = state
      // Route.sampleSurface の順。水、人、木、田畑の数は場面の境目でつながる。
      const water = land?.[1] ?? 0
      const people = land?.[2] ?? 0
      const trees = land?.[3] ?? 0
      const farm = land?.[4] ?? 0
      const day = band(p, 0, 0.62, 0.04) * (1 - rain)
      const dawn = 1 + 1.2 * band(p, 0.02, 0.13, 0.03)
      const motion = Math.min(1, state.speed / 15)
      const deep = smooth((trees - 0.75) / 0.2)
      w.sea = smooth((water - 0.25) / 0.6)
      w.frog = farm * (band(p, 0.56, 1.03, 0.05) * (1 + rain) + 0.1 * day)
      // 夜明けは鳥が多い。山あいの森ではウグイスとカッコウが主になる。
      w.bird =
        (0.25 + 0.75 * trees) *
        (1 - 0.75 * deep) *
        day *
        dawn *
        (1 - 0.4 * state.cloud)
      w.valley = deep * day * dawn
      w.town = smooth((people - 0.5) / 0.4) * day
      w.insect = (1 - people) * (1 - water) * band(p, 0.7, 1, 0.05) * (1 - rain)
      w.wind = (0.5 + 0.8 * (1 - trees) * (1 - people)) * (0.35 + 0.65 * motion)
      // 止まると走る音が消えるぶん、外がよく聞こえる。
      set(
        outside.gain,
        tunnel ? 0 : 1.25 - 0.25 * motion,
        t,
        tunnel ? 0.3 : 1.5,
      )
      set(sea.gain, w.sea, t, 3)
      set(frogs.gain, Math.min(1, w.frog), t, 3)
      set(insects.gain, Math.min(1, w.insect) * 0.008, t, 3)
      set(
        hum.gain,
        smooth((people - 0.3) / 0.6) *
          (0.5 + 0.5 * band(p, 0.05, 0.8, 0.06)) *
          0.03,
        t,
        3,
      )
      set(river.gain, state.bridge * 0.012, t, 1.2)
    },
    schedule(s: SoundState, t1: number, now: number) {
      if (tCur < now) {
        sPos += s.speed * (now - tCur)
        tCur = now
      }
      for (const k in fire) {
        next[k] = Math.max(next[k] ?? tCur + R() * 2, tCur)
        while (next[k] < t1) next[k] = fire[k](next[k])
      }
      const v = s.speed
      if (t1 <= tCur) return
      const s1 = sPos + v * (t1 - tCur)
      // 継ぎ目（25 m と仮定）を台車の 4 軸が渡る音。
      if (v > 0.05 && !s.tunnel)
        for (const off of AXLES)
          for (let j = Math.ceil((sPos - off) / 25); j * 25 + off <= s1; j++) {
            const x = j * 25 + off
            if (x <= sPos) continue
            const t = tCur + (x - sPos) / v
            const g = G(0, joints)
            src(
              0.9 + R() * 0.2,
              F(
                'bandpass',
                s.bridge ? 400 : 1300 + R() * 250,
                s.bridge ? 9 : 1.3,
                g,
              ),
              t,
              t + 0.4,
            )
            g.gain.setValueAtTime(
              (off % 13.8 ? 0.017 : 0.024) *
                (0.8 + R() * 0.4) *
                (0.6 + 0.4 * Math.min(1, v / 15)),
              t,
            )
            g.gain.setTargetAtTime(0, t, s.bridge ? 0.06 : 0.012)
          }
      sPos = s1
      tCur = t1
    },
  }
}
