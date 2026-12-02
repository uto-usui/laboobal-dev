import {
  CAR_LANE,
  CAR_TURN_BACK,
  EVENT_SPEED,
  type RideEvent,
} from './events.ts'
import { color, DAY_DISTANCE, smooth, wrap } from './palette.ts'
import { hash, type Route, SEA_LEVEL, trackSurface } from './route.ts'
import type { View } from './view.ts'
import { INSTANCE_STRIDE, material, writeObject } from './world.ts'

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
export const partCapacity = [24, 8, 8, 6, 4, 9, 24, 1]
const clothing = [0xd9dedd, 0xe4d6c3, 0x5f7c8a, 0x8a8f7a, 0xc9cf8e]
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
  readonly pools = new Float32Array(8)
  private readonly traits = new Float64Array(12 * 16)
  private readonly land = new Float64Array(5)
  private lastKey = NaN
  private lastKind = -1
  private phase = 0
  private birthPhase = 0
  private reduced = false
  private age = 0
  private length = 0
  private flightDip = 0
  private focus = 0
  private position = 0
  private z0 = 0
  private lightCount = 0
  private opening = false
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
  ) {
    this.count.fill(0)
    this.pools.fill(0)
    this.lightCount = 0
    if (!event) return
    if (event.key !== this.lastKey || event.kind !== this.lastKind) {
      for (let i = 0; i < this.traits.length; i++)
        this.traits[i] = hash(event.key, i >> 4, 600 + (i % 16))
      this.lastKey = event.key
      this.lastKind = event.kind
    }
    this.age = (s - event.start) / EVENT_SPEED
    this.length = (event.end - event.start) / EVENT_SPEED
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
  }

  private wing(
    x: number,
    y: number,
    z: number,
    width: number,
    flap: number,
    bank: number,
    yaw = 0,
  ) {
    this.part(
      WING,
      x,
      y,
      z,
      width,
      width,
      width * 0.38,
      0x5b6470,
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
    const at = this.lightCount++ * 4
    this.pools[at] = x + end * c - this.view.x
    this.pools[at + 1] = z + end * d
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

  private person(
    i: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    tilt: number,
    look: number,
    size = 1,
  ) {
    const h = 2.2 * size * mix(0.94, 1.06, this.trait(i, 0))
    const c = Math.cos(yaw)
    const d = Math.sin(yaw)
    const lean = Math.sin(tilt) * h
    this.part(
      BODY,
      x + lean * 0.35 * c,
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
      x + lean * 0.83 * c + look * h * 0.02,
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
        this.part(
          LIGHT,
          x + 1.42,
          SEA_LEVEL + 0.055,
          z - 35,
          2.55,
          1,
          68,
          color.streetlight,
          0,
          material.eventReflection,
          z - 0.65,
          y + 2.88,
        )
        // 舟と同じ点灯の強さを、映りの板にも渡す。
        const at = (this.count[LIGHT] - 1) * INSTANCE_STRIDE + 6
        for (let channel = 0; channel < 3; channel++)
          this.parts[LIGHT][at + channel] *= power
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
