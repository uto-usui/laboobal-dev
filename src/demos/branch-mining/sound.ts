/** 坑道の音。打つ音と崩れる音は 1 つずつだけ作り、何度でも同じものを鳴らす */
export const createMineSound = () => {
  const ctx = new AudioContext()
  const rate = ctx.sampleRate
  const out = ctx.createGain()
  const limit = ctx.createDynamicsCompressor()
  limit.threshold.value = -10
  out.connect(limit).connect(ctx.destination)

  const render = (
    seconds: number,
    sample: (t: number, noise: number) => number,
  ) => {
    const buffer = ctx.createBuffer(1, Math.ceil(rate * seconds), rate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++)
      data[i] = sample(i / rate, Math.random() * 2 - 1)
    return buffer
  }

  // 坑道の響き。高い音から先に消える
  let dull = 0
  const reverb = ctx.createConvolver()
  reverb.buffer = render(2.2, (t, n) => {
    const k = Math.exp(-t * 2.2) * 0.75 + 0.06
    dull += (n - dull) * k * 0.55
    return dull * Math.exp(-t * 3.4) * Math.min(1, t / 0.012)
  })
  const wet = ctx.createGain()
  wet.gain.value = 0.55
  reverb.connect(wet).connect(out)

  const TAU = Math.PI * 2
  /**
   * 岩を打つ音と、崩れる音。250 Hz より下をほとんど入れない。低い胴鳴りがあると、薪を割る音に聞こえる。
   * 何度聴いても同じになるよう、ノイズの種も決めておく
   */
  const stone = (breaking: boolean) => {
    let seed = breaking ? 7921 : 395
    let fast = 0
    let smooth = 0
    let slow = 0
    const k = (hz: number) => 1 - Math.exp((-TAU * hz) / rate)
    const high = k(breaking ? 1390 : 1880)
    const low = k(breaking ? 145 : 200)
    const tap = (s: number, decay: number) =>
      s <= 0 ? 0 : Math.min(1, s / 0.0015) * Math.exp(-s * decay)
    const rings = [309, 484, 792, 1217, 1951]
    // 崩れるかけら。始まる秒、高さ、強さ
    const chips = [
      [0, 433, 0.55],
      [0.016, 715, 0.52],
      [0.032, 354, 0.48],
      [0.057, 571, 0.47],
      [0.073, 1024, 0.43],
      [0.104, 467, 0.31],
      [0.145, 829, 0.16],
    ]
    return render(breaking ? 0.225 : 0.12, (t) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const n = (seed / 2 ** 31 - 1) * Math.sqrt(rate / 48000)
      fast += high * (n - fast)
      smooth += high * (fast - smooth)
      slow += low * (smooth - slow)
      const grit = smooth - slow
      if (breaking) {
        let sum = grit * 0.46 * tap(t, 19)
        for (const [at, hz, level] of chips)
          sum +=
            level *
            tap(t - at, 74) *
            (grit + 0.155 * Math.sin(TAU * hz * (t - at)))
        return sum
      }
      let sum =
        grit *
        (0.65 * tap(t, 57) +
          0.29 * tap(t - 0.009, 85) +
          0.22 * tap(t - 0.014, 36))
      rings.forEach((hz, i) => {
        sum +=
          Math.sin(TAU * hz * t) * tap(t, 45 + 11 * i) * (0.127 - i * 0.013)
      })
      return sum
    })
  }
  const hitBuffer = stone(false)
  const breakBuffer = stone(true)
  let step = 0
  const stepBuffer = render(0.26, (t, n) => {
    step += (n - step) * 0.09
    return step * Math.sin(Math.PI * Math.min(1, t / 0.24)) ** 2 * 0.8
  })
  let brown = 0
  const airBuffer = render(6, (_, n) => (brown = (brown + n * 0.02) / 1.02))
  // 頭と尻をつないで、くり返しの継ぎ目を消す
  const air = airBuffer.getChannelData(0)
  const fade = rate / 2
  for (let i = 0; i < fade; i++)
    air[i] = air[i] * (i / fade) + air[air.length - fade + i] * (1 - i / fade)

  // 開き直しても靴底が当たる音が変わらないようにする
  let seed = 187
  let sole = 0
  let floor = 0
  let low = 0
  const highCut = 1 - Math.exp((-TAU * 1040) / rate)
  const lowCut = 1 - Math.exp((-TAU * 230) / rate)
  const walkBuffer = render(0.09, (t) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const noise = (seed / 2 ** 31 - 1) * Math.sqrt(rate / 48000)
    sole += (noise - sole) * highCut
    floor += (sole - floor) * highCut
    low += (floor - low) * lowCut
    const contact = (floor - low) * 0.53 + 0.055 * Math.sin(TAU * 285 * t)
    return contact * Math.min(1, t / 0.002) * Math.exp(-t * 73)
  })

  const play = (buffer: AudioBuffer, at: number, dry: number, send: number) => {
    const source = ctx.createBufferSource()
    source.buffer = buffer
    const a = ctx.createGain()
    a.gain.value = dry
    const b = ctx.createGain()
    b.gain.value = send
    source.connect(a).connect(out)
    source.connect(b).connect(reverb)
    source.start(at)
  }

  const tone = (
    from: number,
    to: number,
    at: number,
    level: number,
    length: number,
  ) => {
    const osc = ctx.createOscillator()
    osc.frequency.setValueAtTime(from, at)
    osc.frequency.exponentialRampToValueAtTime(to, at + 0.05)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(level, at + 0.006)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    osc.connect(gain)
    gain.connect(out)
    gain.connect(reverb)
    osc.start(at)
    osc.stop(at + length)
  }

  const hum = ctx.createBufferSource()
  hum.buffer = airBuffer
  hum.loop = true
  hum.loopEnd = 6 - 0.5
  const humGain = ctx.createGain()
  humGain.gain.value = 0.16
  hum.connect(humGain).connect(out)
  hum.start()

  return {
    // 始まった直後は、running になっても時計がしばらく止まっている。実際に進み出すまで待つ
    ready: () => ctx.state === 'running' && ctx.currentTime > 0.04,
    resume: () => {
      if (ctx.state !== 'running') void ctx.resume()
    },
    suspend: () => void ctx.suspend(),
    mute: (muted: boolean) =>
      out.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.04),
    /** delay 秒後にちょうど当たるように予約する。フレームの揺れでリズムがよれないようにするため */
    hit: (delay: number, breaking: boolean) => {
      const at = ctx.currentTime + Math.max(0, delay)
      play(hitBuffer, at, 1.24, 0.61)
      if (breaking) play(breakBuffer, at + 0.026, 0.86, 0.42)
    },
    /** 掘って進むときの「シュッ」は、音が大きくなるまでに 0.12 秒かかる */
    step: (delay: number) =>
      play(stepBuffer, ctx.currentTime + Math.max(0, delay - 0.12), 0.5, 0.15),
    walk: (delay: number) =>
      play(walkBuffer, ctx.currentTime + Math.max(0, delay), 1.3, 0.12),
    gem: () => {
      const at = ctx.currentTime + 0.12
      tone(1174.7, 1174.7, at, 0.035, 1.6)
      tone(1760, 1760, at + 0.09, 0.022, 1.9)
    },
    drip: () => {
      const pitch = 900 + Math.random() * 500
      tone(pitch, pitch * 1.5, ctx.currentTime, 0.03, 0.13)
    },
  }
}
