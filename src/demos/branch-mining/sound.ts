/** 坑道の音。打つ音は 1 つだけ作り、何度でも同じものを鳴らす */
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
  // コッ（当たる音）のあとに、ぽろぽろ（崩れる音）が続く
  const grains = Array.from({ length: 15 }, () => ({
    at: 0.055 + Math.random() ** 1.5 * 0.34,
    pitch: 260 + Math.random() * 620,
    level: 0.05 + Math.random() * 0.1,
  }))
  let low = 0
  const hitBuffer = render(0.6, (t, n) => {
    low += (n - low) * 0.16
    const body =
      Math.sin(TAU * (118 * t + 2.2 * (1 - Math.exp(-t * 38)))) *
      Math.exp(-t * 26) *
      0.62
    const stone =
      Math.sin(TAU * 540 * t) * Math.exp(-t * 58) * 0.3 +
      Math.sin(TAU * 873 * t) * Math.exp(-t * 85) * 0.17
    const tick = n * Math.exp(-t * 420) * 0.22
    let crumble = low * Math.exp(-(((t - 0.13) / 0.1) ** 2)) * 0.2
    for (const { at, pitch, level } of grains) {
      const s = t - at
      if (s > 0 && s < 0.08)
        crumble +=
          (Math.sin(TAU * pitch * s) * 0.6 + low) * Math.exp(-s * 95) * level
    }
    return (body + stone + tick) * Math.min(1, t / 0.0012) + crumble
  })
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
    ready: () => ctx.state === 'running' && ctx.currentTime > 0,
    resume: () => {
      if (ctx.state !== 'running') void ctx.resume()
    },
    suspend: () => void ctx.suspend(),
    mute: (muted: boolean) =>
      out.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.04),
    /** delay 秒後にちょうど当たるように予約する。フレームの揺れでリズムがよれないようにするため */
    hit: (delay: number) =>
      play(hitBuffer, ctx.currentTime + Math.max(0, delay), 0.85, 0.42),
    step: () => play(stepBuffer, ctx.currentTime + 0.16, 0.5, 0.15),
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
