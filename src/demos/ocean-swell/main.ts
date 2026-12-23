import { onResize, prefersReducedMotion } from '../../shared/dom'
import { bindBuffers, createGpu, Unsupported } from '../../shared/gpu/device'
import { createUniform } from '../../shared/gpu/uniform'
import { FULLSCREEN } from '../../shared/gpu/wgsl'
import { autoplayLoop } from '../../shared/motion'
import ocean from './ocean.wgsl?raw'
import { waves, waveState } from './waves'

// light は光源の方向（x、y、奥行きは 1）と、月と星の光を混ぜる割合。
const skies = {
  morning: {
    light: [0.19, 0.097, 0],
    blue: [0.032, 0.158, 0.32],
    horizon: [0.78, 0.84, 0.91],
    haze: [1.6, 0.78, 0.38],
    glow: [1, 0.42, 0.115],
    disk: [28, 23, 15],
    cloud: [0.64, 0.41, 0.28],
    water: [0.006, 0.255, 0.27],
    scatter: [0, 0.14, 0.105],
    glint: [9, 4.32, 1.08],
    fog: [0.65, 0.65, 0.65],
    sharpness: 350,
  },
  noon: {
    light: [-0.14, 0.76, 0],
    blue: [0.028, 0.25, 0.86],
    horizon: [0.83, 1.35, 1.85],
    haze: [1.6, 2, 2.5],
    glow: [0.42, 0.56, 0.7],
    disk: [38, 38, 36],
    cloud: [2.1, 2.1, 2.1],
    water: [0.028, 1.35, 1.38],
    scatter: [0.01, 0.66, 0.54],
    glint: [38, 38, 34],
    fog: [0.55, 0.75, 0.95],
    sharpness: 620,
  },
  night: {
    light: [0.105, 0.135, 1],
    blue: [0.003, 0.008, 0.035],
    horizon: [0.052, 0.085, 0.16],
    haze: [0.08, 0.13, 0.25],
    glow: [0.014, 0.026, 0.052],
    disk: [7, 10, 15],
    cloud: [0.004, 0.009, 0.024],
    water: [0.008, 0.042, 0.1],
    scatter: [0.004, 0.018, 0.054],
    glint: [2.4, 4.2, 6.8],
    fog: [0.42, 0.51, 0.68],
    sharpness: 1450,
  },
}

const query = new URLSearchParams(location.search)
const sky = query.get('sky')
const sea = query.get('sea')
const level =
  sea?.trim() && Number.isFinite(Number(sea))
    ? Math.min(1, Math.max(0, Number(sea)))
    : 0.5
const initial = sky === 'noon' || sky === 'night' ? sky : 'morning'

const root = document.querySelector<HTMLElement>('.ocean-swell')!
const canvas = root.querySelector('canvas')!
let stop: (() => void) | undefined
const fail = (error: unknown) => {
  stop?.()
  if (!(error instanceof Unsupported)) {
    console.error(error)
    root.querySelector('p')!.textContent = '海を描画できませんでした'
  }
  root.classList.add('is-unsupported')
}

async function start() {
  const { device, context, format, compile } = await createGpu(canvas, fail)
  const view = createUniform(device, 'View', {
    time: 'f32',
    aspect: 'f32',
    pixel: 'f32',
    wind: 'f32',
    amplitude0: 'vec4f',
    amplitude1: 'vec4f',
    amplitude2: 'vec4f',
    phase0: 'vec4f',
    phase1: 'vec4f',
    phase2: 'vec4f',
    sharpnessByBand: 'vec3f',
    light: 'vec3f',
    blue: 'vec3f',
    horizon: 'vec3f',
    haze: 'vec3f',
    glow: 'vec3f',
    disk: 'vec3f',
    cloud: 'vec3f',
    water: 'vec3f',
    scatter: 'vec3f',
    glint: 'vec3f',
    fog: 'vec3f',
    sharpness: 'f32',
  })
  // 風で変わらない波数ベクトルはシェーダーの定数にしておく。
  const vectors = ['L', 'M', 'X', 'Z', 'U', 'W']
    .map((name, i) => {
      const start = Math.floor(i / 2) * 4
      const values = waves
        .slice(start, start + 4)
        .map((w) => (i % 2 ? w.z : w.x))
      return `const ${name} = vec4f(${values.join(',')});`
    })
    .join('\n')
  const module = await compile(
    view.wgsl + FULLSCREEN + vectors + ocean,
    'ocean',
  )
  const pipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: { module, entryPoint: 'vsFull' },
    fragment: { module, entryPoint: 'sea', targets: [{ format }] },
  })
  const group = bindBuffers(device, pipeline.getBindGroupLayout(0), [
    view.buffer,
  ])
  let time = 2.4
  const buttons = root.querySelectorAll<HTMLButtonElement>('button[value]')
  const sound = root.querySelector<HTMLButtonElement>('.sound')!
  let disposeSound: (() => void) | undefined
  sound.disabled = !window.AudioContext
  sound.onclick = async () => {
    sound.disabled = true
    let ctx: AudioContext | undefined
    try {
      ctx = new AudioContext()
      // iOS では非同期の読み込みを待つ前に、操作の中で再生を始める。
      const unlock = ctx.createBufferSource()
      unlock.buffer = ctx.createBuffer(1, 1, ctx.sampleRate)
      unlock.connect(ctx.destination)
      unlock.start()
      const [, { mountSound }] = await Promise.all([
        ctx.resume(),
        import('./sound'),
      ])
      if (root.classList.contains('is-unsupported')) return void ctx.close()
      disposeSound = mountSound(ctx, sound, () => ({
        time,
        wind,
        light: current.light,
      }))
    } catch {
      void ctx?.close()
      sound.ariaPressed = 'false'
      sound.disabled = true
    }
  }
  const slider = root.querySelector('input')!
  slider.value = String(level)
  let from = skies[initial]
  let current = from
  let target = from
  let progress = 1
  let wind = Number(slider.value)
  let endWind = wind
  const smooth = (x: number) => x * x * (3 - 2 * x)
  function advance(dt: number) {
    progress = Math.min(1, progress + dt / 2)
    // ドラッグ中に入力が続いても、毎回補間を始め直さず現在の強さから追う。
    wind += (endWind - wind) * (1 - Math.exp(-6 * dt))
    if (Math.abs(endWind - wind) < 0.0001) wind = endWind
    if (progress === 1) current = target
    else {
      const amount = smooth(progress)
      current = { ...target }
      for (const key of Object.keys(target) as (keyof typeof target)[]) {
        if (key === 'sharpness')
          current[key] = from[key] + (target[key] - from[key]) * amount
        else
          current[key] = from[key].map(
            (a, i) => a + (target[key][i] - a) * amount,
          )
      }
    }
  }
  function still() {
    advance(2)
    draw()
  }
  function select(name: keyof typeof skies) {
    for (const button of buttons)
      button.setAttribute('aria-pressed', String(button.value === name))
    from = current
    target = skies[name]
    progress = 0
  }
  select(initial)
  for (const button of buttons)
    button.addEventListener('click', () => {
      select(button.value as keyof typeof skies)
      if (prefersReducedMotion()) still()
    })
  slider.addEventListener('input', () => {
    endWind = slider.valueAsNumber
    if (prefersReducedMotion()) still()
  })
  function draw() {
    const { amplitude, phase, sharpness } = waveState(time, wind)
    view.set({
      amplitude0: amplitude.slice(0, 4),
      amplitude1: amplitude.slice(4, 8),
      amplitude2: amplitude.slice(8),
      phase0: phase.slice(0, 4),
      phase1: phase.slice(4, 8),
      phase2: phase.slice(8),
      sharpnessByBand: sharpness,
      ...current,
      wind,
      time,
      aspect: canvas.width / canvas.height,
      pixel: 1 / canvas.height,
    })
    view.upload()
    const encoder = device.createCommandEncoder()
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: context.getCurrentTexture().createView(),
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    })
    pass.setPipeline(pipeline)
    pass.setBindGroup(0, group)
    pass.draw(3)
    pass.end()
    device.queue.submit([encoder.finish()])
  }
  const resize = onResize(root, ({ width, height }) => {
    if (!width || !height) return
    const scale = Math.min(
      devicePixelRatio,
      1.5,
      Math.sqrt(1200000 / (width * height)),
      device.limits.maxTextureDimension2D / Math.max(width, height),
    )
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    draw()
  })
  const animate = autoplayLoop((dt) => {
    advance(dt)
    time += dt
    draw()
  }, still)
  stop = () => {
    resize()
    animate()
    disposeSound?.()
  }
}
start().catch(fail)
