import {
  captureBuilding,
  inMirror,
  reflection,
  transient,
} from '../src/demos/mitaka-station/reflection'
import { atrium } from '../src/demos/mitaka-station/atrium'
import {
  beltPath,
  beltSpeed,
  pitch,
  treadWidth,
} from '../src/demos/mitaka-station/belt'
import { board, carry } from '../src/demos/mitaka-station/rider'
import { expect, test } from '@playwright/test'
import { controller } from '../src/demos/mitaka-station/control'
import { gateDoors, onModel } from '../src/demos/mitaka-station/equipment'
import { gait, stride } from '../src/demos/mitaka-station/gait'
import { spacing } from '../src/demos/mitaka-station/spacing'
import {
  catalog,
  planOutfits,
  type Part,
} from '../src/demos/mitaka-station/people/outfit'
import { passengerPaths } from '../src/demos/mitaka-station/people/passenger-paths'
import wardrobe from '../src/demos/mitaka-station/assets/passengers/index.json' with {
  type: 'json',
}
import { passengers, walk } from '../src/demos/mitaka-station/passengers'
import { boardingDoors, ride } from '../src/demos/mitaka-station/exchange'
import {
  service,
  stationClock,
  period,
} from '../src/demos/mitaka-station/traffic'
import {
  Box3,
  BoxGeometry,
  InstancedMesh,
  MeshBasicMaterial,
  Euler,
  Matrix4,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  Vector3,
  Group,
  HalfFloatType,
  type WebGLRenderer,
} from 'three'
import { prepareCamera } from '../src/demos/mitaka-station/depth'
import { follow } from '../src/demos/mitaka-station/camera'
import {
  escalator,
  rampSpan,
  rampHeight,
  northBank,
  lockers,
  queue,
  landingRail,
  routeHeight,
  centerRail,
  blocks,
  eastStair,
  westStair,
  eastDrinks,
  halfWidth,
  gateLane,
  height,
  islands,
  openingLength,
  radius,
  ramps,
  run,
} from '../src/demos/mitaka-station/layout'
import {
  marketEdge,
  riceCounterX,
  riceFixtures,
} from '../src/demos/mitaka-station/store-layout'
import { move, passBy, type Walker } from '../src/demos/mitaka-station/movement'
import { between } from '../src/demos/mitaka-station/next/hero'

test('mitaka-station の主人公は向きの補間を繰り返しても傾いたり反転したりしない', () => {
  const root = new Group()
  const poses = between(root, [])
  const step = Math.PI / 12
  for (const sign of [1, -1]) {
    for (let i = 1; i <= 24; i++) {
      const yaw = sign * i * step
      // 実際の更新と同じく、前の描画で戻した x と z は書き換えない。
      root.rotation.y = yaw
      poses.keep()
      for (const t of [0.5, 1]) {
        poses.view(t)
        const up = new Vector3(0, 1, 0).applyQuaternion(root.quaternion)
        expect(up.y).toBeCloseTo(1, 8)
        const forward = new Vector3(0, 0, 1).applyQuaternion(root.quaternion)
        const delta =
          Math.atan2(forward.x, forward.z) - (yaw - sign * step * (1 - t))
        expect(Math.atan2(Math.sin(delta), Math.cos(delta))).toBeCloseTo(0, 8)
      }
    }
  }
})

test('mitaka-station の改札の手前で止まり、改札沿いには歩ける', () => {
  const west = { x: -23, y: height, z: -5 }
  move(west, -12, 0)
  expect(west.x).toBeGreaterThan(-27)
  expect(west.x).toBeLessThan(-26.6)
  move(west, -4, 6)
  expect(west.z).toBeCloseTo(1)
  const south = { x: 0, y: height, z: 20 }
  move(south, 0, 10)
  expect(south.z).toBeGreaterThan(23.5)
  expect(south.z).toBeLessThan(24)
})

test('mitaka-station の主改札で乗客が通る間は差し替えた羽根も開いたままになる', () => {
  const scene = new Scene()
  const doors = gateDoors(scene)
  doors([{ x: -28, y: height, z: -gateLane }], 1)
  const gates = new Group()
  gates.name = 'gates'
  const wings = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 4)
  wings.userData.assembly = 'WingIn'
  const pose = new Matrix4()
  for (const [i, direction] of [-1, 1].entries())
    for (const [j, side] of [-1, 1].entries()) {
      pose.makeRotationY((side * Math.PI) / 2)
      pose.setPosition(-28, height + 0.57, direction * gateLane + side * 0.3)
      wings.setMatrixAt(i * 2 + j, pose)
    }
  gates.add(wings)
  scene.add(gates)
  expect(scene.children).toEqual([gates])
  const tips = () =>
    [0, 1, 2, 3].map((i) => {
      wings.getMatrixAt(i, pose)
      return new Vector3(0.294, 0, 0).applyMatrix4(pose)
    })
  const entering = tips()
  for (const tip of entering.slice(0, 2)) expect(tip.x).toBeGreaterThan(-27.72)
  for (const tip of entering.slice(2)) expect(tip.x).toBeCloseTo(-28)
  doors([{ x: -28, y: height, z: gateLane }], 1)
  const leaving = tips()
  for (const tip of leaving.slice(0, 2)) expect(tip.x).toBeCloseTo(-28)
  for (const tip of leaving.slice(2)) expect(tip.x).toBeLessThan(-28.28)
})

test('mitaka-station の各ホームへ東の階段から下り、西から戻れる', () => {
  for (const z of islands) {
    const p = { x: -23, y: height, z: -5 }
    move(p, 22, 0)
    move(p, 0, z - p.z)
    move(p, 21, 0)
    expect(p.y).toBe(0)
    move(p, 0, 10)
    expect(p.z - z).toBeLessThanOrEqual(halfWidth - radius)
    expect(p.z - z).toBeGreaterThan(5)
    move(p, -41, 0)
    move(p, 0, z - p.z)
    move(p, 20, 0)
    expect(p.y).toBe(height)
    expect(p.x).toBeCloseTo(-1)
  }
})

test('mitaka-station の3～6番線の西階段で中央手すりを避け、踊り場で反対側に移れる', () => {
  for (const z of [0, -19]) {
    const ramp = ramps.find((r) => r.top === westStair && r.z === z)!
    const rail = centerRail(ramp)!
    // 下側の手すりは開口の先の床を歩く人には当たらない。
    const above: Walker = { x: westStair - 10, y: height, z: z - 2.5 }
    move(above, 0, 5)
    expect(above.z).toBeCloseTo(z + 2.5)
    expect(above.ramp).toBeUndefined()
    const p: Walker = { x: westStair + 1, z: rail, y: height }
    move(p, -2, 0)
    expect(p.ramp).toBeUndefined()
    move(p, 0, -0.72)
    move(p, westStair - 2 - p.x, 0)
    expect(p.ramp).toBe(ramp)
    move(p, 0, 2)
    expect(p.z).toBeLessThanOrEqual(rail - radius)
    move(p, -4, 0)
    expect(p.y).toBeCloseTo(3)
    move(p, 0, 1.6)
    expect(p.z).toBeGreaterThan(rail + radius)
    move(p, -2, 0)
    move(p, 0, -3)
    expect(p.z).toBeGreaterThanOrEqual(rail + radius)
    move(p, -5, 0)
    expect(p.y).toBe(0)
  }
})

test('mitaka-station の階段とエスカレーターは両端からだけ出入りできる', () => {
  for (const r of ramps) {
    const p: Walker = { x: r.top - r.sign * 0.8, y: height, z: r.z }
    if (r.belt) {
      move(p, r.sign * 2, 0)
      expect(p.y).toBe(height)
      p.x = r.top + r.sign * (rampSpan(r) + 0.8)
      p.y = 0
      move(p, -r.sign * (rampSpan(r) / 2 + 0.8), 0)
    } else move(p, r.sign * (rampSpan(r) / 2 + 0.8), 0)
    expect(p.y).toBeCloseTo(height / 2)
    move(p, 0, 6)
    expect(p.z - r.z).toBeLessThanOrEqual(r.width / 2 - radius)
    if (!r.belt) {
      move(p, r.sign * (rampSpan(r) / 2 + 0.6), 0)
      expect(p.y).toBe(0)
    }
    move(p, -r.sign * (r.belt ? rampSpan(r) / 2 + 0.8 : rampSpan(r) + 1.4), 0)
    expect(p.y).toBe(height)
    const side: Walker = {
      x: r.top + r.sign * 5,
      y: height,
      z: r.z + r.width / 2 + 1,
    }
    move(side, 0, -3)
    expect(side.ramp).toBeUndefined()
    expect(side.z - r.z).toBeGreaterThanOrEqual(r.width / 2 + radius)
  }
})

test('mitaka-station のホーム端で内側を向いても肩越しの距離を保つ', () => {
  const camera = new PerspectiveCamera()
  const look = follow(camera)
  for (const side of [-1, 1]) {
    const edge = { x: -60, y: 0, z: side * (halfWidth - radius) }
    expect(look(edge, (-side * Math.PI) / 2, 0.12, 1 / 60, false)).toBeCloseTo(
      3,
    )
    expect(Math.abs(camera.position.z)).toBeLessThan(halfWidth + 0.1)
  }
})

test('mitaka-station で動きを減らすと階段の入口で俯角が変わらない', () => {
  const camera = new PerspectiveCamera()
  const look = follow(camera)
  const p: Walker = { x: eastStair - 0.01, y: height, z: 0 }
  look(p, 0, 0.12, 1 / 60, true)
  const before = camera.position.y - p.y
  const pitch = camera.rotation.x
  move(p, 0.03, 0)
  expect(p.ramp).toBeDefined()
  look(p, 0, 0.12, 1 / 60, true)
  expect(camera.position.y - p.y).toBeCloseTo(before, 5)
  expect(camera.rotation.x).toBeCloseTo(pitch, 5)
})

test('mitaka-station は階段の手すり越しに人物を追い、案内板の下を通る', () => {
  const camera = new PerspectiveCamera()
  const look = follow(camera)
  const p: Walker = { x: eastStair - 0.1, y: height, z: 1.62 }
  move(p, 6, 0)
  for (let i = 0; i < 50; i++)
    expect(look(p, -0.3, 0.12, 1 / 60, false)).toBeGreaterThan(2)
  look({ x: -12, y: height, z: -5 }, 0, 0.8, 1 / 60, false)
  expect(camera.position.y).toBeLessThan(height + 2.5)

  // 西階段の中段では、肩の高さから横を向いても視点を囲いの内側に残す。
  const west: Walker = { x: westStair + 0.1, y: height, z: 19 }
  move(west, -6.1, 0)
  expect(west.ramp).toBeDefined()
  for (const direction of [-1, 1]) {
    look(west, (direction * Math.PI) / 2, 0, 1 / 60, true)
    expect(Math.abs(camera.position.z - west.z)).toBeLessThan(1.95)
  }
})

test('mitaka-station の電車は停車中に位置が変わらず、各駅停車だけ折り返す', () => {
  for (let track = 1; track <= 6; track++) {
    const start = service(track, 0)
    const departure = start.phase > 0 ? 150 - start.phase : -start.phase
    const arrival = departure - start.dwell
    const approach = service(track, arrival - 5)
    const stopped = service(track, departure - 5)
    expect(stopped.row.time).toBe(stationClock(departure))
    expect(stopped.row.status).toBe('停車中')
    expect(stopped.x).toBeCloseTo(0)
    expect(stopped.speed).toBe(0)
    expect(approach.open).toBe(0)
    expect(service(track, arrival).open).toBe(0)
    expect(stopped.open).toBe(1)
    expect(service(track, departure - 0.65).open).toBeGreaterThan(0)
    expect(service(track, departure - 0.65).open).toBeLessThan(1)
    expect(service(track, departure).open).toBe(0)
    const leaving = service(track, departure + 5)
    expect(Math.sign(approach.x)).toBe(track < 5 ? 1 : -1)
    expect(Math.sign(leaving.x)).toBe(track === 3 || track === 4 ? -1 : 1)
    expect(leaving.row.time).toBe(stationClock(departure + 150))
  }
})

test('mitaka-station の6番線で見下ろしても、吊り案内の下に視点が収まる', () => {
  const camera = new PerspectiveCamera()
  const look = follow(camera)
  for (let x = 64; x < 86; x += 0.25) {
    look({ x, y: 0, z: -21.19 }, 0, 0.8, 1 / 60, false)
    expect(camera.position.y).toBeLessThan(2.56)
  }
})

test('mitaka-station の手すりとホーム端でドラッグに合わせて視点が連続して回る', () => {
  const camera = new PerspectiveCamera()
  const look = follow(camera)
  const p: Walker = { x: eastStair - 0.1, y: height, z: 1.62 }
  move(p, 6, 0)
  for (const player of [p, { x: -60, y: 0, z: 5.17 }]) {
    let previous = 0
    for (let i = 0; i <= 420; i += 8) {
      look(player, -i * 0.006, 0.12, 1 / 60, false)
      const current = -camera.rotation.y - Math.PI / 2
      const delta = current - previous
      if (i > 0)
        expect(
          Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))),
        ).toBeLessThan(0.17)
      if (player === p) expect(current).toBeCloseTo(-i * 0.006)
      previous = current
    }
  }
})

test('mitaka-station の待ち列では人の手前で止まり、斜めに動くと横へ抜ける', () => {
  const p = { x: 3.25, y: 0, z: 2.2 }
  const q = { x: p.x, y: 0, z: 4.04 }
  move(p, 0, 3, [q])
  expect(q.z - p.z).toBeGreaterThanOrEqual(0.599)
  move(p, 1, 1, [q])
  expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeGreaterThan(0.599)
  expect(p.x).toBeGreaterThan(4)
})

test('mitaka-station の柱と備品は重ならず、両側に通路が残る', () => {
  for (const z of islands) {
    const fixtures = blocks.filter((b) => b.z === z && b.bottom === 0)
    for (const [i, a] of fixtures.entries()) {
      for (const b of fixtures.slice(i + 1))
        expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual((a.w + b.w) / 2)
    }
    for (const side of [-1, 1]) {
      const walker = { x: -96, y: 0, z: z + side * 3 }
      move(walker, 192, 0)
      expect(walker.x).toBeCloseTo(96)
    }
  }
})

test('mitaka-station の西のホームで待合室とらせん階段を両側から回れる', () => {
  for (const z of [-19, 0]) {
    for (const side of [-1, 1]) {
      for (const [x, depth, offset = 0] of [
        [-53.57, 1.37],
        [-67.86, 2.32],
        [-73.423, 2.13],
        [-47.18, 1.68, -0.576],
      ]) {
        const p = { x, y: 0, z: z + side * 3 }
        move(p, 0, -side * 4)
        expect(side * (p.z - z - offset)).toBeGreaterThanOrEqual(
          depth / 2 + radius - 0.001,
        )
        expect(side * (p.z - z - offset)).toBeLessThanOrEqual(
          depth / 2 + radius + 0.061,
        )
      }
      const p = { x: -51, y: 0, z: z + side * 3 }
      move(p, -72, 0)
      expect(p.x).toBeCloseTo(-123)
      move(p, 0, -side * 6)
      expect(p.z).toBeCloseTo(z - side * 3)
      move(p, 70, 0)
      expect(p.x).toBeCloseTo(-53)
    }
  }
})

test('mitaka-station の東通路で各エレベーターの扉まで進み、囲いの外を回れる', () => {
  const lifts = blocks.filter((b) => b.kind === 'lift')
  expect(lifts.map((b) => b.z)).toEqual(islands)
  for (const b of lifts) {
    const p = { x: 21.3, y: height, z: b.z }
    move(p, 3, 0)
    const front = b.x - b.w / 2 - radius
    expect(p.x).toBeLessThanOrEqual(front + 0.001)
    expect(p.x).toBeGreaterThan(front - 0.1)
    move(p, 0, 2.03)
    move(p, 3.5, 0)
    expect(p.x).toBeGreaterThan(b.x + b.w / 2 + radius)
    move(p, 0, -2.03)
    expect(p.z).toBeCloseTo(b.z)
    move(p, -3, 0)
    expect(p.x).toBeGreaterThanOrEqual(b.x + b.w / 2 + radius - 0.001)
    expect(p.y).toBe(height)
  }
})

for (const reversedDepthBuffer of [false, true])
  test(`mitaka-station は床が映るときだけ反射を描き、通常の描画に表示を引き継がない（奥行きの反転: ${reversedDepthBuffer}）`, () => {
    const scene = new Scene()
    const camera = new PerspectiveCamera(55, 1.6, 0.045, 365)
    camera.position.y = height + 1.57
    const train = new Group()
    const hidden = new Group()
    hidden.visible = false
    scene.add(train, hidden)
    for (const group of [train, hidden]) {
      inMirror.set(group, (active) => {
        group.visible = !active
      })
    }
    let calls = 0
    const renderer = {
      capabilities: { reversedDepthBuffer },
      domElement: { width: 1280, height: 800 },
      setRenderTarget() {},
      render() {
        calls++
        expect(train.visible).toBe(false)
        if (calls === 2) throw new Error('描画中断')
      },
    } as unknown as WebGLRenderer
    prepareCamera(renderer, camera)
    const draw = reflection(renderer, scene, camera, HalfFloatType)
    camera.rotation.x = Math.PI / 3
    expect(draw()).toBeNull()
    expect(calls).toBe(0)
    // 少し上を向いても、画面の下に床が残る。
    camera.rotation.x = Math.PI / 12
    expect(draw()).not.toBeNull()
    expect(train.visible).toBe(true)
    expect(hidden.visible).toBe(false)
    expect(draw).toThrow('描画中断')
    expect(train.visible).toBe(true)
    expect(hidden.visible).toBe(false)
    camera.position.y = 1.57
    expect(draw()).toBeNull()
    expect(calls).toBe(2)
  })

test('mitaka-station の昇降路で別のシーンにガラスを加えても発車標が同じ区画に付く', () => {
  const scene = new Scene()
  const east = new Group()
  east.name = 'east'
  const attached: Group[] = []
  onModel(scene, 'east', () => {
    new Scene().add(new Group())
  })
  onModel(scene, 'east', (model) => {
    if (model instanceof Group) attached.push(model)
  })
  scene.add(east)
  scene.add(new Group())
  expect(attached).toEqual([east])
})

test('mitaka-station の環境マップに仮の部材や前のフレームの反射を残さない', () => {
  const scene = new Scene()
  const base = new Group()
  const hidden = new Group()
  const fixed = new Group()
  hidden.visible = false
  scene.add(base, hidden, fixed)
  const platform = new Group()
  fixed.add(platform)
  transient.add(platform)
  transient.add(base)
  transient.add(hidden)
  const mirror = { value: 'floor' }
  const cafeVisible = { value: true }
  const material = new ShaderMaterial({ uniforms: { mirror, cafeVisible } })
  expect(() =>
    captureBuilding(scene, material, () => {
      expect(base.visible).toBe(false)
      expect(platform.visible).toBe(false)
      expect(hidden.visible).toBe(false)
      expect(fixed.visible).toBe(true)
      expect(mirror.value).toBeNull()
      expect(cafeVisible.value).toBe(false)
      throw new Error('描画中断')
    }),
  ).toThrow('描画中断')
  expect(base.visible).toBe(true)
  expect(platform.visible).toBe(true)
  expect(hidden.visible).toBe(false)
  expect(mirror.value).toBe('floor')
  expect(cafeVisible.value).toBe(true)
})

test('mitaka-station の吹き抜けでは4階行きの踏段の上が空き、入口の前を横切れる', () => {
  // 上階の見える範囲を組み替えても、2本の踏段から頭の高さまでに床や梁が入らない。
  const path = beltPath(4.67, 0.82)
  const ceiling: Box3[] = []
  atrium(new Scene(), (x, y, z, w, h, d, _coat, tilt = 0, cross = 0) => {
    const bounds = new Box3().setFromCenterAndSize(
      new Vector3(),
      new Vector3(w, h, d),
    )
    const matrix = new Matrix4()
      .makeRotationFromEuler(new Euler(cross, 0, tilt))
      .setPosition(x, y, z)
    ceiling.push(bounds.applyMatrix4(matrix))
  })
  const entrance = blocks.find((b) => b.kind === 'upper')!
  for (const side of [-1, 1]) {
    const lane = entrance.z + side * 0.849
    for (let i = 0; i <= 100; i++) {
      const step = path.floor((path.length * i) / 100)
      const space = new Box3().setFromCenterAndSize(
        new Vector3(6.65 + path.span - step.x, height + step.y + 1, lane),
        new Vector3(0.15, 2, treadWidth),
      )
      expect(ceiling.some((b) => b.intersectsBox(space))).toBe(false)
    }
  }
  const p: Walker = { x: 0, y: height, z: entrance.z }
  move(p, 8, 0)
  const gap = entrance.x - entrance.w / 2 - p.x
  expect(gap).toBeGreaterThanOrEqual(radius)
  expect(gap).toBeLessThan(radius + 0.061)
  move(p, -2, 0)
  move(p, 0, 10)
  expect(p.z).toBeCloseTo(entrance.z + 10)
  expect(p.y).toBe(height)
  expect(p.ramp).toBeUndefined()
})

test('mitaka-station の5・6番線は囲いの東に乗降スペースがあり、端は壁で止まる', () => {
  const p: Walker = { x: 24.9, y: height, z: -19 }
  move(p, 2.3, 0)
  expect(p.x).toBeCloseTo(27.2)
  move(p, 0, 2.8)
  move(p, 4, 0)
  expect(p.x).toBeGreaterThan(28)
  expect(p.x).toBeLessThan(28.6)
  move(p, 0, 6)
  expect(p.z).toBeLessThan(-13.7)
  expect(p.y).toBe(height)
})

test('mitaka-station の東の通路で貸し傘と柱をよけ、3・4番線と1・2番線の上り口に回れる', () => {
  const rack: Walker = { x: 22.64, y: height, z: 15 }
  move(rack, 0, 4)
  expect(rack.z).toBeGreaterThan(16.66)
  expect(rack.z).toBeLessThan(16.76)
  for (const z of [0, 19]) {
    const p: Walker = { x: 24.1, y: height, z: z - 3 }
    move(p, 0, 2)
    expect(p.z).toBeLessThan(z - 2.34)
    move(p, 24.98 - p.x, 0)
    move(p, 0, z - p.z)
    expect(p.z).toBeCloseTo(z)
    move(p, 2.1, 0)
    expect(p.x).toBeCloseTo(27.08)
    move(p, 0, -1)
    expect(p.z).toBeGreaterThan(z - 0.47)
    expect(p.z).toBeLessThan(z - 0.36)
    expect(p.ramp).toBeUndefined()
  }
})

test('mitaka-station の1・2番線で東の自販機と回収箱をよけて上り口に回れる', () => {
  const { x, z, w, d } = eastDrinks
  // 東から見て左の機体、中央寄りの回収箱、右の機体の前まで歩く。
  for (const offset of [1, -0.44, -1.1]) {
    const p = { x: x + 3, y: 0, z: z + offset }
    move(p, -5, 0)
    expect(p.x - x - w / 2).toBeGreaterThanOrEqual(radius)
    expect(p.x - x - w / 2).toBeLessThan(radius + 0.061)
  }
  for (const side of [-1, 1]) {
    const p: Walker = { x: x + 3, y: 0, z: z + side * (d / 2 + radius + 0.1) }
    const r = ramps.find((r) => r.belt && r.z === z && r.sign > 0)!
    move(p, r.top + rampSpan(r) + 1 - p.x, 0)
    move(p, 0, z - p.z)
    move(p, -2, 0)
    expect(p.ramp?.belt).toBe(-1)
    expect(p.y).toBeCloseTo(0)
    move(p, -1, 0)
    expect(p.y).toBeGreaterThan(0.3)
  }
})

test('mitaka-station の降車客は階段を上がり、次の列車が停まってから扉を通る', () => {
  for (let track = 1; track <= 6; track++) {
    const initial = service(track, 0)
    const departure =
      initial.phase > 0 ? period - initial.phase : -initial.phase
    const arrival = departure - initial.dwell
    const parity = Math.abs(service(track, arrival).trip % 2)
    for (const [i, door] of boardingDoors(track).entries()) {
      const walk = ride(track, initial.island, door, parity, i)
      const p = { x: 0, y: 0, z: 0, phase: 0, direction: 0, speed: 0 }
      let high = 0
      let first = 0,
        last = 0
      for (let frame = 0; frame <= (period + 13) * 5; frame++) {
        const t = frame / 5
        const state = service(track, arrival + t)
        walk(p, state)
        const lateral = Math.abs(p.z - initial.island)
        if (lateral > 5.71 && lateral < 5.94) {
          expect(state.open).toBe(1)
          expect(p.x).toBeCloseTo(door)
        }
        if (p.y === height) {
          if (!high) first = p.x
          last = p.x
          high++
        }
        if (t === period) {
          expect(lateral).toBeCloseTo(4.07)
          expect(p.speed).toBe(0)
        }
        if (t === period + 13) expect(lateral).toBeGreaterThan(7)
      }
      expect(high).toBeGreaterThan(0)
      expect(Math.sign(first)).toBe(Math.sign(door))
      expect(Math.sign(last)).toBe(-Math.sign(door))
    }
  }
})

test('mitaka-station の1番線で降車客が階段へ曲がっても主人公に重ならない', () => {
  const player = { x: 21.08, y: 0, z: 21.3 }
  for (const i of [6, 7]) {
    const route = ride(1, 19, boardingDoors(1)[i], 0, i)
    for (const fps of [20, 60]) {
      const p = {
        x: 0,
        y: 0,
        z: 0,
        speed: 0,
        direction: 0,
        phase: 0,
        offsetX: 0,
        offsetZ: 0,
      }
      let min = Infinity
      for (let frame = 0; frame < 12 * fps; frame++) {
        route(p, service(1, 24 + frame / fps))
        passBy(p, player, 1 / fps)
        min = Math.min(
          min,
          Math.hypot(p.x + p.offsetX - player.x, p.z + p.offsetZ - player.z),
        )
      }
      expect(min).toBeGreaterThan(0.76)
    }
  }
})

test('mitaka-station の広場で進路が交差しても、乗客はよける側を変えずに歩く', () => {
  for (const fps of [20, 30, 60]) {
    const dt = 1 / fps
    const p = {
      x: 2.6,
      z: 0,
      y: height,
      speed: 1.2,
      direction: -Math.PI / 2,
      offsetX: 0,
      offsetZ: 0,
    }
    const player = { x: -1, y: height, z: -5 }
    let gap = Infinity,
      fastest = 0,
      steered = 0
    for (let i = 0; i < 6 * fps; i++) {
      const time = i * dt
      p.x = 2.6 - p.speed * time
      player.z = -5 + 1.7 * time
      const { offsetX, offsetZ } = p
      const yaw = passBy(p, player, dt, 0, 1.7)
      fastest = Math.max(
        fastest,
        Math.hypot(p.offsetX - offsetX, p.offsetZ - offsetZ) * fps,
      )
      gap = Math.min(
        gap,
        Math.hypot(p.x + p.offsetX - player.x, p.offsetZ - player.z),
      )
      steered = Math.max(steered, Math.abs(yaw - p.direction))
      if (time > 2.8 && time < 3.3) expect(p.offsetZ).toBeLessThan(-0.3)
    }
    expect(gap).toBeGreaterThan(0.8)
    expect(fastest).toBeLessThanOrEqual(1.151)
    expect(steered).toBeGreaterThan(0.13)
    expect(Math.hypot(p.offsetX, p.offsetZ)).toBeLessThan(0.001)
  }
})

test('mitaka-station で広場の誘導線を横切る乗客同士が重ならない', () => {
  for (const fps of [20, 60]) {
    const people = passengers(),
      separate = spacing(people)
    const player = { x: -1, y: height, z: -5 }
    let nearest = Infinity,
      fastest = 0
    for (let frame = 0; frame <= 30 * fps; frame++) {
      const time = frame / fps,
        dt = frame ? 1 / fps : 0
      player.z = -5 + Math.min(time * 1.7, 10)
      const timetable = Array.from({ length: 6 }, (_, i) =>
        service(i + 1, time),
      )
      for (const p of people) {
        walk(p, dt, timetable)
        passBy(p, player, dt, 0, time < 6 ? 1.7 : 0)
      }
      const old = people.map((p) => [p.spaceX ?? 0, p.spaceZ ?? 0])
      separate(dt, player)
      const nearby: { x: number; z: number }[] = []
      for (const [i, p] of people.entries()) {
        if (dt)
          fastest = Math.max(
            fastest,
            Math.hypot(p.spaceX! - old[i][0], p.spaceZ! - old[i][1]) / dt,
          )
        const x = p.x + p.offsetX! + p.spaceX!,
          z = p.z + p.offsetZ! + p.spaceZ!
        if (p.y !== height || x <= -8 || x >= 7 || Math.abs(z) >= 9) continue
        for (const q of nearby)
          nearest = Math.min(nearest, Math.hypot(x - q.x, z - q.z))
        nearby.push({ x, z })
      }
    }
    expect(nearest).toBeLessThan(Infinity)
    expect(nearest).toBeGreaterThan(0.62)
    expect(fastest).toBeLessThanOrEqual(1.151)
  }
})

test('mitaka-station で同じ顔と髪型の人が改札やホームに並ばない', () => {
  const routes = passengerPaths()
  const outfits = planOutfits(catalog(wardrobe as Part[]), 0, routes)
  expect(outfits).toHaveLength(223)
  const pairs: [number, number][] = []
  for (const [i, a] of outfits.entries()) {
    if (routes[i].sheet) continue
    for (let j = 0; j < i; j++) {
      const b = outfits[j]
      if (routes[j].sheet || a.face.id !== b.face.id || a.hair.id !== b.hair.id)
        continue
      expect(i - j).toBeGreaterThanOrEqual(7)
      pairs.push([i, j])
    }
  }
  // 配役の判定に使った1秒の間も含め、別に作った乗客を動かす。
  const actors = passengers()
  let nearest = Infinity
  for (let frame = 0; frame < period * 4; frame++) {
    const time = frame / 2
    const trains = Array.from({ length: 6 }, (_, i) => service(i + 1, time))
    for (const actor of actors) walk(actor, frame ? 0.5 : 0, trains, time)
    for (const [i, j] of pairs) {
      const a = actors[i],
        b = actors[j]
      nearest = Math.min(nearest, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z))
    }
  }
  expect(nearest).toBeGreaterThan(3)
})

test('mitaka-station の35番は既存の入場列を変えずに先頭から5m先を歩く', () => {
  const group = passengers()
  const first = group[0],
    extra = group.find((p) => p.sheet === 35)!
  expect(first.sheet).toBe(18)
  expect(extra.sheet).toBe(35)
  expect(group.filter((person) => person.sheet === 35)).toHaveLength(1)
  expect(extra.route).toEqual(first.route)
  expect(extra.speed).toBe(first.speed)
  const length = Math.hypot(
    first.route[1][0] - first.route[0][0],
    first.route[1][1] - first.route[0][1],
  )
  expect(extra.distance + length - first.distance).toBeCloseTo(5)
  expect(group[1].distance - extra.distance).toBeCloseTo(8)
})

test('mitaka-station の冒頭30秒は主改札前を横切る人と入退場する人が重ならない', () => {
  const people = passengers()
  const player = { x: -23, y: height, z: -5 }
  const dt = 1 / 60
  let nearest = Infinity
  for (let frame = 0; frame <= 30 * 60; frame++) {
    const time = frame * dt
    const timetable = Array.from({ length: 6 }, (_, i) => service(i + 1, time))
    const nearby: { x: number; z: number }[] = []
    for (const p of people) {
      walk(p, frame ? dt : 0, timetable)
      if (p.y !== height) continue
      passBy(p, player, dt)
      const x = p.x + (p.offsetX ?? 0),
        z = p.z + (p.offsetZ ?? 0)
      // 主改札から両側の列が分かれるところまでを、カメラの手前も含めて見る。
      if (x < -28 || x > -14 || Math.abs(z) > 7) continue
      for (const q of nearby)
        nearest = Math.min(nearest, Math.hypot(x - q.x, z - q.z))
      nearby.push({ x, z })
    }
  }
  expect(nearest).toBeLessThan(Infinity)
  expect(nearest).toBeGreaterThan(0.8)
})

test('mitaka-station の歩行と走行で靴を着いた位置から滑らせない', () => {
  for (const fps of [20, 60])
    for (const speed of [1.06, 1.3, 1.7, 2.85, 4.6]) {
      const pose = gait()
      const body = {
        scale: 1,
        width: 0.93,
        depth: 1.04,
        shoulder: 0.18,
        neck: 0,
      }
      const last = new Map<number, number>()
      let drift = 0,
        ground = 0,
        cycles = 0,
        contacts = 0
      for (let frame = 0; frame <= fps * 5; frame++) {
        const z = (frame * speed) / fps
        const previous = pose.phase
        stride(pose, body, 0, 0, z, 0, 1 / fps, undefined, undefined, speed)
        cycles += (pose.phase - previous + 1) % 1
        for (const f of pose.legs) {
          if (!f.planted) {
            last.delete(f.side)
            continue
          }
          // 足首を直に参照せず、股関節から骨をたどり靴底の回転の中心を測る。
          const forward =
            f.hipZ - 0.415 * (Math.sin(f.thigh) + Math.sin(f.shin))
          const y =
            pose.waist -
            0.415 * (Math.cos(f.thigh) + Math.cos(f.shin)) * Math.cos(f.roll)
          const pivot = f.pitch < 0 ? -0.064 : 0.12
          const foot =
            z +
            body.depth *
              (forward -
                Math.cos(f.yaw) *
                  (0.078 * Math.sin(f.pitch) + pivot * (1 - Math.cos(f.pitch))))
          ground = Math.max(
            ground,
            Math.abs(y - 0.078 * Math.cos(f.pitch) - pivot * Math.sin(f.pitch)),
          )
          const planted = last.get(f.side)
          if (planted === undefined) {
            last.set(f.side, foot)
            contacts++
          } else drift = Math.max(drift, Math.abs(foot - planted))
        }
      }
      // 足が止まっていても一歩が長すぎれば滑って見える。実移動5秒分の歩数も調べる。
      const cadence = (cycles * 2 * 60) / 5
      if (speed === 1.7) {
        expect(cadence).toBeGreaterThan(120)
        expect(cadence).toBeLessThan(140)
      }
      if (speed === 4.6) {
        expect(cadence).toBeGreaterThan(175)
        expect(cadence).toBeLessThan(200)
      }
      expect(contacts).toBeGreaterThan(6)
      expect(ground).toBeLessThan(0.001)
      expect(drift).toBeLessThan(0.001)
    }
})

test('mitaka-station で同じ速さの人が異なる歩幅でも、支持脚は着地点に残る', () => {
  const counts = []
  for (const paceScale of [0.92, 1.055]) {
    const pose = gait()
    const body = {
      scale: 1,
      width: 1,
      depth: 1,
      shoulder: 0.169,
      neck: 0,
      paceScale,
      rhythmRate: paceScale < 1 ? 0.8 : 1.2,
      variation: paceScale < 1 ? 0.015 : 0.03,
    }
    const anchors = new Map<number, number>()
    const steps: number[] = []
    let contacts = 0,
      drift = 0
    for (let i = 0; i < 600; i++) {
      const z = (i * 1.33) / 60
      stride(pose, body, 0, 0, z, 0, 1 / 60, undefined, undefined, 1.33)
      steps.push(pose.stepLength)
      for (const f of pose.legs) {
        if (!f.planted) {
          anchors.delete(f.side)
          continue
        }
        const prev = anchors.get(f.side)
        if (prev === undefined) {
          contacts++
          anchors.set(f.side, f.anchorZ)
        } else drift = Math.max(drift, Math.abs(prev - f.anchorZ))
      }
    }
    expect(drift).toBeLessThan(0.001)
    const spread = Math.max(...steps) - Math.min(...steps)
    expect(spread).toBeGreaterThan(0.01)
    expect(spread).toBeLessThan(0.05)
    counts.push(contacts)
  }
  expect(counts[0]).toBeGreaterThan(counts[1])
})

test('mitaka-station で左右に切り返して後退するときは、前の進路に片足を残さない', () => {
  const body = { scale: 1, width: 1, depth: 1, shoulder: 0.169, neck: 0 }
  for (const fps of [20, 30, 60]) {
    const pose = gait()
    let x = 0,
      z = 0,
      reach = 0,
      dragged = 0
    const slides = [0, 0]
    let last: number[][][] | undefined
    const drive = controller(Math.PI / 2)
    const dt = 1 / fps
    for (const [dx, dz, ticks] of [
      [0, 1, 19],
      [0, -1, 23],
      [0, 1, 13],
      [0, -1, 14],
      [-1, 0, 48],
    ]) {
      for (let frame = 0; frame < Math.round((fps * ticks) / 60); frame++) {
        drive.steer(dx * 1.7, dz * 1.7, dt, false)
        x += drive.x * dt
        z += drive.z * dt
        if (Math.hypot(drive.x, drive.z) * dt > 0.0001)
          drive.face(drive.x, drive.z, dt, false)
        stride(pose, body, x, height, z, drive.heading, dt)
        // 踵と母指球のうち、動きの小さいほうを支点とみなす。
        const soles = pose.legs.map((foot) =>
          [-0.064, 0.12].map((at) => {
            const reach =
              at * Math.cos(foot.pitch) - 0.078 * Math.sin(foot.pitch)
            return [
              foot.worldX + reach * Math.sin(foot.facing),
              foot.worldZ + reach * Math.cos(foot.facing),
            ]
          }),
        )
        pose.legs.forEach((foot, i) => {
          reach = Math.max(reach, Math.abs(foot.x))
          slides[i] =
            foot.planted && last
              ? slides[i] +
                Math.min(
                  ...soles[i].map(([px, pz], k) =>
                    Math.hypot(px - last![i][k][0], pz - last![i][k][1]),
                  ),
                )
              : 0
          dragged = Math.max(dragged, slides[i])
        })
        last = soles
      }
    }
    // 横幅を狭く保つと、踏み直すまで床の足を引きずる。脚が届く 30 cm までは許し、
    // 引きずった長さを直接測る。
    expect(reach).toBeLessThan(0.3)
    expect(dragged).toBeLessThan(fps < 30 ? 0.3 : 0.2)
    expect(pose.legs.some((foot) => foot.planted)).toBe(true)
  }
})

test('mitaka-station の東西の階段で靴底を踏面の中央に置く', () => {
  const body = {
    scale: 0.92,
    width: 0.88,
    depth: 1.07,
    shoulder: 0.19,
    neck: 0.01,
  }
  const hero = { scale: 1, width: 1, depth: 1, shoulder: 0.169, neck: 0 }
  for (const build of [hero, body])
    for (const ramp of ramps.filter((r) => !r.belt))
      for (const dir of [-1, 1]) {
        const pose = gait()
        let error = 0
        for (let frame = 1; frame < 360; frame++) {
          const t = dir > 0 ? frame / 360 : 1 - frame / 360
          const x = ramp.top + ramp.sign * t * run
          const y =
            build === hero
              ? rampHeight(ramp, t * run)
              : routeHeight(x, ramp.z, height * (1 - t))
          const facing = dir * ramp.sign
          stride(
            pose,
            build,
            x,
            y,
            ramp.z,
            (facing * Math.PI) / 2,
            1 / 60,
            ramp,
          )
          const foot = pose.legs.find((f) => f.planted)!
          const center = x + facing * (foot.z + 0.052) * build.depth
          // 踊り場を挟んだ段数は、実装の高さ関数から独立に検査する。
          const steps = ramp.top === westStair ? (ramp.z === 19 ? 18 : 16) : 0
          const depth = steps === 16 ? 1.3 : steps === 18 ? (7 * run) / 41 : 0
          const pitch = steps ? (run - depth) / (2 * steps - 2) : run / 36
          const d = (center - ramp.top) * ramp.sign
          const edge = (run - depth) / 2
          const flat = steps > 0 && d > edge && d < run - edge
          const down = steps > 0 && d >= run - edge
          const begin = flat ? edge : down ? run - edge : 0
          const length = flat ? depth / (steps === 16 ? 4 : 7) : pitch
          const i = Math.floor((d - begin) / length)
          const rise = flat
            ? steps
            : steps
              ? (down ? steps : 0) + i + 1
              : i + 0.5
          error = Math.max(
            error,
            Math.abs(d - begin - (i + 0.5) * length),
            Math.abs(
              y +
                build.scale * (foot.y - 0.078) -
                height * (1 - rise / (steps ? 2 * steps : 36)),
            ),
          )
        }
        expect(error).toBeLessThan(0.001)
      }
})

test('mitaka-station の上りエスカレーターで立ち止まると両足が同じ段に乗る', () => {
  const body = { scale: 1, width: 1, depth: 1, shoulder: 0.169, neck: 0 }
  expect(escalator.flat / pitch).toBeGreaterThanOrEqual(2)
  expect(escalator.floor(escalator.length / 2).angle).toBeCloseTo(-Math.PI / 6)
  for (const ramp of ramps.filter((r) => r.belt)) {
    const p: Walker = {
      x: ramp.top + ramp.sign * rampSpan(ramp),
      y: 0,
      z: ramp.z,
      ramp,
    }
    let maxJump = 0
    const ride = board(ramp, 0.39, p)
    const pose = gait()
    let maxError = 0
    for (let frame = 0; frame < 960; frame++) {
      const time = 0.39 + frame / 30
      const prevX = p.x,
        prevY = p.y
      const { done, walking } = carry(p, ride, time)
      maxJump = Math.max(maxJump, Math.hypot(p.x - prevX, p.y - prevY))
      if (done) break
      const dir = -ramp.sign
      stride(
        pose,
        body,
        p.x,
        p.y,
        p.z,
        (dir * Math.PI) / 2,
        1 / 30,
        ramp,
        walking ? 1 / 30 : 0,
      )
      if (walking || frame < 33) continue
      const t = escalator.chain(ride.index * pitch - time * beltSpeed)
      for (const f of pose.legs) {
        expect(f.planted).toBe(true)
        maxError = Math.max(
          maxError,
          Math.abs(p.y + f.y - 0.078 - t.y),
          Math.abs(p.x - ramp.top - ramp.sign * t.x),
        )
        expect(Math.abs(f.z)).toBeLessThan(0.09)
      }
    }
    expect(maxJump).toBeLessThan(0.09)
    expect(maxError).toBeLessThan(0.001)
    expect(p.ramp).toBeUndefined()
    expect(p.y).toBe(height)
    expect((ramp.top - p.x) * ramp.sign).toBeGreaterThanOrEqual(0.6)
  }
  const riders = passengers().filter((p) => p.beltRoute)
  expect(riders).toHaveLength(4)
  for (const p of riders) {
    for (let frame = 0; frame < 30 * 30 && p.ramp; frame++) walk(p, 1 / 30, [])
    expect(p.y).toBe(height)
    expect(p.ramp).toBeUndefined()
  }
})

test('mitaka-station の改札から化粧室へ抜けられ、自販機と回収箱の前で止まる', () => {
  const entry = { x: -23, y: height, z: -5 }
  move(entry, 0, -20)
  expect(entry.z).toBeLessThan(-20)
  expect(entry.z).toBeGreaterThan(-20.6)
  const machines = blocks.filter(
    (b) => b.kind === 'drinks' && b.bottom === height,
  )
  expect(machines).toHaveLength(2)
  for (const machine of machines) {
    const sign = Math.sign(machine.z)
    for (const x of [machine.x, machine.x - machine.w / 2 + 0.14]) {
      const p = { x, y: height, z: machine.z - 1.89 * sign }
      move(p, 0, 3 * sign)
      const gap = (machine.z - p.z) * sign - machine.d / 2
      expect(gap).toBeGreaterThanOrEqual(radius - 0.001)
      expect(gap).toBeLessThan(radius + 0.061)
    }
  }
})

test('mitaka-station の広場から北と南の売場を通り、東の横通路で行き来できる', () => {
  const p: Walker = { x: -1, y: height, z: -10.2 }
  move(p, 22.34, 0)
  expect(p.x).toBeCloseTo(21.34)
  move(p, 0, 14.45)
  expect(p.z).toBeCloseTo(4.25)
  move(p, -22.34, 0)
  expect(p.x).toBeCloseTo(-1)
  expect(p.y).toBe(height)
  // 南の通路の両側で、カウンターまで歩いても階段には下りない。
  for (const [x, south] of [
    [13.75, 4.98],
    [14.71, 5.38],
    [15.18, 7.16],
    [16.1, 5.18],
    [18.3, 6.25],
  ]) {
    for (const side of [-1, 1]) {
      const aisle: Walker = { x, y: height, z: 4 }
      move(aisle, 0, side * 4)
      expect(aisle.y).toBe(height)
      expect(aisle.ramp).toBeUndefined()
      // 柱や壁への判定は最大6cmずつ進める。最後の1刻み分は手前で止まる。
      // 平台と銀色の柱の隙間から、奥まった惣菜のケースまで歩ける。
      const edge = side === 1 ? south : 2
      const clearance = (edge - aisle.z) * side
      expect(clearance).toBeGreaterThanOrEqual(radius - 0.001)
      expect(clearance).toBeLessThanOrEqual(radius + 0.061)
    }
  }
})

test('mitaka-station の東通路でおむすび店の台と立て札をよけ、腰窓まで近づける', () => {
  const p: Walker = { x: 21.34, y: height, z: 4 }
  const approach = (z: number, front: number) => {
    move(p, 0, z - p.z)
    expect(p.z).toBeCloseTo(z)
    move(p, 4, 0)
    expect(front - p.x).toBeGreaterThanOrEqual(radius - 0.001)
    expect(front - p.x).toBeLessThan(radius + 0.061)
    expect(p.y).toBe(height)
    expect(p.ramp).toBeUndefined()
    move(p, 21.34 - p.x, 0)
  }
  for (const { x, z, w } of riceFixtures) approach(z, x - w / 2)
  approach(5.923, riceCounterX)
  // 隣のシュー店と同じ位置に古い壁を残すと、腰窓の前を横切れない。
  move(p, 23.349 - p.x, 0)
  move(p, 0, 8.49 - p.z)
  expect(p.x).toBeCloseTo(23.349)
  expect(p.z).toBeCloseTo(8.49)
})

test('mitaka-station のスーパーの東面をたどり、昇降路の北側からロッカーに回れる', () => {
  const p: Walker = { x: 20.305, y: height, z: -10.23 }
  move(p, 0, -8.77)
  expect(p.z).toBeCloseTo(-19)
  move(p, -2, 0)
  expect(p.x - marketEdge).toBeGreaterThanOrEqual(radius - 0.001)
  expect(p.x - marketEdge).toBeLessThan(radius + 0.061)
  move(p, 20.305 - p.x, 0)
  move(p, 0, lockers.z - p.z)
  move(p, 10, 0)
  const gap = lockers.x - lockers.w / 2 - p.x
  expect(gap).toBeGreaterThanOrEqual(radius - 0.001)
  expect(gap).toBeLessThan(radius + 0.061)
  expect(p.y).toBe(height)
  expect(p.ramp).toBeUndefined()
})

test('mitaka-station の店先のベルトと5・6番線の柵を避けて横通路へ戻れる', () => {
  const customer: Walker = { x: 21.34, y: height, z: -10.25 }
  move(customer, 2, 0)
  const gap = 23.15 - queue.offset - 0.036 - customer.x
  expect(gap).toBeGreaterThanOrEqual(radius - 0.001)
  expect(gap).toBeLessThan(radius + 0.061)
  move(customer, 21.34 - customer.x, 0)
  move(customer, 0, -6.75)
  expect(customer.z).toBeCloseTo(-17)
  const p: Walker = { x: landingRail.x, y: height, z: -19 }
  move(p, 0, -1)
  expect(p.z - landingRail.z).toBeGreaterThanOrEqual(radius)
  move(p, 0, -19 - p.z)
  move(p, 24.9 - p.x, 0)
  move(p, 0, 2)
  move(p, 21.34 - p.x, 0)
  expect(p.x).toBeCloseTo(customer.x)
  expect(p.z).toBeCloseTo(customer.z)
  expect(p.ramp).toBeUndefined()
})

test('mitaka-station の北壁ではロッカーの前で止まり、手前から西階段へ曲がれる', () => {
  const p: Walker = { x: northBank.x, z: -19, y: height }
  move(p, 0, -6)
  const front = northBank.z + northBank.d / 2
  expect(p.z - front).toBeGreaterThanOrEqual(radius - 0.001)
  expect(p.z - front).toBeLessThan(radius + 0.061)
  move(p, 0, -22.216 - p.z)
  move(p, -7.037 - p.x, 0)
  move(p, 0, -19 - p.z)
  move(p, -1.7, 0)
  expect(p.ramp?.top).toBe(westStair)
  expect(p.ramp?.z).toBe(-19)
})

test('mitaka-station の南通路と売り場の下を通る階段で床が重ならない', () => {
  const stair = ramps.find((r) => r.z === 0 && r.top === eastStair)!
  const opening = openingLength(stair)
  expect((height * opening) / run - 0.4).toBeGreaterThan(2.4)
  const x = stair.top + opening
  const front = blocks.find(
    (b) => b.kind === 'shop' && Math.abs(b.z + b.d / 2 - 2) < 0.01,
  )!
  expect(front.x - front.w / 2).toBeGreaterThan(x)
  expect(front.x - front.w / 2 - x).toBeLessThan(0.4)
  const p: Walker = { x: 6.7, y: height, z: 0 }
  move(p, 9, 0)
  expect(p.ramp).toBe(stair)
  expect(p.y).toBeLessThan(2)
  move(p, 4, 0)
  expect(p.y).toBe(0)
})

test('mitaka-station のアトレ口の窓と南のラックを通り抜けない', () => {
  const rack = blocks.find((b) => b.kind === 'rack')!
  // 中央から近づくと隣の自販機の角に先に当たるため、ラックの左半分を狙う。
  const p = { x: rack.x + rack.w / 4, y: height, z: 22 }
  move(p, 0, 4)
  expect(p.z).toBeLessThanOrEqual(rack.z - rack.d / 2 - radius + 0.001)
  expect(p.z).toBeGreaterThan(rack.z - rack.d / 2 - radius - 0.061)
  const cafe = { x: -4, y: height, z: 22 }
  move(cafe, 0, 4)
  expect(cafe.z).toBeLessThanOrEqual(24.8 - radius + 0.001)
  expect(cafe.z).toBeGreaterThan(24.4)
})

test('mitaka-station のカフェの2台のスタンドを避け、南の改札手前まで歩ける', () => {
  for (const [x, edge] of [
    [-3.34, 24.168],
    [-5.815, 24.151],
  ]) {
    const p: Walker = { x, y: height, z: 22 }
    move(p, 0, 4)
    expect(edge - p.z).toBeGreaterThanOrEqual(radius - 0.001)
    expect(edge - p.z).toBeLessThan(radius + 0.061)
    move(p, 0, 23 - p.z)
    move(p, -x, 0)
    expect(p.x).toBeCloseTo(0)
    move(p, 0, 5)
    expect(24.1 - p.z).toBeGreaterThanOrEqual(radius - 0.001)
    expect(24.1 - p.z).toBeLessThan(radius + 0.061)
    expect(p.y).toBe(height)
  }
})

test('mitaka-station の惣菜店前は柱で止まり、柱の間からケースに近づける', () => {
  const p = { x: 5, y: height, z: 11.21 }
  move(p, 3, 0)
  expect(p.x).toBeLessThanOrEqual(6.2 - radius)
  expect(p.x).toBeGreaterThan(6.2 - radius - 0.061)
  move(p, 0, -2)
  move(p, 2, 0)
  expect(p.x).toBeCloseTo(7.15 - radius, 1)
  expect(p.y).toBe(height)
})

test('mitaka-station の33番は南の入口と広場を回り、既存の列から距離を保つ', () => {
  const group = passengers()
  const p = group.at(-1)!
  expect(p.sheet).toBe(33)
  expect(group.filter((q) => q.sheet === 33)).toHaveLength(1)
  expect(group.at(-2)?.sheet).toBe(35)
  const player = { x: -23, y: height, z: -5 }
  const separate = spacing(group)
  let nearest = Infinity,
    minZ = Infinity,
    maxZ = -Infinity
  const fps = 30
  for (let i = 0; i <= fps * 75; i++) {
    const dt = i ? 1 / fps : 0,
      t = i / fps
    const times = Array.from({ length: 6 }, (_, j) => service(j + 1, t))
    for (const q of group) {
      walk(q, dt, times, t, player)
      passBy(q, player, dt)
    }
    separate(dt, player)
    const x = p.x + p.offsetX! + p.spaceX!,
      z = p.z + p.offsetZ! + p.spaceZ!
    minZ = Math.min(minZ, z)
    maxZ = Math.max(maxZ, z)
    for (const q of group) {
      if (q === p || q.y !== height) continue
      nearest = Math.min(
        nearest,
        Math.hypot(
          x - q.x - (q.spaceX ?? 0) - (q.offsetX ?? 0),
          z - q.z - (q.spaceZ ?? 0) - (q.offsetZ ?? 0),
        ),
      )
    }
  }
  expect(minZ).toBeLessThan(4)
  expect(maxZ).toBeGreaterThan(21)
  expect(nearest).toBeGreaterThan(0.62)
})
