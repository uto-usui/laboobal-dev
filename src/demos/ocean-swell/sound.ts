import { prefersReducedMotion } from '../../shared/dom'
import { isRunning, onRunningChange } from '../../shared/visibility'

type Sea = { time: number; wind: number; light: number[] }

// ocean.wgsl の phase をカメラ位置で評価する。波数を変えるときは両方を合わせる。
const omega = (x: number, z: number) => Math.sqrt(9.81 * Math.hypot(x, z))
const long = omega(0.17, 0.42)
const swell = omega(0.29, 0.69)
const cross = omega(-0.56, 0.83)

export function createSea(ctx: BaseAudioContext) {
  const output = ctx.createGain()
  output.gain.value = 0
  // 波が重なってもピークを -3 dBFS 未満に収める。通常の振幅はそのまま通す。
  const limit = ctx.createWaveShaper()
  limit.curve = Float32Array.from({ length: 2049 }, (_, i) => {
    const x = i / 1024 - 1
    const excess = Math.abs(x) - 0.45
    return excess <= 0
      ? x
      : Math.sign(x) * (0.45 + 0.25 * Math.tanh(excess / 0.25))
  })
  output.connect(limit).connect(ctx.destination)
  const noise = ctx.createBuffer(1, 4 * 24000, 24000)
  const samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

  function layer(rate: number, hz: number, pan: number) {
    const source = ctx.createBufferSource()
    source.buffer = noise
    source.loop = true
    source.playbackRate.value = rate
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 0.85
    filter.frequency.value = hz
    const volume = ctx.createGain()
    volume.gain.value = 0
    const stereo = ctx.createStereoPanner()
    stereo.pan.value = pan
    source.connect(filter).connect(volume).connect(stereo).connect(output)
    source.start(0, rate * 3)
    return (at: number, level: number, frequency: number, tau: number) => {
      volume.gain.setTargetAtTime(level, at, tau)
      filter.frequency.setTargetAtTime(frequency, at, 0.15)
    }
  }

  const deep = layer(0.73, 125, 0)
  const foam = layer(0.87, 680, -0.12)
  const air = layer(0.64, 350, 0.18)
  const left = layer(0.96, 3100, -0.72)
  const right = layer(1.03, 3100, 0.72)
  // ちゃぷという一音と、少し遅れて浮かぶ泡を一つの短いバッファにまとめる。
  // 最短の発音間隔もバッファより長くし、同時に鳴る水音は一つまでにする。
  let nextLap = 1 + Math.random() * 1.5
  function lap(at: number, level: number) {
    const rate = 24000
    const buffer = ctx.createBuffer(1, rate * 0.32, rate)
    const data = buffer.getChannelData(0)
    const random = Math.random
    const count = 2 + Math.floor(random() * 3)
    const pitch = 440 + random() * 460
    for (let j = 0; j < count; j++) {
      const start = Math.floor(rate * j * (0.025 + 0.03 * random()))
      const length = Math.floor(rate * (0.055 + 0.06 * random()))
      const angle = (2 * Math.PI * pitch * (0.84 + random() * 0.6)) / rate
      const feedback = 1.96 * Math.cos(angle)
      const drive = 0.6 * Math.sin(angle)
      let a = 0,
        b = 0,
        phase = 0
      for (let i = 0; i < length; i++) {
        const x = i / length
        const env = Math.min(1, x * 15) * (1 - x) ** 3
        // 先に中音の共振を含む短い衝突音を置き、後の粒に上昇する泡の音を混ぜる。
        const n = feedback * a - 0.9604 * b + drive * (2 * random() - 1)
        b = a
        a = n
        phase += angle * (1 + 0.42 * x)
        data[start + i] +=
          level * env * (j === 0 ? n : 0.45 * n + 0.85 * Math.sin(phase))
      }
    }
    const source = ctx.createBufferSource()
    const side = ctx.createStereoPanner()
    side.pan.value = random() * 1.2 - 0.6
    source.buffer = buffer
    source.connect(side).connect(output)
    source.onended = () => {
      source.disconnect()
      side.disconnect()
    }
    source.start(at)
    nextLap = at + 1.35 + random() * 2.7
  }
  let previous = 0
  function update({ time: t, wind: w, light }: Sea, at: number) {
    const day = Math.max(0, (light[1] - 0.097) / 0.663)
    const night = light[2]
    const bright = 1 + 0.23 * day - 0.52 * night
    if (at >= nextLap)
      lap(at, (0.007 + 0.006 * Math.random()) * (1 + 2 * w) * bright)
    const storm = Math.max(0, 2 * w - 1)
    const ride = Math.sin(long * t)
    const crest =
      0.58 * Math.sin(swell * t) + 0.25 * Math.sin(cross * t) + 0.17 * ride
    const breakage = Math.max(0, 0.35 + 0.83 * crest) ** 2
    const gust = 0.7 + 0.19 * Math.sin(0.53 * t) + 0.11 * Math.sin(1.27 * t)
    deep(
      at,
      (0.09 + 0.29 * w) * (0.84 + 0.16 * ride) * (1 - 0.13 * night),
      105 + 55 * w,
      0.23,
    )
    // 小さなスピーカーでも凪が聞こえるよう、中高音の水音を残す。
    foam(
      at,
      (0.046 + 0.116 * w) * (0.22 + breakage) * bright,
      650 + 170 * w + 230 * crest,
      breakage > previous ? 0.08 : 0.42,
    )
    previous = breakage
    air(
      at,
      (0.013 + 0.096 * w * w) * gust * bright,
      260 + 320 * gust + 120 * storm,
      0.32,
    )
    const fizz = (0.021 + 0.012 * w) * bright * (0.6 + breakage)
    left(at, fizz * (1 + 0.29 * Math.sin(7.4 * t)), 2700 + 620 * gust, 0.25)
    right(at, fizz * (1 + 0.32 * Math.cos(5.7 * t)), 3400 - 530 * gust, 0.29)
  }
  function mix(on: boolean, at: number) {
    output.gain.setTargetAtTime(on ? 4.3 : 0, at, on ? 0.14 : 0.018)
  }
  return { update, mix }
}

export function mountSound(
  ctx: AudioContext,
  button: HTMLButtonElement,
  read: () => Sea,
) {
  const sea = createSea(ctx)
  let timer = 0
  let pause = 0
  let stillStart = ctx.currentTime
  function tick() {
    const state = read()
    const now = ctx.currentTime
    if (!prefersReducedMotion()) stillStart = now
    sea.update({ ...state, time: state.time + now - stillStart }, now)
  }
  function sync() {
    clearInterval(timer)
    clearTimeout(pause)
    const on = button.ariaPressed === 'true' && isRunning()
    sea.mix(on, ctx.currentTime)
    if (on) {
      tick()
      timer = window.setInterval(tick, 50)
      void ctx.resume().catch(() => {
        button.ariaPressed = 'false'
        sync()
      })
    } else {
      pause = window.setTimeout(() => void ctx.suspend(), 140)
    }
  }
  button.disabled = false
  button.ariaPressed = 'true'
  button.onclick = () => {
    button.ariaPressed = String(button.ariaPressed !== 'true')
    sync()
  }
  const off = onRunningChange(sync)
  sync()
  return () => {
    off()
    clearInterval(timer)
    clearTimeout(pause)
    void ctx.close()
  }
}
