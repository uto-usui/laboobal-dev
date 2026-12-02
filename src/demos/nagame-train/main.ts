import {
  loop,
  onResize,
  pixelRatio,
  prefersReducedMotion,
  showFallback,
} from '../../shared/dom'
import { clamp, damp, toRadian } from '../../shared/math'
import { autoplayLoop, onReducedMotion } from '../../shared/motion'
import { isRunning, onRunningChange, setPaused } from '../../shared/visibility'
import { Renderer } from './gl'
import {
  color,
  DAY_DISTANCE,
  lightAt,
  smooth,
  timeOfDay,
  wrap,
} from './palette'
import { View } from './view'
import {
  birdAt,
  BIRD_SPACING,
  hash,
  material,
  railHeight,
  Route,
  scenes,
  writeObject,
} from './world'

const TWO_PI = 2 * Math.PI
const MAX_YAW = toRadian(3)
const FOLLOW = 0.35
const QUALITY = [2, 1.5, 1]
const CAR_SPACING = 20.1
const REFRESH_RATES = [144, 120, 100, 90, 75, 60, 50, 48, 40, 30]

function numeric(value: string | null) {
  return value?.trim() && Number.isFinite(Number(value))
    ? Number(value)
    : undefined
}

function options(query: URLSearchParams) {
  const scene = scenes.find((name) => name === query.get('scene'))
  const time = query.get('t')
  const phase =
    time && Object.hasOwn(timeOfDay, time)
      ? timeOfDay[time as keyof typeof timeOfDay]
      : numeric(time)
  const stance = query.get('stance')
  return {
    seed:
      numeric(query.get('seed')) ??
      crypto.getRandomValues(new Uint32Array(1))[0],
    scene,
    phase: phase === undefined ? undefined : clamp(phase, 0, 1),
    stance: stance === 'high' ? 1 : stance === 'low' ? 0 : undefined,
    speed: clamp(numeric(query.get('speed')) ?? 1, 0.1, 24),
  }
}

// 場面の長さから通常の速さでの滞在秒を求める。送った絵も同じ構えになる。
class Stance {
  private readonly seconds = new Float64Array(145)
  private readonly scene = new Float64Array(6)
  private readonly land = new Float64Array(5)
  private readonly sampleScene = new Float64Array(6)
  private number = Infinity
  private start = 0
  private duration = 0
  private step = 0

  constructor(
    readonly route: Route,
    readonly forced: number | undefined,
  ) {}

  at(s: number) {
    if (this.forced !== undefined) return this.forced
    this.route.locate(s, this.scene)
    const current = this.scene[0]
    const start = this.scene[2]
    const length = this.scene[3]
    const number = this.scene[5]
    if (number !== this.number) {
      this.number = number
      this.start = start
      this.duration = 0
      // 10分の間に長い高所が二つ重ならないよう、交互の組の前半で一度だけ上がる。
      const place = wrap(number, 8)
      if ((current === 0 || current === 2) && place < 2) {
        if (place === 1) {
          this.route.locate(start - 1, this.sampleScene)
          const previous = this.sampleScene[0]
          const previousLength = this.sampleScene[3]
          // 前の場面が120秒に達し得る場合は、そちらに枠を取っておく。
          if (
            (previous === 0 && previousLength >= 1320) ||
            (previous === 2 && previousLength >= 1700)
          )
            return 0
        }
        this.step = length / (this.seconds.length - 1)
        for (let i = 1; i < this.seconds.length; i++) {
          this.route.sample(
            start + (i - 0.5) * this.step,
            this.land,
            this.sampleScene,
          )
          this.duration += this.step / this.route.targetSpeed(this.land[2])
          this.seconds[i] = this.duration
        }
      }
    }
    if (this.duration < 120 || (!this.route.start && s < 300)) return 0
    const step = clamp(
      (s - this.start) / this.step,
      0,
      this.seconds.length - 1.00001,
    )
    const before = Math.floor(step)
    const elapsed =
      this.seconds[before] +
      (this.seconds[before + 1] - this.seconds[before]) * (step - before)
    const ascent = Math.max(0, this.duration - 180)
    return smooth(Math.min(elapsed - ascent, this.duration - elapsed) / 40)
  }
}

class Pacing {
  private refresh = 1 / 60
  private estimate = 1 / 60
  private pending = 0
  private samples = 0
  private spent = 0
  private stable = 0
  private level = 0
  private readonly misses = new Uint8Array(QUALITY.length)
  quantum = 0

  get ratio() {
    return QUALITY[this.level]
  }

  step(raw: number) {
    this.pending += raw
    if (raw > 0.004 && raw < 0.025) {
      this.estimate = damp(this.estimate, raw, 4, raw)
      let best = Infinity
      for (let i = 0; i < REFRESH_RATES.length; i++) {
        const period = 1 / REFRESH_RATES[i]
        const gap = Math.abs(this.estimate - period)
        if (gap < best) {
          best = gap
          this.refresh = period
        }
      }
    }
    const interval = this.refresh * (this.refresh <= 0.0101 ? 2 : 1)
    if (this.pending < interval * 0.8) return false
    this.quantum = Math.max(1, Math.round(this.pending / interval)) * interval
    this.spent += this.pending
    this.pending = 0
    this.samples++
    return true
  }

  quality() {
    if (this.spent < 3) return false
    const slow = this.spent / this.samples > 0.02
    this.stable = slow ? 0 : this.stable + this.spent
    this.spent = 0
    this.samples = 0
    if (slow && this.level < QUALITY.length - 1) {
      this.misses[this.level++]++
      return true
    }
    if (
      this.stable >= 30 &&
      this.level > 0 &&
      this.misses[this.level - 1] < 2
    ) {
      this.level--
      this.stable = 0
      return true
    }
    return false
  }

  reset() {
    this.pending = 0
    this.spent = 0
    this.samples = 0
    this.stable = 0
  }
}

function fillTrain(renderer: Renderer, view: View, route: Route, s: number) {
  for (let car = 0; car < 3; car++) {
    const center = s + (car - 1) * CAR_SPACING
    const track = railHeight(route, center)
    const x = center - view.x
    const z = route.curve(center)
    const yaw = route.heading(center)
    const c = Math.cos(yaw)
    const t = Math.sin(yaw)
    const head = car === 2
    writeObject(
      renderer.train,
      car,
      x,
      track + 4.1,
      z,
      19.45,
      6.15,
      3.65,
      color.train[0],
      yaw,
      head ? material.head : material.train,
    )
    writeObject(
      renderer.trainDetails,
      car * 2,
      x - 0.55 * c,
      track + 7.3,
      z - 0.55 * t,
      4.6,
      0.57,
      2.26,
      color.train[2],
      yaw,
    )
    writeObject(
      renderer.trainDetails,
      car * 2 + 1,
      x + 10 * c,
      track + 0.94,
      z + 10 * t,
      head ? 0 : 1.55,
      0.65,
      0.91,
      color.wheels,
      yaw,
    )
    for (let wheel = 0; wheel < 4; wheel++) {
      const offset = wheel < 2 ? -6.7 + wheel * 1.82 : 4.88 + (wheel - 2) * 1.82
      writeObject(
        renderer.wheels,
        car * 4 + wheel,
        x + offset * c,
        track + 0.65,
        z + offset * t,
        1.62,
        1.35,
        3.21,
        color.wheels,
        yaw,
      )
    }
    renderer.trainLights[car * 3] = x
    renderer.trainLights[car * 3 + 1] = z
    renderer.trainLights[car * 3 + 2] = yaw
  }
}

function fillBirds(
  renderer: Renderer,
  view: View,
  seed: number,
  s: number,
  opening: boolean,
) {
  renderer.birds.fill(0)
  const visibility =
    smooth((renderer.phase - 0.007) / 0.013) *
    (1 - smooth((renderer.phase - 0.643) / 0.025))
  if (visibility === 0) return
  const cell = Math.floor((s + 160) / BIRD_SPACING)
  const intro = opening && s >= 0 && s < 260
  if (opening && cell === 0 && !intro) return
  const start = intro ? 0 : birdAt(seed, cell)
  const progress = s - start
  if (!intro && (progress < 0 || progress > 345)) return
  const key = intro ? 0.05 : hash(seed, cell, 392)
  const count = 5 + Math.floor(key * 5)
  const x =
    start - view.x + (intro ? 128 - progress * 0.34 : 295 - progress * 0.54)
  const z = 150 + key * 105
  for (let i = 0; i < count; i++) {
    const branch = (i + 1) >> 1
    const side = i % 2 === 0 ? -1 : 1
    const height =
      (intro ? 54 : 43 + key * 27) + branch * side * 4 + Math.sin(i * 2.3) * 2
    writeObject(
      renderer.birds,
      i,
      x - branch * 13.3,
      height + Math.sin(progress * 0.018) * 2,
      z + branch * 11,
      (5.3 + key) * visibility,
      2.5 * visibility,
      0.75,
      0x6d636a,
      0.11 * side,
      material.bird,
      wrap(progress * 0.39 + i * 1.4, TWO_PI),
    )
  }
}

class Scenery {
  private readonly view = new View()
  private readonly route: Route
  private readonly stance: Stance
  private readonly pacing = new Pacing()
  private readonly gusts = new Float64Array(9)
  private readonly point = new Float64Array(2)
  private readonly land = new Float64Array(5)
  private readonly sampleScene = new Float64Array(6)
  private renderer?: Renderer
  private stopInteractive?: () => void
  private gustCount = 0
  private s = 0
  private velocity = 15
  private chase = -15 / FOLLOW
  private windTime = 0
  private yaw = 0
  private yawTarget = 0
  private reduced = prefersReducedMotion()
  private pressId = -1
  private pressX = 0
  private pressY = 0
  private pressS = 0
  private moved = false
  private tapped = false
  private failure?: () => void

  constructor(
    readonly button: HTMLButtonElement,
    readonly canvas: HTMLCanvasElement,
    readonly gl: WebGL2RenderingContext,
    readonly config: ReturnType<typeof options>,
  ) {
    this.route = new Route(config.seed, config.scene)
    this.stance = new Stance(this.route, config.stance)
    const rect = canvas.getBoundingClientRect()
    this.view.width = Math.max(1, rect.width)
    this.view.height = Math.max(1, rect.height)
  }

  private setSize() {
    const dpr = Math.min(
      pixelRatio(),
      this.pacing.ratio,
      Math.sqrt(2_000_000 / (this.view.width * this.view.height)),
    )
    this.canvas.width = Math.max(1, Math.round(this.view.width * dpr))
    this.canvas.height = Math.max(1, Math.round(this.view.height * dpr))
  }

  private create() {
    try {
      this.renderer = new Renderer(this.gl, this.route)
      this.failure?.()
      this.failure = undefined
      this.setSize()
      this.draw(true)
    } catch (error) {
      this.renderer = undefined
      if (this.gl.isContextLost()) return
      console.error(error)
      this.failure ??= showFallback(
        'このブラウザでは電車のながめを描画できません',
      )
    }
  }

  private draw(immediate = false) {
    const renderer = this.renderer
    if (!renderer || this.gl.isContextLost()) return
    this.route.sample(this.s, this.land, this.sampleScene)
    const { view, route, s } = this
    renderer.phase =
      this.config.phase ?? wrap(timeOfDay.dusk + s / DAY_DISTANCE, 1)
    renderer.townEvening =
      smooth((this.land[2] - 0.5) / 0.35) *
      smooth((renderer.phase - 0.634) / (timeOfDay.evening - 0.634)) *
      (1 - smooth((renderer.phase - 0.74) / (timeOfDay.night - 0.74)))
    lightAt(
      renderer.phase,
      renderer.sky,
      renderer.sun,
      renderer.hills,
      renderer.paint,
    )
    const coastal = this.config.scene
      ? smooth((this.land[1] - 0.19) / 0.64)
      : Math.max(
          1 - smooth((s - 280) / 230),
          smooth((this.land[1] - 0.19) / 0.64),
        )
    const lag = this.reduced ? 0 : this.chase + this.velocity / FOLLOW - s
    const travel = Math.min(5.2, view.span * 0.023)
    const anchor = s + clamp(lag, -travel, travel)
    view.update(
      anchor,
      railHeight(route, s),
      route.curve(s),
      this.stance.at(s),
      this.yaw,
      renderer.sun[2] < 0 ? -renderer.sun[0] : renderer.sun[0],
      renderer.sun[3],
      coastal,
    )
    const head = s + CAR_SPACING
    view.keepHeadInView(
      s + 30.15,
      railHeight(route, head) + 7.32,
      route.curve(head) - 5.1,
    )

    renderer.prepare(view.x, immediate, view.width < view.height * 0.72)
    const at = view.x
    renderer.ridges[0] = wrap(at / 223 + 0.55, TWO_PI)
    renderer.ridges[1] = wrap(at / 421 + 2.45, TWO_PI)
    renderer.ridges[2] = wrap(at / 612 + 1.4, TWO_PI)
    renderer.ridges[3] = clamp(-s / 540, -2, 1)
    renderer.wind[0] = wrap(at * 0.031 + this.windTime * 1.16, TWO_PI)
    renderer.wind[1] = wrap(-at * 0.024 + this.windTime * 0.87, TWO_PI)
    renderer.wind[2] = wrap(at * 0.063 + this.windTime * 0.58, TWO_PI)
    renderer.wind[3] = wrap(at * 0.0062, TWO_PI)
    renderer.wave[0] = wrap(this.windTime * 0.29, TWO_PI)
    renderer.wave[1] = wrap(at / 1.6, 1)
    renderer.wave[2] = wrap(at * 0.0132, TWO_PI)
    renderer.wave[3] = wrap(at * 0.0292, TWO_PI)
    for (let i = 0; i < 3; i++) {
      const input = i * 3
      const output = i * 4
      const age = this.windTime - this.gusts[input + 2]
      const active = i < Math.min(3, this.gustCount) && age < 3
      renderer.gusts[output] = active ? this.gusts[input] - at : 0
      renderer.gusts[output + 1] = active ? this.gusts[input + 1] : 0
      renderer.gusts[output + 2] = active ? age : 0
      renderer.gusts[output + 3] = active ? 2.8 : 0
    }
    fillTrain(renderer, view, route, s)
    fillBirds(renderer, view, route.seed, s, this.config.scene === undefined)
    renderer.draw(view)
  }

  private readonly auto = (raw: number) => {
    if (!this.renderer || !this.pacing.step(raw)) return
    const dt = this.pacing.quantum
    const simulation = dt * this.config.speed
    const target = this.route.targetSpeed(this.land[2])
    this.velocity += clamp(
      target - this.velocity,
      -0.5 * simulation,
      0.5 * simulation,
    )
    this.s += this.velocity * simulation
    this.chase = damp(this.chase, this.s, FOLLOW, simulation)
    // 早送りで長い刻みを使っても、補間の終点に寄りすぎないようにする。
    this.chase -=
      this.velocity * simulation * 0.5 * (1 - Math.exp(-FOLLOW * simulation))
    this.windTime += dt
    this.yaw = damp(this.yaw, this.yawTarget, 3.6, dt)
    if (this.pacing.quality()) this.setSize()
    this.draw()
  }

  private readonly stopInput = () => {
    this.stopInteractive?.()
    this.stopInteractive = undefined
  }

  private readonly inputFrame = (dt: number) => {
    if (!this.reduced || !this.renderer) {
      queueMicrotask(this.stopInput)
      return
    }
    this.windTime += dt
    this.yaw = damp(this.yaw, this.yawTarget, 3.6, dt)
    if (Math.abs(this.yaw - this.yawTarget) < 0.00015) this.yaw = this.yawTarget
    this.draw()
    const latest = ((this.gustCount - 1) % 3) * 3 + 2
    if (
      this.yaw === this.yawTarget &&
      (!this.gustCount || this.windTime - this.gusts[latest] >= 3)
    )
      queueMicrotask(this.stopInput)
  }

  private animateInput() {
    if (this.reduced && this.renderer && !this.stopInteractive)
      this.stopInteractive = loop(this.inputFrame)
  }

  private gust(x: number, y: number) {
    this.view.groundPoint(x, y, this.point)
    const at = (this.gustCount++ % 3) * 3
    this.gusts[at] = this.point[0]
    this.gusts[at + 1] = this.point[1]
    this.gusts[at + 2] = this.windTime
    this.animateInput()
  }

  start() {
    const { button, canvas } = this
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault()
      setPaused('context-lost', true)
      this.renderer = undefined
      this.pacing.reset()
    })
    canvas.addEventListener('webglcontextrestored', () => {
      this.create()
      setPaused('context-lost', false)
    })
    this.create()

    onRunningChange((running) => {
      this.pacing.reset()
      if (running && this.reduced) this.draw()
    })
    onResize(canvas, ({ width, height }) => {
      this.view.width = Math.max(1, width)
      this.view.height = Math.max(1, height)
      if (this.renderer) this.setSize()
      if (isRunning()) this.draw(true)
    })

    button.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0) return
      this.pressId = event.pointerId
      this.pressX = event.clientX
      this.pressY = event.clientY
      this.pressS = this.s
      this.moved = false
      this.tapped = false
      if (this.reduced) button.setPointerCapture(event.pointerId)
    })
    button.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'mouse') {
        const rect = button.getBoundingClientRect()
        this.yawTarget =
          MAX_YAW *
          clamp((2 * (event.clientX - rect.left)) / rect.width - 1, -1, 1)
        this.animateInput()
      }
      if (event.pointerId !== this.pressId) return
      const dx = event.clientX - this.pressX
      const dy = event.clientY - this.pressY
      if (Math.hypot(dx, dy) >= 7) this.moved = true
      if (!this.reduced || !this.moved || Math.abs(dx) <= Math.abs(dy)) return
      this.s = this.pressS - (dx * this.view.span) / this.view.width
      this.chase = this.s - this.velocity / FOLLOW
      this.draw(true)
    })
    button.addEventListener('pointerup', (event) => {
      if (this.pressId !== event.pointerId) return
      this.pressId = -1
      this.tapped =
        !this.moved &&
        Math.hypot(event.clientX - this.pressX, event.clientY - this.pressY) < 7
    })
    button.addEventListener('pointercancel', () => {
      this.pressId = -1
      this.tapped = false
    })
    button.addEventListener('pointerleave', () => {
      this.yawTarget = 0
      this.animateInput()
    })
    button.addEventListener('click', (event) => {
      if (!this.renderer) return
      if (event.detail === 0) this.gust(0, 0)
      else if (this.tapped) {
        this.tapped = false
        const rect = button.getBoundingClientRect()
        this.gust(
          ((event.clientX - rect.left) / rect.width) * 2 - 1,
          1 - ((event.clientY - rect.top) / rect.height) * 2,
        )
      }
    })
    onReducedMotion((reduced) => {
      this.reduced = reduced
      this.pacing.reset()
      if (!reduced) this.stopInput()
    })
    autoplayLoop(this.auto, () => {
      this.s = 0
      this.velocity = 15
      this.chase = -this.velocity / FOLLOW
      this.windTime = 0
      this.gustCount = 0
      this.yaw = 0
      this.yawTarget = 0
      this.draw(true)
    })
  }
}

const button = document.querySelector<HTMLButtonElement>('main.demo .view')
const canvas = button?.querySelector('canvas')
if (button && canvas) {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: true,
    depth: true,
    powerPreference: 'default',
  })
  if (gl)
    new Scenery(
      button,
      canvas,
      gl,
      options(new URLSearchParams(location.search)),
    ).start()
  else showFallback('このブラウザでは WebGL 2 を使えません')
}
