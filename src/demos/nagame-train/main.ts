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
import {
  CLOUD,
  eventKinds,
  EVENT_SPEED,
  Events,
  PERCHED,
  previewPhase,
  previewScene,
  type PreviewEvent,
  stationSpeed,
  STOP,
} from './events'
import { Renderer } from './gl'
import {
  color,
  DAY_DISTANCE,
  lightAt,
  smooth,
  timeOfDay,
  wrap,
} from './palette'
import { regionalBias } from './region'
import { hash, type RouteStart } from './route'
import type { SoundState } from './sound'
import { Stance } from './stance'
import {
  ACCELERATION,
  DWELL,
  StationStop,
  STOP_DISTANCE,
  STOP_FRAMING,
  STOP_LEAD,
  STOP_NOSE,
  STOP_TAIL,
  stopFraming,
  stopPoint,
  stopSpeed,
  stoppedTrainCenter,
} from './station-stop'
import { TrainChange } from './train-change'
import {
  BODY_CENTER,
  BODY_HEIGHT,
  BODY_WIDTH,
  bodyFloor,
  carCount,
  carOffset,
  face as trainFace,
  halfLength,
  trainEdge,
  trainHome,
  trainIndex,
  trains,
} from './trains'
import { View } from './view'
import {
  rainbowLight,
  rainbowPreviewStart,
  type WeatherChoice,
  weatherAt,
  weatherOptions,
} from './weather'
import { material, railHeight, Route, scenes, writeObject } from './world'

const TWO_PI = 2 * Math.PI
const MAX_YAW = toRadian(3)
const FOLLOW = 0.35
const QUALITY = [2, 1.5, 1, 1, 1, 1, 0.75]
const REFRESH_RATES = [144, 120, 100, 90, 75, 60, 50, 48, 40, 30]

function numeric(value: string | null) {
  return value?.trim() && Number.isFinite(Number(value))
    ? Number(value)
    : undefined
}

function options(query: URLSearchParams) {
  const requested = query.get('scene')
  const event = query.get('event')
  const rainbow = event === 'rainbow'
  const first: PreviewEvent | undefined =
    event === 'stop-passing' ? event : eventKinds.find((kind) => kind === event)
  const weather = query.get('weather')
  const scene: RouteStart | undefined =
    event === 'curve' || requested === 'curve'
      ? 'curve'
      : requested === 'bridge' || requested === 'tunnel'
        ? requested
        : scenes.find((name) => name === requested)
  const time = query.get('t')
  const phase =
    time && Object.hasOwn(timeOfDay, time)
      ? timeOfDay[time as keyof typeof timeOfDay]
      : numeric(time)
  const stance = query.get('stance')
  const distance = numeric(query.get('s'))
  return {
    seed:
      numeric(query.get('seed')) ??
      crypto.getRandomValues(new Uint32Array(1))[0],
    scene: first
      ? previewScene(first, scene)
      : (scene ?? (rainbow ? 'seaside' : undefined)),
    first,
    rainbow,
    weather: (weather === 'clear'
      ? 1
      : weather === 'cloud'
        ? 2
        : weather === 'fog'
          ? 3
          : weather === 'rain'
            ? 4
            : first === 'cloud'
              ? 2
              : 0) as WeatherChoice,
    train: trainIndex(query.get('train')),
    distance: distance === undefined ? undefined : clamp(distance, -1e9, 1e9),
    phase:
      phase === undefined
        ? scene === 'curve'
          ? timeOfDay.day
          : rainbow
            ? timeOfDay.morning
            : previewPhase(first)
        : clamp(phase, 0, 1),
    stance:
      stance === 'high'
        ? 1
        : stance === 'middle'
          ? -1
          : stance === 'low'
            ? 0
            : rainbow || first === 'fireworks' || first === 'whale'
              ? 0
              : undefined,
    speed: clamp(numeric(query.get('speed')) ?? 1, 0.1, 24),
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

  get raindrops() {
    return this.level === 0 ? 450 : this.level < 3 ? 290 : 160
  }

  get reflections() {
    return this.level < 3
  }

  get cloudShadows() {
    return this.level < 5
  }

  get farShadows() {
    return this.level < 4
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
  const model = trains[renderer.trainStyle]
  const count = renderer.trainCount
  renderer.trainLights.fill(0)
  for (let car = 0; car < count; car++) {
    const center = s + carOffset(model, count, car)
    const track = railHeight(route, center)
    const x = center - view.x
    const z = route.curve(center)
    const yaw = route.heading(center)
    const pitch = route.pitch(center) * (1 - route.opening(center))
    const lift = Math.sin(pitch)
    const hidden =
      center > renderer.bore[0] + view.x + model.bodyLength * 0.5 &&
      center < renderer.bore[1] + view.x - model.bodyLength * 0.5
    const c = Math.cos(yaw)
    const t = Math.sin(yaw)
    const head = car === count - 1
    const face = count === 1 ? 2 : head ? 1 : car === 0 ? -1 : 0
    writeObject(
      renderer.train,
      car,
      x,
      track + BODY_CENTER,
      z,
      model.bodyLength,
      BODY_HEIGHT,
      BODY_WIDTH,
      model.body,
      yaw,
      head ? material.head : material.train,
      face,
      pitch,
    )
    writeObject(
      renderer.trainDetails,
      car * 3,
      x - 0.55 * c,
      track + 7.3 - 0.55 * lift,
      z - 0.55 * t,
      renderer.trainStyle === 0 ? 4.6 : 0,
      0.57,
      2.26,
      model.roof,
      yaw,
      material.trainPart,
      0,
      pitch,
    )
    const coupling = model.spacing * 0.5 - 0.05
    writeObject(
      renderer.trainDetails,
      car * 3 + 1,
      x + coupling * c,
      track + 0.94 + coupling * lift,
      z + coupling * t,
      head ? 0 : 1.55,
      0.65,
      0.91,
      color.wheels,
      yaw,
      material.trainPart,
      0,
      pitch,
    )
    writeObject(
      renderer.trainDetails,
      car * 3 + 2,
      x,
      track + 0.91,
      z,
      renderer.trainStyle === 0 ? 0 : model.bodyLength * 0.59,
      0.72,
      2.65,
      color.wheels,
      yaw,
      material.trainPart,
      0,
      pitch,
    )

    const pantographs =
      count < model.cars
        ? (model.compactPantographs ?? model.pantographs)
        : model.pantographs
    const hasPantograph = Boolean(pantographs & (1 << car))
    writeObject(
      renderer.pantographs,
      car,
      x,
      track + (renderer.trainStyle === 0 ? 7.58 : 7.08),
      z,
      hasPantograph ? 1 : 0,
      Math.max(0.001, 1 - renderer.legacyTrain),
      1,
      color.wheels,
      yaw,
      material.trainPart,
      0,
      pitch,
    )
    writeObject(
      renderer.roofGear,
      car,
      x,
      track + 7.08,
      z,
      model.carLength / 20,
      1,
      1,
      model.roof,
      yaw,
      material.trainPart,
      0,
      pitch,
    )

    for (let wheel = 0; wheel < 4; wheel++) {
      const axle = wheel < 2 ? -6.7 + wheel * 1.82 : 4.88 + (wheel - 2) * 1.82
      const offset = axle * Math.min(1, model.carLength / 20)
      writeObject(
        renderer.wheels,
        car * 4 + wheel,
        x + offset * c,
        track + 0.65 + offset * lift,
        z + offset * t,
        1.62,
        1.35,
        3.21,
        color.wheels,
        yaw,
        material.trainPart,
        0,
        pitch,
      )
    }
    const light = car * 4
    renderer.trainLights[light] = x
    renderer.trainLights[light + 1] = z
    renderer.trainLights[light + 2] = c
    renderer.trainLights[light + 3] = hidden ? 0 : model.bodyLength
    // 窓の高さと車両の傾きを渡し、光を受ける画素で三角関数を使わずに済ませる。
    renderer.trainRays[light] = track + BODY_CENTER + BODY_HEIGHT * 0.068
    renderer.trainRays[light + 1] = t
    renderer.trainRays[light + 2] = lift
    renderer.trainRays[light + 3] =
      car === 0
        ? model.spacing
        : head && model.face === trainFace.slanted
          ? model.windows[0] - 1
          : -1
  }
}

class Scenery {
  private readonly view = new View()
  private readonly route: Route
  private readonly events: Events
  private readonly stance: Stance
  private readonly pacing = new Pacing()
  private readonly change: TrainChange
  private readonly stationStop = new StationStop()
  private trainCenter = 0
  private readonly initialS: number
  private readonly gusts = new Float64Array(9)
  private readonly point = new Float64Array(2)
  private readonly weatherFrom = new Float32Array(7)
  private readonly birdWeather = new Float32Array(7)
  private weatherChange = 1
  private readonly land = new Float64Array(5)
  private readonly lookAheadLand = new Float64Array(5)
  private renderer?: Renderer
  private stopInteractive?: () => void
  private gustCount = 0
  private s = 0
  private velocity = 15
  private chase = -15 / FOLLOW
  private windTime = 0
  private eventTime = 0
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
    this.route = new Route(
      config.seed,
      config.scene,
      config.first !== undefined,
    )
    this.change = new TrainChange(config.train)
    this.events = new Events(this.route, config.first)
    this.initialS =
      config.distance ??
      (this.events.preview.kind === PERCHED
        ? this.events.preview.focus - 158
        : config.first
          ? this.events.preview.start - 12
          : config.rainbow
            ? rainbowPreviewStart(config.seed)
            : config.weather === 4 && this.route.initialS === 0
              ? 900
              : this.route.initialS)
    this.s = this.initialS
    this.velocity = this.speedAtStart()
    this.chase = this.s - this.velocity / FOLLOW
    this.stance = new Stance(this.route, config.stance)
    const rect = canvas.getBoundingClientRect()
    this.view.width = Math.max(1, rect.width)
    this.view.height = Math.max(1, rect.height)
  }

  readonly sampleSound = (state: SoundState) => {
    const renderer = this.renderer
    if (!renderer) return
    const { route, s, trainCenter } = this
    state.phase = renderer.phase
    state.cloud = renderer.weather[0]
    state.rain = renderer.weather[2]
    state.speed = this.velocity
    state.scene = route.at(s).scene
    state.tunnel = Number(!!route.tunnelAt(trainCenter))
    state.bridge = Number(route.at(trainCenter).bridge.covers(trainCenter))
    return renderer.events
  }

  private speedAtStart() {
    const event = this.events.at(this.s)
    if (event?.kind === STOP)
      return stopSpeed(this.stationStop.time(this.s, stopPoint(event.focus)))
    if (this.s === 0) return EVENT_SPEED
    this.route.sample(this.s, this.land)
    return stationSpeed(event, this.route.targetSpeed(this.s, this.land[2]))
  }

  private setSize() {
    const dpr = Math.min(
      pixelRatio(),
      this.pacing.ratio,
      Math.sqrt(2_000_000 / (this.view.width * this.view.height)),
    )
    const width = Math.max(1, Math.round(this.view.width * dpr))
    const height = Math.max(1, Math.round(this.view.height * dpr))
    if (this.canvas.width !== width) this.canvas.width = width
    if (this.canvas.height !== height) this.canvas.height = height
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

  private rainAt(s: number) {
    weatherAt(
      this.route.seed,
      s,
      this.config.phase,
      this.config.weather,
      this.birdWeather,
      this.config.rainbow,
    )
    return this.birdWeather[2]
  }

  private draw(immediate = false, dt = 0) {
    const renderer = this.renderer
    if (!renderer || this.gl.isContextLost()) return
    const { view, route, s } = this
    const event = this.events.visible(s, this.change.mode !== 'home')
    const station = event?.kind === STOP
    const stop = station ? stopPoint(event.focus) : 0
    const nearby = station
      ? event
      : this.events.nearestStop(s, STOP_FRAMING, STOP_FRAMING)
    const framing = nearby ? stopFraming(s, stopPoint(nearby.focus)) : 0
    const seconds = station ? this.stationStop.time(s, stop) : 0
    const drift = station
      ? clamp(seconds, 0, DWELL) * (1 - smooth((s - stop) / 285))
      : 0
    const reach = route.at(s)
    route.sampleSurface(s, this.land, reach)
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
    const { weather, climate, cloud, sun, storm } = renderer
    weatherAt(
      route.seed,
      s,
      this.config.phase,
      this.config.weather,
      weather,
      this.config.rainbow,
    )
    if (this.weatherChange < 1) {
      this.weatherChange = Math.min(1, this.weatherChange + dt / 12)
      const blend = smooth(this.weatherChange)
      const from = this.weatherFrom
      // 手動で切り替えても、雨と虹は同じコマに重ねない。
      const first =
        from[2] > 0 && weather[4] > 0
          ? 2
          : from[4] > 0 && weather[2] > 0
            ? 4
            : 0
      if (weather[5] === 0) weather[6] = from[6]
      for (let i = 0; i < 6; i++) {
        const progress =
          first !== 0 && (i === 2 || i === 4)
            ? smooth(2 * this.weatherChange - Number(i !== first))
            : blend
        weather[i] = from[i] + (weather[i] - from[i]) * progress
      }
    }
    const cover = weather[3]
    storm[0] = weather[2]
    storm[1] = cover
    storm[2] = weather[4] * rainbowLight(sun)
    storm[3] = wrap(s / EVENT_SPEED, 512)
    renderer.raindrops = this.pacing.raindrops
    if (weather[5] > 0) {
      const azimuth = Math.atan2(sun[0], sun[2])
      const turn = wrap(weather[6] - azimuth + Math.PI, TWO_PI) - Math.PI
      const lit = azimuth + turn * weather[5] * smooth((sun[4] - 0.16) / 0.13)
      const horizontal = Math.sqrt(1 - sun[1] * sun[1])
      sun[0] = Math.sin(lit) * horizontal
      sun[2] = Math.cos(lit) * horizontal
    }
    if (cover > 0) {
      const tint = cover * 0.49
      for (let layer = 0; layer < renderer.air.length; layer++) {
        const palette = renderer.air[layer]
        for (let i = 0; i < palette.length; i += 3) {
          const grey =
            palette[i] * 0.22 + palette[i + 1] * 0.64 + palette[i + 2] * 0.14
          palette[i] += (0.85 * grey - palette[i]) * tint
          palette[i + 1] += (0.91 * grey - palette[i + 1]) * tint
          palette[i + 2] += (0.99 * grey - palette[i + 2]) * tint
        }
      }
      sun[4] *= 1 - 0.81 * cover
    }
    const coastal = this.config.scene
      ? smooth((this.land[1] - 0.19) / 0.64)
      : Math.max(
          1 - smooth((s - 280) / 230),
          smooth((this.land[1] - 0.19) / 0.64),
        )
    const travel = Math.min(5.2, view.span * 0.023)
    // 巡航中の余白で追従を切り替え、制動と発進のあいだは s だけで構える。
    const fixed = station
      ? smooth((s - event.start) / 45) * smooth((event.end - s) / 45)
      : 0
    const lag = this.reduced
      ? 0
      : (1 - fixed) *
        clamp(this.chase + this.velocity / FOLLOW - s, -travel, travel)
    const anchor = s + lag
    const bayView = route.bayView(s, reach)
    const stance = this.stance.at(s, bayView)
    const curve = route.curve(s)
    view.update(
      anchor,
      railHeight(route, s),
      curve,
      Math.max(0, stance),
      this.yaw + 0.25 * bayView,
      renderer.sun[2] < 0 ? -renderer.sun[0] : renderer.sun[0],
      renderer.sun[3],
      coastal,
      Math.max(0, -stance),
    )
    view.eye[0] = curve * (1 - route.opening(s))
    const opening =
      this.config.scene === undefined && s >= -61
        ? 1 - smooth((s - 60) / 240)
        : 0
    // 既存の 480×300 プレビューは、出だしの朱帯を 3 両で撮っている。
    const preview =
      this.config.scene === undefined &&
      view.width === 480 &&
      view.height === 300
    const classicCount = carCount(trains[0], view.width, preview)
    if (opening === 1 && classicCount === 3) {
      const head = s + trains[0].spacing
      view.keepHeadInView(
        s + 30.15,
        railHeight(route, head) + 7.32,
        route.curve(head) - 5.1,
      )
    }

    const change = this.change
    const previous = change.active
    const current = trains[previous]
    const wanted = trains[change.pending]
    const fromCount = carCount(
      current,
      view.width,
      preview && change.active === 0,
    )
    const toCount = carCount(
      wanted,
      view.width,
      preview && change.pending === 0,
    )
    const fromCenter = trainHome(
      view,
      route,
      s,
      lag,
      current,
      fromCount,
      change.active === 0 ? opening : 0,
    )
    if (dt > 0 && change.mode !== 'home')
      change.advance(
        dt,
        fromCenter,
        halfLength(current, fromCount),
        halfLength(wanted, toCount),
      )

    const model = trains[change.active]
    const count = carCount(model, view.width, preview && change.active === 0)
    const home =
      change.active === previous
        ? fromCenter
        : trainHome(
            view,
            route,
            s,
            lag,
            model,
            count,
            change.active === 0 ? opening : 0,
          )
    let center = home
    if (framing > 0)
      center +=
        (stoppedTrainCenter(route, s + STOP_NOSE, model, count) - home) *
        framing
    if (change.mode === 'depart' || change.mode === 'arrive') {
      const departing = change.mode === 'depart'
      const edge = departing ? -1 : 1
      const boundary = departing ? 1.001 : -0.001
      let outside = home
      for (let i = 0; i < 3; i++)
        outside +=
          (boundary - trainEdge(view, route, outside, model, count, edge)) *
          view.span
      center += change.displacement(Math.abs(outside - home))
      if (!departing && trainEdge(view, route, center, model, count, 1) > 0)
        change.arrivalVisible = true
    }
    this.trainCenter = center
    renderer.trainStyle = change.active
    renderer.trainCount = change.visibility > 0 ? count : 0
    renderer.trainVisibility = change.visibility
    renderer.legacyTrain =
      change.active === 0 && this.config.phase === undefined
        ? opening *
          (1 -
            smooth((Math.abs(renderer.phase - timeOfDay.dusk) - 0.006) / 0.019))
        : 0
    bodyFloor(renderer.phase, renderer.trainFloor)
    renderer.polePhase = wrap(view.x, 40)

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
    // 走行中のうねり・きらめきは距離から引き、停車中の分だけ秒を足す。
    renderer.seaTime = wrap(s / EVENT_SPEED + drift, 1400)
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
    const extent = halfLength(model, count)
    const bore = route.tunnelAt(center, extent + 8)
    renderer.bore[0] = bore ? bore.start - at : 0
    renderer.bore[1] = bore ? bore.end - at : 0
    renderer.reflections = this.pacing.reflections
    renderer.reflection =
      renderer.reflections &&
      renderer.trainCount > 0 &&
      route.at(center).bridge.covers(center, extent + 1.2)
    renderer.farShadows = this.pacing.farShadows
    fillTrain(renderer, view, route, center)
    this.events.roads(s, renderer.eventRoads, view.x)
    const cloudPhase = -s / 38_000
    renderer.cloudPhase = wrap(cloudPhase - this.windTime * 0.0048, 2.3)
    renderer.seaCloudPhase = wrap(cloudPhase - drift * 0.00045, 2.3)
    const cloudShade =
      weather[0] *
      (1 - cover) *
      (0.1 + 0.08 * smooth((renderer.sun[1] - 0.23) / 0.5)) *
      (1 - smooth(renderer.sun[3] / 0.4))
    renderer.seaCloudShade = this.pacing.cloudShadows ? cloudShade : 0
    // 0.1 は色相の 6° に当たる。三つの重みは別々に引く。
    climate[0] = regionalBias(route.seed, s, 223) * 0.1
    climate[1] =
      Number(renderer.reflections) *
      (1 - cover) *
      (this.config.scene ? 1 : smooth((s - 300) / 210)) *
      smooth((coastal - 0.55) / 0.4) *
      (1 - smooth((Math.max(view.frame[0], view.middle) - 0.07) / 0.43)) *
      smooth((renderer.phase - 0.46) / 0.08) *
      (1 - smooth((renderer.phase - 0.635) / 0.078))
    climate[2] = 0
    if (
      event?.kind === CLOUD &&
      this.pacing.cloudShadows &&
      weather[0] > 0 &&
      renderer.sun[3] < 0.4
    ) {
      const seconds = (s - event.focus) / EVENT_SPEED
      // 主な風の帯 .031x-.073z の法線に沿って進む。
      const shape = hash(event.key, 0, 219)
      const stretch = 5 * Math.sin(TWO_PI * (seconds / 20 + shape))
      const drift = seconds * (8.25 + 1.45 * shape)
      const x = event.focus - at + 14 - 0.391 * drift
      const z = route.curve(event.focus) + 41 + 0.92 * drift
      cloud[0] = x
      cloud[1] = z
      cloud[2] = 138
      cloud[3] = 124
      cloud[4] = x + 18 + stretch
      cloud[5] = z + 66
      cloud[6] = 124
      cloud[7] = 118
      cloud[8] = x - 17
      cloud[9] = z - 43 - stretch
      cloud[10] = shape > 0.55 ? 118 : 0
      cloud[11] = 112
      climate[2] =
        cloudShade *
        smooth((s - event.start) / 105) *
        smooth((event.end - s) / 105)
    }
    let actor = event
    // 雨をまたぐ畦には着地させない。飛行中の群れは途中で消さない。
    if (
      event?.kind === PERCHED &&
      (storm[0] > 0 ||
        this.rainAt(event.start) > 0 ||
        this.rainAt(event.focus) > 0 ||
        this.rainAt(event.end) > 0)
    )
      actor = undefined
    if (
      event?.kind === 0 &&
      hash(event.key, 0, 228) > 0.18 &&
      this.rainAt(event.focus) > 0
    )
      actor = undefined
    renderer.events.fill(
      actor,
      s,
      view,
      renderer.phase,
      this.reduced,
      actor === this.events.opening,
      center + extent,
      center - extent,
      renderer.wind,
      renderer.gusts,
      renderer.wave[0],
      station ? seconds : this.eventTime,
      this.gustCount,
    )
    renderer.draw(view)
  }

  private readonly auto = (raw: number) => {
    if (!this.renderer || !this.pacing.step(raw)) return
    this.tick(this.pacing.quantum)
  }

  private tick(dt: number) {
    const simulation = dt * this.config.speed
    const event = this.events.visible(this.s, this.change.mode !== 'home')
    const station = event?.kind === STOP
    const stop = station ? stopPoint(event.focus) : Infinity
    // 停車前の余白は普段の速度制御で走り、制動をまたぐコマから曲線に乗せる。
    if (this.s + EVENT_SPEED * simulation >= stop - STOP_DISTANCE) {
      this.s = this.stationStop.advance(this.s, stop, simulation)
      this.velocity = stopSpeed(this.stationStop.time(this.s, stop))
    } else {
      this.stationStop.reset()
      if (
        !station &&
        this.change.mode === 'home' &&
        this.change.pending !== this.change.active
      )
        this.chooseTrain(this.change.pending)
      const target = stationSpeed(
        event,
        this.route.targetSpeed(this.s, this.land[2]),
      )
      this.velocity += clamp(
        target - this.velocity,
        -ACCELERATION * simulation,
        ACCELERATION * simulation,
      )
      this.s += this.velocity * simulation
    }
    this.chase = damp(this.chase, this.s, FOLLOW, simulation)
    // 早送りで長い刻みを使っても、補間の終点に寄りすぎないようにする。
    this.chase -=
      this.velocity * simulation * 0.5 * (1 - Math.exp(-FOLLOW * simulation))
    this.windTime += dt
    this.eventTime += simulation
    this.yaw = damp(this.yaw, this.yawTarget, 3.6, dt)
    if (station && Math.abs(this.yaw - this.yawTarget) < 0.00015)
      this.yaw = this.yawTarget
    if (this.pacing.quality()) this.setSize()
    this.draw(false, dt)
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
    const latest = ((this.gustCount - 1) % 3) * 3 + 2
    const wind = this.gustCount > 0 && this.windTime - this.gusts[latest] < 3
    if (wind) this.windTime += dt
    this.yaw = damp(this.yaw, this.yawTarget, 3.6, dt)
    if (Math.abs(this.yaw - this.yawTarget) < 0.00015) this.yaw = this.yawTarget
    this.draw(false, dt)
    if (this.yaw === this.yawTarget && !wind && this.change.mode !== 'still')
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

  private tunnelLookAhead() {
    let distance = this.s
    let velocity = this.velocity
    const step = this.config.speed / 10
    for (let i = 0; i < 200; i++) {
      this.route.sampleSurface(distance, this.lookAheadLand)
      const target = this.route.targetSpeed(distance, this.lookAheadLand[2])
      velocity += clamp(
        target - velocity,
        -ACCELERATION * step,
        ACCELERATION * step,
      )
      distance += velocity * step
    }
    return distance - this.s
  }

  chooseTrain(next: number) {
    // 編成が出入りしている間に駅へ着かないよう、選択だけ先に受け付ける。
    if (
      !this.reduced &&
      this.events.nearestStop(
        this.s,
        STOP_TAIL,
        26 * this.config.speed * EVENT_SPEED + STOP_LEAD,
      )
    ) {
      this.change.pending = next
      return
    }
    const model = trains[this.change.active]
    const count = this.renderer?.trainCount || carCount(model, this.view.width)
    const nextModel = trains[next]
    const nextHalf = halfLength(nextModel, carCount(nextModel, this.view.width))
    this.change.choose(
      next,
      this.reduced,
      this.route,
      this.trainCenter,
      halfLength(model, count),
      nextHalf,
      !this.reduced &&
        this.change.mode === 'home' &&
        next !== this.change.active
        ? this.tunnelLookAhead()
        : 0,
    )
    this.animateInput()
  }

  setWeather(weather: WeatherChoice) {
    if (weather === this.config.weather) return
    this.config.weather = weather
    if (this.renderer && !this.reduced) {
      this.weatherFrom.set(this.renderer.weather)
      this.weatherChange = 0
    } else {
      this.weatherChange = 1
      if (isRunning()) this.draw()
    }
  }

  setPhase(phase: number | undefined) {
    this.config.phase = phase
    if (this.reduced && isRunning()) this.draw()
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
      this.stationStop.reset()
      this.velocity = this.speedAtStart()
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
      if (reduced) this.weatherChange = 1
      this.pacing.reset()
      if (!reduced) {
        this.stopInput()
        if (this.change.mode === 'still') {
          this.change.active = this.change.pending
          this.change.mode = 'home'
        }
      }
    })
    autoplayLoop(this.auto, () => {
      this.s = this.initialS
      this.change.active = this.change.pending
      this.change.mode = 'home'
      this.stationStop.reset()
      this.velocity = this.speedAtStart()
      this.chase = this.s - this.velocity / FOLLOW
      this.windTime = 0
      this.eventTime = 0
      this.gustCount = 0
      this.yaw = 0
      this.yawTarget = 0
      this.draw(true)
    })
  }
}

function mountSettings(scenery: Scenery) {
  const toggle = document.querySelector<HTMLButtonElement>(
    '.train-settings-toggle',
  )
  const panel = document.querySelector<HTMLElement>('#train-settings-panel')
  if (!toggle || !panel) return
  const times = {
    自動: -1,
    朝: timeOfDay.morning,
    昼: timeOfDay.day,
    夕: timeOfDay.dusk,
    宵: timeOfDay.evening,
    夜: timeOfDay.night,
  }
  let gui: import('lil-gui').GUI | undefined
  let loading = false
  const show = (open: boolean) => {
    panel.hidden = !open
    toggle.setAttribute('aria-expanded', String(open))
    gui?.open(open)
  }

  toggle.addEventListener('click', async () => {
    if (loading) return
    if (gui) {
      show(panel.hasAttribute('hidden'))
      return
    }
    loading = true
    toggle.setAttribute('aria-busy', 'true')
    try {
      const { GUI } = await import('lil-gui')
      const config = scenery.config
      const settings = {
        train: config.train,
        phase: config.phase ?? -1,
        weather: config.weather,
        speed: config.speed,
      }
      gui = new GUI({ container: panel, title: '設定' })
      gui
        .add(
          settings,
          'train',
          Object.fromEntries(trains.map((train, i) => [train.name, i])),
        )
        .name('電車')
        .onChange((value: number) => scenery.chooseTrain(value))
      gui
        .add(settings, 'phase', times)
        .name('時刻')
        .onChange((value: number) =>
          scenery.setPhase(value === -1 ? undefined : value),
        )
      gui
        .add(settings, 'weather', weatherOptions)
        .name('天気')
        .onChange((value: WeatherChoice) => scenery.setWeather(value))
      gui
        .add(settings, 'speed', 0.1, 24, 0.1)
        .name('速さ')
        .onChange((value: number) => {
          config.speed = value
        })
      show(true)
    } catch (error) {
      console.error(error)
    } finally {
      loading = false
      toggle.removeAttribute('aria-busy')
    }
  })
  panel.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return
    show(false)
    toggle.focus()
  })
}

const button = document.querySelector<HTMLButtonElement>('main.demo .view')
const canvas = button?.querySelector('canvas')
if (button && canvas) {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: true,
    depth: true,
    stencil: true,
    powerPreference: 'default',
  })
  if (gl) {
    const scenery = new Scenery(
      button,
      canvas,
      gl,
      options(new URLSearchParams(location.search)),
    )
    scenery.start()
    mountSettings(scenery)
    const sounds = document.querySelectorAll<HTMLButtonElement>('.train-sound')
    let context: AudioContext | undefined
    const toggleSound = async (event: MouseEvent) => {
      const sound = event.currentTarget as HTMLButtonElement
      const enabled = sound.ariaPressed !== 'true'
      if (context) {
        sound.ariaPressed = String(enabled)
        if (enabled) void context.resume().catch(() => {})
        return
      }
      try {
        const Audio =
          window.AudioContext ??
          (window as Window & { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext
        if (Audio) context = new Audio()
      } catch {
        // 音の出力を開けなくても、眺めはそのまま見られる。
      }
      const ctx = context
      if (!ctx) {
        for (const button of sounds) button.disabled = true
        return
      }
      sound.ariaPressed = 'true'
      try {
        // iOS では import を待つ前に、押した処理の中で無音を流す。
        const unlock = ctx.createBufferSource()
        unlock.buffer = ctx.createBuffer(1, 1, ctx.sampleRate)
        unlock.connect(ctx.destination)
        unlock.start()
        void ctx.resume().catch(() => {})
        const { mountSound } = await import('./sound-playback')
        mountSound(ctx, sounds, scenery.sampleSound)
      } catch {
        for (const button of sounds) button.ariaPressed = 'false'
        context = undefined
        void ctx.close().catch(() => {})
      }
    }
    for (const sound of sounds) sound.onclick = toggleSound
  } else showFallback('このブラウザでは WebGL 2 を使えません')
}
