import { prefersReducedMotion } from '../../shared/dom'
import { isRunning, onRunningChange } from '../../shared/visibility'
import { sampleWaves } from './waves'

type Sea = { time: number; wind: number; light: number[] }

// 各帯域の山を越えたときだけ、波群の急さを使って崩れを選ぶ。
// 砕波の物理判定ではなく、短い波が頻繁に通る分を抑えた試聴用の重み。
function wavePoint(x: number) {
  // 最初の観測だけでは、上り坂かどうかは分からない。
  const previous = [NaN, NaN, NaN]
  const rising = [false, false, false]
  let start = -Infinity
  let strength = 0
  let duration = 1
  return (t: number, w: number, at: number, ready: boolean) => {
    const { bands } = sampleWaves(t, w, x, 3)
    const long = bands[0]
    let steep = 0
    for (const [i, { height, k, envelope }] of bands.entries()) {
      if (rising[i] && previous[i] > 0 && height < previous[i]) {
        steep = Math.max(steep, k * envelope * [1.2, 1, 0.7][i])
      }
      if (height !== previous[i]) rising[i] = height > previous[i]
      previous[i] = height
    }
    // 長いうねりに乗った波は、続けて崩れやすくする。
    const weight = steep + 0.25 * long.k * long.envelope
    const hit =
      ready &&
      steep > 0 &&
      weight > 0.12 &&
      Math.random() < 1.55 * Math.sqrt(w) * (weight - 0.12)
    if (hit) {
      start = at
      strength = Math.min(1, 0.43 + 1.5 * weight)
      duration = 0.65 + 1.1 * strength
    }
    const age = at - start
    function pulse(delay: number) {
      const s = Math.max(0, age - delay)
      return (
        strength * Math.min(1, s / 0.11) * Math.max(0, 1 - s / duration) ** 2
      )
    }
    return { hit, mid: pulse(0), spray: pulse(0.18), swell: long.height }
  }
}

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
    return (
      at: number,
      level: number,
      frequency: number,
      tau: number,
      position?: number,
    ) => {
      if (position !== undefined) stereo.pan.setTargetAtTime(position, at, 0.04)
      volume.gain.setTargetAtTime(level, at, tau)
      filter.frequency.setTargetAtTime(frequency, at, 0.15)
    }
  }

  const deep = layer(0.73, 125, 0)
  const foam = layer(0.87, 680, 0)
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
  }
  const leftPoint = wavePoint(-1.5)
  const rightPoint = wavePoint(1.5)
  let nextBreak = 0
  let nextGust = 0
  let gust = 0.7
  function update({ time: t, wind: w, light }: Sea, at: number) {
    const day = Math.max(0, (light[1] - 0.097) / 0.663)
    const night = light[2]
    const bright = 1 + 0.16 * day - 0.33 * night
    const leftWave = leftPoint(t, w, at, at >= nextBreak)
    const rightWave = rightPoint(t, w, at, !leftWave.hit && at >= nextBreak)
    if (leftWave.hit || rightWave.hit) nextBreak = at + 0.4
    const ride = Math.tanh(
      (leftWave.swell + rightWave.swell) / (0.1 + 0.7 * w * w),
    )
    // 中域は両側で一つの音源を使い、余韻が重なるときは大きい方へ寄せる。
    const crash = Math.hypot(leftWave.mid, rightWave.mid)
    const pan =
      (rightWave.mid - leftWave.mid) / (0.1 + rightWave.mid + leftWave.mid)
    if (at >= nextGust) {
      gust = 0.54 + 0.42 * Math.random()
      nextGust = at + 1.2 + 3.1 * Math.random()
    }
    if (at >= nextLap) {
      if (crash < 0.1 && Math.random() >= 0.88 * w * w)
        lap(at, (0.007 + 0.006 * Math.random()) * bright)
      nextLap = at + 1.35 + Math.random() * 2.7
    }
    deep(
      at,
      (0.09 + 0.23 * w) * (0.84 + 0.16 * ride) * (1 - 0.12 * night),
      105 + 55 * w,
      0.23,
    )
    air(
      at,
      (0.013 + 0.137 * w * w) * gust * (1 - 0.12 * night),
      260 + 320 * gust + 50 * w * w,
      0.85,
    )
    // 波群の間は風を残し、しけほど飛沫のない時間の高音を引く。
    const wash = (0.025 + 0.023 * w) * (0.92 + 0.29 * ride)
    foam(
      at,
      wash * bright + 0.16 * Math.sqrt(w) * crash * (1 - 0.15 * night),
      660 + 170 * ride + 430 * crash,
      0.05,
      0.72 * pan,
    )
    const fizz = (0.018 - 0.007 * w * w) * (0.95 + 0.24 * ride) * bright
    const spray = 0.072 * Math.sqrt(w) * bright
    left(at, fizz + spray * leftWave.spray, 2700 + 700 * leftWave.spray, 0.065)
    right(
      at,
      fizz + spray * rightWave.spray,
      2900 + 700 * rightWave.spray,
      0.065,
    )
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
