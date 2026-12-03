import assert from 'node:assert/strict'
import { EventActors } from '../src/demos/nagame-train/event-actors.ts'
import {
  CLOUD,
  DEER,
  eventKinds,
  eventLayer,
  eventPhase,
  Events,
  EVENT_SPEED,
  FIREWORKS,
  isStation,
  PERCHED,
  previewScene,
  rideDay,
  stationSpeed,
  STOP,
  strongClear,
  strongMoments,
  WHALE,
} from '../src/demos/nagame-train/events.ts'
import {
  color,
  DAY_DISTANCE,
  lightAt,
  smooth,
  timeOfDay,
} from '../src/demos/nagame-train/palette.ts'
import {
  houseType,
  regionalBias,
  roofIndex,
} from '../src/demos/nagame-train/region.ts'
import { REGION_DISTANCE } from '../src/demos/nagame-train/route.ts'
import { TrainChange } from '../src/demos/nagame-train/train-change.ts'
import {
  accentSafeTint,
  BODY_CENTER,
  BODY_HEIGHT,
  BODY_WIDTH,
  bodyFloor,
  carCount,
  carOffset,
  halfLength,
  trainEdge,
  trainHome,
  trainIndex,
  trains,
} from '../src/demos/nagame-train/trains.ts'
import {
  ACCELERATION,
  DWELL,
  noseOffset,
  opposingNose,
  StationStop,
  STOP_DISTANCE,
  STOP_FRAMING,
  STOP_NOSE,
  STOP_RUN,
  stopFraming,
  stopPoint,
  stopSpeed,
  stoppedTrainCenter,
  stopTime,
} from '../src/demos/nagame-train/station-stop.ts'
import { Stance } from '../src/demos/nagame-train/stance.ts'
import { View } from '../src/demos/nagame-train/view.ts'
import {
  cloudAt,
  rainbowLight,
  weatherAt,
  WEATHER_DISTANCE,
  weatherEdge,
  weatherTransition,
} from '../src/demos/nagame-train/weather.ts'
import {
  COLUMNS,
  INSTANCE_STRIDE,
  material,
  railHeight,
  Route,
  rows,
  scenes,
  SECTION,
  SectionGenerator,
  shape,
  STEP,
  TERRAIN_STRIDE,
} from '../src/demos/nagame-train/world.ts'

const seeds = [0, 1, 42, 117, 65537, 0xffffffff]
const starts = [undefined, ...scenes]
const land = new Float64Array(5)
let sections = 0
let transitions = 0

function snapshot(data) {
  return [
    data.terrain.slice(),
    data.heights.slice(),
    data.lines.slice(),
    data.counts.slice(),
    data.lineCount,
    data.water,
    ...data.objects.map((objects) => objects.slice()),
  ]
}

for (const seed of seeds) {
  for (const start of starts) {
    const route = new Route(seed, start)
    const generator = new SectionGenerator(route)
    const independent = new SectionGenerator(new Route(seed, start))
    for (const index of [-58, -3, -1, 0, 1, 17, 145, 6250, 2 ** 32 + 17]) {
      generator.fill(index)
      const first = snapshot(generator.data)
      generator.fill(index + 1)
      const rowSize = first[0].length / COLUMNS
      const left = first[0].subarray(-rowSize)
      const right = generator.data.terrain.subarray(0, rowSize)
      for (let at = 0; at < rowSize; at += TERRAIN_STRIDE) {
        assert.equal(left[at], SECTION)
        assert.equal(right[at], 0)
        assert.deepEqual(
          left.subarray(at + 1, at + TERRAIN_STRIDE),
          right.subarray(at + 1, at + TERRAIN_STRIDE),
        )
      }
      independent.fill(index)
      assert.deepEqual(snapshot(independent.data), first)
      sections++
    }

    let s = -20_000
    let reach = route.at(s)
    let last = reach.scene
    s = reach.end + 0.01
    for (let i = 0; i < 200; i++) {
      reach = route.at(s)
      assert.notEqual(reach.scene, last)
      assert.ok(reach.length >= 700 - 1e-8 && reach.length <= 2200 + 1e-8)
      assert.ok(reach.blend >= 250 && reach.blend <= 450)
      s = reach.end + 0.01
      last = reach.scene
      transitions++
    }
    if (start) assert.equal(scenes[route.at(0).scene], start)
  }
}

console.log(
  `区間の再生成と継ぎ目 ${sections} 件、場面の切り替え ${transitions} 件`,
)

const opening = new Route(42, undefined)
const sheet = new Float64Array(5)
for (const distance of [0, 80, 160, 239, 300]) {
  opening.sample(distance, sheet)
  for (const seed of seeds) {
    new Route(seed, undefined).sample(distance, land)
    assert.deepEqual(land, sheet)
  }
}

const view = new View()
function project(x, y, z) {
  const m = view.matrix
  const local = x - view.x
  const w = m[3] * local + m[7] * y + m[11] * z + m[15]
  const screenX = (m[0] * local + m[8] * z + m[12]) / w
  const screenY = (m[1] * local + m[5] * y + m[9] * z + m[13]) / w
  return [(1 + screenX) / 2, (1 - screenY) / 2]
}

let projections = 0
for (const [width, height] of [
  [480, 300],
  [360, 450],
  [340, 450],
  [390, 844],
]) {
  view.width = width
  view.height = height
  const y = railHeight(opening, 0)
  const z = opening.curve(0)
  for (const yaw of [0, -Math.PI / 60, Math.PI / 60]) {
    for (const lag of [0, -5.2, 5.2]) {
      view.update(lag, y, z, 0, yaw, 0.54, 0, 1)
      view.keepHeadInView(
        30.15,
        railHeight(opening, 20.1) + 7.32,
        opening.curve(20.1) - 5.1,
      )
      const [head] = project(
        29.8,
        railHeight(opening, 20.1) + 4.1,
        opening.curve(20.1),
      )
      assert.ok(head <= 0.62)
      if (width === 480 && yaw === 0 && lag === 0) {
        const [tail] = project(
          -29.8,
          railHeight(opening, -20.1) + 4.1,
          opening.curve(-20.1),
        )
        const [, rail] = project(0, y, z)
        assert.ok(head - tail >= 0.26 && head - tail <= 0.3)
        assert.ok(rail >= 0.68 && rail <= 0.7)
        console.log(
          `480×300 の投影で電車の幅 ${((head - tail) * 100).toFixed(1)}%、線路の高さ ${(rail * 100).toFixed(1)}%`,
        )
      }
      projections++
    }
  }
}
console.log(`出だしの土地 ${5 * seeds.length} 件、先頭の投影 ${projections} 件`)

const formations = [
  [3, 60],
  [2, 36],
  [1, 22],
  [4, 80],
  [3, 60],
]
const compact = [
  [2, 40],
  [2, 36],
  [1, 22],
  [2, 40],
  [2, 40],
]
assert.equal(carCount(trains[0], 480, true), 3)
assert.equal(trainIndex(null), 0)
for (const invalid of ['', '0', '02', '6', '2.5', 'train'])
  assert.equal(trainIndex(invalid), 0)
for (let i = 0; i < trains.length; i++)
  assert.equal(trainIndex(String(i + 1)), i)

let trainProjections = 0
let foremost = 0
for (const [width, height] of [
  [1280, 800],
  [340, 450],
  [390, 844],
]) {
  view.width = width
  view.height = height
  const expected = width < 520 ? compact : formations
  for (const [i, train] of trains.entries()) {
    const count = carCount(train, width)
    assert.deepEqual([count, count * train.carLength], expected[i])
    assert.ok(Math.abs(2 * halfLength(train, count) - expected[i][1]) < 0.6)
    for (const seed of seeds) {
      const bend = new Route(seed, 'valley')
      const midpoint = bend.at(0).curve.start + bend.at(0).curve.length / 2
      for (const [route, s, middle] of [
        [opening, 0, 0],
        [bend, midpoint, 1],
      ]) {
        for (const yaw of [0, -Math.PI / 60, Math.PI / 60]) {
          for (const lag of [0, -2.2, 2.2]) {
            const y = railHeight(route, s)
            const z = route.curve(s)
            view.update(s + lag, y, z, 0, yaw, 0.54, 0, 1, middle)
            const center = trainHome(view, route, s, lag, train, count)
            const head = trainEdge(view, route, center, train, count, 1)
            const tail = trainEdge(view, route, center, train, count, -1)
            assert.ok(
              head <= 0.62,
              `${train.name} ${width}×${height} head=${head}`,
            )
            assert.ok(tail > 0)
            foremost = Math.max(foremost, head)
            if (width === 1280 && s === 0 && yaw === 0 && lag === 0) {
              assert.ok(Math.abs(head - tail - expected[i][1] / 215) < 0.02)
              assert.ok(
                Math.abs((head + tail) * 0.5 - (i === 3 ? 0.435 : 0.46)) <
                  0.012,
              )
            }
            trainProjections++
          }
        }
      }
    }
  }
}
console.log(
  `編成 ${formations.map(([cars, meters]) => `${cars}両 ${meters}m`).join(' / ')}、縦長 ${compact.map(([cars, meters]) => `${cars}両 ${meters}m`).join(' / ')}、先頭最大 ${(foremost * 100).toFixed(2)}%（${trainProjections} 件）`,
)

const floor = new Float32Array(3)
let paintFloors = 0
for (const train of trains) {
  for (const [phase, expected] of [
    [timeOfDay.dusk, [233, 220, 200]],
    [timeOfDay.evening, [207, 200, 200]],
    [timeOfDay.night, [185, 180, 184]],
  ]) {
    bodyFloor(phase, floor)
    assert.deepEqual(
      Array.from(floor, (value) => Math.round(value * 255)),
      expected,
      train.name,
    )
    paintFloors++
  }
}
console.log(
  `車体色の下限 夕 #E9DCC8、宵 #CFC8C8、夜 #B9B4B8（${paintFloors} 件）`,
)

const change = new TrainChange(0)
change.choose(1, false, opening, 0, 30, 18, 300)
assert.equal(change.mode, 'depart')
assert.equal(change.displacement(150), 0)
change.advance(1, 0, 30, 18)
assert.equal(change.displacement(150), 3)
change.choose(4, false, opening, 0, 30, 30, 300)
change.advance(11, 0, 30, 30)
assert.equal(change.mode, 'empty')
assert.equal(change.visibility, 0)
change.choose(3, false, opening, 0, 30, 40, 300)
change.advance(2.5, 0, 30, 40)
assert.equal(change.mode, 'arrive')
assert.equal(change.active, 3)
assert.ok(Math.abs(change.displacement(150) + 150) < 1e-10)
change.choose(4, false, opening, 0, 40, 30, 300)
change.advance(0.1, 0, 40, 30)
assert.equal(change.active, 4)
change.advance(10.4, 0, 30, 30)
assert.equal(change.mode, 'home')

const tunnelRoute = new Route(42, 'tunnel')
const { start: entrance, end: exit, middle } = tunnelRoute.at(0).tunnel
change.choose(3, false, tunnelRoute, entrance - 310, 30, 40, 300)
assert.equal(change.mode, 'tunnel')
change.advance(1, entrance + 35, 30, 40)
assert.equal(change.active, 4)
change.advance(1, middle, 30, 40)
assert.equal(change.active, 3)
change.advance(1, exit, 40, 40)
assert.equal(change.mode, 'home')
change.choose(2, true, opening, 0, 40, 11, 0)
change.advance(0.1, 0, 40, 11)
assert.equal(change.active, 3)
assert.equal(change.visibility, 0.5)
change.advance(0.1, 0, 40, 11)
assert.equal(change.active, 2)
assert.equal(change.visibility, 0)
change.advance(0.2, 0, 11, 11)
assert.equal(change.mode, 'home')
assert.equal(change.visibility, 1)
console.log(
  '切り替え 見送り 12 秒、線路のみ 2.5 秒、入線 10.5 秒、トンネル内、動きを減らす設定 0.4 秒',
)

const shores = [-260, -110, 0, 90, 190].map((distance) => {
  opening.sample(distance, land)
  return opening.shore(distance, land[1])
})
assert.ok(shores.every((shore, i) => i === 0 || shore < shores[i - 1]))

for (const seed of seeds) {
  const farm = new SectionGenerator(new Route(seed, 'farmland'))
  let houses = 0
  for (const index of [0, 1, 2]) {
    farm.fill(index)
    const boxes = farm.data.objects[shape.box]
    let count = 0
    for (let i = 0; i < farm.data.counts[shape.box]; i++) {
      const kind = boxes[i * INSTANCE_STRIDE + 10]
      assert.notEqual(kind, material.building)
      if (kind === material.house) count++
    }
    if (index === 2) assert.equal(count, 0)
    houses += count
  }
  assert.ok(houses >= 3 && houses <= 6)
}
console.log(
  `海岸線の幅 ${shores.map((n) => n.toFixed(1)).join(' → ')} m、田園の集落 ${seeds.length} 件`,
)

const length = 1_000_000

function terrainHeight(a, b, c, d, x, z) {
  return x + z <= 1
    ? a + (c - a) * x + (b - a) * z
    : d + (b - d) * (1 - x) + (c - d) * (1 - z)
}

function sightLines(section, eye, x, y, z, halfHeight, gaps) {
  const dx = eye.x - x
  const dy = eye.eye[1] - y
  const dz = eye.eye[2] - z
  const columnStride = rows.length * TERRAIN_STRIDE
  const step = dx < 0 ? -1 : 1
  let column = dx < 0 ? Math.ceil(x / STEP) - 1 : Math.floor(x / STEP)
  let start = 0
  gaps.fill(Infinity)
  // 高さを補間する三角形の辺で視線を分ける。各三角形の中では高さの差も直線になる。
  while (start < 1) {
    const index = Math.floor((column * STEP) / SECTION)
    const terrain = section(index).terrain
    const a = (column - (index * SECTION) / STEP) * columnStride
    const b = a + columnStride
    const left = terrain[a + 2] - rows[0]
    const across = terrain[b + 2] - terrain[a + 2]
    const offset = (x - column * STEP) / STEP
    const rate = dx / STEP
    const u = z - left - across * offset
    const fall = dz - across * rate
    const end = Math.min(1, dx ? ((step > 0 ? 1 : 0) - offset) / rate : 1)
    const first = u + fall * start
    let row = rows.findLastIndex((value) => value < first)
    if (row < 0) break
    while (start < end && row >= 0) {
      const size = rows[row + 1] - rows[row]
      const next = Math.min(end, (rows[row] - u) / fall)
      const at = row * TERRAIN_STRIDE + 1
      const h0 = terrain[a + at]
      const h1 = terrain[a + at + TERRAIN_STRIDE]
      const h2 = terrain[b + at]
      const h3 = terrain[b + at + TERRAIN_STRIDE]
      const diagonal =
        (1 - offset - (u - rows[row]) / size) / (rate + fall / size)
      for (let t = start; ; ) {
        const localX = offset + rate * t
        const localZ = (u + fall * t - rows[row]) / size
        const height = terrainHeight(h0, h1, h2, h3, localX, localZ)
        const gap = y + dy * t - height
        gaps[0] = Math.min(gaps[0], gap)
        gaps[1] = Math.min(gaps[1], gap - halfHeight * (1 - t))
        if (t === next) break
        t = t < diagonal && diagonal < next ? diagonal : next
      }
      start = next
      row--
    }
    if (start < end) break
    column += step
  }
}

function objectsOnSightLine(section, eye, x, y, z) {
  const dx = eye.x - x
  const dy = eye.eye[1] - y
  const dz = eye.eye[2] - z
  const first = Math.floor((Math.min(x, eye.x) - SECTION / 2) / SECTION)
  const last = Math.floor((Math.max(x, eye.x) + SECTION / 2) / SECTION)
  for (let index = first; index <= last; index++) {
    for (const [ox, base, oz, width, height, depth] of section(index).objects) {
      // 冠の揺れも含め、各形を外から囲う箱と視線が交差するかを見る。
      let near = Math.max(0, (oz + depth - z) / dz)
      let far = Math.min(1, (oz - depth - z) / dz)
      if (dx) {
        const a = (ox - width - x) / dx
        const b = (ox + width - x) / dx
        near = Math.max(near, Math.min(a, b))
        far = Math.min(far, Math.max(a, b))
      } else if (Math.abs(x - ox) > width) continue
      if (near > far) continue
      const ay = y + dy * near
      const by = y + dy * far
      if (
        Math.min(ay, by) <= base + height &&
        Math.max(ay, by) >= base - height
      )
        return true
    }
  }
  return false
}

function checkVisibility() {
  const route = new Route(42, undefined)
  const events = new Events(route)
  const generator = new SectionGenerator(route)
  const camera = new View()
  camera.width = 960
  camera.height = 600
  const stance = new Stance(route)
  const model = trains[0]
  const count = carCount(model, camera.width)
  const cache = new Map()
  const relevant = new Set([
    material.canopy,
    material.foliage,
    material.shrub,
    material.trunk,
    material.house,
    material.building,
    material.roof,
  ])
  const gaps = new Float64Array(2)
  function section(index) {
    let data = cache.get(index)
    if (data) return data
    generator.fill(index)
    const source = generator.data
    const objects = []
    for (let mesh = 0; mesh < source.counts.length; mesh++) {
      const batch = source.objects[mesh]
      for (
        let i = 0;
        i < source.counts[mesh] * INSTANCE_STRIDE;
        i += INSTANCE_STRIDE
      ) {
        if (!relevant.has(batch[i + 10])) continue
        const angle = batch[i + 9]
        const c = Math.abs(Math.cos(angle))
        const s = Math.abs(Math.sin(angle))
        const tree =
          batch[i + 10] === material.canopy ||
          batch[i + 10] === material.foliage ||
          batch[i + 10] === material.shrub
        const w = batch[i + 3] * (tree ? 0.57 : 0.5)
        const d = batch[i + 5] * (tree ? 0.57 : 0.5)
        const wind = tree ? 0.9 : 0
        objects.push([
          index * SECTION + batch[i],
          batch[i + 1],
          batch[i + 2],
          w * c + d * s + wind,
          batch[i + 4] * 0.5,
          w * s + d * c + wind,
        ])
      }
    }
    data = { terrain: source.terrain.slice(), objects }
    cache.set(index, data)
    if (cache.size > 32) cache.delete(cache.keys().next().value)
    return data
  }

  let intervals = 0
  let current = 0
  let longest = 0
  let carRays = 0
  let objectRays = 0
  let lowerEdgeRays = 0
  let firstBlocked
  for (let distance = 0; distance < length; distance += STEP) {
    const reach = route.at(distance)
    const bay = route.bayView(distance, reach)
    const angle = stance.at(distance, bay)
    camera.update(
      distance,
      railHeight(route, distance),
      route.curve(distance, reach),
      Math.max(0, angle),
      0.25 * bay,
      0.54,
      0,
      0,
      Math.max(0, -angle),
    )
    const intro = 1 - smooth((distance - 60) / 240)
    let center = trainHome(camera, route, distance, 0, model, count, intro)
    const event = events.visible(distance, false)
    const nearest =
      event?.kind === STOP
        ? event
        : events.nearestStop(distance, STOP_FRAMING, STOP_FRAMING)
    if (nearest) {
      const framing = stopFraming(distance, stopPoint(nearest.focus))
      if (framing > 0)
        center +=
          (stoppedTrainCenter(route, distance + STOP_NOSE, model, count) -
            center) *
          framing
    }
    let blocked = false
    for (let i = 0; i < count; i++) {
      const car = center + carOffset(model, count, i)
      if (route.tunnelAt(car)) continue
      const yaw = route.heading(car)
      const x = car + (BODY_WIDTH / 2) * Math.sin(yaw)
      const y = railHeight(route, car) + BODY_CENTER
      const z = route.curve(car) - (BODY_WIDTH / 2) * Math.cos(yaw)
      sightLines(section, camera, x, y, z, BODY_HEIGHT * 0.5, gaps)
      carRays++
      if (gaps[1] < 0) lowerEdgeRays++
      if (gaps[0] < 0) {
        blocked = true
        firstBlocked ??= { distance, car, gap: gaps[0] }
      }
      if (objectsOnSightLine(section, camera, x, y, z)) objectRays++
    }
    if (blocked) {
      if (current === 0) intervals++
      route.sampleSurface(distance, land, reach)
      const speed = stationSpeed(
        event,
        route.targetSpeed(distance, land[2], reach),
      )
      current += STEP / speed
      longest = Math.max(longest, current)
    } else current = 0
  }
  console.log(
    `見通し 1000 km・5 m 間隔・種 42、トンネル外の車両 ${carRays} 本、` +
      `地面が車体の半分以上を隠す区間 ${intervals} 件（最長 ${longest.toFixed(2)} 秒）、` +
      `下端を隠す視線 ${lowerEdgeRays} 本、木・家の外接箱が車体中央への視線を横切るもの ${objectRays} 本`,
  )
  assert.equal(intervals, 0, JSON.stringify(firstBlocked))
  assert.equal(lowerEdgeRays, 0, 'トンネル外では車体の下端まで地面から見える')
}

checkVisibility()

const distribution = new Float64Array(scenes.length)
const recentRepeats = new Uint32Array(3)
const RAD_TO_DEG = 180 / Math.PI
const allTunnels = []
const allBridges = []
let longestBore = 0
let longestHidden = 0
let steepest = 0
let bays = 0
let largestTurn = 0
let features = 0
let visits = 0
let maxUpload = 0

function intervals(entries) {
  const gaps = entries.slice(1).map((s, i) => s - entries[i])
  const mean = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length
  const deviation = Math.sqrt(
    gaps.reduce((sum, gap) => sum + (gap - mean) ** 2, 0) / gaps.length,
  )
  assert.ok(gaps.length > 50)
  assert.ok(deviation / mean > 0.35, '間隔は十分ばらつく')
  assert.ok(
    new Set(gaps.map((gap) => Math.round(gap))).size > gaps.length * 0.9,
  )
  return gaps
}

for (const seed of seeds) {
  const route = new Route(seed, undefined)
  const forward = new SectionGenerator(route)
  const backward = new SectionGenerator(new Route(seed, undefined))
  const meters = new Float64Array(scenes.length)
  const recent = []
  const tunnels = []
  const bridges = []
  let high = -Infinity
  let low = Infinity

  for (let s = 0; s < length; s += 1) {
    const heading = route.heading(s) * RAD_TO_DEG
    high = Math.max(high, heading)
    low = Math.min(low, heading)
    steepest = Math.max(steepest, Math.abs(Math.tan(route.pitch(s))) * 100)
  }
  largestTurn = Math.max(largestTurn, high - low)

  for (let s = 0; s < length; ) {
    const reach = route.at(s)
    const { scene, before, number, start, end, tunnel, bridge } = reach
    const covered = Math.min(end, length) - s
    meters[scene] += covered
    visits++
    const repeat = recent.indexOf(scene)
    if (repeat !== -1) recentRepeats[repeat]++
    recent.unshift(scene)
    if (recent.length > 3) recent.pop()
    const incompatible =
      (scenes[scene] === 'valley' && scenes[before] === 'seaside') ||
      (scenes[before] === 'valley' && scenes[scene] === 'seaside')
    if (incompatible) assert.notEqual(tunnel.start, tunnel.end)
    if (tunnel.start !== tunnel.end) {
      tunnels.push(tunnel.start)
      assert.equal(tunnel.end, start)
      assert.equal(route.tunnelAt(tunnel.start + 0.01), tunnel)
      assert.ok(!route.tunnelAt(tunnel.end + 0.01))
      longestBore = Math.max(longestBore, (tunnel.end - tunnel.start) / 11)
      longestHidden = Math.max(
        longestHidden,
        (tunnel.end - tunnel.start - 59) / 11,
      )
    }
    if (bridge.start !== bridge.end) {
      bridges.push(bridge.start)
      for (const point of [bridge.start, bridge.middle, bridge.end]) {
        route.sample(point, land)
        assert.equal(route.targetSpeed(point, land[2]), 11)
      }
    }
    const bend = reach.curve.start + reach.curve.length * 0.5
    if (reach.bay) {
      bays++
      assert.equal(scenes[scene], 'seaside')
      assert.equal(tunnel.start, tunnel.end)
      assert.equal(bridge.start, bridge.end)
      const pocket = reach.curve.start + reach.curve.length * 0.18
      route.sampleSurface(pocket, land)
      const shore = route.shore(pocket, land[1])
      route.sampleSurface(bend, land)
      assert.ok(route.shore(bend, land[1]) > shore + 90)
      assert.ok(!strongClear(route, pocket - 110, pocket + 32))
    }
    if (bend > 1230) assert.equal(route.targetSpeed(bend, 0), 11)
    if (tunnel.start !== tunnel.end || bridge.start !== bridge.end) {
      const center = bridge.start !== bridge.end ? bridge.middle : tunnel.middle
      const index = Math.floor(center / SECTION)
      forward.fill(index, true)
      const expected = snapshot(forward.data)
      backward.fill(index + 31, true)
      backward.data.water = false
      for (let col = 0; col < COLUMNS; col++)
        backward.terrain(index * SECTION, col, col + 1)
      backward.populate(index, true)
      assert.deepEqual(snapshot(backward.data), expected, `区間 ${number}`)
      if (bridge.start !== bridge.end) assert.ok(forward.data.water)
      const upload =
        forward.data.terrain.byteLength +
        forward.data.heights.byteLength +
        forward.data.lines.byteLength +
        forward.data.objects.reduce((sum, buffer) => sum + buffer.byteLength, 0)
      maxUpload = Math.max(maxUpload, upload)
      features++
    }
    s = end + 0.00001
  }
  for (let i = 0; i < meters.length; i++) {
    const share = meters[i] / length
    assert.ok(share >= 0.17 && share <= 0.23)
    distribution[i] += share / seeds.length
  }
  allTunnels.push(...intervals(tunnels))
  allBridges.push(...intervals(bridges))

  const valley = new Route(seed, 'valley')
  assert.equal(new Stance(valley).at(valley.initialS), -1)
  assert.equal(new Stance(valley).at(valley.at(0).start + 1) < 0, true)
}

assert.ok(largestTurn <= 20)
assert.ok(steepest <= 3)
assert.ok(longestBore <= 15)
assert.equal(recentRepeats[0], 0)
assert.ok(recentRepeats[1] / visits < 0.15)
assert.ok(recentRepeats[2] / visits < 0.15)
assert.ok(maxUpload <= 50_000)
const gapRange = (gaps) =>
  `${(Math.min(...gaps) / 1000).toFixed(2)}〜${(Math.max(...gaps) / 1000).toFixed(2)} km`
console.log(
  `1000 km × ${seeds.length} 種、最大の向きの変化 ${largestTurn.toFixed(2)}°、最大勾配 ${steepest.toFixed(2)}%`,
)
console.log(
  `トンネルの口から口 ${longestBore.toFixed(2)} 秒、全3両が隠れる上限 ${longestHidden.toFixed(2)} 秒（11 m/s）`,
)
console.log(
  `間隔 トンネル ${gapRange(allTunnels)}、鉄橋 ${gapRange(allBridges)}`,
)
console.log(
  `場面の距離割合 ${scenes.map((name, i) => `${name} ${(distribution[i] * 100).toFixed(2)}%`).join('、')}`,
)
console.log(
  `直前1〜3場面との重複 ${Array.from(recentRepeats, (n) => `${((100 * n) / visits).toFixed(2)}%`).join(' / ')}（${visits} 場面）`,
)
console.log(
  `橋・トンネルの区間の再生成 ${features} 件、GPUへの書き込み ${maxUpload} バイト/区間`,
)

view.width = 1280
view.height = 800
const plane = 10
view.update(0, plane, 0, 0, 0, 0, 0, 0, 1)
const matrix = view.matrix
const pitch = Math.asin(-matrix[7]) * RAD_TO_DEG
const far =
  (matrix[15] - matrix[13] + (matrix[7] - matrix[5]) * plane) /
  (matrix[9] - matrix[11])
assert.ok(Math.abs(pitch - 15) < 0.01)
assert.ok(far >= 580 && far <= 620)
console.log(
  `中ほどの構え ${pitch.toFixed(1)}°、平らな地面で画面上端まで ${far.toFixed(0)} m`,
)

const totals = new Uint32Array(eventKinds.length)
const layers = ['よくある', 'たまに', 'めったにない']
const slowest = layers.map(() => 0)
const fastest = layers.map(() => Infinity)
let shortest = Infinity
let meteorGap = Infinity
let strongestShare = 0
let repeated = 0
let repeatedWithinTwo = 0
let overlap = 0
let eventChecks = 0
let shortestStopMean = Infinity
let longestStopMean = 0
let opposingCount = 0
let maxBraking = 0
let maxAcceleration = 0
let maxJerk = 0
let maxStopError = 0

function checkStop(route, event) {
  const point = stopPoint(event.focus)
  const motion = new StationStop()
  // 手前で減速していた場合も、制動に入るコマまでに巡航へ戻る。
  for (const step of [1 / 60, 0.4, 2.4]) {
    let at = point - 470
    let speed = 11
    while (at + EVENT_SPEED * step < point - STOP_DISTANCE) {
      route.sampleSurface(at, land)
      const delta = route.targetSpeed(at, land[2]) - speed
      speed += Math.max(
        -ACCELERATION * step,
        Math.min(ACCELERATION * step, delta),
      )
      at += speed * step
    }
    assert.equal(speed, EVENT_SPEED)
  }
  const dt = 1 / 120
  let position = point - STOP_DISTANCE - 15
  let velocity = stopSpeed(motion.time(position, point))
  let previousAcceleration = 0
  let framesStopped = 0
  const frames = Math.round((2 * STOP_RUN + DWELL + 2) / dt)
  for (let i = 0; i < frames; i++) {
    const next = motion.advance(position, point, dt)
    const time = motion.time(next, point)
    const speed = stopSpeed(time)
    const acceleration = (speed - velocity) / dt
    maxBraking = Math.max(maxBraking, -acceleration)
    maxAcceleration = Math.max(maxAcceleration, acceleration)
    maxJerk = Math.max(
      maxJerk,
      Math.abs(acceleration - previousAcceleration) / dt,
    )
    assert.ok(next >= position)
    if (time >= 0 && time < DWELL) {
      framesStopped++
      assert.equal(speed, 0)
      assert.equal(next, point)
    } else assert.ok(speed > 0)
    position = next
    velocity = speed
    previousAcceleration = acceleration
  }
  assert.equal(framesStopped * dt, DWELL)
  assert.equal(velocity, EVENT_SPEED)

  // 区間の途中を URL から開く場合と、早送りで停止の境をまたぐ場合。
  for (const offset of [-212, -8, 0, 8, 212]) {
    motion.reset()
    const time = motion.time(point + offset, point)
    assert.ok(
      Math.abs(motion.advance(point + offset, point, 0) - point - offset) <
        1e-8,
    )
    if (offset === 0) {
      assert.equal(time, 0)
      for (let i = 0; i < 5; i++)
        assert.equal(motion.advance(point, point, 2.4), point)
      assert.ok(motion.advance(point, point, 2.4) > point)
    }
  }
  for (const model of trains) {
    for (const width of [360, 960]) {
      const count = carCount(model, width)
      const nose = point + STOP_NOSE
      const center = stoppedTrainCenter(route, nose, model, count)
      maxStopError = Math.max(
        maxStopError,
        Math.abs(center + noseOffset(route, center, model, count) - nose),
      )
      if (event.opposing) {
        assert.ok(opposingNose(event.focus, 0) > nose)
        assert.ok(
          opposingNose(event.focus, DWELL) + 33.2 <
            nose - 2 * halfLength(model, count),
        )
      }
    }
  }
}

for (const seed of seeds) {
  const route = new Route(seed, undefined)
  const schedule = new Events(route)
  const snapshot = ({ kind, start, end, focus, key, opposing }) => ({
    kind,
    start,
    end,
    focus,
    key,
    opposing,
  })
  const range = Array.from(schedule.between(0, length), snapshot)
  const reverse = new Events(new Route(seed, undefined))
  const fireworksNights = new Set()
  const wildlife = [WHALE, DEER, FIREWORKS, PERCHED]
  const wildlifeTimes = wildlife.map(() => [])
  // 一覧を順に作る場合と、遠い距離から逆に引く場合を比べる。
  for (let i = range.length - 1; i >= 0; i--) {
    const { kind, start, end, focus } = range[i]
    assert.deepEqual(
      snapshot(reverse.at(start)),
      range[i],
      `種 ${seed} / ${start}m`,
    )
    assert.ok(end > start)
    assert.ok(kind >= 0 && kind < eventKinds.length)
    if (start !== 0) assert.ok(strongClear(route, start, end))
    const scene = scenes[route.at(focus).scene]
    const phase = eventPhase(focus)
    if (kind === CLOUD) {
      assert.ok(scene === 'farmland' || scene === 'meadow')
      assert.ok(cloudAt(seed, focus) > 0.6 && phase < 0.64)
    }
    if (isStation(kind)) assert.ok(scene === 'farmland' || scene === 'town')
    if (kind === 7) {
      route.sampleSurface(focus, land)
      assert.ok(land[1] > 0.72)
    }
    if (kind === 8) {
      assert.ok(
        scene === 'farmland' || scene === 'meadow' || scene === 'valley',
      )
      assert.ok(
        (phase >= 0.03 && phase < 0.11) || (phase >= 0.5 && phase < 0.6),
      )
    }
    if (kind === 9) assert.ok(phase >= 0.77)
    if (kind === WHALE) {
      for (let s = start; s <= end; s += 5) {
        route.sampleSurface(s, land)
        assert.equal(scenes[route.at(s).scene], 'seaside')
        assert.ok(
          land[1] > 0.6 && eventPhase(s) >= 0.045 && eventPhase(s) < 0.67,
        )
      }
    }
    if (kind === DEER) {
      assert.ok(scene === 'meadow' || scene === 'valley')
      assert.equal(route.at(start).scene, route.at(end).scene)
    }
    if (kind === FIREWORKS) {
      assert.ok(eventPhase(start) >= 0.75 && eventPhase(end) >= 0.75)
      const night = rideDay(focus)
      assert.equal(rideDay(start), night)
      assert.equal(rideDay(end), night)
      assert.ok(!fireworksNights.has(night))
      fireworksNights.add(night)
    }
    if (kind === PERCHED) assert.equal(scene, 'farmland')
    if (kind === STOP) {
      assert.ok(scene === 'farmland' || scene === 'meadow')
      checkStop(route, range[i])
      opposingCount += Number(range[i].opposing)
    }
    totals[kind]++
    eventChecks++
    if (i === 0) continue
    const previous = range[i - 1]
    const gap = start - previous.end
    assert.ok(gap >= 20 * EVENT_SPEED, `種 ${seed} / ${start}m: ${gap}m`)
    shortest = Math.min(shortest, gap / EVENT_SPEED)
    overlap += Number(start < previous.end)
    repeated += Number(kind === previous.kind)
    repeatedWithinTwo += Number(
      kind === previous.kind || kind === range[i - 2]?.kind,
    )
  }

  const stations = range.filter((event) => isStation(event.kind))
  assert.ok(stations.length > 60)
  for (const [i, station] of stations.entries())
    assert.equal(eventKinds[station.kind], i % 3 === 2 ? 'passing' : 'station')

  const loud = Array.from(strongMoments(route, 0, length)).sort(
    (a, b) => a[0] - b[0],
  )
  const step = 5
  let loudIndex = 0
  let eventIndex = 0
  let duration = 0
  let loudDuration = 0
  let lastMeteor = -Infinity
  let velocity = EVENT_SPEED
  const first = layers.map(() => Infinity)
  const last = layers.map(() => 0)
  const counts = new Uint32Array(layers.length)
  let firstStop = Infinity
  let lastStop = 0
  let stopCount = 0
  for (let at = 0; at < length; at += step) {
    const next = range[eventIndex]
    if (next && at >= next.start) {
      const layer = eventLayer(next.kind)
      first[layer] = Math.min(first[layer], duration)
      last[layer] = duration
      counts[layer]++
      const times = wildlifeTimes[wildlife.indexOf(next.kind)]
      if (times) times.push(duration)
      if (next.kind === STOP) {
        firstStop = Math.min(firstStop, duration)
        lastStop = duration
        stopCount++
      }
      if (next.kind === 9) {
        const gap = duration - lastMeteor
        assert.ok(gap >= 900, `種 ${seed}の流れ星の間隔 ${gap}秒`)
        meteorGap = Math.min(meteorGap, gap)
        lastMeteor = duration
      }
      eventIndex++
    }
    const current = range[eventIndex - 1]
    const reach = route.at(at)
    const bay = reach.curve.start + reach.curve.length * 0.45
    if (reach.bay && at - step < bay && bay <= at) {
      first[1] = Math.min(first[1], duration)
      last[1] = duration
      counts[1]++
    }
    route.sampleSurface(at, land, reach)
    const target = stationSpeed(
      current && current.end > at ? current : undefined,
      route.targetSpeed(at, land[2]),
    )
    const acceleration = (0.5 * step) / velocity
    const previous = velocity
    velocity += Math.max(
      -acceleration,
      Math.min(acceleration, target - velocity),
    )
    let seconds = (2 * step) / (velocity + previous)
    if (current?.kind === STOP && at < current.end) {
      const point = stopPoint(current.focus)
      const after = stopTime(at + step - point)
      seconds = after - stopTime(at - point)
      velocity = stopSpeed(after)
      if (current.opposing && at <= point && at + step > point)
        loudDuration += DWELL
    }
    while (loudIndex < loud.length && loud[loudIndex][1] <= at) loudIndex++
    if (loudIndex < loud.length && loud[loudIndex][0] <= at)
      loudDuration += seconds
    duration += seconds
  }
  for (let i = 0; i < layers.length; i++) {
    const average = (last[i] - first[i]) / (counts[i] - 1)
    if (i === 1)
      assert.ok(
        average >= 240 && average <= 360,
        `種 ${seed}のたまに ${average}秒`,
      )
    if (i === 2)
      assert.ok(
        average >= 900 && average <= 1500,
        `種 ${seed}のめったにない ${average}秒`,
      )
    fastest[i] = Math.min(fastest[i], average)
    slowest[i] = Math.max(slowest[i], average)
  }
  const stopMean = (lastStop - firstStop) / (stopCount - 1) / 60
  shortestStopMean = Math.min(shortestStopMean, stopMean)
  longestStopMean = Math.max(longestStopMean, stopMean)
  console.log(
    `停車駅 種 ${seed}・1000 km で ${stopCount} 回、平均間隔 ${stopMean.toFixed(2)} 分、めったにない層 ${((last[2] - first[2]) / (counts[2] - 1) / 60).toFixed(2)} 分`,
  )
  console.log(
    `新しい出来事 種 ${seed}・1000 km、${wildlifeTimes
      .map((times, i) => {
        const n = times.length
        assert.ok(n > 1, `${eventKinds[wildlife[i]]}: ${n}`)
        const mean = (times[n - 1] - times[0]) / (n - 1) / 60
        return `${eventKinds[wildlife[i]]} ${n} 回${i < 3 ? `（平均 ${mean.toFixed(2)} 分）` : ''}`
      })
      .join('、')}、花火 ${fireworksNights.size} / ${rideDay(length)} 晩`,
  )
  strongestShare = Math.max(strongestShare, loudDuration / duration)
}

for (const kind of [
  'crossing',
  'cloud',
  'station',
  'passing',
  'lighthouse',
  'balloon',
  'meteor',
  'stop',
  'stop-passing',
  'whale',
  'deer',
  'fireworks',
  'perched-birds',
]) {
  const schedule = new Events(
    new Route(42, previewScene(kind, undefined), true),
    kind,
  )
  const event = schedule.preview
  assert.equal(eventKinds[event.kind], kind === 'stop-passing' ? 'stop' : kind)
  assert.equal(event.opposing, kind === 'stop-passing')
  assert.equal(schedule.at(event.start - 1), undefined)
  assert.equal(schedule.at(event.start), event)
  const blocked = kind === 'crossing' || isStation(event.kind)
  assert.equal(schedule.visible(event.start, true), blocked ? undefined : event)
  assert.equal(
    schedule.visible(event.focus, false),
    blocked ? undefined : event,
  )
  assert.equal(schedule.visible(event.end, false), undefined)
  assert.equal(schedule.visible(event.start, false), event)
  assert.equal(
    stationSpeed(event, EVENT_SPEED),
    isStation(event.kind) ? 11 : EVENT_SPEED,
  )
}

const birdRoute = new Route(0, 'farmland', true)
const birdEvent = new Events(birdRoute, 'perched-birds').preview
const birdKey = birdEvent.key
birdEvent.phase = timeOfDay.day
const actors = new EventActors(birdRoute)
const wind = new Float32Array(4)
const gusts = new Float32Array(12)
const birdZ = birdRoute.curve(birdEvent.focus) + 50
view.x = birdEvent.focus
function birdFrame(clock, age, x) {
  gusts.set([x, birdZ, age, 2.8])
  actors.fill(
    birdEvent,
    birdEvent.focus,
    view,
    birdEvent.phase,
    false,
    false,
    0,
    0,
    wind,
    gusts,
    0,
    clock,
    1,
  )
  return actors.count[5]
}
let flights = 0
for (let seed = 0; seed < 1000; seed++) {
  birdEvent.key = birdKey ^ seed
  actors.fill(
    undefined,
    0,
    view,
    timeOfDay.day,
    false,
    false,
    0,
    0,
    wind,
    gusts,
    0,
  )
  assert.equal(birdFrame(0, 0, 100), 0)
  assert.equal(birdFrame(1, 1, 100), 0)
  birdFrame(1.5, 1.5, 43)
  const first = birdFrame(1.58, 1.58, 43)
  assert.ok(first <= 1)
  const last = birdFrame(2.6, 2.6, 43)
  assert.equal(last, first ? actors.count[2] / 2 : 0)
  flights += first
}
assert.ok(flights >= 170 && flights <= 230)
console.log(
  `風 1000 件で飛び立ち ${flights} 回、遠い風と外れた同じ風への反応 0 回`,
)

assert.equal(overlap, 0)
console.log(
  `場面と時刻の条件違反 0 件（鯨 ${totals[WHALE]}、鹿 ${totals[DEER]}、花火 ${totals[FIREWORKS]}、畦の鳥 ${totals[PERCHED]}）`,
)
assert.ok(strongestShare <= 0.05)
assert.ok(shortestStopMean >= 30 && longestStopMean <= 45)
const opposingShare = opposingCount / totals[STOP]
assert.ok(Math.abs(opposingShare - 1 / 3) < 0.04)
assert.ok(maxBraking < 0.50000001 && maxAcceleration < 0.50000001)
assert.ok(maxJerk < 0.25000001)
assert.ok(maxStopError < 1e-8)
console.log(
  `対向列車 ${opposingCount} / ${totals[STOP]} 回（${(100 * opposingShare).toFixed(2)}%）、停車 ${DWELL} 秒、最大減速度 ${maxBraking.toFixed(3)} m/s²、最大加速度 ${maxAcceleration.toFixed(3)} m/s²、最大加加速度 ${maxJerk.toFixed(3)} m/s³、停止位置の最大ずれ ${maxStopError.toFixed(9)} m`,
)
console.log(
  `出来事 1000 km × ${seeds.length} 種、再現 ${eventChecks} 件。種類別 ${eventKinds
    .flatMap((kind, i) => (totals[i] > 0 ? [`${kind} ${totals[i]}`] : []))
    .join('、')}`,
)
console.log(
  `層ごとの平均間隔 ${layers.map((layer, i) => `${layer} ${fastest[i].toFixed(2)}〜${slowest[i].toFixed(2)}秒`).join('、')}`,
)
console.log(
  `出来事の終わりから次まで最短 ${shortest.toFixed(2)} 秒、流れ星 最短 ${meteorGap.toFixed(2)} 秒、連続 ${repeated} 回（直前2つ以内 ${repeatedWithinTwo} 回）、重なり ${overlap}、強い瞬間 最大 ${(strongestShare * 100).toFixed(2)}%`,
)

const weights = new Float32Array(7)
const repeatWeights = new Float32Array(7)
const weatherShares = new Uint32Array(4)
const weatherSun = new Float32Array(5)
const unusedColors = new Float32Array(0)
const regionalGreens = [
  color.grass,
  color.grassShade,
  color.rice,
  color.field,
  ...color.trees,
]
for (const green of regionalGreens) {
  // 緑の色相は R と B を動かす。G が違えば車両の塗りとは一致しない。
  for (const { accent, accentFloor } of trains) {
    assert.notEqual(green & 0xff00, accent & 0xff00)
    assert.notEqual(green & 0xff00, accentFloor & 0xff00)
  }
}
let weatherSamples = 0
let transitionCount = 0
let shortestTransition = Infinity
let longestTransition = 0
let shortestWeatherMean = Infinity
let longestWeatherMean = 0
let showers = 0
let shortestShower = Infinity
let longestShower = 0
let showerDistance = 0
let eligibleRainbows = 0
let rainbows = 0
let lowestRainbowSun = Infinity
let highestRainbowSun = 0
let pairChecks = 0
let regionalRoofs = 0
let substitutions = 0
let widestHue = 0

for (const seed of seeds) {
  const route = new Route(seed, undefined)
  const generator = new SectionGenerator(route)
  for (const s of [-300, 0, 150, 300]) {
    weatherAt(seed, s, undefined, 0, weights)
    assert.ok(weights.every((weight) => weight === 0))
    weatherAt(seed, s, undefined, 4, weights)
    assert.equal(weights[2], 0)
  }
  let rainingSince
  let wasRainbow = false
  let wasEligible = false
  for (let s = 0; s < length; s += 15) {
    weatherAt(seed, s, undefined, 0, weights)
    const [cloud, fog, rain, , rainbow] = weights
    const clear = 1 - cloud - fog
    assert.ok(clear >= -1e-7)
    weatherShares[
      rain > 0 ? 3 : fog > Math.max(clear, cloud) ? 2 : cloud > clear ? 1 : 0
    ]++
    if (rain > 0) rainingSince ??= s
    else if (rainingSince !== undefined) {
      const meters = s - rainingSince
      shortestShower = Math.min(shortestShower, meters / 15)
      longestShower = Math.max(longestShower, meters / 11)
      showerDistance += meters
      showers++
      rainingSince = undefined
    }
    const phase = eventPhase(s)
    if (fog > 0) {
      assert.ok(phase > 0.92 || phase < 0.17, `朝霧が出る時刻 ${phase}`)
    }
    weatherAt(seed, s, undefined, 0, repeatWeights, false, true)
    const window = repeatWeights[4]
    if (window > 0) {
      assert.equal(rain, 0)
      lightAt(phase, unusedColors, weatherSun, unusedColors, unusedColors)
    }
    const eligible = window > 0 && rainbowLight(weatherSun) > 0
    const visible = eligible && rainbow > 0
    if (eligible && !wasEligible) eligibleRainbows++
    if (visible) {
      if (!wasRainbow) rainbows++
      const degrees = (Math.asin(weatherSun[1]) * 180) / Math.PI
      assert.ok(degrees <= 42 && phase < timeOfDay.evening)
      lowestRainbowSun = Math.min(lowestRainbowSun, degrees)
      highestRainbowSun = Math.max(highestRainbowSun, degrees)
    }
    wasEligible = eligible
    wasRainbow = visible
    weatherSamples++
  }

  for (let block = 1; block * WEATHER_DISTANCE < length; block++) {
    const first = weatherEdge(seed, block, false)
    const after = weatherEdge(seed, block + 1, false)
    // 晴れ、薄い雲、雨を一巡すると、天気の境を三つ通る。
    shortestWeatherMean = Math.min(
      shortestWeatherMean,
      (after - first) / (3 * 15),
    )
    longestWeatherMean = Math.max(
      longestWeatherMean,
      (after - first) / (3 * 11),
    )
    for (const cloud of [false, true]) {
      const meters = weatherTransition(seed, block, cloud)
      shortestTransition = Math.min(shortestTransition, meters / 15)
      longestTransition = Math.max(longestTransition, meters / 11)
      transitionCount++
    }
  }

  // 一日の位相が揃うのは 10.8 km の倍数。1 時間内の候補を実際の天気で照合する。
  for (let s = 0; s + 54_000 < length; s += 12_193) {
    for (let days = 1; days <= (3600 * EVENT_SPEED) / DAY_DISTANCE; days++) {
      const offset = days * DAY_DISTANCE
      let distinct = false
      for (let t = s; t < s + WEATHER_DISTANCE; t += 120) {
        weatherAt(seed, t, undefined, 0, weights)
        weatherAt(seed, t + offset, undefined, 0, repeatWeights)
        if (
          Math.abs(weights[0] - repeatWeights[0]) > 0.05 ||
          Math.abs(weights[1] - repeatWeights[1]) > 0.05 ||
          Math.abs(weights[2] - repeatWeights[2]) > 0.05
        ) {
          distinct = true
          break
        }
      }
      assert.ok(
        distinct,
        `一日と天気が繰り返す: 種 ${seed}, ${s} m + ${offset} m`,
      )
      pairChecks++
    }
  }
  for (
    let border = REGION_DISTANCE;
    border < length;
    border += REGION_DISTANCE
  ) {
    for (const lane of [221, 222, 223]) {
      const before = regionalBias(seed, border - 1050, lane)
      const after = regionalBias(seed, border + 1050, lane)
      const center = regionalBias(seed, border, lane)
      assert.ok(Math.abs(center - (before + after) / 2) < 1e-10)
      const jump =
        regionalBias(seed, border + 1, lane) -
        regionalBias(seed, border - 1, lane)
      assert.ok(Math.abs(jump) < 0.004)
    }
    assert.equal(route.tunnelAt(border), undefined, `種 ${seed} / ${border} m`)
  }
  // 町で生成した屋根の色を読み、5 種の編成を選んだ場合の塗りを照合する。
  for (let s = 0; s < length; ) {
    const reach = route.at(s)
    const end = reach.end
    if (reach.scene === 0) {
      const distance = (s + end) / 2
      widestHue = Math.max(
        widestHue,
        Math.abs(regionalBias(seed, distance, 223)) * 6,
      )
      for (let offset = -240; offset <= 240; offset += SECTION) {
        const index = Math.floor((distance + offset) / SECTION)
        generator.populate(index, false)
        for (const [mesh, parts] of generator.data.objects.entries()) {
          for (let i = 0; i < generator.data.counts[mesh]; i++) {
            const at = i * INSTANCE_STRIDE
            if (parts[at + 10] !== material.roof) continue
            const tint =
              (Math.round(parts[at + 6] * 255) << 16) |
              (Math.round(parts[at + 7] * 255) << 8) |
              Math.round(parts[at + 8] * 255)
            assert.ok(color.roofs.includes(tint))
            for (const [train, model] of trains.entries()) {
              const painted = accentSafeTint(tint, train)
              assert.notEqual(painted, model.accent)
              assert.notEqual(painted, model.accentFloor)
              if (painted !== tint) {
                assert.equal(painted, color.walls[2])
                substitutions++
              }
            }
            regionalRoofs++
          }
        }
      }
    }
    s = end + 0.001
  }
}
assert.notEqual(roofIndex(0.65, -1), roofIndex(0.65, 1))
assert.notEqual(houseType(0.5, -1), houseType(0.5, 1))
for (const [i, target] of [0.55, 0.25, 0.08, 0.12].entries())
  assert.ok(Math.abs(weatherShares[i] / weatherSamples - target) < 0.015)
assert.ok(shortestTransition >= 60 && longestTransition <= 90)
assert.ok(shortestWeatherMean >= 5 * 60 && longestWeatherMean <= 9 * 60)
assert.ok(shortestShower >= 60 && longestShower <= 180)
assert.ok(Math.abs(rainbows / eligibleRainbows - 0.5) < 0.08)
assert.ok(bays > 100 && totals[CLOUD] > 0 && substitutions > 0)
console.log(
  `天気 1000 km × ${seeds.length} 種、晴れ・薄い雲・朝霧・にわか雨 ${Array.from(weatherShares, (n) => ((100 * n) / weatherSamples).toFixed(2)).join(' / ')}%、平均間隔 ${(shortestWeatherMean / 60).toFixed(2)}〜${(longestWeatherMean / 60).toFixed(2)}分、移り変わり ${shortestTransition.toFixed(2)}〜${longestTransition.toFixed(2)}秒（${transitionCount} 件）`,
)
console.log(
  `にわか雨 ${showers} 回、1 回 ${shortestShower.toFixed(1)}〜${longestShower.toFixed(1)} 秒（巡航 15 m/s で平均 ${(showerDistance / showers / 15).toFixed(1)} 秒）、虹 ${rainbows} 回 / 条件に合う雨上がり ${eligibleRainbows} 回、太陽高度 ${lowestRainbowSun.toFixed(2)}〜${highestRainbowSun.toFixed(2)}°`,
)
console.log(
  `一日と天気、1時間以内の照合 ${pairChecks} 件で繰り返し0。地方の章境 ${(Math.ceil(length / REGION_DISTANCE) - 1) * seeds.length} 件、緑 最大 ${widestHue.toFixed(2)}°、屋根 ${regionalRoofs} 軒 × 5 編成でアクセントの重複0（黄から明灰 ${substitutions} 軒）。入り江のカーブ ${bays} 件`,
)
