// 母音ごとに強く響く周波数を二つずつ使う。言葉は組み立てず、
// 声帯が震えるたびに短く響かせて、遠くの話し声の抑揚だけ残す。
function voices(ctx: AudioContext) {
  const rate = 16000
  const buffer = ctx.createBuffer(1, rate * 7, rate)
  const samples = buffer.getChannelData(0)
  const vowels = [
    [740, 1250],
    [340, 2250],
    [390, 1080],
    [540, 1880],
    [500, 900],
  ]
  for (const [start, duration] of [
    [0, 3.6],
    [4.38, 2.45],
  ]) {
    let pulse = 0
    let time = 0
    while (time < duration) {
      const [a, b] = vowels[Math.floor(Math.random() * vowels.length)]
      const length = Math.min(duration - time, 0.12 + Math.random() * 0.13)
      const pitch = 204 - 46 * (time / duration) + 17 * Math.sin(7 * time)
      const breath = Math.random() * 0.25
      for (let i = 0; i < rate * length; i++) {
        const t = i / rate
        const phase = t / length
        pulse += 1 / rate
        if (pulse > 1 / (pitch - 13 * phase)) pulse = 0
        const vowel =
          Math.sin(2 * Math.PI * a * pulse) +
          0.54 * Math.sin(2 * Math.PI * b * pulse)
        const air = (Math.random() - 0.5) * breath * Math.exp(-24 * t)
        const envelope = Math.min(1, phase * 9, (1 - phase) * 6)
        samples[Math.floor((start + time) * rate) + i] =
          envelope * (vowel * Math.exp(-420 * pulse) + air)
      }
      time += length + (Math.random() < 0.18 ? 0.09 : 0)
    }
  }
  return buffer
}

export function createSound() {
  const ctx = new AudioContext()
  void ctx.resume()
  const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1
  const voice = voices(ctx)

  function gain(to: AudioNode, level: number) {
    const node = new GainNode(ctx, { gain: level })
    node.connect(to)
    return node
  }
  function filter(
    to: AudioNode,
    frequency: number,
    Q: number,
    type: BiquadFilterType = 'bandpass',
  ) {
    const node = new BiquadFilterNode(ctx, { type, frequency, Q })
    node.connect(to)
    return node
  }
  function pan(to: AudioNode, position: number) {
    const node = new StereoPannerNode(ctx, { pan: position })
    node.connect(to)
    return node
  }
  function loop(to: AudioNode, buffer = noise, playbackRate = 1) {
    const source = new AudioBufferSourceNode(ctx, {
      buffer,
      playbackRate,
      loop: true,
    })
    source.connect(to)
    source.start(0, Math.random() * buffer.duration)
  }
  function tone(to: AudioNode, frequency: number, at = 0, length = 0) {
    const osc = new OscillatorNode(ctx, { frequency })
    osc.connect(to)
    osc.start(at)
    if (length) osc.stop(at + length)
    return osc.frequency
  }
  function pulse(
    to: AudioNode,
    at: number,
    level: number,
    length: number,
    attack = 0.004,
  ) {
    const node = gain(to, 0)
    node.gain.setValueAtTime(0, at)
    node.gain.linearRampToValueAtTime(level, at + attack)
    node.gain.exponentialRampToValueAtTime(0.00001, at + length)
    return node
  }
  function burst(
    to: AudioNode,
    at: number,
    frequency: number,
    level: number,
    length: number,
    attack?: number,
  ) {
    const source = new AudioBufferSourceNode(ctx, { buffer: noise })
    source.connect(filter(pulse(to, at, level, length, attack), frequency, 1.4))
    source.start(at, Math.random(), length)
  }

  // 左右で違う減衰雑音を使い、通路の壁や天井から返る音を広げる。
  const master = gain(ctx.destination, 0)
  const room = gain(master, 1)
  const tail = ctx.createBuffer(2, ctx.sampleRate, ctx.sampleRate)
  for (let side = 0; side < 2; side++) {
    const channel = tail.getChannelData(side)
    for (let i = Math.floor(ctx.sampleRate * 0.024); i < channel.length; i++)
      channel[i] = (Math.random() * 2 - 1) * Math.exp((-7 * i) / ctx.sampleRate)
  }
  const reverb = new ConvolverNode(ctx, { buffer: tail })
  const reflections = gain(master, 0)
  room.connect(reverb)
  reverb.connect(filter(reflections, 2700, 0, 'lowpass'))

  const crowd = gain(room, 0)
  const bands = [280, 520, 930, 1560].map((hz, i) => {
    const band = gain(pan(crowd, i % 2 ? 0.58 : -0.58), 0)
    loop(filter(band, hz, 2.6), noise, 0.81 + i * 0.07)
    return band.gain
  })
  const walkers = [0.48, 0.59].map((step, i) => {
    const side = pan(crowd, i ? 0.72 : -0.72)
    loop(filter(gain(side, 0.038), 620, 1), voice, i ? 0.68 : 0.82)
    return { step, side, next: step }
  })

  // 通路からも線路の低い響きは届く。階段を下りると風と金属音が通る。
  const platform = filter(room, 800, 0, 'lowpass')
  const outside = gain(platform, 0)
  loop(filter(gain(outside, 0.38), 114, 1.1))
  const wind = [0.8, -0.8].map((position) => {
    const gust = filter(gain(pan(outside, position), 0.1), 500, 0.8)
    loop(gust)
    return gust.frequency
  })
  const wheels = gain(outside, 0)
  loop(filter(gain(wheels, 1.1), 98, 1.2))
  loop(filter(gain(wheels, 0.21), 465, 0.85))
  loop(filter(gain(wheels, 0.047), 2950, 1.9))
  const motor = tone(gain(wheels, 0.028), 300)
  const harmonic = tone(gain(wheels, 0.009), 600)
  const brake = gain(outside, 0)
  loop(filter(brake, 2480, 16))
  const squeal = tone(gain(brake, 0.061), 2450)

  function doors(at: number, opening: boolean) {
    if (opening) burst(outside, at, 1750, 0.29, 1.2, 0.06)
    const slide = at + (opening ? 0.42 : 0)
    burst(outside, slide, 810, 0.22, 1.24, 0.38)
    burst(outside, slide + 0.8, 240, opening ? 0.36 : 0.62, 0.29)
    burst(outside, slide + 0.84, 1130, 0.15, 0.12)
  }

  const speaker = filter(platform, 3200, 0, 'lowpass')
  let nextChime = 0
  function announce(at: number) {
    // 発車曲とは別の、放送の頭に付く短い合図。放送同士は重ねない。
    for (const [i, hz] of [587, 831, 698].entries()) {
      const t = at + i * 0.34
      tone(pulse(speaker, t, 0.093, 1.6, 0.016), hz, t, 1.6)
      tone(pulse(speaker, t, 0.013, 0.72), hz * 4.01, t, 0.72)
    }
    const source = new AudioBufferSourceNode(ctx, { buffer: voice })
    source.connect(filter(gain(speaker, 0.123), 350, 0, 'highpass'))
    source.start(at + 1.4)
    nextChime = at + 1.4 + voice.duration
  }

  let muted = false
  let train: 'away' | 'near' | 'stopped' | 'leaving' = 'away'
  let slowing = 0
  let axle = 0
  let last = 0
  let elapsed = 0
  let suspendTimer = 0
  master.gain.setTargetAtTime(0.75, ctx.currentTime, 0.08)
  function mute(value: boolean) {
    if (muted === value) return
    muted = value
    window.clearTimeout(suspendTimer)
    master.gain.setTargetAtTime(value ? 0 : 0.75, ctx.currentTime, 0.009)
    if (value) {
      suspendTimer = window.setTimeout(() => void ctx.suspend(), 90)
    } else {
      void ctx.resume()
    }
  }

  function update(dt: number, height: number, passing: number, chime: boolean) {
    const now = ctx.currentTime
    if (chime && !muted && now >= nextChime) announce(now)
    const hall = height / 6
    // 走行音の強さしか分からないので、長い減衰を停車、短い減衰を通過とみなす。
    // 発車後に遠ざかるときは、ゆっくり音が消えてもドアを開けない。
    if (train === 'away' && passing > 0.4) train = 'near'
    if (train === 'near') {
      if (passing < last) slowing += dt
      else if (passing > last) slowing = 0
      if (passing < 0.06) {
        train = slowing > 1.6 ? 'stopped' : 'away'
        if (train === 'stopped' && !muted) doors(now, true)
        slowing = 0
      }
    } else if (train === 'stopped' && passing > 0.1) {
      if (!muted) doors(now, false)
      train = 'leaving'
    } else if (train === 'leaving' && passing < 0.06) {
      train = 'away'
    }
    last = passing
    if (muted) return

    elapsed += dt
    axle += dt * passing * 2.4
    if (axle >= 1) {
      axle %= 1
      burst(wheels, now, 175, 0.98, 0.24)
      burst(wheels, now + 0.09 / Math.max(passing, 0.32), 255, 0.72, 0.19)
    }
    for (const walker of walkers) {
      if (elapsed < walker.next) continue
      const level = 0.18 + 0.14 * Math.sin((elapsed / walker.step) * 0.37)
      burst(walker.side, now, 206, level, 0.23)
      burst(walker.side, now + 0.05, 1170, level * 0.27, 0.15)
      walker.next = elapsed + walker.step + Math.random() * 0.025
    }
    function glide(param: AudioParam, value: number) {
      param.setTargetAtTime(value, now, 0.09)
    }
    glide(crowd.gain, 0.29 + hall * 0.71)
    glide(reflections.gain, 0.72 + 1.9 * hall)
    glide(platform.frequency, 7800 - 7000 * hall ** 2)
    glide(outside.gain, 1 - 0.72 * hall ** 2)
    bands.forEach((band, i) => {
      glide(
        band,
        (0.25 + 0.085 * Math.sin(elapsed * (1.7 + 0.47 * i))) / (i + 1),
      )
    })
    wind.forEach((hz, i) => {
      glide(hz, 460 + 190 * Math.sin(elapsed * (0.6 + 0.2 * i) + i))
    })
    glide(wheels.gain, 1.22 * passing)
    glide(motor, 294 + 194 * passing)
    glide(harmonic, 591 + 388 * passing)
    glide(brake.gain, slowing > 0.5 ? 0.16 * (1 - passing) : 0)
    glide(squeal, 2380 + 320 * passing + 22 * Math.sin(elapsed * 16))
  }
  return { update, mute }
}
