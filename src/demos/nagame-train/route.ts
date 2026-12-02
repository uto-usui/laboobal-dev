import { smooth, wrap } from './palette.ts'

export const REGION_DISTANCE = 30_000
export const SEA_LEVEL = -1.4
export const scenes = [
  'town',
  'seaside',
  'farmland',
  'meadow',
  'valley',
] as const
export type SceneName = (typeof scenes)[number]
export type RouteStart = SceneName | 'tunnel' | 'bridge' | 'curve'

// 標高、水の近さ、人の密度、木の密度。
const land = [
  [1.4, 0.15, 0.94, 0.5],
  [0.1, 0.98, 0.07, 0.25],
  [2.6, 0.08, 0.24, 0.46],
  [3.8, 0.03, 0.035, 0.16],
  [26, 0.035, 0.04, 0.97],
]
const TOWN = 0
const SEA = 1
const FARM = 2
const VALLEY = 4
const BOOK = 7250
const SLOTS = 4
const SIZE = scenes.length
const mix = (a: number, b: number, t: number) => a + (b - a) * t

export function hash(seed: number, cell: number, lane: number) {
  // 上位の桁も混ぜ、短い周期で同じ起伏に戻らないようにする。
  let n =
    seed ^
    Math.imul(cell, 0x9e3779b1) ^
    Math.imul(Math.floor(cell / 0x100000000), 0x85ebca77) ^
    Math.imul(lane, 0xc2b2ae3d)
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return ((n ^ (n >>> 16)) >>> 0) / 0x100000000
}

function noise(seed: number, x: number, lane: number) {
  const at = Math.floor(x)
  const a = hash(seed, at, lane)
  return a + (hash(seed, at + 1, lane) - a) * smooth(x - at)
}

function bump(t: number) {
  if (t <= 0 || t >= 1) return 0
  const bell = 4 * t * (1 - t)
  return bell * bell
}

function slope(t: number) {
  return t <= 0 || t >= 1 ? 0 : 32 * t * (1 - t) * (1 - 2 * t)
}

function penalty(previous: Uint8Array, first: number, second: number) {
  return (
    8 * Number(first === previous[4]) +
    2 * Number(first === previous[3]) +
    Number(first === previous[2]) +
    2 * Number(second === previous[4]) +
    Number(second === previous[3])
  )
}

class Profile {
  start = 0
  length = 1
  height = 0

  at(s: number) {
    return this.height * bump((s - this.start) / this.length)
  }

  slope(s: number) {
    return (this.height / this.length) * slope((s - this.start) / this.length)
  }
}

export class Crossing {
  start = 0
  end = 0
  key = 0
  skew = 0
  before = 0
  after = 0

  get middle() {
    return (this.start + this.end) * 0.5
  }

  channel(s: number, u: number) {
    const z = Math.max(-460, Math.min(460, u))
    const bend = Math.sin(z / (96 + this.key * 76)) * (5 + this.key * 7)
    const across = s - this.middle - this.skew * z - bend
    const bank = Math.sin(z * 0.032 + this.key * 6.28 + (across > 0 ? 2 : 0))
    return (this.end - this.start) * 0.5 - Math.abs(across) + 2.8 * bank
  }

  bankWeight(s: number) {
    // 川底を作る範囲では岸を保ち、その外で周りの地形へつなぐ。
    return this.start === this.end
      ? 0
      : smooth((s - this.start + 150) / 60) * smooth((this.end + 150 - s) / 60)
  }

  covers(s: number, extra = 0) {
    return (
      this.start !== this.end &&
      s >= this.start - extra &&
      s <= this.end + extra
    )
  }
}

class Reach {
  number = 0
  start = 0
  length = 0
  blend = 0
  before = 0
  scene = 0
  readonly tunnel = new Crossing()
  readonly bridge = new Crossing()
  readonly curve = new Profile()
  bay = false
  readonly grade = new Profile()

  get end() {
    return this.start + this.length
  }
}

export class Route {
  readonly offset: number
  readonly first: number
  readonly initialS: number
  private readonly books = new Float64Array(SLOTS).fill(Infinity)
  private readonly reaches = Array.from(
    { length: SLOTS * SIZE },
    () => new Reach(),
  )
  private readonly order = new Uint8Array(SIZE)
  private readonly previous = new Uint8Array(SIZE)

  readonly seed: number
  readonly start: RouteStart | undefined

  constructor(
    seed: number,
    start: RouteStart | undefined,
    eventPreview = false,
  ) {
    this.seed = seed
    this.start = start
    this.first =
      start === 'tunnel' || start === 'curve'
        ? SEA
        : start === 'bridge'
          ? FARM
          : start
            ? scenes.indexOf(start)
            : SEA
    this.offset = eventPreview
      ? 185
      : start === 'valley'
        ? 925
        : start
          ? 500
          : 225
    if (start === 'tunnel') {
      const bore = this.at(0).tunnel
      this.initialS = bore.start - 36
    } else if (start === 'bridge') {
      const bridge = this.at(0).bridge
      this.initialS = bridge.start - 45
    } else if (start === 'curve') {
      const turn = this.at(0).curve
      this.initialS = turn.start + turn.length * 0.18
    } else {
      this.initialS = 0
    }
  }

  private boundary(book: number) {
    // 組の境でも場面の境を一定間隔にしない。
    const start =
      book * BOOK -
      this.offset +
      (book === 0 ? 0 : 360 * (hash(this.seed, book, 5) - 0.5))
    const border = wrap(start, REGION_DISTANCE)
    return border < 158 ? start - border - 0.05 : start
  }

  private shuffle(book: number, out: Uint8Array) {
    for (let i = 0; i < SIZE; i++) out[i] = i
    for (let i = SIZE - 1; i > (book === 0 ? 1 : 0); i--) {
      const low = Number(book === 0)
      const j = low + Math.floor((i + 1 - low) * hash(this.seed, book, 6 + i))
      const saved = out[i]
      out[i] = out[j]
      out[j] = saved
    }
    if (book === 0) {
      for (let i = 0; i < SIZE; i++) {
        if (out[i] !== this.first) continue
        out[i] = out[0]
        out[0] = this.first
        break
      }
    }
    if (book === -1) {
      // 出だしの前は町。トンネルの確認口では山から海へ抜ける。
      const last =
        this.start === 'tunnel' ? VALLEY : this.first === TOWN ? FARM : TOWN
      for (let i = 0; i < SIZE; i++) {
        if (out[i] !== last) continue
        out[i] = out[SIZE - 1]
        out[SIZE - 1] = last
        break
      }
    }
  }

  private build(book: number, slot: number) {
    const order = this.order
    const previous = this.previous
    this.shuffle(book, order)
    this.shuffle(book - 1, previous)
    // 末尾3つは隣の組からも読める。先頭2つの順を選び、近い繰り返しを減らす。
    if (
      order[0] === previous[4] ||
      (book !== 0 &&
        penalty(previous, order[1], order[0]) <
          penalty(previous, order[0], order[1]))
    ) {
      const first = order[0]
      order[0] = order[1]
      order[1] = first
    }
    let start = this.boundary(book)
    const end = this.boundary(book + 1)
    for (let i = 0; i < SIZE; i++) {
      const reach = this.reaches[slot * SIZE + i]
      const number = book * SIZE + i
      const key = hash(this.seed, number, 15)
      const remaining = SIZE - 1 - i
      const available = end - start
      const low = Math.max(700, available - remaining * 2200)
      const high = Math.min(2200, available - remaining * 700)
      let length = low + (high - low) * key
      if (number === 0 && this.start === 'curve')
        length = Math.max(1130, length)
      if (number === 0 && this.start === 'valley') length = 2070 + 130 * key
      if (number === 0 && !this.start)
        length = mix(1175, Math.max(1175, high), key)
      // 章の境をまたがないよう、トンネルが来うる場面の継ぎ目を少しずらす。
      if (remaining > 0 && (order[i] === VALLEY || order[i + 1] === VALLEY)) {
        const border = wrap(start + length, REGION_DISTANCE)
        if (border < 158) {
          const earlier = length - border - 0.05
          const later = length - border + 158
          if (earlier >= low) length = earlier
          else if (later <= high) length = later
        }
      }
      reach.number = number
      reach.start = start
      reach.length = length
      reach.scene = order[i]
      reach.before = i === 0 ? previous[4] : order[i - 1]
      reach.blend = 250 + 200 * hash(this.seed, number, 21)
      this.buildTrack(reach)
      start += length
    }
    this.books[slot] = book
  }

  private buildTrack(reach: Reach) {
    const {
      number,
      start,
      length,
      scene,
      before,
      tunnel,
      bridge,
      curve,
      grade,
    } = reach
    const seed = this.seed
    reach.bay = false
    const from = land[before]
    const to = land[scene]
    const relief = smooth(to[0] / 21)
    const water = to[1]
    const turn = hash(seed, number, 45)
    curve.length = mix(150, 390, hash(seed, number, 46)) * (0.9 + 0.2 * relief)
    curve.start =
      start + 110 + (length - curve.length - 160) * hash(seed, number, 47)
    curve.height =
      (turn < 0.5 ? -1 : 1) *
      curve.length *
      mix(0.021, 0.053, hash(seed, number, 48)) *
      (0.82 + 0.18 * Math.max(relief, water))
    const climb = mix(hash(seed, number, 49), 1, relief * 0.35)
    grade.length = length * mix(0.68, 0.98, climb)
    grade.start = start + (length - grade.length) * hash(seed, number, 50)
    const rise = hash(seed, number, 52)
    grade.height =
      grade.length *
      mix(0.003, 0.0092, rise) *
      (relief > 0.4 || rise > 0.45 ? 1 : -1) *
      mix(0.72, 1, Math.max(relief, water * 0.5))

    tunnel.start = tunnel.end = bridge.start = bridge.end = 0
    const altitudeGap = Math.abs(to[0] - from[0])
    const steep = altitudeGap > 16
    const incompatible = steep && Math.abs(to[1] - from[1]) > 0.6
    if (incompatible || (steep && hash(seed, number, 56) < 0.28)) {
      tunnel.key = hash(seed, number, 57)
      tunnel.before = before
      tunnel.after = scene
      // 11m/s でも口から口まで15秒を超えない。
      const cut = smooth(altitudeGap / 26)
      tunnel.end = start
      tunnel.start = start - mix(113, 157, mix(tunnel.key, cut, 0.12))
    }

    // 出だしから見える遠景も以前の海岸のままにする。
    if (!this.start && start < 920 && reach.end > -900) return
    const inlet = Math.max(water, from[1])
    const bridgeRoll = hash(seed, number, 58)
    const preview = number === 0 && this.start === 'curve'
    if (
      !preview &&
      ((number === 0 && this.start === 'bridge') ||
        (tunnel.start === tunnel.end &&
          bridgeRoll < 0.24 + 0.19 * inlet - 0.12 * relief))
    ) {
      bridge.key = hash(seed, number, 59)
      const half = mix(29, 61, bridge.key) * (0.86 + 0.14 * inlet)
      const mid = start + length * mix(0.46, 0.65, hash(seed, number, 60))
      bridge.start = mid - half
      bridge.end = mid + half
      bridge.skew = (hash(seed, number, 61) - 0.5) * 0.26
    }
    if (
      preview ||
      (scene === SEA &&
        length >= 1350 &&
        Math.abs(start) > 1200 &&
        !bridge.covers(bridge.middle) &&
        !tunnel.covers(tunnel.middle) &&
        hash(seed, number, 64) < 0.78)
    ) {
      reach.bay = true
      curve.length = mix(295, 350, hash(seed, number, 65))
      // 海辺の後半へ寄せ、手前には灯台の出来事を置ける距離を残す。
      curve.start = start + (length - curve.length) * (preview ? 0.58 : 0.78)
      curve.height = curve.length * 0.055
    }
  }

  at(s: number) {
    let book = Math.floor((s + this.offset) / BOOK)
    if (s < this.boundary(book)) book--
    else if (s >= this.boundary(book + 1)) book++
    const slot = wrap(book, SLOTS)
    if (this.books[slot] !== book) this.build(book, slot)
    let i = slot * SIZE
    while (s >= this.reaches[i].end && i < (slot + 1) * SIZE - 1) i++
    return this.reaches[i]
  }

  sample(s: number, out: Float64Array, reach = this.at(s)) {
    const next = land[reach.scene]
    const before = land[reach.before]
    const hard = reach.tunnel.start !== reach.tunnel.end
    const t =
      hard || (!this.start && reach.number === 0)
        ? 1
        : smooth((s - reach.start) / reach.blend)
    for (let i = 0; i < 4; i++) out[i] = mix(before[i], next[i], t)
    out[4] = mix(Number(reach.before === FARM), Number(reach.scene === FARM), t)
    // 出だしの海岸線と町の端を同じ場所に残す。
    if (!this.start && s > -720 && s <= 300) {
      const opening = smooth((s + 215) / 322)
      const intoTown = smooth((s + 720) / 350)
      for (let i = 0; i < 4; i++)
        out[i] = mix(
          out[i],
          mix(land[TOWN][i], land[SEA][i], opening),
          intoTown,
        )
      out[4] *= 1 - intoTown
    }
  }

  sampleSurface(s: number, out: Float64Array, reach = this.at(s)) {
    const bore = this.tunnelAt(s, 115, reach)
    if (!bore || Math.abs(s - bore.end) >= 115) {
      this.sample(s, out, reach)
      return
    }
    // 出口を境に変わる土地の数を、山の裾と岸の形に沿ってつなぐ。
    const t = smooth((s - bore.end + 115) / 230)
    for (let i = 0; i < 4; i++)
      out[i] = mix(land[bore.before][i], land[bore.after][i], t)
    out[4] = mix(Number(bore.before === FARM), Number(bore.after === FARM), t)
  }

  tunnelAt(s: number, extra = 0, r = this.at(s)) {
    if (r.tunnel.covers(s, extra)) return r.tunnel
    if (s + 157 + extra >= r.end) {
      const next = this.at(r.end + 0.001).tunnel
      if (next.covers(s, extra)) return next
    }
    return undefined
  }

  opening(s: number) {
    return this.start ? 0 : 1 - smooth((Math.abs(s) - 610) / 620)
  }

  curve(s: number, r = this.at(s)) {
    const intro = this.opening(s)
    if (intro === 0) return r.curve.at(s)
    const old =
      this.landNoise(s, 205, 43) * 28 -
      14 +
      (this.landNoise(s, 82, 44) - 0.5) * 4
    return mix(r.curve.at(s), old, intro)
  }

  grade(s: number, r = this.at(s)) {
    const intro = this.opening(s)
    if (intro === 0) return r.grade.at(s)
    const old =
      (this.landNoise(s, 250, 41) - 0.5) * 2.6 +
      (this.landNoise(s, 95, 42) - 0.5) * 0.45
    return mix(r.grade.at(s), old, intro)
  }

  heading(s: number, r = this.at(s)) {
    return this.opening(s) > 0
      ? Math.atan2(this.curve(s + 1) - this.curve(s - 1), 2)
      : Math.atan(r.curve.slope(s))
  }

  pitch(s: number, r = this.at(s)) {
    return Math.atan(
      this.opening(s) > 0
        ? (this.grade(s + 0.1) - this.grade(s - 0.1)) / 0.2
        : r.grade.slope(s),
    )
  }

  private landNoise(s: number, size: number, lane: number, routePosition = s) {
    const seeded = Math.max(
      smooth((routePosition - 300) / 700),
      smooth((-routePosition - 300) / 700),
    )
    const initially = noise(117, s / size, lane)
    return mix(
      initially,
      noise(this.seed, s / size, lane),
      this.start ? 1 : seeded,
    )
  }

  shore(s: number, water: number, reach = this.at(s)) {
    const coast =
      13 +
      180 * (1 - smooth((water - 0.33) / 0.63)) +
      627 * (1 - smooth((water - 0.15) / 0.4))
    const opening = this.start
      ? 0
      : smooth((s + 640) / 360) * (1 - smooth((s - 225) / 190))
    const headland = 13 + 158 * (1 - smooth((s + 260) / 450))
    const t = (s - reach.curve.start) / reach.curve.length
    // 入り江の奥は線路に寄り、両端の陸が海へ張り出す。
    const bay = reach.bay
      ? 67 * bump((t + 0.62) / 0.78) + 153 * bump((t - 0.18) / 0.84)
      : 0
    return (
      mix(coast, headland, opening) +
      (this.landNoise(s, 71, 19) - 0.5) * 10 +
      bay
    )
  }

  bank(s: number, shore: number) {
    const opening = this.start
      ? 0
      : smooth((s + 320) / 110) * (1 - smooth((s - 230) / 200))
    return Math.max(smooth((590 - shore) / 486), opening * 0.86)
  }

  bayView(s: number, reach = this.at(s)) {
    if (!reach.bay) return 0
    const turn = (s - reach.curve.start) / reach.curve.length
    return smooth((turn + 0.32) / 0.45) * (1 - smooth((turn - 0.48) / 0.67))
  }

  valley(altitude: number) {
    return smooth((altitude - 6) / 18)
  }

  ridge(s: number, meters: number, lane: number) {
    return noise(this.seed, s / meters, lane)
  }

  ground(
    s: number,
    u: number,
    altitude: number,
    shore: number,
    grade: number,
    bank: number,
    intro: number,
  ) {
    const far = smooth((Math.abs(u) - 5) / 60)
    const swell = (this.landNoise(s + u * 1.06, 81, 51, s) - 0.5) * 6
    const cut = bank * 2.5 * (1 - smooth((u + 9) / 5.8)) * smooth((u + 44) / 19)
    // 車輪の隙間まで海が入り込まないよう、海側にも草の路肩を残す。
    const verge =
      bank * 3.05 * smooth((u - 2.6) / 1.8) * (1 - smooth((u - 6.1) / 5.3))
    const valley = this.valley(altitude)
    let relief = 0
    let foreSlope = 0
    if (valley > 0 && intro < 1) {
      // 沢の筋と、奥行きが異なる二つの尾根を線路に沿って曲げる。
      const spur = this.ridge(s + u * 0.58, 112, 62)
      const saddle = this.ridge(s - u * 0.37, 186, 63)
      const creek = 61 + 31 * saddle
      const front = -u
      const hollow = -(8 + 6 * spur) * smooth((front - 4) / (creek - 4))
      let nearBank = 0
      if (front > creek) {
        // 低い構えでも手前の斜面が沢を隠さないよう、広く低く起こす。
        const rise = front - creek
        nearBank =
          (12 + 25 * saddle) *
          mix(
            0.5 * smooth(rise / 260),
            smooth(rise / 139),
            this.at(s).bridge.bankWeight(s),
          )
      }
      foreSlope = grade + hollow + nearBank + swell * 0.25
      const first = smooth((u - 18) / (55 + 43 * saddle))
      const lee = 1 - 0.88 * smooth((u - 77 - 36 * saddle) / 104)
      const second = smooth((u - 151 - 53 * spur) / (79 + 27 * saddle))
      const secondLee = 1 - 0.89 * smooth((u - 239 - 28 * spur) / 127)
      const back =
        smooth((u - 282 + 34 * saddle) / 122) *
        (1 - 0.81 * smooth((u - 376) / 156))
      const ridges =
        first * lee * (21 + 26 * spur) +
        second * secondLee * (18 + 28 * saddle) +
        back * (4 + 14 * spur)
      relief = valley * ridges
    }
    const inland =
      altitude * mix(0.24, 0.67, smooth((u + 38) / 75)) + swell * 0.68 + relief
    const natural =
      inland * mix(1, smooth((shore - u) / 160), valley * (1 - intro))
    const support = smooth((Math.abs(u) - 4.7) / (26 + altitude * 0.38))
    const base =
      mix(
        mix(grade, natural, support),
        grade + far * (altitude + swell),
        intro,
      ) -
      cut +
      verge
    const dry = mix(
      base,
      foreSlope,
      valley * (1 - intro) * smooth((-u - 4.7) / 18),
    )
    // 山裾は幅のある斜面で岸につなぎ、細い海岸の段差に高さを集中させない。
    const coastWidth = mix(7, 68, valley * (1 - intro))
    return mix(SEA_LEVEL, dry, smooth((shore - u) / coastWidth + 0.16))
  }

  targetSpeed(s: number, people: number, r = this.at(s)) {
    // 減速を入口の手前から始め、最後尾が出るまで11m/sを保つ。
    const turn =
      this.opening(s) < 0.5 &&
      s >= r.curve.start - 106 &&
      s <= r.curve.start + r.curve.length
    return r.bridge.covers(s, 121) || turn
      ? 11
      : 15 - 4 * smooth((people - 0.34) / 0.58)
  }
}

export const railHeight = (route: Route, s: number) => route.grade(s) + 2.25

export function trackSurface(
  ground: number,
  grade: number,
  u: number,
  bank: number,
) {
  const ballast =
    1 -
    mix(
      smooth((Math.abs(u) - 2.55) / 2.15),
      smooth((Math.abs(u) - 2.68) / 0.66),
      bank,
    )
  return mix(ground, grade + 2.04, ballast)
}
