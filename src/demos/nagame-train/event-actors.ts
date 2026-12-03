import {
  CAR_LANE,
  CAR_TURN_BACK,
  DEER,
  EVENT_SPEED,
  FIREWORKS,
  isStation,
  PERCHED,
  type RideEvent,
  STOP,
  WHALE,
} from './events.ts'
import { color, DAY_DISTANCE, smooth, wrap } from './palette.ts'
import {
  hash,
  railHeight,
  type Route,
  SEA_LEVEL,
  trackSurface,
} from './route.ts'
import { DWELL, opposingNose, stopNose, STOP_RUN } from './station-stop.ts'
import type { View } from './view.ts'
import {
  INSTANCE_STRIDE,
  material,
  RAIL_HALF_GAUGE,
  writeObject,
} from './world.ts'

const TAU = Math.PI * 2
const RAD = Math.PI / 180
const BOX = 0
const WHEEL = 1
const HEAD = 2
const BODY = 3
const HULL = 4
const WING = 5
const LIGHT = 6
const TAIL = 7
const PROFILE = 8
const TRAIN = 9
const SIDING_START = -128
const SIDING_END = 80
const SIDING_STEP = 4
const SIDING_TAPER = 48
export const partCapacity = [
  Math.max(60, 3 * ((SIDING_END - SIDING_START) / SIDING_STEP) + 24),
  12,
  16,
  6,
  4,
  9,
  62,
  1,
  6,
  3,
]
const clothing = [0xd9dedd, 0xe4d6c3, 0x5f7c8a, 0x8a8f7a, 0xc9cf8e]
const fireworksColors = [0xffcd85, 0xf08c7d, 0xffe5b2]
const red = 0xb5473a
const crossingRed = 0xc54836
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const bell = (t: number) => Math.sin(Math.PI * clamp(t, 0, 1)) ** 2

// 各区間の止まり方と行き先を引き、前後の姿勢を連続につなぐ。
function gesture(
  key: number,
  lane: number,
  age: number,
  minimum: number,
  range: number,
  motion: number,
) {
  let from = hash(key, 0, lane) * 2 - 1
  for (let i = 1; age > 0; i++) {
    const hold = minimum + range * hash(key, i, lane + 1)
    if (age < hold) break
    age -= hold
    const to = hash(key, i, lane) * 2 - 1
    if (age < motion) {
      const t = age / motion
      return mix(from, to, smooth(t) - 0.12 * Math.sin(TAU * t))
    }
    age -= motion
    from = to
  }
  return from
}

function lampPower(phase: number, key: number, early = false) {
  const start = early ? 0.602 + key * 0.115 : 0.662 + key * 0.038
  // 宵の色に移る間も、一つずつ点灯して朝に消える。
  const span = ((0.8 + 0.7 * key) * EVENT_SPEED) / DAY_DISTANCE
  return phase < 0.025
    ? 1 - smooth(phase / 0.025)
    : smooth((phase - start) / span)
}

function travel(
  age: number,
  acceleration: number,
  speed: number,
  sink: number,
) {
  // 最初に小さく沈み、速度をなめらかに上げる。
  if (age <= 0) return 0
  if (age < 0.4) return -sink * bell(age / 0.4)
  const t = age - 0.4
  const f = Math.min(1, t / acceleration)
  return (
    speed *
    (acceleration * f ** 3 * (1 - f * 0.5) + Math.max(0, t - acceleration))
  )
}

export class EventActors {
  readonly count = new Uint8Array(partCapacity.length)
  readonly parts = partCapacity.map(
    (n) => new Float32Array(n * INSTANCE_STRIDE),
  )
  // 枚数ごとのビューも最初に作り、毎コマ使った分だけを送る。
  readonly uploads = this.parts.map((part, mesh) =>
    Array.from({ length: partCapacity[mesh] + 1 }, (_, n) =>
      part.subarray(0, n * INSTANCE_STRIDE),
    ),
  )
  readonly pools = new Float32Array(24)
  private readonly traits = new Float64Array(12 * 16)
  private readonly land = new Float64Array(5)
  private lastStart = NaN
  private lastKey = NaN
  private lastKind = -1

  get soundCue() {
    if (this.lastKind === 0 && this.count[WING]) return 'birds'
    if (this.lastKind === 9 && this.count[LIGHT]) return 'meteor'
    return undefined
  }

  get soundCueStart() {
    return this.lastStart
  }
  private phase = 0
  private birthPhase = 0
  private clockStart = 0
  private seconds = 0
  private reduced = false
  private age = 0
  private length = 0
  private flightDip = 0
  private focus = 0
  private position = 0
  private z0 = 0
  private lightCount = 0
  private opening = false
  private launchTime = Infinity
  private readonly heard = new Float64Array(3)
  private readonly route: Route
  private view!: View

  constructor(route: Route) {
    this.route = route
  }

  private trait(i: number, lane: number) {
    return this.traits[16 * i + lane]
  }

  private part(
    mesh: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint: number,
    yaw = 0,
    kind = material.eventSolid,
    key = 0,
    pitch = 0,
  ) {
    const i = this.count[mesh]++
    writeObject(
      this.parts[mesh],
      i,
      x - this.view.x,
      y,
      z,
      w,
      h,
      d,
      tint,
      yaw,
      kind,
      key,
      pitch,
    )
  }

  private lamp(
    x: number,
    y: number,
    z: number,
    size: number,
    bloom: number,
    tint: number,
    power: number,
  ) {
    if (power <= 0) return
    this.part(
      HEAD,
      x,
      y,
      z,
      size,
      size,
      size * 0.72,
      tint,
      0,
      material.eventLamp,
      power,
    )
    if (bloom > 0 && this.count[LIGHT] < partCapacity[LIGHT])
      this.part(LIGHT, x, y, z, bloom, 1, 1, tint, 0, material.eventGlow, power)
  }

  private ground(x: number, u: number) {
    const route = this.route
    route.sampleSurface(x, this.land)
    const shore = route.shore(x, this.land[1])
    const grade = route.grade(x)
    const bank = route.bank(x, shore)
    const y = route.ground(
      x,
      u,
      this.land[0],
      shore,
      grade,
      bank,
      route.opening(x),
    )
    return Math.abs(u) < 4.7 ? trackSurface(y, grade, u, bank) : y
  }

  fill(
    event: RideEvent | undefined,
    s: number,
    view: View,
    phase: number,
    reduced: boolean,
    opening: boolean,
    head: number,
    tail: number,
    wind: Float32Array,
    gusts: Float32Array,
    wave: number,
    clock = NaN,
    gustCount = 0,
  ) {
    this.count.fill(0)
    this.pools.fill(0)
    this.lightCount = 0
    if (!event) {
      this.lastKind = -1
      return
    }
    if (event.start !== this.lastStart || event.kind !== this.lastKind) {
      for (let i = 0; i < this.traits.length; i++)
        this.traits[i] = hash(event.key, i >> 4, 600 + (i % 16))
      this.clockStart =
        clock - (s - event.start) / (isStation(event.kind) ? 11 : EVENT_SPEED)
      this.lastStart = event.start
      this.lastKey = event.key
      this.lastKind = event.kind
      this.launchTime = Infinity
      this.heard.fill(0)
    }
    this.age = (s - event.start) / EVENT_SPEED
    this.length = (event.end - event.start) / EVENT_SPEED
    if (reduced) this.clockStart = clock - this.age
    this.seconds = Number.isFinite(clock) ? clock - this.clockStart : this.age
    this.focus = event.focus
    this.z0 = this.route.curve(event.focus)
    this.position = s
    this.phase = phase
    this.birthPhase = Number.isNaN(event.phase) ? phase : event.phase
    this.view = view
    this.opening = opening
    this.reduced = reduced
    if (event.kind === 0) this.birds(wind, gusts)
    if (event.kind === 1) this.cars(event.end)
    if (event.kind === 2) this.boats(wave)
    if (event.kind === 3) this.crossing(head, tail)
    if (isStation(event.kind)) this.station(head, tail, event.kind === 6)
    if (event.kind === 7) this.lighthouse()
    if (event.kind === 8) this.balloons()
    if (event.kind === 9) this.meteor()
    if (event.kind === WHALE) this.whale(wave)
    if (event.kind === DEER) this.deer(head)
    if (event.kind === FIREWORKS) this.fireworks()
    if (event.kind === PERCHED)
      this.perched(gusts, gustCount, clock, Number.isNaN(event.phase))
    if (event.kind === STOP) {
      this.seconds = Number.isFinite(clock) ? clock : -STOP_RUN
      this.station(head, tail, event.opposing, head - tail)
    }
  }

  private wing(
    x: number,
    y: number,
    z: number,
    width: number,
    flap: number,
    bank: number,
    yaw = 0,
    tint = 0x5b6470,
  ) {
    this.part(
      WING,
      x,
      y,
      z,
      width,
      width,
      width * 0.38,
      tint,
      yaw,
      material.bird,
      flap,
      bank,
    )
  }

  private flight(i: number, age: number, sea: boolean) {
    const frequency = (sea ? 2.8 : 3.5) * mix(0.929, 1.071, this.trait(i, 8))
    const lane = (i !== 0 && this.trait(i, 2) < 0.6 ? 0 : i) * 3 + 950
    let t = age + (this.opening ? 3.12 : 0.65)
    if (i && lane === 950) t -= mix(0.2, 0.8, this.trait(i, 3))
    else if (i) t += this.trait(i, 3) * 3.4
    let glide = 0
    let beat = 0
    let dip = 0
    while (t > 0) {
      const baseFrequency = sea ? 2.8 : 3.5
      const flapping = mix(
        1.2,
        Math.min(2.5, 7 / baseFrequency),
        hash(this.lastKey, beat, lane),
      )
      const hold = sea
        ? mix(1.85, 4, hash(this.lastKey, beat, lane + 1))
        : hash(this.lastKey, beat, lane + 1) < 0.2
          ? mix(1.5, 2.0, hash(this.lastKey, beat, lane + 2))
          : 0
      if (t < flapping) {
        dip *= 1 - smooth(t / flapping)
        break
      }
      if (t < flapping + hold) {
        dip = (t - flapping) * 0.3
        glide =
          smooth((t - flapping) / 0.16) * smooth((flapping + hold - t) / 0.22)
        break
      }
      t -= flapping + hold
      dip = hold * 0.3
      beat++
    }
    this.flightDip = dip
    const cycle = wrap(t * frequency + this.trait(i, 1) * 0.35, 1)
    const flap =
      cycle < 0.4
        ? 1 - 2 * smooth(cycle / 0.4)
        : 2 * smooth((cycle - 0.4) / 0.6) - 1
    const angle = mix(flap * 35, mix(8, 12, this.trait(i, 0)), glide)
    return this.reduced ? 10 * RAD : angle * RAD
  }

  private birds(wind: Float32Array, gusts: Float32Array) {
    if (this.phase < 0.008 || this.phase >= 0.667) return
    const intro = this.opening
    const age = this.age
    const n = intro ? 5 : 5 + Math.floor(5 * this.trait(0, 0))
    this.route.sampleSurface(this.focus, this.land)
    const sea = this.land[1] > 0.63
    const forward = intro || this.trait(0, 4) < 0.7
    const dusk = this.phase > 0.47
    const speed = mix(11, 17, this.trait(0, 6))
    const z = intro ? 150 : mix(96, 171, this.trait(0, 1))
    const range =
      (this.view.span * 0.5 + 60) * (1 + z / Math.max(180, -this.view.eye[2]))
    const duration = forward ? this.length : mix(8, 10, this.trait(0, 5))
    if (age >= duration) return
    const progress = clamp(age / duration, 0, 1)
    const travelX = forward
      ? range *
          (1 - smooth(progress * 3.1) - smooth((progress - 0.64) / 0.36)) +
        (speed - EVENT_SPEED) * (age - duration * 0.3)
      : range * (1 - 2 * progress)
    const x = intro ? 128 - this.position * 0.34 : this.position + 24 + travelX
    let left = 0
    let right = 0
    const swap = intro ? 0 : smooth((age - mix(20, 37, this.trait(0, 9))) / 3)
    const swapDistance =
      mix(3.45, 4.18, this.trait(0, 7)) *
      mix(0.88, 1.12, this.trait(4, 4)) *
      mix(1.6, 2.6, this.trait(4, 5)) *
      (sea ? 0.82 : 1)
    for (let i = 0; i < n; i++) {
      const side = i % 2 === 0 ? -1 : 1
      const branch = (i + 1) >> 1
      const width =
        (intro ? 4.8 : mix(3.45, 4.18, this.trait(0, 7))) *
        mix(0.88, 1.12, this.trait(i, 4))
      const spacing = width * mix(1.6, 2.6, this.trait(i, 5))
      if (i && side < 0) left += spacing
      else if (i) right += spacing
      const change = i === 2 ? swap : i === 4 ? -swap : 0
      let px =
        x -
        (i ? (side < 0 ? left : right) * (sea ? 0.82 : 1) : 0) +
        -change * swapDistance
      px += width * 0.4 * gesture(this.lastKey, 1000 + i * 2, age, 4, 5, 1.6)
      const pz =
        this.z0 * Number(!intro) +
        z +
        (branch + change) * 5 +
        (dusk ? -1 : 1) * (intro ? age * 0.42 : (age - duration * 0.4) * 0.68) +
        side * branch * 4
      const period = mix(7, 12, this.trait(i, 6))
      const flap = this.flight(i, age, sea)
      let y =
        (intro ? 54 : mix(39, 54, this.trait(0, 10))) +
        (branch + change) * side * (intro ? 3.6 : 1.38) +
        Math.sin((TAU * age) / period + this.trait(i, 7) * TAU) * 1.55 +
        width * 0.25 * gesture(this.lastKey, 1030 + i * 2, age, 4, 5, 1.6)
      // 並び替えるときは少し上を通り、同じ場所を飛ばない。
      y +=
        (i === 2 ? 1.8 * bell(swap) : 0) +
        (intro ? 0 : this.route.grade(this.focus)) -
        this.flightDip
      let gust = 0
      if (!this.reduced) {
        const delay = mix(0.3, 0.6, this.trait(i, 10))
        const dx = px - this.view.x
        const band = Math.sin(dx * 0.031 + pz * 0.046 + wind[0] - delay * 1.16)
        gust = 0.57 * smooth((band - 0.72) / 0.28)
        for (let j = 0; j < gusts.length; j += 4) {
          if (gusts[j + 3] === 0) continue
          const t =
            gusts[j + 2] -
            delay -
            Math.hypot(dx - gusts[j], pz - gusts[j + 1]) / 35
          gust = Math.max(gust, bell(t / 1.5))
        }
      }
      px += width * 0.5 * gust
      y -= 0.32 * gust
      this.wing(
        px,
        y,
        pz,
        width,
        flap,
        gust * 10 * RAD,
        (dusk ? -0.18 : 0.13) * (forward ? 1 : -1),
      )
    }
  }

  private paint(i: number, person = false) {
    const k = this.trait(i, 11)
    return k < 1 / 12
      ? 0xe0b95b
      : clothing[Math.floor(this.trait(i, 12) * (person ? 5 : 4))]
  }

  private car(i: number, x: number, u: number, yaw: number, pitch: number) {
    const variation = mix(0.91, 1.09, this.trait(i, 3))
    const tint = this.paint(i)
    const truck = this.trait(i, 4) < 0.1
    const ground = this.ground(x, u)
    const y = ground + 0.026
    const z = u + this.route.curve(x)
    const c = Math.cos(yaw)
    const d = Math.sin(yaw)
    this.part(
      BOX,
      x,
      y + 0.65,
      z,
      4.2 * variation,
      0.69,
      1.75,
      tint,
      yaw,
      material.eventSolid,
      0,
      pitch,
    )
    const cab = (truck ? 0.75 : 0.04) * variation
    this.part(
      BOX,
      x + cab * c,
      y + 1.23 + cab * pitch,
      z + cab * d,
      (truck ? 1.38 : 2.34) * variation,
      0.74,
      1.59,
      tint,
      yaw,
      material.eventCab,
      Number(truck),
      pitch,
    )
    if (truck)
      this.part(
        BOX,
        x - c,
        y + 0.91,
        z - d,
        1.96 * variation,
        0.35,
        1.77,
        tint,
        yaw,
        material.eventSolid,
        0,
        pitch,
      )
    for (let wheel = 0; wheel < 4; wheel++) {
      const dx = (wheel < 2 ? -1.3 : 1.3) * variation
      const dz = wheel % 2 ? 0.77 : -0.77
      this.part(
        WHEEL,
        x + dx * c - dz * d,
        y + 0.33 + dx * pitch,
        z + dx * d + dz * c,
        0.66,
        0.66,
        0.23,
        color.wheels,
        yaw,
      )
    }
    const key = this.trait(i, 2)
    const power = lampPower(this.phase, key, key < 0.4)
    if (power <= 0) return
    const end = 2.1 * variation
    for (let side = -1; side <= 1; side += 2) {
      const a = side * 0.62
      this.lamp(
        x + end * c - a * d,
        y + 0.73,
        z + end * d + a * c,
        0.31,
        16,
        color.streetlight,
        power,
      )
      this.lamp(
        x - end * c - a * d,
        y + 0.72,
        z - end * d + a * c,
        0.33,
        0,
        red,
        power,
      )
    }
    this.headlight(x + end * c, z + end * d, yaw, power)
  }

  private headlight(x: number, z: number, yaw: number, power: number) {
    const at = this.lightCount++ * 4
    this.pools[at] = x - this.view.x
    this.pools[at + 1] = z
    this.pools[at + 2] = yaw
    this.pools[at + 3] = power
  }

  private cars(end: number) {
    const age = this.age
    const parallel = Math.min(mix(6, 14, this.trait(0, 6)), this.length * 0.3)
    const lane = CAR_LANE - 0.85
    const entrance = Math.min(13, this.length * 0.36)
    const leave = this.trait(0, 7)
    const span = this.view.span
    const edge =
      span * (0.5 - Math.min(0.385, 0.585 - 30 / span)) -
      span * 0.5 * (1 + lane / Math.max(90, this.z0 - this.view.eye[2]))
    const relative =
      edge -
      3 +
      2 * Math.min(entrance, age) +
      0.36 * Math.sin(clamp(age - entrance, 0, parallel) * 0.83)
    let x = this.position + relative
    let u = lane
    let direction = 0
    let pitch = 0
    const after = Math.max(0, age - entrance - parallel)
    if (leave < 0.5) x -= after * Math.min(5, after * 0.67)
    else if (leave < 0.7) {
      const exit = smooth(after / (this.length - entrance - parallel))
      x += (span + 32) * exit
    } else {
      const corner = end - CAR_TURN_BACK
      const before = Math.max(0, x - corner + 27)
      pitch = -RAD * bell(before / 27)
      x -= 10 * smooth(before / 27)
      const t = Math.max(0, x - corner + 9)
      u -= Math.min(290, t * t * 0.032)
      direction = -Math.atan(t * 0.064)
    }
    if (u > -235) this.car(0, x, u, this.route.heading(x) + direction, pitch)
    const opposing = age - mix(8, 13, this.trait(3, 2))
    if (this.trait(3, 1) < 0.4 && opposing > 0 && opposing < 7) {
      const other =
        this.position + 24 + (0.5 - opposing / 7) * (this.view.span + 51)
      this.car(
        3,
        other,
        CAR_LANE + 0.85,
        Math.PI + this.route.heading(other),
        0,
      )
    }
  }

  private reflection(
    x: number,
    y: number,
    z: number,
    width: number,
    depth: number,
    tint: number,
    power: number,
  ) {
    this.part(
      LIGHT,
      x,
      SEA_LEVEL + 0.055,
      z - depth / 2 - 0.35,
      width,
      1,
      depth,
      tint,
      0,
      material.eventReflection,
      z,
      y,
    )
    const at = (this.count[LIGHT] - 1) * INSTANCE_STRIDE + 6
    for (let channel = 0; channel < 3; channel++)
      this.parts[LIGHT][at + channel] *= power
  }

  private stationY(x: number) {
    return railHeight(this.route, x) + (this.lastKind === STOP ? 0.58 : 1.02)
  }

  private station(
    head: number,
    tail: number,
    passing: boolean,
    trainLength = 0,
  ) {
    const unattended = trainLength > 0
    const nose = stopNose(this.focus)
    const length = unattended ? trainLength + 13 : mix(60, 80, this.trait(0, 7))
    const x = unattended ? nose + 8.25 - length / 2 : this.focus
    const side = !unattended && this.trait(0, 4) < 0.7 ? 1 : -1
    const u = side * (unattended ? 4.65 : 7.8)
    const width = unattended ? 4.6 : 7.6
    const yaw = this.route.heading(x)
    const deck = this.stationY(x)
    const clad = 0xd9dedd
    const trim = 0x5f7c8a
    const shelter = unattended
      ? nose + 4.45
      : x + length * (this.trait(0, 1) < 0.5 ? -0.23 : 0.23)
    const shelterZ =
      this.route.curve(shelter) + u + side * (unattended ? 0.25 : 1.05)
    const shelterY = this.stationY(shelter)
    const footing = unattended
      ? Math.max(1.1, deck - this.ground(x, u) + 0.35)
      : 1.1
    const platformZ = this.route.curve(x) + u
    const pitch = this.route.pitch(x)
    this.part(
      BOX,
      x,
      deck - footing / 2 - (unattended ? 0.12 : 0),
      platformZ,
      length,
      footing,
      width,
      unattended ? 0x8f928a : clad,
      yaw,
      material.eventSolid,
      0,
      pitch,
    )
    if (unattended)
      this.part(
        BOX,
        x,
        deck - 0.08,
        platformZ,
        length,
        0.13,
        width,
        0xb9b4a6,
        yaw,
        material.eventSolid,
        0,
        pitch,
      )
    this.part(
      BOX,
      x,
      deck - 0.09,
      platformZ - side * (width / 2 - 0.21),
      length,
      0.18,
      0.44,
      0xe4d6c3,
      yaw,
      material.eventSolid,
      0,
      pitch,
    )
    const lit = lampPower(this.phase, this.trait(5, 2))
    if (unattended) {
      this.part(
        BOX,
        shelter,
        shelterY + 1.43,
        shelterZ - side * 1.18,
        6.2,
        2.86,
        0.16,
        clad,
        yaw,
      )
      for (let pole = -1; pole <= 1; pole += 2) {
        this.part(
          BOX,
          shelter + pole * 2.9,
          shelterY + 1.45,
          shelterZ + side * 1.05,
          0.16,
          2.9,
          0.16,
          trim,
          yaw,
        )
      }
    } else
      this.part(
        BOX,
        shelter,
        shelterY + 1.65,
        shelterZ,
        8.5,
        3.3,
        3.3,
        0xe4d6c3,
        yaw,
        material.eventWindows,
        lit,
      )
    this.part(
      BOX,
      shelter,
      shelterY + (unattended ? 3.06 : 3.45),
      shelterZ,
      unattended ? 7 : 9.5,
      unattended ? 0.36 : 0.28,
      unattended ? 2.85 : 4.08,
      trim,
      yaw,
    )
    const bench = unattended ? shelter : shelter + (shelter > x ? -8.2 : 8.2)
    const benchZ = unattended
      ? shelterZ - side * 0.53
      : this.route.curve(bench) + u + 0.6
    this.part(
      BOX,
      bench,
      this.stationY(bench) + 0.69,
      benchZ,
      3.8,
      0.25,
      1,
      trim,
      yaw,
    )
    this.part(
      BOX,
      bench,
      this.stationY(bench) + 0.33,
      benchZ,
      2.8,
      0.65,
      0.46,
      trim,
      yaw,
    )
    if (!unattended) {
      const sign = x + (shelter > x ? -1 : 1) * length * 0.32
      const signZ = this.route.curve(sign) + u + side * 2.75
      const signY = this.stationY(sign)
      this.part(BOX, sign, signY + 1.64, signZ, 0.18, 3.28, 0.18, trim, yaw)
      this.part(BOX, sign, signY + 2.78, signZ, 3.45, 1.02, 0.19, clad, yaw)
    }

    const lights = unattended ? 1 : 2 + Math.floor(3 * this.trait(0, 5))
    let litCount = 0
    for (let i = 0; i < lights; i++) {
      const p = unattended
        ? nose + 7.8
        : x + length * ((i + 0.5) / lights - 0.5)
      const line = this.route.curve(p) + u
      const z = line + side * (unattended ? 1.48 : 2.72)
      const y = this.stationY(p)
      this.part(BOX, p, y + 2.4, z, 0.19, 4.8, 0.19, trim, yaw)
      this.part(BOX, p, y + 4.8, z - side * 0.38, 0.65, 0.22, 1.05, trim, yaw)
      const power = lampPower(this.phase, this.trait(i, 2))
      this.lamp(p, y + 4.64, z - side * 0.7, 0.44, 24, color.streetlight, power)
      if (power > 0) {
        const pool = (litCount++ + 2) * 4
        this.pools[pool] = p - this.view.x
        this.pools[pool + 1] = line
        this.pools[pool + 2] = y
        this.pools[pool + 3] = power
        this.part(
          LIGHT,
          p,
          y + 0.035,
          line,
          8.2,
          1,
          6.4,
          color.streetlight,
          yaw,
          material.eventPool,
          power,
          this.route.pitch(p),
        )
      }
    }

    if (unattended) {
      const rear = x - length / 2
      const fence = u - 1.94
      const rail = rear + 2.25
      this.part(
        BOX,
        rail,
        this.stationY(rail) + 0.84,
        this.route.curve(rail) + fence,
        3.5,
        0.11,
        0.15,
        trim,
        yaw,
        material.eventSolid,
        0,
        this.route.pitch(rail),
      )
      for (let i = -1; i <= 1; i++) {
        const p = rail + i * 1.65
        this.part(
          BOX,
          p,
          this.stationY(p) + 0.42,
          this.route.curve(p) + fence,
          0.12,
          0.84,
          0.16,
          trim,
          yaw,
        )
      }
      if (passing) this.stationPassing()
      this.sparrows(rear, fence, passing)
      return
    }
    const roll = this.trait(0, 6)
    const waiting = roll < 0.3 ? 0 : roll < 0.7 ? 1 : roll < 0.92 ? 2 : 3
    const child = waiting >= 2 && this.trait(0, 15) < 1 / 3
    const count = Math.min(passing ? 2 : 3, waiting)
    let adultX = x
    for (let i = 0; i < count; i++) {
      const kid = child && i === 1
      const seated = !kid && this.trait(i, 8) < 0.3
      const p = kid
        ? adultX + 1.35
        : seated
          ? bench - 1.2 + i * 1.18
          : x + (this.trait(i, 9) - 0.5) * length * 0.7
      if (!i) adultX = p
      const z = seated
        ? this.route.curve(p) + u + 0.17
        : this.route.curve(p) + u - side * (1.7 + this.trait(i, 4) * 0.6)
      const passed = (head - p) / 11
      const look = this.stationLook(i, p, head, tail)
      const jump = kid
        ? jumpHeight(passed - 0.65, 2 + Number(this.trait(i, 8) > 0.5))
        : 0
      const sway = this.reduced
        ? 0
        : gesture(this.lastKey, 832 + i * 3, this.seconds, 5, 4, 0.8)
      const slip = this.reduced ? 0 : 2 * bell(passed - 0.3)
      this.person(
        i,
        p,
        this.stationY(p) + jump + (seated ? 0.27 : 0),
        z,
        yaw - side * Math.PI * 0.5,
        (sway * 1.2 - slip) * RAD,
        look,
        kid ? 0.65 : seated ? 0.71 : 1,
        true,
      )
    }
    if (passing) this.opposing(head, tail, side, length)
  }

  private siding(x: number) {
    const offset = x - this.focus
    const approach = Math.min(offset - SIDING_START, SIDING_END - offset)
    return this.route.curve(x) + 4.2 * smooth(approach / SIDING_TAPER)
  }

  private stationPassing() {
    const { route } = this
    const x = this.focus
    const edge = this.view.span * 0.56 + 28
    // 本線と同じ軌間・高さで、前後の分岐を本線のレールにつなぐ。
    for (let a = x + SIDING_START; a < x + SIDING_END; a += SIDING_STEP) {
      const b = a + SIDING_STEP
      const p = (a + b) / 2
      if (Math.abs(p - this.view.x) > edge) continue
      const left = this.siding(a)
      const right = this.siding(b)
      const z = (left + right) / 2
      const topLeft = railHeight(route, a)
      const topRight = railHeight(route, b)
      const y = (topLeft + topRight) / 2
      const run = Math.hypot(SIDING_STEP, right - left)
      const yaw = Math.atan2(right - left, SIDING_STEP)
      const pitch = Math.atan2(topRight - topLeft, run)
      const length = run / Math.cos(pitch)
      this.part(
        BOX,
        p,
        y - 1.35,
        z,
        length + 0.2,
        2.4,
        3.36,
        color.ballast,
        yaw,
        material.sidingBed,
        0,
        pitch,
      )
      for (let side = -1; side <= 1; side += 2) {
        const gauge = side * RAIL_HALF_GAUGE
        this.part(
          BOX,
          p - gauge * Math.sin(yaw),
          y - 0.045,
          z + gauge * Math.cos(yaw),
          length + 0.14,
          0.17,
          0.18,
          color.rail,
          yaw,
          material.railSolid,
          0,
          pitch,
        )
      }
    }
    const front = opposingNose(x, this.seconds)
    const night = lampPower(this.phase, this.trait(4, 2))
    for (let i = 0; i < 2; i++) {
      const p = front + 8.2 + i * 16.8
      if (Math.abs(p - this.view.x) > edge) continue
      // 車体は前後の台車を結び、台車はそれぞれレールの接線に向く。
      const a = p - 5.5
      const b = p + 5.5
      const za = this.siding(a)
      const zb = this.siding(b)
      const ya = railHeight(route, a)
      const yb = railHeight(route, b)
      const z = (za + zb) / 2
      const y = (ya + yb) / 2
      const yaw = Math.atan2(zb - za, b - a)
      const pitch = Math.atan2(yb - ya, Math.hypot(b - a, zb - za))
      this.part(
        TRAIN,
        p,
        y + 4.23,
        z,
        16.4,
        6.2,
        3.08,
        0xf3eee2,
        yaw,
        material.eventPassingTrain,
        night,
        pitch,
      )
      for (let bogie = a; bogie <= b; bogie += 11) {
        const heading = Math.atan2(
          this.siding(bogie + 0.5) - this.siding(bogie - 0.5),
          1,
        )
        const top = railHeight(route, bogie)
        const center = this.siding(bogie)
        this.part(
          BOX,
          bogie,
          top + 0.83,
          center,
          2.8,
          0.72,
          2.47,
          color.wheels,
          heading,
          material.railSolid,
          0,
          route.pitch(bogie),
        )
        for (let side = -1; side <= 1; side += 2) {
          const gauge = side * RAIL_HALF_GAUGE
          this.part(
            WHEEL,
            bogie - gauge * Math.sin(heading),
            top + 0.48,
            center + gauge * Math.cos(heading),
            0.88,
            0.88,
            0.22,
            color.wheels,
            heading,
          )
        }
      }
      if (i === 0 && night > 0) {
        const lampX = p - 8.16 * Math.cos(yaw)
        const lampY = y + 2.65 - 8.16 * Math.sin(pitch)
        const lampZ = z - 8.16 * Math.sin(yaw)
        for (let side = -1; side <= 1; side += 2) {
          const cross = side * 0.87
          this.lamp(
            lampX - cross * Math.sin(yaw),
            lampY,
            lampZ + cross * Math.cos(yaw),
            0.37,
            20,
            color.streetlight,
            night,
          )
        }
        this.headlight(lampX, lampZ, yaw + Math.PI, -night)
      }
    }
  }

  private sparrows(rear: number, fence: number, passing: boolean) {
    const count = 2 + Math.floor(this.trait(0, 8) * 4)
    const first = passing ? Math.ceil(count / 2) : 0
    for (let i = 0; i < count; i++) {
      const place = (i + this.trait(i, 5) * 0.46) / count
      const p = rear + 3.55 - place * 2.55
      // 場所を移しても、対向列車に驚く時刻と飛び立つ順を保つ。
      const oldPerch =
        this.focus + mix(48, 58, this.trait(0, 7)) * (0.452 - place * 0.133)
      const launch =
        i < first
          ? (opposingNose(this.focus, 0) - oldPerch - 12) / EVENT_SPEED +
            i * 0.2
          : DWELL + 0.65 + (i - first) * 0.34 + this.trait(i, 6) * 0.17
      this.sparrow(
        i,
        p,
        this.stationY(p) + 1,
        this.route.curve(p) + fence,
        this.seconds + STOP_RUN + 6,
        launch + STOP_RUN + 6,
      )
    }
  }

  private perched(
    gusts: Float32Array,
    count: number,
    clock: number,
    preview: boolean,
  ) {
    if (this.phase < 0.008 || this.phase >= 0.667) return
    const u = 50
    const z = this.z0 + u
    // 風の輪が届いたとき、1 回のタップにつき一度だけ引く。
    for (
      let i = 0;
      i < 3 && !this.reduced && this.launchTime === Infinity;
      i++
    ) {
      const start = i * 4
      const serial = count - wrap(count - 1 - i, 3)
      if (gusts[start + 3] === 0 || this.heard[i] === serial) continue
      const distance = Math.hypot(
        this.focus - this.view.x - gusts[start],
        z - gusts[start + 1],
      )
      if (Math.abs(distance - 27 * gusts[start + 2]) > 9) continue
      this.heard[i] = serial
      if (preview || hash(this.lastKey, serial, 773) < 0.2)
        this.launchTime = clock
    }
    const n = 3 + Math.floor(6 * this.trait(0, 8))
    const fly = clock - this.launchTime
    for (let i = 0; i < n; i++) {
      const x = this.focus + (i - n / 2) * 1.65 + this.trait(i, 5)
      const y = this.ground(x, z - this.route.curve(x)) + 0.17
      const delay = i === 0 ? 0 : 0.12 + i * 0.095 + this.trait(i, 6) * 0.075
      this.sparrow(
        i,
        x,
        y,
        z + this.trait(i, 2) * 1.3,
        this.seconds + 6,
        this.seconds + 6 - fly + delay,
      )
    }
  }

  private sparrow(
    i: number,
    p: number,
    y0: number,
    z0: number,
    seconds: number,
    launch: number,
  ) {
    const fly = this.reduced ? 0 : Math.max(0, seconds - launch)
    let age = this.reduced ? 0 : Math.min(seconds, launch)
    let yaw = this.trait(i, 7) * TAU
    let hop = 0
    let peck = 0
    let perch = 0
    // 一羽ずつ待つ秒を引き直し、止まる・跳ねる・ついばむ・向き直るをつなぐ。
    for (let j = 0; age > 0; j++) {
      const hold = 1 + 1.55 * hash(this.lastKey, j, 880 + i * 3)
      if (age < hold) break
      age -= hold
      const action = hash(this.lastKey, j, 881 + i * 3)
      const direction = 2 * hash(this.lastKey, j, 882 + i * 3) - 1
      const t = Math.min(1, age / 0.42)
      if (action < 0.37) {
        hop = 0.18 * bell(t)
        perch = mix(perch, direction * 0.28, smooth(t))
      } else if (action < 0.73) peck = bell(t)
      else yaw += direction * 2.3 * smooth(t)
      age -= 0.42
    }
    const sideways = 2.8 + this.trait(i, 10) * 3
    const pace = 9.5 + this.trait(i, 11) * 3
    const flight = Math.max(0, fly - 0.42 * (1 - Math.exp(-fly / 0.42)))
    const x = p + perch - pace * flight
    const z = z0 + sideways * flight
    const y = y0 + hop + 9 * (1 - Math.exp(-fly / 1.8)) + fly * 0.34
    const launchTurn = smooth(fly / 0.18)
    const course = Math.atan2(sideways, -pace)
    yaw += (wrap(course - yaw + Math.PI, TAU) - Math.PI) * launchTurn
    peck *= 1 - launchTurn
    const c = Math.cos(yaw)
    const t = Math.sin(yaw)
    this.part(HEAD, x, y, z, 0.44, 0.25, 0.27, 0x785b47, yaw)
    this.part(
      HEAD,
      x + 0.16 * c,
      y + 0.11 - peck * 0.15,
      z + 0.16 * t,
      0.24,
      0.23,
      0.23,
      0x564336,
      yaw,
    )
    if (fly > 0)
      this.wing(
        x,
        y + 0.05,
        z,
        0.66 * smooth(fly / 0.18) + 0.02,
        0.8 * Math.sin(TAU * fly * (7 + this.trait(i, 12))),
        -0.13,
        yaw - Math.PI / 2,
        0x725743,
      )
  }

  private stationLook(i: number, x: number, head: number, tail: number) {
    const difference = head - x - 6.6
    const tracking =
      smooth((difference + 52) / 14) * (1 - smooth((tail - x - 6.6) / 10))
    let glance = 0
    if (this.trait(i, 5) < 0.25) {
      let t = this.seconds - 15 * this.trait(i, 6)
      for (let j = 0; t > 0; j++) {
        const pause = mix(15, 30, hash(this.lastKey, j, 853 + i))
        if (t < pause) {
          glance = bell((t - pause + 2) / 2)
          break
        }
        t -= pause
      }
    }
    return (
      clamp(difference / 9, -1, 1) * tracking + 0.8 * glance * (1 - tracking)
    )
  }

  private opposing(head: number, tail: number, side: number, length: number) {
    const x = this.focus
    const u = side > 0 ? 14 : 7.3
    const count = 2 + Number(this.trait(4, 1) > 0.5)
    const spacing = 16.8
    const yard = length + 48
    const yaw = this.route.heading(x)
    const pitch = this.route.pitch(x)
    if (side < 0)
      this.part(
        BOX,
        x,
        railHeight(this.route, x) + 0.45,
        this.route.curve(x) + 4.28,
        52,
        1.1,
        1.45,
        0xd9dedd,
        yaw,
        material.eventSolid,
        0,
        pitch,
      )
    for (let j = 0; j < 3; j++) {
      const p = x + ((j - 1) * yard) / 3
      const z = this.route.curve(p) + u
      const y = railHeight(this.route, p)
      this.part(
        BOX,
        p,
        y - 0.24,
        z,
        yard / 3 + 0.2,
        0.28,
        2.5,
        color.ballast,
        this.route.heading(p),
        material.railSolid,
        0,
        this.route.pitch(p),
      )
      for (const rail of [-0.74, 0.74])
        this.part(
          BOX,
          p,
          y - 0.08,
          z + rail,
          yard / 3 + 0.2,
          0.13,
          0.1,
          0x6e6a66,
          this.route.heading(p),
          material.railSolid,
          0,
          this.route.pitch(p),
        )
    }
    const nose = x - 15
    const door = nose + 4.2 + (count - 2) * spacing
    const clearance = (tail - door) / 11
    const boarding = smooth((clearance - 0.8) / 1.2)
    const running = Math.max(0, clearance - 3.5)
    const offset = 0.25 * running * running
    const night = lampPower(this.phase, this.trait(4, 2))
    for (let i = 0; i < count; i++) {
      const front = nose + spacing * i - offset
      const p = front + 8.2
      const y = railHeight(this.route, p)
      const z = this.route.curve(p) + u
      const heading = this.route.heading(p)
      const slope = this.route.pitch(p)
      this.part(
        TRAIN,
        p,
        y + 2.33,
        z,
        16.4,
        3.38,
        3.08,
        0xf3eee2,
        heading,
        material.eventTrain,
        night,
        slope,
      )
      for (const wheel of [-5.5, 5.5])
        this.part(
          BOX,
          p + wheel,
          y + 0.48 + wheel * slope,
          z,
          2.45,
          0.88,
          2.59,
          color.wheels,
          heading,
          material.railSolid,
          0,
          slope,
        )
      if (!i && night > 0) {
        const lampY = railHeight(this.route, front) + 1.55
        const lampZ = this.route.curve(front) + u
        for (const dz of [-0.87, 0.87])
          this.lamp(
            front - 0.06,
            lampY,
            lampZ + dz,
            0.37,
            20,
            color.streetlight,
            night,
          )
        this.headlight(front, lampZ, heading + Math.PI, -night)
      }
    }
    if (boarding < 0.93) {
      const p = door - 1.02 + boarding * 1.01
      const z = this.route.curve(p) + u - 1.57 - 1.32 * (1 - boarding)
      const y = railHeight(this.route, p) + 1.0 + 0.09 * bell(boarding)
      this.person(
        4,
        p,
        y,
        z,
        yaw + Math.PI * 0.5,
        (boarding > 0 ? 3 : 0) * RAD,
        this.stationLook(4, door, head, tail),
        1,
        true,
      )
    }
    if (boarding > 0) {
      const closing = smooth((clearance - 2.0) / 0.7)
      if (closing < 1)
        this.part(
          BOX,
          door + boarding * 0.1,
          railHeight(this.route, door) + 2.15,
          this.route.curve(door) + u - 1.549,
          1.3 * (1 - closing),
          2.33,
          0.065,
          0x38454b,
          yaw,
          material.eventSolid,
          0,
          pitch,
        )
    }
  }

  private lighthouse() {
    const x = this.focus
    const z = this.z0 + mix(610, 685, this.trait(0, 0))
    const base = SEA_LEVEL + 5.8
    const height = 17
    const y = base + height + 2.45
    const ivory = 0xf1ebdd
    const light = 0xf4f1dc
    this.part(HEAD, x - 10, SEA_LEVEL - 0.1, z + 10, 70, 12, 62, 0x777a72)
    this.part(HEAD, x + 17, SEA_LEVEL - 0.6, z + 17, 53, 10, 63, 0x777a72)
    this.part(
      PROFILE,
      x,
      base + height * 0.5,
      z,
      5.2,
      height,
      5.2,
      ivory,
      0,
      material.eventTower,
    )
    this.part(BOX, x, y - 2.23, z, 5.1, 0.58, 5.1, ivory)
    this.part(BOX, x, y - 0.63, z, 3.95, 2.85, 3.95, 0x5f6569)
    this.part(TAIL, x, y + 1.65, z, 5.1, 2.8, 5.1, ivory)
    const span = (5 * EVENT_SPEED) / DAY_DISTANCE
    const on =
      this.phase < 0.025
        ? 1 - smooth((this.phase - 0.025 + span) / span)
        : smooth((this.phase - 0.665) / span)
    if (on <= 0) return
    const cycle = [10, 12, 15][Math.floor(3 * this.trait(0, 9))]
    const seconds = this.seconds + cycle * this.trait(0, 5)
    const turn = (TAU * seconds) / cycle
    const bearing = Math.atan2(this.view.x - x, z - this.view.eye[2])
    const toward =
      wrap(seconds - (bearing * cycle) / TAU + cycle / 2, cycle) - cycle / 2
    const bloom = 1 + 0.6 * (1 - smooth(Math.abs(toward) / 0.3))
    this.lamp(x, y, z - 2.08, 1.55 * bloom, 16 * bloom, light, on * 0.84)
    this.part(
      LIGHT,
      x,
      y,
      z - 2.2,
      1,
      1,
      1,
      light,
      turn,
      material.eventBeam,
      on,
      bearing,
    )
    this.reflection(
      x,
      y,
      z - 23,
      2.75 * bloom,
      260,
      light,
      on * (0.78 + 0.3 * (bloom - 1)),
    )
  }

  private balloons() {
    const count = this.trait(0, 3) < 0.15 ? 2 : 1
    for (let i = 0; i < count; i++) {
      const depth = 400 + 220 * this.trait(i, 8) + i * 145
      const seconds = this.seconds
      const speed = 2 + 2 * this.trait(i, 2)
      const direction = this.trait(0, 7) < 0.5 ? 1 : -1
      const x =
        this.focus +
        (seconds - this.length * 0.5) * speed * direction +
        (i ? 42 : 0)
      const z = this.z0 + depth
      const base =
        railHeight(this.route, this.focus) +
        mix(43, 71, this.trait(i, 1)) +
        i * 17
      let burn = seconds - (20 + 4 * this.trait(i, 9) + i * 6)
      let firing = 0
      let lift = 0
      for (let burst = 0; burn > 0; burst++) {
        const hold = mix(12, 25, hash(this.lastKey, burst + i * 13, 840))
        const flame = mix(2, 4, hash(this.lastKey, burst + i * 13, 841))
        if (burn <= hold) {
          firing = smooth(burn / 0.6) * (1 - smooth(burn - flame + 1))
          const rise = Math.max(0, burn - 1.5)
          const fade = smooth((rise - flame) / 5)
          lift = 0.4 * Math.min(rise, flame + 1) * (1 - fade)
          break
        }
        burn -= hold
      }
      const y = base + lift
      const tint = [0xe0b95b, 0xd9dedd, 0xc9705a][
        Math.floor(3 * this.trait(i, 15))
      ]
      const angle =
        Math.sin((TAU * seconds) / (4.8 + this.trait(i, 4) * 0.7) + i * 1.8) *
        RAD
      this.part(
        PROFILE,
        x,
        y + 8.5,
        z,
        14.3,
        15.6,
        14.3,
        tint,
        0,
        material.eventBalloon,
        firing,
      )
      this.part(
        BOX,
        x + 1.6 * angle,
        y - 0.62,
        z,
        2.1,
        1.45,
        1.82,
        0x8a7762,
        0,
        material.eventSolid,
        0,
        angle,
      )
    }
  }

  private meteor() {
    if (this.phase < 0.75 && this.phase > 0.007) return
    const start = 90 / EVENT_SPEED
    const age = this.seconds - start
    const duration = mix(0.5, 0.9, this.trait(0, 0))
    if (age <= 0 || age >= duration || this.reduced) return
    const p = age / duration
    const direction = this.trait(0, 1) < 0.5 ? -1 : 1
    const angle = mix(20, 40, this.trait(0, 2)) * RAD
    const travel = 0.085 * (1 - (1 - p) ** 2)
    const x =
      mix(0.23, 0.6, this.trait(0, 3)) + direction * Math.cos(angle) * travel
    const y =
      mix(0.8, 0.93, this.trait(0, 4)) -
      (Math.sin(angle) * travel * this.view.width) / this.view.height
    const power = 0.68 * smooth(age / 0.08) * (1 - smooth((p - 0.23) / 0.77))
    this.part(
      LIGHT,
      this.view.x + x,
      y,
      0,
      mix(0.04, 0.07, this.trait(0, 5)),
      mix(1.2, 1.5, this.trait(0, 6)),
      direction,
      0xdce6ff,
      angle,
      material.eventMeteor,
      power,
    )
  }

  private particle(
    x: number,
    y: number,
    z: number,
    size: number,
    tint: number,
    power: number,
    stretch = 1,
    fireworkHeat = 0,
  ) {
    this.part(
      LIGHT,
      x,
      y,
      z,
      size,
      stretch,
      1,
      tint,
      0,
      material.eventGlow,
      power,
      fireworkHeat,
    )
  }

  private whale(wave: number) {
    if (this.phase < 0.035 || this.phase >= 0.67) return
    this.route.sampleSurface(this.focus, this.land)
    const z =
      this.z0 + Math.max(255, this.route.shore(this.focus, this.land[1]) + 130)
    const n = 2 + Math.floor(this.trait(0, 1) * 3)
    const blows = 1 + Math.floor(this.trait(0, 2) * Math.min(n, 3))
    let age = this.seconds - 12
    for (let i = 0; i < n; i++) {
      const x = this.focus + (this.seconds - 28) * 3.1
      const roll = this.trait(i, 3)
      const dive = age / (4.3 + roll * 1.3)
      const crest = bell(dive)
      const sea = SEA_LEVEL + 0.11 * Math.sin(wave * 1.6 + 0.13 * z)
      if (dive > 0 && dive < 1) {
        const pitch = 0.09 * Math.cos(Math.PI * dive)
        this.part(
          HEAD,
          x,
          sea - 2.84 + 2.45 * crest,
          z,
          12,
          4.15,
          3.7,
          0x28353f,
          0.09,
          material.eventSolid,
          -1,
          pitch,
        )
        this.part(
          LIGHT,
          x,
          SEA_LEVEL + 0.025,
          z,
          13 + 5 * dive,
          1,
          5.3 + dive * 5,
          0xf3f6ed,
          0,
          material.wake,
          -0.57 * crest,
        )
      }
      const mist = age - 1.15
      if ((i < blows - 1 || i === n - 1) && mist > 0 && mist < 2.65) {
        for (let j = 0; j < 8; j++) {
          const t = mist - j * 0.055
          if (t <= 0) continue
          const lift = 1 - Math.exp(-t * 3.2)
          this.particle(
            x + 4 - t * (3.1 + t * 0.5) + lift * ((j % 3) - 1) * t,
            sea + 0.65 + lift * (1.1 + 0.39 * j) - t * 0.16,
            z + (this.trait(j, 7) - 0.5) * t,
            4.5 + t * 1.65,
            0xe9efec,
            -0.75 * bell(t / 2.25),
            1.9 - lift * 0.55,
          )
        }
      }
      age -= 8.5 + 4.3 * roll
    }
  }

  private deer(head: number) {
    if (this.phase < 0.035 || this.phase >= 0.68) return
    const valley = this.route.at(this.focus).scene === 4
    const u = valley ? 8.5 : 63
    const x0 = this.focus
    const z0 = this.z0 + u
    const n = 1 + Math.floor(3 * this.trait(0, 1))
    // 奥の木陰に寄れるように、草地の向こうに小さな木立を置く。
    for (let i = 0; i < (valley ? 0 : 3); i++) {
      const x = x0 + 13 + i * 7
      const z = z0 + 7 + 4 * this.trait(i, 2)
      const y = this.ground(x, z - this.route.curve(x))
      const h = 5.8 + 3.8 * this.trait(i, 3)
      this.part(BOX, x, y + h * 0.24, z, 0.38, h * 0.48, 0.36, color.timber)
      this.part(
        HEAD,
        x,
        y + h * 0.66,
        z,
        h * 0.79,
        h * 0.77,
        h * 0.75,
        color.trees[i],
        0,
        material.foliage,
        this.trait(i, 9),
      )
    }
    for (let i = 0; i < n; i++) {
      const age = this.seconds + 2 * i
      const look =
        i === 0
          ? smooth((head - x0 + 80) / 24) * (1 - smooth((head - x0 - 7) / 27))
          : 0
      const step = clamp(
        (age - (i === 0 ? 23 : 7) - 5 * this.trait(i, 3)) / 4,
        0,
        1,
      )
      const hiding = i === n - 1 && this.trait(i, 8) < 0.4
      const retreat = hiding ? clamp((age - 22) / 12, 0, 1) : 0
      const x =
        x0 +
        i * 5.4 +
        this.trait(i, 4) * 2 +
        2.8 * smooth(step) +
        14 * smooth(retreat)
      const z = z0 + 2 * this.trait(i, 5) + 9 * smooth(retreat)
      const y = this.ground(x, z - this.route.curve(x)) - 0.045
      const yaw =
        mix(-0.24, 0.26, this.trait(i, 6)) + 0.66 * smooth(retreat * 5)
      const c = Math.cos(yaw)
      const s = Math.sin(yaw)
      const move = step > 0 && step < 1 ? bell(step) : bell(retreat)
      const beat = TAU * (step * 4 + retreat * 13)
      const tint = i === 0 ? 0x946644 : 0xa57951
      const graze = gesture(this.lastKey, 712 + 4 * i, age, 1.3, 4.2, 0.72)
      const up = mix(smooth((graze + 0.24) * 2), 1, Math.max(look, move))
      const neck = mix(-1.13, 1.04, up)
      const face = yaw - 1.05 * look
      const fx = Math.cos(face)
      const fz = Math.sin(face)
      const stride = i === 0 ? 1 : 0.92 - 0.12 * this.trait(i, 1)
      const back = y + stride * (0.99 + 0.035 * move * Math.sin(beat * 2))
      this.part(
        BODY,
        x,
        back,
        z,
        1.38 * stride,
        0.63 * stride,
        0.52 * stride,
        tint,
        yaw,
      )
      const nx = x + c * 0.44 * stride
      const nz = z + s * 0.44 * stride
      const forward = Math.cos(neck) * 0.35 * stride
      const lift = Math.sin(neck) * 0.29 * stride
      this.part(
        BODY,
        nx + fx * forward,
        back + lift,
        nz + fz * forward,
        0.83 * stride,
        0.3 * stride,
        0.27 * stride,
        tint,
        face,
        material.eventSolid,
        0,
        neck,
      )
      const hx = nx + fx * (2 * forward + 0.12)
      const hz = nz + fz * (2 * forward + 0.12)
      const hy = back + 2 * lift
      this.part(
        HEAD,
        hx,
        hy,
        hz,
        0.43 * stride,
        0.235 * stride,
        0.24 * stride,
        tint,
        face,
        material.eventSolid,
        0,
        mix(-0.54, 0.06, up),
      )
      const flick = gesture(this.lastKey, 732 + i * 2, age, 1.7, 3.2, 0.24)
      for (let side = -1; side <= 1; side += 2) {
        this.part(
          HEAD,
          hx - fx * 0.12 - fz * side * 0.085,
          hy + 0.13,
          hz - fz * 0.12 + fx * side * 0.085,
          0.29,
          0.105,
          0.084,
          0x896146,
          face + side * (1.8 + flick * 0.55),
          material.eventSolid,
          0,
          0.84,
        )
        for (let end = -1; end <= 1; end += 2) {
          const swing =
            0.37 * Math.sin(beat + (side * end * Math.PI) / 2) * move
          const foot = end * 0.45 * stride
          this.part(
            BOX,
            x + (foot + swing * 0.38) * c - side * s * 0.17,
            y + stride * (0.44 + Math.max(0, swing) * 0.37),
            z + (foot + swing * 0.38) * s + side * c * 0.17,
            0.11 * stride,
            0.88 * stride,
            0.105 * stride,
            0x795639,
            yaw,
            material.eventSolid,
            0,
            -swing,
          )
        }
      }
      this.part(
        HEAD,
        x - c * 0.71,
        back + 0.11,
        z - s * 0.71,
        0.26,
        0.14,
        0.17,
        0xb79a74,
        yaw + 0.8 * flick,
        material.eventSolid,
        0,
        0.65,
      )
    }
  }

  private fireworks() {
    if (this.phase < 0.75 || this.reduced) return
    const count = 4 + Math.floor(6 * this.trait(0, 11))
    const span = 31 + 23 * this.trait(0, 12)
    let age = this.age - 6
    const spacing = span / (count - 1)
    for (let i = 0; i < count; i++) {
      if (age >= 0 && age < 2.7) {
        const x =
          this.focus +
          mix(-82, 104, i / (count - 1)) +
          (this.trait(i, 1) - 0.5) * 92
        const z = this.z0 + 860 + 150 * this.trait(i, 2)
        const y = 64 + 29 * this.trait(i, 3)
        const hue = i < 2 ? i : Math.floor(3 * this.trait(i, 5))
        const reflectionTint =
          fireworksColors[(hue + Math.floor(3 * this.trait(0, 6))) % 3]
        const tint =
          i % 3 === 2
            ? this.trait(i, 5) < 0.5
              ? 0xff9632
              : 0xc2ff1e
            : i % 3 === 0
              ? 0xffbb14
              : 0xff8d0e
        const radius = (11 + 3 * this.trait(i, 7)) * (1 - Math.exp(-age * 2.7))
        const rise = smooth(age / 0.3)
        const heat = 1 - smooth((age - 0.3) / 0.65)
        const light = rise * (1 - smooth((age - 0.3) / 2.4))
        this.particle(x, y, z, 4.4, tint, 0.84 * rise * heat, 1, 2)
        if (age < 0.5)
          this.particle(
            x,
            y,
            z,
            82,
            tint,
            0.13 * rise * (1 - smooth(age / 0.5)),
            1,
            1.35,
          )
        const sparks = smooth((age - 0.06) / 0.27)
        for (let j = 0; j < 59; j++) {
          const vertical = (j + 0.5) / 29.5 - 1
          const angle = j * 2.39996 + this.trait(i, 8) * TAU
          const r = radius * (0.73 + 0.27 * hash(this.lastKey, j, 744 + i))
          const horizontal = Math.sqrt(1 - vertical * vertical) * r
          const lit = hash(this.lastKey, j, 756 + i)
          const fade = 1 - smooth((age - 0.3) / (1.7 + 0.7 * lit))
          this.particle(
            x + Math.cos(angle) * horizontal,
            y + r * vertical - 1.5 * age * age,
            z + Math.sin(angle) * horizontal,
            2.8,
            tint,
            sparks * fade * (0.29 + 0.36 * lit),
            1 + age * 0.24,
            1 + heat,
          )
        }
        const water = x - (x - this.view.x) * 0.23
        this.route.sampleSurface(water, this.land)
        if (this.land[1] > 0.65)
          this.reflection(x, y, z, 17, 285, reflectionTint, light * 0.44)
      }
      age -= spacing + (this.trait(i + 1, 0) - this.trait(i, 0)) * 0.9
    }
  }

  private person(
    i: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    tilt: number,
    look: number,
    size = 1,
    leanToTrain = false,
  ) {
    const h = 2.2 * size * mix(0.94, 1.06, this.trait(i, 0))
    const c = Math.cos(yaw)
    const d = Math.sin(yaw)
    const lean = Math.sin(tilt) * h
    const sideLean = leanToTrain ? look * h * 0.052 : 0
    this.part(
      BODY,
      x + lean * 0.35 * c + sideLean * 0.35,
      y + h * 0.38,
      z + lean * 0.35 * d,
      h * 0.36,
      h * 0.77,
      h * 0.34,
      this.paint(i, true),
      yaw,
      material.eventSolid,
      0,
      -tilt,
    )
    this.part(
      HEAD,
      x + lean * 0.83 * c + look * h * 0.02 + sideLean * 0.83,
      y + h * 0.86,
      z + lean * 0.83 * d,
      h * 0.29,
      h * 0.29,
      h * 0.28,
      this.trait(i, 13) < 0.4 ? 0x6e6a66 : 0xe4d6c3,
      yaw,
    )
  }

  private boats(wave: number) {
    const night = this.birthPhase > 0.743 || this.birthPhase < 0.012
    const roll = this.trait(0, 7)
    const n =
      night && this.length >= 36 && roll < 0.68
        ? 2 + Math.floor(3 * this.trait(0, 9))
        : roll > 0.94
          ? 2
          : 1
    const span = this.view.span
    const center = span * (0.5 - Math.min(0.385, 0.585 - 30 / span))
    const phase = this.age / this.length
    for (let i = 0; i < n; i++) {
      const depth = 310 + i * 57 + this.trait(i, 0) * 50
      const z = this.z0 + depth
      const drift = mix(2, 3, this.trait(i, 2))
      const range =
        span * 0.5 * (1 + depth / Math.max(80, this.z0 - this.view.eye[2])) + 15
      const offset = i * (33 + this.trait(i, 4) * 31)
      const natural = range + offset + (drift - EVENT_SPEED) * this.age
      const remaining = 2 * range + offset + (drift - EVENT_SPEED) * this.length
      // 画面を横切りきらない幅では、奥の舟ほど早く流れ去る。
      const edge = Math.max(0, remaining) * smooth((phase - 0.46) / 0.54)
      const x = this.position + center + natural - edge
      const beat =
        (TAU * this.age) / mix(3.5, 5, this.trait(i, 1)) +
        z * 0.013 +
        0.22 * Math.sin(wave + x * 0.0132)
      const y = SEA_LEVEL + 0.33 + 0.25 * Math.sin(beat)
      const pitch = -2.5 * RAD * Math.cos(beat)
      const tint = this.trait(i, 3) < 0.5 ? 0xf1ebdd : 0x5f7c8a
      this.part(
        HULL,
        x,
        y,
        z,
        9,
        1.05,
        2.9,
        tint,
        0,
        material.eventBoat,
        0,
        pitch,
      )
      this.part(
        BOX,
        x + 0.85,
        y + 1.08 + pitch * 0.85,
        z,
        2.65,
        1.4,
        2.08,
        0xd9dedd,
        0,
        material.eventCab,
        2,
        pitch,
      )
      this.part(
        BOX,
        x + 1.42,
        y + 2.25,
        z,
        0.16,
        2.17,
        0.18,
        tint,
        0,
        material.eventBoat,
        0,
        pitch,
      )
      this.part(
        LIGHT,
        x - 12.8,
        SEA_LEVEL + 0.035,
        z,
        18,
        1,
        4.1,
        0xf4fbf7,
        0,
        material.wake,
        0.25,
      )
      if (i === 0 && this.trait(i, 5) > 0.3) {
        let t = this.age - mix(0.3, 1.5, this.trait(i, 8))
        let series = 0
        while (t > 0) {
          const pulling =
            2.4 * (3 + Math.floor(3 * hash(this.lastKey, series, 229)))
          if (t < pulling) break
          t -= pulling + mix(5, 15, hash(this.lastKey, series++, 230))
        }
        const pull = t < 0 ? 0 : bell(wrap(t, 2.4) / 2.4)
        this.person(
          i,
          x - 2.75,
          y + 0.37 - pitch * 2.75,
          z + 0.28,
          Math.PI,
          pull * 20 * RAD,
          0,
          0.93,
        )
      }
      const power = lampPower(this.phase, this.trait(i, 6))
      if (power > 0) {
        this.lamp(
          x + 1.42,
          y + 2.88,
          z - 0.65,
          0.55,
          16,
          color.streetlight,
          power,
        )
        this.reflection(
          x + 1.42,
          y + 2.88,
          z - 0.65,
          2.55,
          68,
          color.streetlight,
          power,
        )
      }
      if (i !== 0 || night || this.phase >= 0.66 || this.trait(0, 10) >= 0.3)
        continue
      const birds = 2 + Number(this.trait(0, 11) > 0.5)
      for (let j = 0; j < birds; j++) {
        const radius = mix(8, 15, this.trait(j, 6))
        const angle =
          (this.age * TAU) / mix(9, 14, this.trait(j, 7)) + (TAU * j) / birds
        this.wing(
          x + Math.cos(angle) * radius,
          y + 5 + this.trait(j, 3) * 2.5,
          z + Math.sin(angle) * radius,
          2.5,
          this.reduced ? 0.17 : 0.17 + 0.16 * bell(wrap(this.age + j, 5) / 1.1),
          Math.sin(angle) * 0.18,
          0.32 * Math.cos(angle),
        )
      }
    }
  }

  private crossing(head: number, tail: number) {
    const x = this.focus
    const skew = 0.1 + hash(this.lastKey, 0, 269) * 0.2
    this.route.sampleSurface(x, this.land)
    const pace = this.route.targetSpeed(x, this.land[2])
    const cleared = (tail - x) / pace
    const coming = (x - head) / pace
    const lift = cleared - 1.2
    const r = clamp(lift / 2.5, 0, 1)
    const up =
      (Math.PI / 2) * Math.max(smooth(r), smooth((coming - 4) / 2)) +
      3 * RAD * bell((lift - 1.85) / 1.8)
    for (let side = -1; side <= 1; side += 2) {
      const u = side * 6.55
      const px = x + skew * u - side * 2.42
      const z = u + this.route.curve(px)
      const y = this.ground(px, u) + 0.23
      const metal = 0x555f64
      const angle = side === 1 ? 0 : Math.PI
      this.part(BOX, px, y + 1.55, z, 0.18, 3.1, 0.22, metal)
      this.part(
        BOX,
        px,
        y + 3.15,
        z,
        1.23,
        0.14,
        0.15,
        0xeadbb8,
        0,
        material.eventSolid,
        0,
        0.64,
      )
      this.part(
        BOX,
        px,
        y + 3.15,
        z,
        1.23,
        0.14,
        0.15,
        0xeadbb8,
        0,
        material.eventSolid,
        0,
        -0.64,
      )
      const arm = Math.cos(up) * side
      const height = Math.sin(up)
      this.part(
        BOX,
        px + arm * 1.65,
        y + 1.05 + height * 1.65,
        z + side * 0.25,
        3.32,
        0.11,
        0.13,
        0xeadbb8,
        angle,
        material.eventSolid,
        0,
        up,
      )
      this.part(
        BOX,
        px + arm * 3.58,
        y + 1.05 + height * 3.58,
        z + side * 0.25,
        0.56,
        0.12,
        0.14,
        crossingRed,
        angle,
        material.eventSolid,
        0,
        up,
      )
      if (side === 1) continue
      const warning =
        smooth((6 - coming) / 3) * (1 - smooth((lift - 1.75) / 2.1))
      // 赤い灯りは消し切らず、明るさを交互にゆっくり渡す。
      const swap = this.reduced ? 0 : 0.018 * Math.sin(this.age * TAU * 0.8)
      for (let i = -1; i <= 1; i += 2) {
        this.part(
          HEAD,
          px + i * 0.37,
          y + 2.49,
          z - 0.09,
          0.51,
          0.48,
          0.31,
          metal,
        )
        this.lamp(
          px + i * 0.37,
          y + 2.49,
          z - 0.27,
          0.39,
          10,
          crossingRed,
          (0.59 + i * swap) * warning,
        )
      }
    }
    const roll = this.trait(0, 0)
    if (roll < 0.35) return
    const side = this.trait(0, 1) < 0.55 ? -1 : 1
    if (side > 0 && cleared < 0) return
    const bicycle = roll < 0.7
    const dog = roll >= 0.88 && roll < 0.95
    const vehicle = roll >= 0.95
    const delay = mix(0.4, 1.2, this.trait(0, 9))
    const go = lift - 2.5 - delay
    const distance = travel(
      go,
      bicycle ? 3 : vehicle ? 2.2 : 0.85,
      bicycle ? 4 : vehicle ? 5.2 : mix(1.1, 1.5, this.trait(0, 3)),
      0.13,
    )
    const u = side * ((vehicle ? 10.8 : 8.2) - distance)
    const px = x + skew * u + (vehicle ? 0 : side * 0.69)
    const z = this.route.curve(px) + u
    const rail = this.route.grade(px) + 2.25
    const ground =
      mix(this.ground(px, u), rail, 1 - smooth((Math.abs(u) - 1.8) / 3.9)) +
      0.22
    const yaw =
      side < 0
        ? Math.PI * 0.5 - Math.atan(skew)
        : -Math.PI * 0.5 - Math.atan(skew)
    if (vehicle) {
      this.car(0, px, u, yaw, 0)
      return
    }
    const looking =
      (1 - smooth((Math.abs(head - x - pace * 0.6) - 45) / 46)) *
      clamp((head - x - pace * 0.6) / 21, -1, 1)
    const rock = gesture(
      this.lastKey,
      87,
      this.age,
      bicycle ? 5 : 4.2,
      bicycle ? 3 : 4.8,
      0.8,
    )
    if (bicycle) {
      const lean =
        go <= 0.4
          ? 4 + rock * 1.5
          : 5 * Math.sin((go - 0.4) * 4.5) * (1 - smooth((go - 1.75) / 1.15))
      const bikeYaw = yaw + side * 0.44 * (1 - smooth((go - 0.4) / 1.35))
      const d = Math.sin(bikeYaw)
      const c = Math.cos(bikeYaw)
      const y = ground - 0.1 * bell(go / 0.4)
      for (let i = -1; i <= 1; i += 2)
        this.part(
          WHEEL,
          px + c * 0.58 * i,
          y + 0.31,
          z + d * 0.58 * i,
          0.62,
          0.62,
          0.085,
          color.wheels,
          bikeYaw,
        )
      this.part(
        BOX,
        px,
        y + 0.55,
        z,
        1.07,
        0.08,
        0.11,
        0x5f7c8a,
        bikeYaw,
        material.eventSolid,
        0,
        0.18,
      )
      this.part(
        BOX,
        px + c * 0.37,
        y + 0.66,
        z + d * 0.37,
        0.65,
        0.09,
        0.1,
        0x8a8f7a,
        bikeYaw,
        material.eventSolid,
        0,
        0.95,
      )
      this.person(
        0,
        px,
        y + 0.22,
        z,
        bikeYaw,
        (0.75 + lean) * RAD + looking * 3 * RAD,
        looking,
        0.88,
      )
      this.lamp(
        px + c * 0.69,
        y + 0.89,
        z + d * 0.69,
        0.23,
        8,
        color.streetlight,
        lampPower(this.phase, this.trait(0, 2)),
      )
      return
    }
    const steps = TAU * Math.max(0, go - 0.4) * mix(1.8, 2.1, this.trait(0, 4))
    this.person(
      0,
      px,
      ground + 0.03 * Math.sin(steps),
      z,
      yaw,
      (distance > 0 ? 3 : rock * 1.2 + looking * 3) * RAD,
      looking,
    )
    if (dog) {
      const dogZ = z - side * (0.75 + smooth(go) * 0.32)
      this.part(
        BODY,
        px - 0.56,
        ground + 0.29,
        dogZ,
        0.39,
        0.4,
        0.85,
        0x8a7762,
        yaw,
      )
      this.part(
        HEAD,
        px - 0.58,
        ground + 0.55,
        dogZ - side * 0.32,
        0.33,
        0.38,
        0.38,
        0xa89174,
        yaw,
      )
      const wag =
        bell((-coming - 0.45) / 0.6) +
        (head - tail > pace * 5.75 ? bell((-coming - 5.5) / 0.6) : 0)
      this.part(
        TAIL,
        px - 0.56 + 0.12 * wag * Math.sin(cleared * 27),
        ground + 0.47,
        dogZ + side * 0.41,
        0.12,
        0.37,
        0.12,
        0x8a7762,
        yaw,
        material.eventSolid,
        0,
        -0.76,
      )
    }
  }
}

function jumpHeight(age: number, jumps: number) {
  if (age < 0 || age >= jumps * 0.74) return 0
  const step = wrap(age, 0.74)
  return step < 0.3
    ? -0.035 * bell(step / 0.3)
    : 0.15 * bell((step - 0.3) / 0.44)
}
