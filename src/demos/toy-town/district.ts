import { box, circle, type Solid } from './fixtures'
import {
  layout,
  closest,
  half,
  houseCode,
  seed,
  selected,
  shore,
  unit,
} from './lanes'
import { neighbor } from './neighbors'
import { toy, type Toy } from './toys'

function house(
  x: number,
  z: number,
  a: number,
  c: number,
  angle: number,
  form?: number,
) {
  const code = houseCode(a, c)
  const n = seed(a, c, 72)
  const shape = form ?? code.form
  const width = [2.43, 1.69, 2.12, 2.38, 1.82, 2.26][shape]
  const depth = [1.82, 2.21, 1.73, 2.06, 1.79, 1.99][shape]
  const height = [2.94, 5.05, 3.67, 4.42, 2.61, 3.05][shape] + (n % 4) * 0.14
  return {
    ...code,
    x,
    z,
    angle,
    form: shape,
    n,
    width,
    depth,
    height,
    scale: 1,
  }
}
export type House = ReturnType<typeof house>
export type Tree = {
  x: number
  z: number
  h: number
  kind: number
  shake: number
  hit: boolean
}
type Feature =
  | 'fountain'
  | 'carousel'
  | 'stall'
  | 'tower'
  | 'terrace'
  | 'orchard'
  | 'garden'
  | 'square'

export function plan(i: number, j: number) {
  const b = layout(i, j)
  const { n, first, canal, district } = b
  const fixtures: Solid[] = [],
    houses: House[] = [],
    trees: Tree[] = [],
    toys: Toy[] = []
  const places: { x: number; z: number; r: number }[] = []
  const free = (x: number, z: number, r: number) =>
    Math.abs(x) + r < half &&
    Math.abs(z) + r < half &&
    (!canal || Math.abs(x - shore(b, z)) > 4.6 + r) &&
    closest(b, x, z).space >= r &&
    places.every((p) => Math.hypot(x - p.x, z - p.z) >= r + p.r + 0.35)
  function build(lot: House) {
    houses.push(lot)
    const { x, z, width, depth, angle, form } = lot
    places.push({ x, z, r: Math.hypot(width, depth) })
    fixtures.push(
      form === 4
        ? circle(x, z, width + 0.06)
        : box(x, z, width, depth, 8, angle),
    )
  }
  function plant(x: number, z: number, h: number, kind: number) {
    trees.push({ x, z, h, kind, hit: false, shake: 0 })
    places.push({ x, z, r: 1.04 })
    fixtures.push(circle(x, z, 0.22))
  }
  const dog = !canal && selected(i, j, 82, 2, 0.28)
  const bird = !dog && ((canal && i === 1 && !j) || selected(i, j, 95, 1, 0.46))
  const animal = dog || bird ? neighbor(dog, n, canal) : undefined
  const landmark = !canal && selected(i, j, 43, 2.6, 0.35)
  const tower = !canal && !first && selected(i - 9, j, 188, 7, 0.32)
  let kind: Feature = 'square'
  if (first) kind = 'fountain'
  else if (tower) kind = 'tower'
  else if (landmark) kind = n % 2 ? 'carousel' : 'fountain'
  else if (selected(i - 2, j, 491, 3, district === 4 ? 0.8 : 0.04))
    kind = 'stall'
  else if (district === 1) kind = 'orchard'
  else if (district === 2) kind = 'garden'
  else if (district === 3) kind = 'terrace'
  let px = first ? 6.25 : canal ? -12 : n % 2 ? 9 : -9
  let pz = first ? -8.15 : b.middle > 0 ? -9 : 9
  if (!first && !canal) {
    // 同じ場所の反復を避けつつ、広場の入口から通りを見通せるだけの間隔を取る。
    let best = Infinity
    for (const x of [-10, -6, 5, 10])
      for (const sign of [-1, 1]) {
        const z = b.middle + sign * 7
        const clearance = closest(b, x, z).space
        const score = clearance + unit(i + x, j, 10 + sign)
        if (clearance > 4.1 && score < best) {
          px = x
          pz = z
          best = score
        }
      }
  }
  const garden = kind === 'fountain' || kind === 'carousel'
  if (garden) {
    fixtures.push(
      circle(
        px,
        pz,
        kind === 'fountain' ? 2.13 : 1.94,
        kind === 'fountain' ? 2.4 : 0.57,
      ),
    )
    if (kind === 'carousel') fixtures.push(circle(px, pz, 0.16, 1.75))
    fixtures.push(
      box(px, pz - 3.11, 1.47, 0.46, 0.68),
      box(px, pz - 3.5, 1.47, 0.1, 1.4),
    )
    places.push({ x: px, z: pz, r: 3.84 })
  }
  if (kind === 'tower' || kind === 'stall') {
    const w = kind === 'tower' ? 1.63 : 2.1
    if (free(px, pz, w)) {
      places.push({ x: px, z: pz, r: w + 0.4 })
      fixtures.push(box(px, pz, w, 1.56))
    }
  }
  if (
    kind === 'terrace' &&
    !canal &&
    selected(i - 4, j, 238, 2, 0.8) &&
    free(px, pz, 1.42)
  ) {
    fixtures.push(circle(px, pz, 1.02, 1.04))
    places.push({ x: px, z: pz, r: 1.82 })
  }
  const showFeature = places.length > 0
  // 通りの脇に人の暮らしが見える一角を置く。同じ物は隣の区画では候補にしない。
  const prop = (((3 * i + 5 * j) % 13) + 13) % 13
  const spotX = canal ? 11 : n % 2 ? -8 : 7
  const spotZ = b.middle + (n % 3 ? 4.82 : -4.82)
  const spot = !first && prop < 9 && free(spotX, spotZ, 1.74) ? prop : -1
  if (spot >= 0) {
    places.push({ x: spotX, z: spotZ, r: 2.1 })
    fixtures.push(
      box(
        spotX,
        spotZ,
        1.45,
        0.63,
        [1.22, 1.06, 1.49, 1.54, 1.64, 2.16, 1.49, 1.14, 1.58][spot],
      ),
    )
  }
  const post = selected(i, j, 60, 2, 0.2)
  const bench =
    !garden && selected(i, j, 6, 2, 0.44) && free(px, pz + 3.1, 1.65)
  const beach = canal && selected((i - 1) / 6, j, 104, 2, 0.83)
  const ball = selected(i, j, 128, 3.5, 0.28)
  // 最初の船着き場は橋の手前で曲がると、日陰のベンチと小舟が一緒に見える。
  const landing = i === 1 && j === 0
  if (landing) {
    plant(-10.52, -2.95, 4.17, 0)
    plant(-13.38, -6.61, 4.62, 1)
    plant(-10.97, -9.02, 4.01, 1)
    fixtures.push(
      box(-10.56, -5.94, 0.53, 1.47, 0.68),
      box(-10.99, -5.94, 0.11, 1.47, 1.4),
    )
    places.push({ x: -10.56, z: -5.94, r: 1.63 })
    for (const z of [-11, -7, -3, 1])
      fixtures.push(circle(shore(b, z) - 4.17, z, 0.16, 0.84))
  }
  const xBall = first ? 0.51 : canal ? b.bridge - 6 : (n >> 4) % 5
  const zBall = first ? -2.04 : b.middle + 0.26
  if (ball) places.push({ x: xBall, z: zBall, r: 0.9 })
  if (first) {
    build({ ...house(-6.92, -8.1, -1, -1, 0.02, 0), roof: 0 })
    build(house(-12.69, -9.51, -2, -1, 0.02, 1))
    build(house(7.2, 5.93, 1, 1, -0.28, 2))
    build(house(-10.4, 5.82, -1, 1, 0.26, 3))
    plant(-3.19, -7.84, 3.89, 0)
    plant(2.19, -9.91, 4.42, 1)
    plant(10.84, -6.19, 3.95, 2)
    plant(3.55, 4.33, 3.13, 0)
    fixtures.push(
      circle(-7.88, -4.21, 0.88, 1.02),
      circle(-9.65, -4.34, 0.44, 1.94),
    )
    toys.push(toy('sign', -2.58, -2.64), toy('mat', -2.9, 2.74))
    for (let k = 0; k < 3; k++) toys.push(toy('cone', -1.96, -9.42 + 0.97 * k))
    if (animal) {
      animal.x = -1.15
      animal.z = 0
      animal.homeX = -5.76
      animal.homeZ = -1.14
    }
  }
  if (canal)
    for (let k = -4; k <= 4; k += 2)
      for (const s of [-1, 1])
        fixtures.push(circle(b.bridge + k, b.middle + s * 1.73, 0.12, 0.91))
  if (!first && animal) {
    animal.homeX = canal ? b.bridge + 6 : 0
    animal.homeZ = b.middle
    places.push({ x: animal.homeX, z: animal.homeZ, r: 2 })
  }
  const postX = first ? -9.65 : canal ? b.bridge - 6.15 : 4.1
  const postZ = first ? -4.34 : b.middle - 1.8
  if (post && !first) {
    fixtures.push(circle(postX, postZ, 0.46, 1.94))
    places.push({ x: postX, z: postZ, r: 0.55 })
  }
  if (bench) {
    fixtures.push(
      box(px, pz + 3.1, 1.47, 0.46, 0.68),
      box(px, pz + 2.71, 1.47, 0.1, 1.4),
    )
    places.push({ x: px, z: pz + 3.1, r: 1.7 })
  }
  if (!first) {
    if (selected(i, j, 75, 2, 0.27))
      toys.push(toy('sign', canal ? b.bridge - 6 : -4.2, b.middle + 2.15))
    if (selected(i, j, 2, 2, 0.2))
      toys.push(toy('mat', canal ? b.bridge + 6 : -1.4, b.middle))
    const type = selected(i, j, 32, 2, 0.25)
      ? 'cone'
      : selected(i, j, 33, 2, 0.23)
        ? 'pin'
        : selected(i, j, 34, 2, 0.26)
          ? 'parcel'
          : undefined
    if (type)
      for (let k = 0; k < (type === 'parcel' ? 2 : 3); k++)
        toys.push(
          toy(type, (canal ? b.bridge - 8 : 5.8) + k * 0.95, b.middle + 1.1),
        )
    for (const t of toys)
      places.push({ x: t.x, z: t.z, r: t.kind === 'mat' ? 1 : 0.46 })
  }
  // 先に道、次に建物、最後に木を置く。敷地に入らない候補は隣に押し込まず余白にする。
  for (let k = 0; k < 25; k++) {
    const a = i * 5 + (k % 5) - 2,
      c = j * 5 + Math.floor(k / 5) - 2
    const x = (a - i * 5) * 7.2 + (unit(a, c, 47) - 0.5) * 1.72
    const z = (c - j * 5) * 7.2 + (unit(a, c, 7) - 0.5) * 1.72
    if (first && Math.abs(x) < 12 && Math.abs(z) < 12) continue
    const site = closest(b, x, z)
    const angle = site.angle + (unit(a, c, 32) - 0.5) * 0.32
    const home = house(x, z, a, c, angle)
    const r = Math.hypot(home.width, home.depth)
    if (
      unit(a, c, 8) < [0.92, 0.4, 0.54, 0.89, 0.79][district] &&
      free(x, z, r)
    )
      build(home)
  }
  for (let k = 0; k < (district === 1 ? 56 : 30); k++) {
    const x = (unit(i, j, 63 + 2 * k) - 0.5) * 33
    const z = (unit(i, j, 64 + 2 * k) - 0.5) * 33
    if (first && Math.abs(x) < 12 && Math.abs(z) < 12) continue
    if (free(x, z, 1.18))
      plant(x, z, 3.3 + unit(i, j, 330 + k) * 1.37, (n + k) % 3)
  }
  return {
    ...b,
    kind,
    px,
    pz,
    garden,
    animal,
    houses,
    trees,
    fixtures,
    toys,
    post,
    postX,
    postZ,
    bench,
    beach,
    landing,
    ball,
    xBall,
    zBall,
    showFeature,
    spot,
    spotX,
    spotZ,
    active: false,
    spin: 0,
    burst: 0,
    jet: 0,
    turn: 0,
  }
}
export type Block = ReturnType<typeof plan> & { x: number; z: number }
