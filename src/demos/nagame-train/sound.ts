import { createAmbience } from './ambience'

export type SoundState = {
  phase: number
  tunnel: number
  bridge: number
  cloud: number
  rain: number
  speed: number
  land?: Float64Array
}

// A「ずれるループ」。試聴と本編で、同じ音の組み立てを使う。
const rng = (s: number) => () => {
  s = (s + 0x6d2b79f5) | 0
  let t = Math.imul(s ^ (s >>> 15), 1 | s)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
// D を中心に、明るい順。隣どうしは 1 音だけ違う。
const MODES = [
  [0, 2, 4, 6, 7, 9, 11],
  [0, 2, 4, 5, 7, 9, 11],
  [0, 2, 4, 5, 7, 9, 10],
  [0, 2, 3, 5, 7, 9, 10],
  [0, 2, 3, 5, 7, 8, 10],
]
const MODE_NAMES = [
  'リディア',
  'イオニア',
  'ミクソリディア',
  'ドリア',
  'エオリア',
]
// palette.ts の clock に合わせる。薄明は 1 音ずつ朝へ戻す。
const CLOCK = [
  [0.005, 1],
  [0.04, 0],
  [0.19, 1],
  [0.54, 2],
  [0.705, 3],
  [0.83, 4],
  [0.94, 3],
  [0.975, 2],
] as const
const modeAt = (p: number) => {
  let m = 2
  for (const [at, i] of CLOCK) if (p >= at) m = i
  return m
}
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12)
// 8 分音符。巡航 15 m/s で 5 m、電柱 40 m が 1 小節。
const STEP = 1 / 3
const SECOND_CHORD = [1, 3, 6, 3, 5]
const PAD_CUTOFF = [1700, 1900, 1500, 1050, 800]
const BREAKS = [
  ['borrow', '借りた音', 3],
  ['chord', '借りた和音', 3],
  ['rest', '間（ま）', 2],
  ['shift', '一拍ずれる', 2],
  ['voice', 'ひとこと', 2],
  ['lift', '一音上がって戻る', 1],
] as const

export function createEngine(ctx: BaseAudioContext, seed = 7) {
  const R = rng(seed)
  const G = (v: number, to?: AudioNode) => {
    const g = ctx.createGain()
    g.gain.value = v
    if (to) g.connect(to)
    return g
  }
  const F = (type: BiquadFilterType, f: number, q: number, to?: AudioNode) => {
    const b = ctx.createBiquadFilter()
    b.type = type
    b.frequency.value = f
    b.Q.value = q
    if (to) b.connect(to)
    return b
  }
  // 値の直接代入はせず、目標へ寄せるだけにする。同じ目標なら何もしない。
  const targets = new WeakMap<AudioParam, number>()
  const glide = (p: AudioParam, v: number, t: number, tau: number) => {
    if (targets.get(p) === v) return
    targets.set(p, v)
    p.setTargetAtTime(v, t, tau)
  }

  // 最後は折れ点 0.6 からなだらかに寝かせ、どんな入力でも -1.4 dBFS で止める。
  const clip = ctx.createWaveShaper()
  const curve = new Float32Array(1025)
  for (let i = 0; i < 1025; i++) {
    const x = i / 512 - 1
    const a = Math.abs(x)
    curve[i] =
      Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.29 * Math.tanh((a - 0.6) / 0.29))
  }
  clip.curve = curve
  const master = G(0, clip)
  const shelf = F('highshelf', 4500, 0.7, master)
  shelf.gain.value = -5
  const muffle = F('lowpass', 16000, 0.5, shelf)
  const bus = G(0.9, muffle)

  const n = Math.floor(ctx.sampleRate * 2.6)
  const ir = ctx.createBuffer(2, n, ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c)
    let lp = 0
    for (let i = 0; i < n; i++) {
      const x = i / n
      lp += (0.55 - 0.5 * x) * (R() * 2 - 1 - lp)
      d[i] = lp * (1 - x) ** 3
    }
  }
  const channel = (level: number) => {
    const dry = G(0, bus)
    // 入力を切ったあとも残る残響とこだまを、このチャンネルだけ絞る。
    const wet = G(0, bus)
    const verb = ctx.createConvolver()
    verb.buffer = ir
    const verbIn = G(0, verb)
    const verbOut = G(0.55, wet)
    verb.connect(verbOut)

    const echo = ctx.createDelay(2)
    echo.delayTime.value = STEP * 3
    const echoTone = F('lowpass', 2000, 0.5)
    const fb = G(0.32, echo)
    echo.connect(echoTone)
    echoTone.connect(fb)
    const echoOut = G(0.45, wet)
    echoTone.connect(echoOut)
    const echoIn = G(0, echo)

    let enabled: boolean | undefined
    return {
      dry,
      verbIn,
      echoIn,
      setEnabled(on: boolean, t: number) {
        if (enabled === on) return
        for (const { gain } of [dry, verbIn, echoIn, wet]) {
          const target = on ? (gain === wet.gain ? 1 : level) : 0
          if (enabled === undefined) gain.value = target
          else {
            gain.cancelScheduledValues(t)
            gain.setTargetAtTime(target, t, on ? 1 : 0.35)
            if (!on) {
              // 1.5 秒で無音にする前に、元のフェードの末尾をなだらかに落とす。
              gain.setTargetAtTime(0, t + 1.35, 0.02)
              gain.setValueAtTime(0, t + 1.5)
            }
          }
        }
        enabled = on
      },
      update(s: SoundState, t: number) {
        glide(verbOut.gain, s.tunnel ? 0.85 : 0.55, t, 0.6)
        glide(echoOut.gain, s.bridge ? 0.85 : 0.45, t, 0.6)
        glide(fb.gain, s.bridge ? 0.48 : 0.32, t, 0.6)
      },
    }
  }
  const music = channel(0.85)
  const effects = channel(1)
  const panned = (pan: number, ch: ReturnType<typeof channel>) => {
    const p = ctx.createStereoPanner()
    p.pan.value = pan
    p.connect(ch.dry)
    p.connect(G(0.35, ch.verbIn))
    p.connect(G(0.22, ch.echoIn))
    return p
  }

  const padLP = F('lowpass', 1400, 0.4, music.dry)
  padLP.connect(G(0.5, music.verbIn))
  const pad = G(1, padLP)
  const low = G(1, music.dry)
  const glow = G(0.7, effects.dry)
  glow.connect(G(1, effects.verbIn))
  // 2 本目の鍵盤に重ねていたときと同じ位置と送り量で鳴らす。
  const birds = panned(0.45, effects)

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const nd = noise.getChannelData(0)
  // 標本化周波数が変わっても、帯域あたりの大きさがそろうようにする。
  const amp = Math.sqrt(ctx.sampleRate / 48000)
  for (let i = 0; i < nd.length; i++) nd[i] = (R() * 2 - 1) * amp
  const hiss = (rate: number, to: AudioNode) => {
    const s = ctx.createBufferSource()
    s.buffer = noise
    s.loop = true
    s.playbackRate.value = rate
    s.connect(to)
    s.start()
  }
  const rainG = G(0, effects.dry)
  hiss(1, F('bandpass', 2400, 0.6, rainG))
  const rumble = G(0, effects.dry)
  hiss(0.71, F('lowpass', 260, 0.7, F('lowpass', 260, 0.7, rumble)))
  let ambience: ReturnType<typeof createAmbience> | undefined
  let effectsOn = false

  const loops = [
    {
      len: 16,
      pan: 0,
      v: 0.11,
      notes: [
        [0, 7],
        [3, 4],
        [6, 9],
        [8, 8],
        [11, 4],
        [13, 6],
      ],
    },
    {
      len: 13,
      pan: 0.45,
      v: 0.055,
      notes: [
        [0, 11],
        [5, 10],
        [9, 12],
      ],
    },
    {
      len: 11,
      pan: -0.45,
      v: 0.07,
      notes: [
        [0, 2],
        [4, 5],
      ],
    },
  ].map((L) => {
    return { ...L, base: L.len, pos: 0, alt: false, bus: panned(L.pan, music) }
  })

  const tone = (
    t: number,
    f: number,
    v: number,
    len: number,
    to: AudioNode,
    ratio = 2,
    index = 1.1,
  ) => {
    const o = ctx.createOscillator()
    const m = ctx.createOscillator()
    const mg = G(f * index)
    const g = G(0, to)
    o.frequency.value = f
    m.frequency.value = f * ratio
    m.connect(mg).connect(o.frequency)
    o.connect(g)
    mg.gain.setTargetAtTime(0, t, 0.12)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(v, t + 0.008)
    g.gain.setTargetAtTime(0, t + 0.008, len / 4)
    o.start(t)
    m.start(t)
    o.stop(t + len * 1.6)
    m.stop(t + len * 1.6)
  }

  const state: SoundState = {
    phase: 0.54,
    tunnel: 0,
    bridge: 0,
    cloud: 0,
    rain: 0,
    speed: 15,
  }
  const log: { t: number; kind: (typeof BREAKS)[number][0]; label: string }[] =
    []
  let k = 0
  let tNext = 0
  let running = false
  let mode = modeAt(state.phase)
  let dirty = true
  let root = 0
  let tr = 0
  let liftOn = false
  let voicing: { g: GainNode; o: OscillatorNode[] }[] = []
  let bassMidi = 0
  let dens = 0.8
  let nextBreak = Infinity
  let forced = false
  let lastEvent = -99
  const pending = { borrow: false, chord: false, lift: false }
  let restUntil = -1
  let order = 0

  const pitch = (deg: number, md: number) =>
    62 + tr + 12 * Math.floor(deg / 7) + MODES[md][((deg % 7) + 7) % 7]
  const outside = (m: number, md: number) => {
    for (const d of [1, -1])
      if (!MODES[md].includes((((m + d - 62 - tr) % 12) + 12) % 12))
        return m + d
    return m + 1
  }

  const chord = (t: number, md: number, bar: boolean) => {
    if (bar) {
      if (pending.lift) {
        tr = 2
        liftOn = true
        pending.lift = false
      } else if (liftOn) {
        tr = 0
        liftOn = false
      }
      root = root || R() < 0.25 ? 0 : SECOND_CHORD[md]
    } else if (root) root = SECOND_CHORD[md]
    mode = md
    dirty = false
    let bass: number
    let notes: number[]
    if (bar && pending.chord) {
      pending.chord = false
      bass = md < 3 ? 46 : 45
      notes = md < 3 ? [57, 62, 65, 69] : [61, 64, 67, 71]
    } else {
      const r = root >= 4 ? root - 7 : root
      notes = [r - 3, r + 2, r + 6, r + 8].map((d) => pitch(d, md))
      bass = pitch(r - 7, md)
    }
    for (const x of voicing) {
      x.g.gain.setTargetAtTime(0, t, 1.3)
      for (const o of x.o) o.stop(t + 10)
    }
    voicing = notes.map((m, i) => {
      const g = G(0, pad)
      g.gain.setTargetAtTime(0.028 / (1 + i * 0.3), t, 1.1)
      const o = [-6, 6].map((d) => {
        const o = ctx.createOscillator()
        o.type = 'triangle'
        o.frequency.value = hz(m)
        o.detune.value = d + (R() - 0.5) * 4
        o.connect(g)
        o.start(t)
        return o
      })
      return { g, o }
    })
    if (bar) tone(t, hz(bass), md > 2 ? 0.07 : 0.08, 5, low, 1, 0.9)
    bassMidi = bass
  }

  const reed = (t: number, midis: number[]) => {
    const len = midis.length * STEP * 4
    const o = ctx.createOscillator()
    const lfo = ctx.createOscillator()
    const f = F('lowpass', 1100, 0.7)
    const g = G(0, music.dry)
    o.type = 'sawtooth'
    lfo.frequency.value = 4.6
    lfo.connect(G(5)).connect(o.detune)
    o.connect(f).connect(g)
    g.connect(G(0.6, music.verbIn))
    o.frequency.setValueAtTime(hz(midis[0]), t)
    midis.forEach((m, i) =>
      o.frequency.setTargetAtTime(hz(m), t + i * STEP * 4, 0.05),
    )
    g.gain.setTargetAtTime(0.03, t, 0.3)
    g.gain.setTargetAtTime(0, t + len - 0.4, 0.5)
    for (const x of [o, lfo]) {
      x.start(t)
      x.stop(t + len + 4)
    }
  }

  const startBreak = (t: number, md: number) => {
    let kind: (typeof BREAKS)[number]
    if (forced) kind = BREAKS[order++ % BREAKS.length]
    else {
      let r = R() * 13
      kind = BREAKS.find((b) => (r -= b[2]) < 0)!
    }
    forced = false
    nextBreak = t + 75 + R() * 90
    log.push({ t, kind: kind[0], label: kind[1] })
    const name = kind[0]
    if (name === 'borrow') pending.borrow = true
    if (name === 'chord') pending.chord = true
    if (name === 'lift') pending.lift = true
    if (name === 'rest') restUntil = k + 16
    if (name === 'shift') loops[0].len = loops[0].base - 1
    if (name === 'voice') {
      const top = [9, 8, 7, 4, 2]
      const s = Math.floor(R() * 2)
      reed(
        t,
        [top[s], top[s + 1], top[s + 3]].map((d) => pitch(d, md)),
      )
    }
  }

  const step = (t: number) => {
    const md = modeAt(state.phase)
    if (k % 8 === 0) {
      dens = Math.min(1, Math.max(0.5, dens + (R() - 0.5) * 0.12))
      if (t >= nextBreak) {
        if (forced || t - lastEvent > 20) startBreak(t, md)
        else nextBreak = lastEvent + 20
      }
    }
    if (k % 32 === 0 || (dirty && k % 4 === 0)) chord(t, md, k % 32 === 0)
    else if (k % 32 === 16) tone(t, hz(bassMidi), 0.045, 4, low, 1, 0.7)
    if (k === restUntil) for (const L of loops) L.pos = 0
    const still = state.speed < 2
    loops.forEach((L, i) => {
      if (L.pos >= L.len) {
        L.pos = 0
        L.len = L.base
        if (i === 0 && pending.borrow) {
          L.alt = true
          pending.borrow = false
        }
      }
      const hit = L.notes.find((x) => x[0] === L.pos)
      L.pos++
      if (!hit || k < restUntil) return
      const color = L.alt && (hit[1] === 6 || hit[1] === 9)
      let skip =
        0.06 + (1 - dens) * 0.45 + (md > 2 ? 0.08 : 0) + state.cloud * 0.12
      if (still) skip = i ? 1 : 0.4
      else if (i === 0 && hit === L.notes[0]) skip = 0
      if (!color && R() < skip) return
      let deg = hit[1]
      if (!color && R() < 0.06) deg += R() < 0.5 ? -1 : 1
      let m = pitch(deg, md)
      let len = 2.4 + R()
      if (color) {
        m = outside(m, md)
        len = 4
        L.alt = false
      }
      const v =
        L.v * (0.75 + 0.4 * R()) * (md > 2 ? 0.85 : 1) * (color ? 1.15 : 1)
      tone(t + R() * 0.012, hz(m), v, len, L.bus)
    })
    k++
  }

  return {
    STEP,
    state,
    log,
    output: clip,
    get info() {
      return `${MODE_NAMES[mode]}${tr ? '（一音上）' : ''}`
    },
    setMix(musicOn: boolean, enableEffects: boolean, t: number) {
      music.setEnabled(musicOn, t)
      effects.setEnabled(enableEffects, t)
      effectsOn = enableEffects
      // 音楽だけで聴き始めるときは、自然音の初期化で乱数列を進めない。
      if (effectsOn)
        ambience ??= createAmbience({
          ctx,
          R,
          G,
          F,
          glide,
          noise,
          dry: effects.dry,
          verb: effects.verbIn,
        })
    },
    start(t: number) {
      if (running) return
      running = true
      if (tNext < t) tNext = t + 0.05
      if (nextBreak === Infinity) nextBreak = t + 40 + R() * 40
      glide(master.gain, 1.5, t, 1)
    },
    stop(t: number, fadeMaster = true) {
      running = false
      if (fadeMaster) glide(master.gain, 0, t, 0.35)
    },
    // 遅れたぶんは鳴らさずに飛ばす。タブが裏から戻ったときに音が重ならない。
    schedule(t1: number, now = 0) {
      if (!running) return
      if (tNext < now) tNext += Math.ceil((now - tNext) / STEP) * STEP
      while (tNext < t1) {
        step(tNext)
        tNext += STEP
      }
      if (effectsOn) ambience?.schedule(state, t1, now)
    },
    update(s: SoundState, t: number) {
      Object.assign(state, s)
      const md = modeAt(state.phase)
      if (md !== mode) dirty = true
      glide(
        padLP.frequency,
        PAD_CUTOFF[md] * (1 - 0.35 * state.cloud) * (state.tunnel ? 0.7 : 1),
        t,
        2,
      )
      glide(
        muffle.frequency,
        state.tunnel ? 650 : 16000,
        t,
        state.tunnel ? 0.35 : 0.8,
      )
      music.update(state, t)
      effects.update(state, t)
      glide(rumble.gain, state.tunnel ? 0.45 : 0, t, 0.6)
      glide(rainG.gain, state.rain ? 0.018 : 0, t, 2)
      ambience?.update(state, t)
    },
    act(name: 'break' | 'meteor' | 'birds', t: number) {
      const md = modeAt(state.phase)
      if (name === 'break') {
        forced = true
        nextBreak = t
      }
      if (name === 'meteor') {
        lastEvent = t
        tone(t, hz(pitch(11, md)), 0.05, 7, glow, 3.5, 1.6)
        tone(t + STEP * 6, hz(pitch(14, md)), 0.025, 7, glow, 3.5, 1.2)
      }
      if (name === 'birds')
        for (let i = 0, u = t; i < 5; i++, u += 0.07 + R() * 0.12)
          tone(
            u,
            hz(pitch(14 + Math.floor(R() * 5), md)),
            0.018,
            0.5,
            birds,
            2,
            0.4,
          )
    },
  }
}
