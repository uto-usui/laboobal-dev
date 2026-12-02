import { color, smooth, wrap } from './palette.ts'

export const SECTION = 40
export const RING = 36
export const STEP = 5
export const COLUMNS = SECTION / STEP + 1
export const SEA_LEVEL = -1.4
export const TERRAIN_FAR = 1420

export const scenes = ['town', 'seaside', 'farmland', 'meadow'] as const
export type SceneName = (typeof scenes)[number]

// 標高、水の近さ、人の密度、木の密度。
const land = [
  [1.4, 0.15, 0.94, 0.5],
  [0.1, 0.98, 0.07, 0.25],
  [2.6, 0.08, 0.24, 0.46],
  [3.8, 0.03, 0.035, 0.16],
]
const permutations = [
  '0123',
  '0132',
  '0213',
  '0231',
  '0312',
  '0321',
  '1023',
  '1032',
  '1203',
  '1230',
  '1302',
  '1320',
  '2013',
  '2031',
  '2103',
  '2130',
  '2301',
  '2310',
  '3012',
  '3021',
  '3102',
  '3120',
  '3201',
  '3210',
]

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

const BOOK = 5800
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const OPENING_LIMIT = 300

export class Route {
  readonly first: number
  readonly offset: number
  readonly seed: number
  readonly start: SceneName | undefined

  constructor(seed: number, start: SceneName | undefined) {
    this.seed = seed
    this.start = start
    this.first = start ? scenes.indexOf(start) : 1
    this.offset = start ? 500 : 225
  }

  order(book: number): string {
    if (book === 0)
      return permutations[
        this.first * 6 + Math.floor(hash(this.seed, 0, 6) * 6)
      ]
    let raw = permutations[Math.floor(hash(this.seed, book, 6) * 24)]
    if (book === -1 && Number(raw[3]) === this.first)
      raw = permutations[this.swapIndex(raw, 2)]
    const previousLast =
      book === 1
        ? this.order(0)[3]
        : permutations[Math.floor(hash(this.seed, book - 1, 6) * 24)][3]
    // 前の組の末尾と重なれば最初の二つを入れ替える。末尾は変えない。
    return raw[0] === previousLast ? permutations[this.swapIndex(raw, 0)] : raw
  }

  private swapIndex(order: string, at: number) {
    let i = 0
    while (
      permutations[i][at] !== order[at + 1] ||
      permutations[i][at + 1] !== order[at] ||
      permutations[i][2 - at] !== order[2 - at]
    )
      i++
    return i
  }

  split(book: number, pair: number) {
    // 二場面ずつ長さを分け合う。片方の場面の生成に、前の場面の状態が要らない。
    return 700 + 1500 * hash(this.seed, book, 15 + pair)
  }

  locate(s: number, result: Float64Array) {
    const x = s + this.offset
    const book = Math.floor(x / BOOK)
    const within = x - book * BOOK
    const pair = within >= BOOK / 2 ? 1 : 0
    const middle = this.split(book, pair)
    const inPair = within - (pair * BOOK) / 2
    const second = inPair >= middle
    const index = pair * 2 + Number(second)
    const order = this.order(book)
    result[0] = Number(order[index])
    result[1] = Number(index === 0 ? this.order(book - 1)[3] : order[index - 1])
    result[2] =
      book * BOOK - this.offset + (pair * BOOK) / 2 + (second ? middle : 0)
    result[3] = second ? BOOK / 2 - middle : middle
    result[4] = 250 + 200 * hash(this.seed, book, 21 + index)
    result[5] = book * 4 + index
  }

  sample(s: number, out: Float64Array, scene: Float64Array) {
    this.locate(s, scene)
    const next = land[scene[0]]
    const before = land[scene[1]]
    const t =
      !this.start && scene[5] === 0 ? 1 : smooth((s - scene[2]) / scene[4])
    for (let i = 0; i < 4; i++) out[i] = mix(before[i], next[i], t)
    out[4] = mix(Number(scene[1] === 2), Number(scene[0] === 2), t)
    // 出だしの海岸線は種を替えても同じ場所に来る。逆向きに送るときも町の奥でつなぐ。
    if (!this.start && s > -720 && s <= OPENING_LIMIT) {
      const opening = smooth((s + 215) / 322)
      const intoTown = smooth((s + 720) / 350)
      for (let i = 0; i < 4; i++)
        out[i] = mix(out[i], mix(land[0][i], land[1][i], opening), intoTown)
      out[4] *= 1 - intoTown
    }
  }

  curve(s: number) {
    return (
      this.landNoise(s, 205, 43) * 28 -
      14 +
      (this.landNoise(s, 82, 44) - 0.5) * 4
    )
  }

  grade(s: number) {
    return (
      (this.landNoise(s, 250, 41) - 0.5) * 2.6 +
      (this.landNoise(s, 95, 42) - 0.5) * 0.45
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

  shore(s: number, water: number) {
    const coast =
      13 +
      180 * (1 - smooth((water - 0.33) / 0.63)) +
      627 * (1 - smooth((water - 0.15) / 0.4))
    const opening = this.start
      ? 0
      : smooth((s + 640) / 360) * (1 - smooth((s - 225) / 190))
    const headland = 13 + 158 * (1 - smooth((s + 260) / 450))
    return (
      mix(coast, headland, opening) + (this.landNoise(s, 71, 19) - 0.5) * 10
    )
  }

  bank(s: number, shore: number) {
    const opening = this.start
      ? 0
      : smooth((s + 320) / 110) * (1 - smooth((s - 230) / 200))
    return Math.max(smooth((590 - shore) / 486), opening * 0.86)
  }

  ground(
    s: number,
    u: number,
    altitude: number,
    shore: number,
    grade: number,
    bank = this.bank(s, shore),
  ) {
    const far = smooth((Math.abs(u) - 5) / 60)
    const swell = (this.landNoise(s + u * 1.06, 81, 51, s) - 0.5) * 6
    const cut = bank * 2.5 * (1 - smooth((u + 9) / 5.8)) * smooth((u + 44) / 19)
    // 車輪の隙間まで海が入り込まないよう、海側にも草の路肩を残す。
    const verge =
      bank * 3.05 * smooth((u - 2.6) / 1.8) * (1 - smooth((u - 6.1) / 5.3))
    const dry = grade + far * (altitude + swell) - cut + verge
    return mix(SEA_LEVEL, dry, smooth((shore - u) / 7 + 0.16))
  }

  heading(s: number) {
    return Math.atan2(this.curve(s + 1) - this.curve(s - 1), 2)
  }

  targetSpeed(people: number) {
    return 15 - 4 * smooth((people - 0.34) / 0.58)
  }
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
export const HEIGHT_ROWS = 49
export const TERRAIN_STRIDE = 7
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
}
export const capacities = [48, 29, 12, 12, 8, 8, 2]
export const portraitCapacities = [1, 7, 1, 0, 0, 0, 0]
const eveningLampCapacities = [2, 0, 0, 0, 0, 0, 1]
export const instanceCapacities = capacities.map(
  (size, mesh) => size + portraitCapacities[mesh] + eveningLampCapacities[mesh],
)
export const LINE_CAPACITY = 37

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
      return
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

export const railHeight = (route: Route, s: number) => route.grade(s) + 2.25
const wireHeight = (x: number) =>
  10.1 - 1.65 * 4 * (x / SECTION) * (1 - x / SECTION)

export class SectionGenerator {
  readonly data = new SectionData()
  readonly scene = new Float64Array(6)
  readonly land = new Float64Array(5)

  readonly route: Route

  constructor(route: Route) {
    this.route = route
  }

  terrain(origin: number) {
    const { route, land, scene, data } = this
    for (let col = 0; col < COLUMNS; col++) {
      const x = col * STEP
      const s = origin + x
      route.sample(s, land, scene)
      const center = route.curve(s)
      const grade = route.grade(s)
      const shore = route.shore(s, land[1])
      const bank = route.bank(s, shore)
      for (let row = 0; row < rows.length; row++) {
        const u = rows[row]
        const at = (col * rows.length + row) * TERRAIN_STRIDE
        const dry = route.ground(s, u, land[0], shore, grade, bank)
        const bed =
          1 -
          mix(
            smooth((Math.abs(u) - 2.55) / 2.15),
            smooth((Math.abs(u) - 2.68) / 0.66),
            bank,
          )
        data.terrain[at] = x
        data.terrain[at + 1] = mix(dry, grade + 2.04, bed)
        data.terrain[at + 2] = center + u
        data.terrain[at + 3] = u - shore
        data.terrain[at + 4] = u
        data.terrain[at + 5] = land[4]
        data.terrain[at + 6] = bank
      }
      for (let row = 0; row < HEIGHT_ROWS; row++) {
        const z = HEIGHT_START + row * HEIGHT_STEP
        const u = z - center
        const at = (row * COLUMNS + col) * 2
        data.heights[at] = route.ground(s, u, land[0], shore, grade, bank)
        data.heights[at + 1] = z - center - shore
      }
    }
  }

  fill(index: number, portrait = false) {
    const { route, data, land, scene } = this
    const origin = index * SECTION
    data.portrait = false
    data.counts.fill(0)
    data.lineCount = 0
    for (let mesh = 0; mesh < data.objects.length; mesh++)
      data.objects[mesh].fill(0)
    data.lines.fill(0)

    this.terrain(origin)
    this.track(origin)

    let houses = 0
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 2; col++) {
        const cell = index * 2 + col
        const lane = row * 19 + 80
        const s = origin + col * 20 + 4 + 12 * hash(route.seed, cell, lane)
        const u = 14 + row * 35 + 24 * hash(route.seed, cell, lane + 1)
        route.sample(s, land, scene)
        if (rollsIntoFarmland(land[4], route.seed, cell, lane)) continue
        const shore = route.shore(s, land[1])
        if (u > shore - 12) continue
        const grade = route.grade(s)
        const y = route.ground(s, u, land[0], shore, grade)
        const curve = route.curve(s)
        const z = u + curve
        const roll = hash(route.seed, cell, lane + 2)
        const suppress = !route.start && s > -37 && s < 235
        const endOfTown =
          !route.start && s >= -94 && s < -49 && row < 2 && col === 0
        const house =
          endOfTown || (!suppress && roll < land[2] * (row < 3 ? 0.65 : 0.73))
        if (house) {
          const building = land[2] > 0.88 && houses === 9 && row >= 3
          this.house(index, s, y, z, u, cell, lane, building)
          houses++
        }
        if (house || roll > 1 - land[3] * 0.88) {
          this.tree(index, s + (house ? 8 : 0), u + (house ? 4 : 0), cell, lane)
          if (house && hash(route.seed, cell, lane + 14) < 0.4)
            this.tree(index, s - 8, u + 7, cell, lane + 7)
        }
      }
    }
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
    const { route, land, scene } = this
    const key = hash(route.seed, index, 321)
    const s = origin + 7 + 25 * key
    route.sample(s, land, scene)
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
    const { route, land, scene } = this
    // 道の奥の草地に置く。区間をまたいでも間隔は 66〜78m に収まる。
    const spacing = 72
    const offset = 71
    const jitter = 6
    const slot = Math.floor((origin - offset - jitter) / spacing) + 1
    const at = slot * spacing + offset + jitter * hash(route.seed, slot, 322)
    if (at < origin || at >= origin + SECTION) return
    route.sample(at, land, scene)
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
    const { route, land, data } = this
    const x = s - origin
    const z = route.curve(s) + u
    const y = route.ground(s, u, land[0], shore, route.grade(s))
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
          za + side * 1.08,
          end,
          yb,
          zb + side * 1.08,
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

  tree(
    index: number,
    s: number,
    u: number,
    cell: number,
    lane: number,
    shrub = false,
  ) {
    const { route, data, land, scene } = this
    route.sample(s, land, scene)
    const shore = route.shore(s, land[1])
    if (u > shore - 3) return
    const x = s - index * SECTION
    const z = u + route.curve(s)
    const y = route.ground(s, u, land[0], shore, route.grade(s))
    const type = Math.floor(hash(route.seed, cell, lane + 4) * 5)
    const key = hash(route.seed, cell, lane + 5)
    if (shrub) {
      const size = 3.4 + 3.15 * key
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
    const size = 4.8 + (type % 3) * 2 + key * 1.1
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
    data.add(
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
    const type = building ? 4 : Math.floor(hash(seed, cell, lane + 6) * 4)
    const key = hash(seed, cell, lane + 7)
    const yaw = (hash(seed, cell, lane + 8) - 0.5) * 0.58
    const roofKey = hash(seed, cell, lane + 9)
    const w = 7.3 + type * 0.9 + key * 3.5
    const d = 5.8 + hash(seed, cell, lane + 10) * 4.3
    const h = (building ? 9.4 : type < 2 ? 3.9 : 5.55) + key * 1.45
    // 位相の異なる二組にして、同じ列で隣り合う壁色が重ならないようにする。
    const wall =
      color.walls[wrap(cell + rowParity(lane), 2) === 0 ? 1 : key < 0.5 ? 0 : 2]
    const roof =
      color.roofs[
        roofKey < 1 / 12 ? 3 : roofKey < 0.19 ? 0 : roofKey < 0.65 ? 1 : 2
      ]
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
    const { route, land, scene } = this
    const group = Math.floor(index / 3)
    const slot = index - group * 3
    if (slot === 2) return
    const s = group * 3 * SECTION + 32
    const u = this.hamletRow(group)
    route.sample(s, land, scene)
    const shore = route.shore(s, land[1])
    if (land[4] < 0.44 || u + 17 > shore) return
    const count = 3 + Math.floor(hash(route.seed, group, 331) * 4)
    for (let i = 0; i < count; i++) {
      if (i % 2 !== slot) continue
      const lane = 334 + i * 23
      const x = origin + (slot === 0 ? 29 : 6) + (i > 3 ? 8 : 0)
      const row = u + (i < 2 ? -9 : i < 4 ? 7 : 16)
      const z = route.curve(x) + row
      const y = route.ground(x, row, land[0], shore, route.grade(x))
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
      this.tree(index, s, u, index, lane, true)
    }
    if (wrap(index, 2) === 0) {
      const lane = 524
      const s = origin + 12 + 17 * hash(this.route.seed, index, lane)
      const u = -173 - 116 * hash(this.route.seed, index, lane + 1)
      this.tree(index, s, u, index, lane)
    }
  }

  foreground(index: number, origin: number) {
    const { route, data, land, scene } = this
    const grove = Math.floor(origin / 150) + 1
    const tree = grove * 150 - 24 + 11 * hash(route.seed, grove, 218)
    if (tree >= origin && tree < origin + SECTION) {
      route.sample(tree, land, scene)
      if (land[4] < 0.44)
        this.tree(
          index,
          tree,
          -81 - 17 * hash(route.seed, grove, 219),
          grove,
          218,
        )
    }
    for (let row = 0; row < 5; row++) {
      const lane = 220 + row * 17
      const s = origin + 4 + 32 * hash(route.seed, index, lane)
      const u = -23 - row * 23 - hash(route.seed, index, lane + 1) * 16
      route.sample(s, land, scene)
      if (
        (row === 0 && land[4] < 0.44) ||
        (land[4] < 0.44 &&
          hash(route.seed, index, lane + 2) < 0.21 + land[3] * 0.38)
      )
        this.tree(index, s, u, index, lane, true)
    }

    // 区画を区間の端にそろえず、間の草地をあぜとして残す。
    for (let row = -2; row < 5; row++) {
      if (row === 0) continue
      const lane = row + 270
      const key = hash(route.seed, index, lane)
      const s = origin + 19 + key * 6
      const u = row * 30 + 4 + key * 4
      route.sample(s, land, scene)
      const curve = route.curve(s)
      const shore = route.shore(s, land[1])
      if (land[4] < 0.18 || u + 18 > shore || key > land[4] + 0.12) continue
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
    route.sample(s, land, scene)
    const shore = route.shore(s, land[1])
    const center = route.curve(s)
    if (land[2] > 0.48 || land[4] > 0.52) {
      const at = land[4] > 0.52 ? 18.5 : 29
      if (at < shore - 4)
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

export const BIRD_SPACING = 720
export const birdAt = (seed: number, cell: number) =>
  cell * BIRD_SPACING + (hash(seed, cell, 391) - 0.5) * 280
