import assert from 'node:assert/strict'
import { View } from '../src/demos/nagame-train/view.ts'
import {
  BIRD_SPACING,
  birdAt,
  COLUMNS,
  INSTANCE_STRIDE,
  material,
  railHeight,
  Route,
  scenes,
  SECTION,
  SectionGenerator,
  shape,
  TERRAIN_STRIDE,
} from '../src/demos/nagame-train/world.ts'

const seeds = [0, 1, 42, 117, 65537, 0xffffffff]
const starts = [undefined, ...scenes]
const scene = new Float64Array(6)
const land = new Float64Array(5)
let sections = 0
let transitions = 0

function snapshot(data) {
  return [
    data.terrain.slice(),
    data.heights.slice(),
    data.lines.slice(),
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
    route.locate(s, scene)
    let last = scene[0]
    s = scene[2] + scene[3] + 0.01
    for (let i = 0; i < 200; i++) {
      route.locate(s, scene)
      assert.notEqual(scene[0], last)
      assert.ok(scene[3] >= 700 && scene[3] <= 2200)
      assert.ok(scene[4] >= 250 && scene[4] <= 450)
      s = scene[2] + scene[3] + 0.01
      last = scene[0]
      transitions++
    }
    route.sample(0, land, scene)
    if (start) assert.equal(scenes[scene[0]], start)
  }
  for (let cell = -50; cell < 50; cell++) {
    const gap = birdAt(seed, cell + 1) - birdAt(seed, cell)
    assert.ok(gap >= BIRD_SPACING - 280 && gap / 15 >= 20)
  }
}

console.log(
  `区間の再生成と継ぎ目 ${sections} 件、場面の切り替え ${transitions} 件、鳥の間隔 ${seeds.length * 100} 件`,
)

const opening = new Route(42, undefined)
const sheet = new Float64Array(5)
for (const distance of [0, 80, 160, 239, 300]) {
  opening.sample(distance, sheet, scene)
  for (const seed of seeds) {
    new Route(seed, undefined).sample(distance, land, scene)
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

const shores = [-260, -110, 0, 90, 190].map((distance) => {
  opening.sample(distance, land, scene)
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
