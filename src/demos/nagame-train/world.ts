import { houseType, regionalBias, roofIndex } from './region.ts'
import { color, smooth, wrap } from './palette.ts'
import {
  type Crossing,
  hash,
  railHeight,
  type Route,
  SEA_LEVEL,
  trackSurface,
} from './route.ts'

export { hash, railHeight, Route, scenes, SEA_LEVEL } from './route.ts'

export const SECTION = 40
export const RING = 36
export const STEP = 5
export const RAIL_HALF_GAUGE = 1.08
export const COLUMNS = SECTION / STEP + 1
export const TERRAIN_FAR = 1420

const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const NO_CHANNEL = -128

// 低い構えで車体の下端に届く線より下に、手前の斜面と木を収める。
const foregroundCeiling = (grade: number, u: number) => {
  const front = -u - 4.7
  return grade + 1.5 + 0.041 * front * smooth(front / 5)
}

// 出だしの夕で画面に入る手前の土地と、そこに落ちる影を残す。
const foregroundStrength = (route: Route, s: number) =>
  route.start ? 1 : smooth((Math.abs(s) - 760) / 180)

function riverbed(ground: number, channel: number) {
  const bed = SEA_LEVEL - 0.22 - 2.78 * smooth((channel - 2) / 13)
  return mix(ground, Math.min(ground, bed), smooth((channel + 15) / 8))
}

function groveNoise(
  seed: number,
  s: number,
  u: number,
  size: number,
  lane: number,
) {
  const x = Math.floor(s / size)
  const z = Math.floor(u / size)
  const along = smooth(s / size - x)
  const across = smooth(u / size - z)
  const row = lane + Math.imul(z, 97)
  return mix(
    mix(hash(seed, x, row), hash(seed, x + 1, row), along),
    mix(hash(seed, x, row + 97), hash(seed, x + 1, row + 97), along),
    across,
  )
}

function woodlandDensity(seed: number, s: number, u: number, relief: number) {
  const patch =
    0.73 * groveNoise(seed, s, u, 53, 872) +
    0.27 * groveNoise(seed, s, u, 21, 891)
  return relief * smooth((patch - 0.25) / 0.25)
}

export const rows: number[] = []
for (let z = -408; z < -12; z += 12) rows.push(z)
rows.push(
  -12,
  -7,
  -4.7,
  -3.35,
  -3.05,
  -2.55,
  0,
  2.55,
  3.05,
  3.35,
  4.7,
  7,
  12,
  16,
  22,
)
for (let z = 32; z <= 272; z += 12) rows.push(z)
for (let z = 300; z <= TERRAIN_FAR; z += 40) rows.push(z)

export const HEIGHT_START = -288
export const HEIGHT_STEP = 12
export const BASE_HEIGHT_ROWS = 49
export const NEAR_START = rows.indexOf(-12)
export const NEAR_END = rows.indexOf(22)
export const SURFACE_ROW_OFFSET = BASE_HEIGHT_ROWS + 1
export const HEIGHT_ROWS = SURFACE_ROW_OFFSET + Math.ceil(rows.length / 2)
export const TERRAIN_STRIDE = 8
export const TERRAIN_VERTICES = COLUMNS * rows.length
export const INSTANCE_STRIDE = 13
export const LINE_STRIDE = 12

export const shape = {
  box: 0,
  round: 1,
  pointed: 2,
  roof: 3,
  hip: 4,
  field: 5,
  glow: 6,
  canopy: 7,
}
export const capacities = [56, 29, 12, 12, 8, 8, 2, 64]
export const portraitCapacities = [1, 7, 1, 0, 0, 0, 0, 0]
const eveningLampCapacities = [2, 0, 0, 0, 0, 0, 1, 0]
export const instanceCapacities = capacities.map(
  (size, mesh) => size + portraitCapacities[mesh] + eveningLampCapacities[mesh],
)
export const LINE_CAPACITY = 48

export const material = {
  plain: 0,
  foliage: 1,
  house: 2,
  building: 3,
  wetField: 4,
  rice: 5,
  train: 6,
  head: 7,
  lampReflection: 8,
  road: 9,
  shrub: 10,
  bird: 11,
  lamp: 13,
  lampGlow: 14,
  roof: 15,
  trunk: 16,
  lampPost: 17,
  railSolid: 18,
  canopy: 19,
  bore: 20,
  trainPart: 21,
  eventSolid: 22,
  eventCab: 23,
  eventBoat: 24,
  eventLamp: 25,
  eventGlow: 26,
  wake: 27,
  eventReflection: 28,
  eventWindows: 29,
  eventTrain: 30,
  eventTower: 31,
  eventBalloon: 32,
  eventPool: 33,
  eventBeam: 34,
  eventMeteor: 35,
  sidingBed: 36,
  eventPassingTrain: 37,
}

export class SectionData {
  readonly terrain = new Float32Array(TERRAIN_VERTICES * TERRAIN_STRIDE)
  readonly heights = new Float32Array(COLUMNS * HEIGHT_ROWS * 2)
  readonly objects = instanceCapacities.map(
    (size) => new Float32Array(size * INSTANCE_STRIDE),
  )
  readonly counts = new Uint16Array(capacities.length)
  readonly lines = new Float32Array(LINE_CAPACITY * LINE_STRIDE)
  lineCount = 0
  portrait = false
  water = false

  add(
    mesh: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    angle = 0,
    kind = 0,
    key = 0,
    detail = 0,
  ) {
    const count = this.counts[mesh]
    const eveningLamp =
      detail === 1 &&
      (kind === material.lampPost ||
        kind === material.lamp ||
        kind === material.lampGlow)
    if (
      count >=
      capacities[mesh] +
        (this.portrait ? portraitCapacities[mesh] : 0) +
        (eveningLamp ? eveningLampCapacities[mesh] : 0)
    )
      return false
    this.counts[mesh]++
    writeObject(
      this.objects[mesh],
      count,
      x,
      y,
      z,
      w,
      h,
      d,
      color,
      angle,
      kind,
      key,
      detail,
    )
    return true
  }

  line(
    x: number,
    y: number,
    z: number,
    ex: number,
    ey: number,
    ez: number,
    width: number,
    color: number,
    opacity: number,
    shadow = 0,
  ) {
    if (this.lineCount >= LINE_CAPACITY) return
    writeLine(
      this.lines,
      this.lineCount++,
      x,
      y,
      z,
      ex,
      ey,
      ez,
      width,
      color,
      opacity,
      shadow,
    )
  }
}

export function writeObject(
  out: Float32Array,
  index: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  hex: number,
  angle = 0,
  kind = 0,
  key = 0,
  detail = 0,
) {
  const at = index * INSTANCE_STRIDE
  out[at] = x
  out[at + 1] = y
  out[at + 2] = z
  out[at + 3] = w
  out[at + 4] = h
  out[at + 5] = d
  out[at + 6] = (hex >> 16) / 255
  out[at + 7] = ((hex >> 8) & 255) / 255
  out[at + 8] = (hex & 255) / 255
  out[at + 9] = angle
  out[at + 10] = kind
  out[at + 11] = key
  out[at + 12] = detail
}

export function writeLine(
  out: Float32Array,
  index: number,
  x: number,
  y: number,
  z: number,
  ex: number,
  ey: number,
  ez: number,
  width: number,
  hex: number,
  opacity: number,
  shadow = 0,
) {
  const at = index * LINE_STRIDE
  out[at] = x
  out[at + 1] = y
  out[at + 2] = z
  out[at + 3] = ex
  out[at + 4] = ey
  out[at + 5] = ez
  out[at + 6] = (hex >> 16) / 255
  out[at + 7] = ((hex >> 8) & 255) / 255
  out[at + 8] = (hex & 255) / 255
  out[at + 9] = width
  out[at + 10] = opacity
  out[at + 11] = shadow
}

const wireHeight = (x: number) =>
  10.1 - 1.65 * 4 * (x / SECTION) * (1 - x / SECTION)

export class SectionGenerator {
  readonly data = new SectionData()
  readonly land = new Float64Array(5)

  readonly route: Route

  constructor(route: Route) {
    this.route = route
  }

  private foregroundHeight(
    height: number,
    s: number,
    u: number,
    grade: number,
    bore: Crossing | undefined,
    strength: number,
  ) {
    if (u >= -2.55 || strength === 0) return height
    const ceiling = foregroundCeiling(grade, u)
    const setback = -u * 0.29
    const mouth = mix(3, setback, smooth((setback - 3) / 3))
    const inside = bore
      ? smooth((s - bore.start - mouth) / 12) *
        smooth((bore.end - s - mouth) / 12)
      : 0
    // 上限に触れる少し前から斜面を丸め、口の手前まで山が張り出すのを防ぐ。
    const round = Math.max(0, 1 - Math.abs(height - ceiling) / 5)
    const trimmed = Math.min(height, ceiling) - 1.25 * round * round
    return mix(
      height,
      trimmed,
      strength * (1 - inside) * smooth((-u - 2.55) / 2.15),
    )
  }

  private treeScale(
    s: number,
    u: number,
    y: number,
    radius: number,
    height: number,
  ) {
    const { route } = this
    if (u >= 0) return 1
    // 最初の絵と 595 m の夕に入る木を残し、その間の木には通常の上限を使う。
    const strength = route.start
      ? 1
      : smooth((Math.min(Math.abs(s), Math.abs(s - 595)) - 165) / 75)
    if (strength === 0) return 1
    const bore = route.tunnelAt(s)
    if (bore?.covers(s, -Math.max(8, -u * 0.29 + radius))) return 1
    // 冠の幅と風で揺れる分を含め、線路にいちばん近い側で高さを取る。
    const ceiling = foregroundCeiling(route.grade(s), u + radius + 1)
    return mix(1, Math.min(1, (ceiling - y - 0.5) / height), strength)
  }

  private ground(s: number, u: number, shore: number, grade: number) {
    const route = this.route
    const bore = route.tunnelAt(s, 45)
    const intro = route.opening(s)
    const ground = route.ground(
      s,
      u,
      this.land[0],
      shore,
      grade,
      route.bank(s, shore),
      intro,
    )
    const height = bore ? ground + this.tunnelRise(bore, s, u, shore) : ground
    return this.foregroundHeight(
      height,
      s,
      u,
      grade,
      bore,
      foregroundStrength(route, s),
    )
  }

  private tunnelRise(bore: Crossing, s: number, u: number, shore: number) {
    const { route } = this
    const end = Math.min(s - bore.start, bore.end - s)
    const front = smooth((-u - 4) / 37)
    const back = smooth((u - 7) / 36)
    const crest = route.ridge(s + u * 0.54, 36, 940)
    const spur = route.ridge(s - u * 0.61, 61, 941)
    // 口の前は開けて、尾根は口の真上から両側へ形を変えながら続く。
    // 三角形の頂点が口の内側にあっても、手前の車体に山がかからないようにする。
    const face = smooth((end - 6 - front * 16 + back * 37) / (24 + front * 9))
    const rise = (20 + crest * 17 + spur * 20) * face
    const slope =
      1 - smooth((Math.abs(u - 9 - spur * 9) - 8) / (u < 0 ? 77 : 151))
    const coast = 1 - smooth((u - 3) / 26) * (1 - smooth((shore - u) / 127))
    return rise * slope * coast
  }

  private free(s: number, u: number, room: number) {
    const reach = this.route.at(s)
    if (reach.bridge.covers(s, 120) && reach.bridge.channel(s, u) > -room)
      return false
    return (
      Math.abs(u) > (u < 0 ? 65 : 158) ||
      !this.route.tunnelAt(s, room + 16, reach)
    )
  }

  terrain(origin: number, first = 0, end = COLUMNS) {
    const { route, land, data } = this
    for (let col = first; col < end; col++) {
      const x = col * STEP
      const s = origin + x
      const reach = route.at(s)
      route.sampleSurface(s, land, reach)
      const center = route.curve(s, reach)
      const grade = route.grade(s, reach)
      const shore = route.shore(s, land[1])
      const bank = route.bank(s, shore)
      const intro = route.opening(s)
      const strength = foregroundStrength(route, s)
      const valley = route.valley(land[0]) * (1 - intro)
      const foreFloor = strength * (1 - reach.bridge.bankWeight(s))
      const bridge = reach.bridge.covers(s, 90) ? reach.bridge : undefined
      const bore = route.tunnelAt(s, 45, reach)
      for (let row = 0; row < rows.length; row++) {
        const u = rows[row]
        const at = (col * rows.length + row) * TERRAIN_STRIDE
        const dry = route.ground(s, u, land[0], shore, grade, bank, intro)
        const channel = bridge ? bridge.channel(s, u) : NO_CHANNEL
        const track = trackSurface(dry, grade, u, bank)
        const rise = bore ? this.tunnelRise(bore, s, u, shore) : 0
        const height = this.foregroundHeight(
          (bridge ? riverbed(track, channel) : track) + rise,
          s,
          u,
          grade,
          bore,
          strength,
        )
        const wet = bridge !== undefined && channel > -20
        if (wet) data.water = true
        const tunnel = bore?.covers(s, 2)
        data.terrain[at] = x
        data.terrain[at + 1] = height
        data.terrain[at + 2] = center + u
        data.terrain[at + 3] = u - shore
        data.terrain[at + 4] = u
        data.terrain[at + 5] = tunnel ? 0 : land[4]
        data.terrain[at + 6] = tunnel
          ? NO_CHANNEL - 1
          : Math.max(NO_CHANNEL, channel)
        const relief = Math.max(valley, smooth(rise / 17))
        // 手前の林床は草地へ薄くつなぎ、高さの境を濃い帯にしない。
        const floor = mix(
          Number(height > -4),
          0.55 * smooth((height + 10) / 12),
          u < 0 ? foreFloor : 0,
        )
        const cover =
          relief > 0 && u < shore - 9 && floor > 0
            ? woodlandDensity(route.seed, s, u, relief) *
              floor *
              smooth((Math.abs(u) - 8) / 17) *
              (1 - smooth((u - 220) / 160))
            : 0
        // 同じ属性に林床の濃さと地形の強さを入れ、頂点で分けて補間する。
        data.terrain[at + 7] = 2 * Math.round(cover * 255) + relief
        // 高さだけを読む行は一画素の R と G に隣り合う二行を置く。
        const surface = (SURFACE_ROW_OFFSET + (row >> 1)) * COLUMNS + col
        data.heights[surface * 2 + (row & 1)] = height
      }
      const datum = (BASE_HEIGHT_ROWS * COLUMNS + col) * 2
      data.heights[datum] = center
      data.heights[datum + 1] = intro
      for (let row = 0; row < BASE_HEIGHT_ROWS; row++) {
        const z = HEIGHT_START + row * HEIGHT_STEP
        const u = z - center
        const at = (row * COLUMNS + col) * 2
        const dry = route.ground(s, u, land[0], shore, grade, bank, intro)
        const height = this.foregroundHeight(
          (bridge ? riverbed(dry, bridge.channel(s, u)) : dry) +
            (bore ? this.tunnelRise(bore, s, u, shore) : 0),
          s,
          u,
          grade,
          bore,
          strength,
        )
        data.heights[at] = height
        data.heights[at + 1] = u - shore
      }
    }
  }

  fill(index: number, portrait = false) {
    this.data.water = false
    this.terrain(index * SECTION)
    this.populate(index, portrait)
  }

  populate(index: number, portrait: boolean) {
    const { route, data, land } = this
    const origin = index * SECTION
    data.portrait = false
    data.counts.fill(0)
    data.lineCount = 0
    for (let mesh = 0; mesh < data.objects.length; mesh++)
      data.objects[mesh].fill(0)
    data.lines.fill(0)

    this.track(origin)
    this.structures(origin)

    let houses = 0
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 2; col++) {
        const cell = index * 2 + col
        const lane = row * 19 + 80
        const s = origin + col * 20 + 4 + 12 * hash(route.seed, cell, lane)
        const u = 14 + row * 35 + 24 * hash(route.seed, cell, lane + 1)
        route.sampleSurface(s, land)
        if (rollsIntoFarmland(land[4], route.seed, cell, lane)) continue
        const shore = route.shore(s, land[1])
        if (u > shore - 12 || !this.free(s, u, 9)) continue
        const grade = route.grade(s)
        const y = this.ground(s, u, shore, grade)
        const curve = route.curve(s)
        const z = u + curve
        const roll = hash(route.seed, cell, lane + 2)
        const suppress = !route.start && s > -37 && s < 235
        const endOfTown =
          !route.start && s >= -94 && s < -49 && row < 2 && col === 0
        const opening = route.opening(s) === 1
        const house =
          endOfTown ||
          (!suppress &&
            (opening || route.valley(land[0]) < 0.45 || u < 26) &&
            roll < land[2] * (row < 3 ? 0.65 : 0.73))
        if (house) {
          const building = land[2] > 0.88 && houses === 9 && row >= 3
          this.house(index, s, y, z, u, cell, lane, building)
          houses++
        }
        const copse = opening
          ? 1
          : smooth((groveNoise(route.seed, s, u, 63, 832) - 0.49) / 0.34) *
            (1 - route.valley(land[0])) *
            (1 - land[2] * 0.88)
        const garden =
          house && (opening || hash(route.seed, cell, lane + 12) < 0.76)
        if (garden || (!house && roll > 1 - land[3] * 0.88 * copse)) {
          this.tree(index, s + (house ? 8 : 0), u + (house ? 4 : 0), cell, lane)
          if (house && hash(route.seed, cell, lane + 14) < 0.4)
            this.tree(index, s - 8, u + 7, cell, lane + 7)
        }
      }
    }
    this.woodland(index, origin)
    this.hamlet(index, origin)
    this.foreground(index, origin)
    this.streetlight(index, origin)
    if (portrait) {
      data.portrait = true
      this.portraitForeground(index, origin)
    }
    this.eveningStreetlight(origin)
  }

  streetlight(index: number, origin: number) {
    const { route, land } = this
    const key = hash(route.seed, index, 321)
    const s = origin + 7 + 25 * key
    route.sampleSurface(s, land)
    const shore = route.shore(s, land[1])
    const coastal = shore < 46
    const inTown = land[2] > 0.5 && !coastal
    if (coastal ? wrap(index, 3) === 1 : key <= (land[2] - 0.29) * 0.64)
      this.lamp(
        origin,
        s,
        coastal ? 6.2 : 12.5,
        shore,
        coastal,
        inTown ? -1 : 0,
      )
  }

  private eveningStreetlight(origin: number) {
    const { route, land } = this
    // 道の奥の草地に置く。区間をまたいでも間隔は 66〜78m に収まる。
    const spacing = 72
    const offset = 71
    const jitter = 6
    const slot = Math.floor((origin - offset - jitter) / spacing) + 1
    const at = slot * spacing + offset + jitter * hash(route.seed, slot, 322)
    if (at < origin || at >= origin + SECTION) return
    route.sampleSurface(at, land)
    const inland = route.shore(at, land[1])
    if (land[2] > 0.5 && inland >= 46)
      this.lamp(origin, at, 45, inland, false, 1)
  }

  private lamp(
    origin: number,
    s: number,
    u: number,
    shore: number,
    coastal: boolean,
    evening: -1 | 0 | 1,
  ) {
    const { route, data } = this
    if (!this.free(s, u, 5)) return
    const x = s - origin
    const z = route.curve(s) + u
    const y = this.ground(s, u, shore, route.grade(s))
    const height = evening > 0 ? 8.1 : 5.5
    data.add(
      shape.box,
      x,
      y + height * 0.5,
      z,
      evening > 0 ? 0.32 : 0.24,
      height,
      evening > 0 ? 0.32 : 0.24,
      color.timber,
      0,
      material.lampPost,
      0,
      evening,
    )
    data.add(
      shape.box,
      x,
      y + height + 0.05,
      z,
      1.16,
      0.61,
      0.77,
      color.streetlight,
      0,
      material.lamp,
      0,
      evening,
    )
    data.add(
      shape.glow,
      x,
      y + height + 0.05,
      z + (evening > 0 ? 0.16 : -0.5),
      24,
      1,
      24,
      color.streetlight,
      0,
      material.lampGlow,
      0,
      evening,
    )
    if (coastal)
      data.add(
        shape.glow,
        x,
        SEA_LEVEL + 0.04,
        Math.max(28, shore + 17) + route.curve(s) + 215,
        3.5,
        1,
        430,
        color.streetlight,
        0,
        material.lampReflection,
        z,
        y,
      )
  }

  track(origin: number) {
    const { route, data } = this
    const center = route.curve(origin)
    const base = route.grade(origin)
    data.line(
      0,
      base + 1.6,
      center + 3.6,
      0,
      base + 10.9,
      center + 3.6,
      0.62,
      color.timber,
      1,
      1,
    )
    data.line(
      -1.82,
      base + 10.05,
      center + 2.92,
      1.82,
      base + 10.05,
      center + 2.92,
      0.4,
      color.timber,
      1,
      1,
    )
    for (let x = 0; x < SECTION; x += STEP) {
      const end = x + STEP
      const za = route.curve(origin + x)
      const zb = route.curve(origin + end)
      const ya = railHeight(route, origin + x)
      const yb = railHeight(route, origin + end)
      for (let side = -1; side <= 1; side += 2)
        data.line(
          x,
          ya,
          za + side * RAIL_HALF_GAUGE,
          end,
          yb,
          zb + side * RAIL_HALF_GAUGE,
          0.18,
          color.rail,
          1,
        )
      data.line(
        x,
        ya - 2.25 + wireHeight(x),
        za + 2.4,
        end,
        yb - 2.25 + wireHeight(end),
        zb + 2.4,
        0.105,
        color.timber,
        0.8,
      )
    }
  }

  private structures(origin: number) {
    const { route, data } = this
    const reach = route.at(origin + SECTION * 0.5)
    const bore = route.tunnelAt(origin + SECTION * 0.5, SECTION, reach)
    if (bore) {
      for (let side = 0; side <= 1; side++) {
        const s = side ? bore.end : bore.start
        if (s < origin || s >= origin + SECTION) continue
        const x = s - origin
        const y = railHeight(route, s)
        const z = route.curve(s)
        const angle = route.heading(s) + (side ? -0.62 : 0.62)
        const stone = bore.key < 0.55 ? 0xbab8b1 : 0xaaa8a2
        const span = 5.9 + bore.key * 0.6
        const inset = side ? -2.4 : 2.4
        for (let edge = -1; edge <= 1; edge += 2)
          data.add(
            shape.box,
            x - Math.sin(angle) * span * edge,
            y + 4.25,
            z + Math.cos(angle) * span * edge,
            3.4,
            10.1,
            3.2,
            stone,
            angle,
          )
        // 枠の後ろに暗い内壁を置く。列車は口の面を越えた分だけ隠れる。
        data.add(
          shape.box,
          x + inset * Math.cos(angle),
          y + 4.1,
          z + inset * Math.sin(angle),
          0.7,
          10.3,
          2 * span,
          0x2f3432,
          angle,
          material.bore,
        )
        data.add(
          shape.box,
          x,
          y + 9.75,
          z,
          3.5,
          2.35,
          2 * span + 3.2,
          stone,
          angle,
        )
      }
    }
    const bridge = reach.bridge
    if (!bridge.covers(origin + SECTION * 0.5, SECTION)) return
    const steel = 0x53656a
    const start = Math.max(origin, bridge.start)
    const end = Math.min(origin + SECTION, bridge.end)
    for (let a = start; a < end; a += STEP) {
      const b = Math.min(a + STEP, end)
      const middle = (a + b) * 0.5
      data.add(
        shape.box,
        middle - origin,
        railHeight(route, middle) - 0.82,
        route.curve(middle),
        (b - a) * 1.015,
        1.45,
        6.45,
        steel,
        route.heading(middle),
        material.railSolid,
        0,
        route.pitch(middle),
      )
    }
    const length = bridge.end - bridge.start
    const bays = length > 88 ? 4 : 3
    for (let i = 0; i < bays; i++) {
      const a =
        bridge.start +
        length *
          (i === 0
            ? 0
            : (i + (hash(route.seed, reach.number, 680 + i) - 0.5) * 0.44) /
              bays)
      const b =
        bridge.start +
        length *
          (i + 1 === bays
            ? 1
            : (i + 1 + (hash(route.seed, reach.number, 681 + i) - 0.5) * 0.44) /
              bays)
      if (a < origin || a >= origin + SECTION) continue
      const ya = railHeight(route, a)
      const yb = railHeight(route, b)
      const za = route.curve(a)
      const zb = route.curve(b)
      const top = 3.9 + bridge.key * 1.7
      for (let side = -1; side <= 1; side += 2) {
        const z = side * 3.1
        data.line(
          a - origin,
          ya + top,
          za + z,
          b - origin,
          yb + top,
          zb + z,
          0.38,
          steel,
          1,
          1,
        )
        data.line(
          a - origin,
          ya - 0.4,
          za + z,
          a - origin,
          ya + top,
          za + z,
          0.42,
          steel,
          1,
          1,
        )
        const rise = i % 2 === 0
        data.line(
          a - origin,
          ya + (rise ? -0.4 : top),
          za + z,
          b - origin,
          yb + (rise ? top : -0.4),
          zb + z,
          0.37,
          steel,
          1,
          1,
        )
        if (i === bays - 1)
          data.line(
            b - origin,
            yb - 0.4,
            zb + z,
            b - origin,
            yb + top,
            zb + z,
            0.42,
            steel,
            1,
            1,
          )
      }
      if (i > 0) {
        const h = Math.max(1.1, ya - SEA_LEVEL)
        data.add(
          shape.box,
          a - origin,
          SEA_LEVEL + h * 0.5 - 1.35,
          za,
          3.35,
          h + 1.05,
          6.7,
          0x817e72,
          route.heading(a),
        )
      }
    }
  }

  private woodland(index: number, origin: number) {
    const { route, land, data } = this
    if (route.opening(origin + SECTION * 0.5) === 1) {
      // 出だしの絵で見えている、奥の木立も残す。
      for (let row = 0; row < 8; row++) {
        const lane = 650 + row * 11
        const s = origin + 4 + 31 * hash(route.seed, index, lane)
        route.sampleSurface(s, land)
        if (
          hash(route.seed, index, lane + 1) <
          smooth((land[0] - 7) / 15) * land[3]
        )
          this.tree(
            index,
            s,
            265 + row * 32 + 29 * hash(route.seed, index, lane + 2),
            index,
            lane,
          )
      }
      return
    }
    const center = origin + SECTION * 0.5
    route.sampleSurface(center, land)
    if (route.valley(land[0]) === 0 && !route.tunnelAt(center, 65)) return
    for (let row = -7; row < 23; row++) {
      const distance =
        row < -1
          ? -31 + (row + 2) * 13
          : row === -1
            ? -9
            : 14 + row * 9 + Math.max(0, row - 8) ** 2 * 0.86
      const columns = row < 9 ? 4 : 3
      for (let col = 0; col < columns; col++) {
        const lane = 980 + (row + 7) * 32 + col * 7
        const s =
          origin +
          ((col + 0.06 + 0.88 * hash(route.seed, index, lane)) / columns) *
            SECTION
        const candidate =
          distance +
          (hash(route.seed, index, lane + 1) - 0.5) * (row < 9 ? 13 : 23)
        const key = hash(route.seed, index, lane + 4)
        const size = mix(6.9, 13.9, key) * (1 + Math.max(0, row - 6) * 0.043)
        // 線路のすぐ奥に生える木は、冠が線路の手前へ越えない位置にずらす。
        const u = row < 0 ? candidate : Math.max(candidate, 0.82 * size + 2)
        const reach = route.at(s)
        route.sampleSurface(s, land, reach)
        const shore = route.shore(s, land[1])
        if (
          u > shore - 9 ||
          (reach.bridge.covers(s, 120) && reach.bridge.channel(s, u) > -9)
        )
          continue
        const bore = route.tunnelAt(s, 45, reach)
        const rise = bore ? this.tunnelRise(bore, s, u, shore) : 0
        // 袖壁と線路の見通しを空け、山の上まで来たところから冠を重ねる。
        if (bore && Math.abs(u) < 24 && rise < 15) continue
        if (
          bore &&
          u > -55 &&
          u < 10 &&
          Math.min(Math.abs(s - bore.start), Math.abs(s - bore.end)) < 34
        )
          continue
        if (row === -1 && rise < 22) continue
        const intro = route.opening(s)
        const valley = route.valley(land[0]) * (1 - intro)
        const density =
          woodlandDensity(
            route.seed,
            s,
            u,
            Math.max(valley, smooth((rise - 2) / 12)),
          ) * (u < 0 ? mix(0.31, 0.92, smooth(rise / 14)) : 1)
        const crestTrees = smooth((rise - 12) / 20) * 0.59
        if (hash(route.seed, index, lane + 2) >= Math.max(density, crestTrees))
          continue
        const grade = route.grade(s, reach)
        const bank = route.bank(s, shore)
        const ground = route.ground(s, u, land[0], shore, grade, bank, intro)
        const y = this.foregroundHeight(
          ground + rise,
          s,
          u,
          grade,
          bore,
          foregroundStrength(route, s),
        )
        if (y < -4 && u < 0) continue
        const slope =
          (route.ground(s, u + 6, land[0], shore, grade, bank, intro) -
            ground +
            (bore ? this.tunnelRise(bore, s, u + 6, shore) - rise : 0)) /
          6
        const pointed =
          hash(route.seed, index, lane + 3) <
          0.18 +
            0.62 * smooth((y - 15) / 42) +
            0.17 * smooth((slope - 0.1) / 0.49)
        const tall = size * (pointed ? 1.36 : 0.86)
        const scale = this.treeScale(s, u, y, size, tall * 1.05)
        if (scale < 0.28) continue
        const width = size * scale
        const height = tall * scale
        const tint =
          color.trees[pointed ? 3 : key < 0.34 ? 0 : key < 0.82 ? 1 : 2]
        const z = u + route.curve(s, reach)
        const crown = data.add(
          shape.canopy,
          s - origin,
          y + height * (pointed ? 0.5 : 0.55),
          z,
          width * (pointed ? 0.83 : 1),
          height,
          width,
          tint,
          key * 6.28,
          material.canopy,
          key,
          Number(pointed),
        )
        if (crown && !pointed && Math.abs(u) < 64 && key < 0.27)
          data.add(
            shape.box,
            s - origin,
            y + height * 0.1,
            z,
            width * 0.075,
            height * 0.32,
            width * 0.07,
            color.timber,
            0,
            material.trunk,
          )
      }
    }
  }

  tree(
    index: number,
    s: number,
    u: number,
    cell: number,
    lane: number,
    shrub = false,
  ) {
    const { route, data, land } = this
    route.sampleSurface(s, land)
    const shore = route.shore(s, land[1])
    if (u > shore - 3 || !this.free(s, u, 4)) return
    const x = s - index * SECTION
    const z = u + route.curve(s)
    const y = this.ground(s, u, shore, route.grade(s))
    const type = Math.floor(hash(route.seed, cell, lane + 4) * 5)
    const key = hash(route.seed, cell, lane + 5)
    if (shrub) {
      const full = 3.4 + 3.15 * key
      const scale = this.treeScale(s, u, y, full, full * 0.68)
      if (scale < 0.28) return
      const size = full * scale
      data.add(
        shape.round,
        x,
        y + size * 0.18,
        z,
        size * 1.42,
        size,
        size,
        color.trees[type % 3],
        0,
        material.shrub,
        key,
      )
      data.add(
        shape.round,
        x + size * 0.48,
        y + size * 0.06,
        z - 0.9,
        size * 0.95,
        size * 0.66,
        size * 0.9,
        color.trees[(type + 1) % 3],
        0,
        material.shrub,
        key,
      )
      return
    }
    const full = 4.8 + (type % 3) * 2 + key * 1.1
    const scale = this.treeScale(s, u, y, full, full * 1.48)
    if (scale < 0.28) return
    const size = full * scale
    // 区間の上限まで葉が入った場合は、幹だけが残らないようにする。
    const crown = data.add(
      type < 3 ? shape.round : shape.pointed,
      x,
      y + size * 0.79,
      z,
      size * (type < 3 ? 0.92 : 0.64),
      size * (type < 3 ? 1.04 : 1.38),
      size * 0.9,
      color.trees[Math.min(type, 3)],
      key,
      material.foliage,
      key,
    )
    if (!crown) return
    data.add(
      shape.box,
      x,
      y + size * 0.19,
      z,
      size * 0.12,
      size * 0.53,
      size * 0.11,
      color.timber,
      0,
      material.trunk,
    )
  }

  house(
    index: number,
    s: number,
    y: number,
    z: number,
    u: number,
    cell: number,
    lane: number,
    building = false,
  ) {
    const { route, data } = this
    const x = s - index * SECTION
    const seed = route.seed
    const type = building
      ? 4
      : houseType(hash(seed, cell, lane + 6), regionalBias(seed, s, 222))
    const key = hash(seed, cell, lane + 7)
    const yaw = (hash(seed, cell, lane + 8) - 0.5) * 0.58
    const roofKey = hash(seed, cell, lane + 9)
    const w = 7.3 + type * 0.9 + key * 3.5
    const d = 5.8 + hash(seed, cell, lane + 10) * 4.3
    const h = (building ? 9.4 : type < 2 ? 3.9 : 5.55) + key * 1.45
    // 位相の異なる二組にして、同じ列で隣り合う壁色が重ならないようにする。
    const wall =
      color.walls[wrap(cell + rowParity(lane), 2) === 0 ? 1 : key < 0.5 ? 0 : 2]
    const roof = color.roofs[roofIndex(roofKey, regionalBias(seed, s, 221))]
    data.add(
      shape.box,
      x,
      y + h * 0.48,
      z,
      w,
      h,
      d,
      wall,
      yaw,
      type < 4 ? material.house : material.building,
      key,
      // GLSL で壁の階数と、窓から線路までの距離を読む。
      type < 2 ? -u : u,
    )
    data.add(
      type >= 4 ? shape.box : type < 2 ? shape.roof : shape.hip,
      x,
      y + h + (type >= 4 ? 0.12 : 1.1),
      z,
      type === 1 ? d + 0.95 : w + 1.15,
      type >= 4 ? 0.48 : 2.35 + key * (type + 1) * 0.45,
      type === 1 ? w + 1.15 : d + 0.95,
      roof,
      yaw + (type === 1 ? Math.PI / 2 : 0),
      material.roof,
    )
    if (type === 2)
      data.add(shape.box, x + 2, y + h + 2.8, z + 1.2, 0.85, 2.6, 0.8, wall)
    if (type === 3)
      data.add(
        shape.box,
        x + w * 0.47,
        y + 1.55,
        z - 1,
        4.5,
        3.3,
        4.2,
        wall,
        yaw,
      )
  }

  // 田の集落は三つの区間で一組にし、区間を再生成しても隣り方を保つ。
  private hamletRow(group: number) {
    return 37 + 30 * Math.floor(hash(this.route.seed, group, 330) * 4)
  }

  private hamlet(index: number, origin: number) {
    const { route, land } = this
    const group = Math.floor(index / 3)
    const slot = index - group * 3
    if (slot === 2) return
    const s = group * 3 * SECTION + 32
    const u = this.hamletRow(group)
    route.sampleSurface(s, land)
    const shore = route.shore(s, land[1])
    if (land[4] < 0.44 || u + 17 > shore) return
    const count = 3 + Math.floor(hash(route.seed, group, 331) * 4)
    for (let i = 0; i < count; i++) {
      if (i % 2 !== slot) continue
      const lane = 334 + i * 23
      const x = origin + (slot === 0 ? 29 : 6) + (i > 3 ? 8 : 0)
      const row = u + (i < 2 ? -9 : i < 4 ? 7 : 16)
      if (!this.free(x, row, 9)) continue
      const z = route.curve(x) + row
      const y = this.ground(x, row, shore, route.grade(x))
      this.house(index, x, y, z, row, group, lane)
      this.tree(index, x + (slot === 0 ? -10 : 10), row + 3, group, lane)
    }
  }

  // 縦画面で見える、いつもの茂みより手前の草地にだけ植える。
  private portraitForeground(index: number, origin: number) {
    for (let row = 0; row < 3; row++) {
      const lane = 460 + row * 17
      const s = origin + 5 + 30 * hash(this.route.seed, index, lane)
      const u = -143 - row * 65 - 45 * hash(this.route.seed, index, lane + 1)
      if (
        this.route.opening(s) === 1 ||
        groveNoise(this.route.seed, s, u, 51, 832) > 0.54
      )
        this.tree(index, s, u, index, lane, true)
    }
    const lane = 524
    const s = origin + 12 + 17 * hash(this.route.seed, index, lane)
    const u = -173 - 116 * hash(this.route.seed, index, lane + 1)
    if (
      this.route.opening(s) === 1
        ? wrap(index, 2) === 0
        : groveNoise(this.route.seed, s, u, 65, 832) > 0.67
    )
      this.tree(index, s, u, index, lane)
  }

  foreground(index: number, origin: number) {
    const { route, data, land } = this
    const grove = Math.floor(origin / 150) + 1
    const tree = grove * 150 - 24 + 11 * hash(route.seed, grove, 218)
    if (tree >= origin && tree < origin + SECTION) {
      route.sampleSurface(tree, land)
      const u = -81 - 17 * hash(route.seed, grove, 219)
      if (land[4] < 0.44 && route.opening(tree) === 1)
        this.tree(index, tree, u, grove, 218)
    }
    for (let row = 0; row < 5; row++) {
      const lane = 220 + row * 17
      const s = origin + 4 + 32 * hash(route.seed, index, lane)
      const u = -23 - row * 23 - hash(route.seed, index, lane + 1) * 16
      route.sampleSurface(s, land)
      const chance =
        route.opening(s) === 1
          ? row === 0
            ? 1
            : 0.21 + land[3] * 0.38
          : smooth((groveNoise(route.seed, s, u, 47, 832) - 0.36) / 0.29) *
            (0.55 + land[3] * 0.44) *
            (1 - land[2] * 0.77)
      if (land[4] < 0.44 && hash(route.seed, index, lane + 2) < chance)
        this.tree(index, s, u, index, lane, true)
    }

    // 区画を区間の端にそろえず、間の草地をあぜとして残す。
    for (let row = -2; row < 5; row++) {
      if (row === 0) continue
      const lane = row + 270
      const key = hash(route.seed, index, lane)
      const s = origin + 19 + key * 6
      const u = row * 30 + 4 + key * 4
      route.sampleSurface(s, land)
      const curve = route.curve(s)
      const shore = route.shore(s, land[1])
      if (
        !this.free(s, u, 26) ||
        land[4] < 0.18 ||
        u + 18 > shore ||
        key > land[4] + 0.12
      )
        continue
      if (
        wrap(index, 3) < 2 &&
        Math.abs(u - this.hamletRow(Math.floor(index / 3))) < 31
      )
        continue
      const w = 30 + key * 6
      const d = 22 + key * 5
      // 地形と同じ式で高さを読む。板は GPU 側で四隅を地面に沿わせる。
      const kind = key < 0.35 ? material.wetField : material.rice
      data.add(
        shape.field,
        s - origin,
        0,
        curve + u,
        w,
        1,
        d,
        key > 0.72 ? color.field : color.rice,
        (key - 0.5) * 0.16,
        kind,
        key,
      )
    }
    const s = origin + 20
    route.sampleSurface(s, land)
    const shore = route.shore(s, land[1])
    const center = route.curve(s)
    if (land[2] > 0.48 || land[4] > 0.52) {
      const at = land[4] > 0.52 ? 18.5 : 29
      if (at < shore - 4 && this.free(s, at, 26))
        data.add(
          shape.field,
          20,
          0,
          center + at,
          40.3,
          1,
          2.5,
          color.road,
          route.heading(s),
          material.road,
        )
    }
  }
}

const rowParity = (lane: number) => Math.floor((lane - 80) / 19)
const rollsIntoFarmland = (
  farmland: number,
  seed: number,
  cell: number,
  lane: number,
) => hash(seed, cell, lane + 15) < smooth(farmland / 0.44)
