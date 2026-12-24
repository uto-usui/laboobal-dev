import * as THREE from 'three'
import { loop, onResize } from '../../shared/dom'
import { createGlStage } from '../../shared/gl'
import { clamp, damp, lerp, random } from '../../shared/math'
import { onReducedMotion } from '../../shared/motion'
import { onRunningChange } from '../../shared/visibility'
import {
  createPickaxe,
  createSpecks,
  instanced,
  LAMPS_PER_ROCK,
  MAX_LAMPS,
  material,
  rockGeometry,
  shared,
} from './look'
import {
  AHEAD,
  type Cell,
  hash,
  isOpen,
  LAMP_BEHIND,
  lampAt,
  ORES,
  rocksBetween,
  type Spot,
  targetsAt,
  type Vein,
  veinAt,
} from './mine'
import { loadRecord, saveRecord } from './record'
import { createMineSound } from './sound'

/** 1 拍の秒数。最後まで変えない */
const BEAT = 0.36
/** 岩 1 つを崩すまでに打つ回数 */
const TAPS = 2
/** 振りかぶる高さ。大きく振ると、一打ずつが重い仕事に見える */
const RAISE = 0.6
/** 1 拍の中で、振り下ろし始めるところ */
const STRIKE = 0.8
/** 押してから最初に当たるまでを短くするため、振りかぶったところから始める */
const WINDUP = 0.55
/** 後ろに残して描く長さ（m） */
const BEHIND = 44
/** これより遠い岩は、分割の粗い形で描く（m） */
const COARSE = 15

const root = document.querySelector<HTMLElement>('.mine')!
const view = root.querySelector<HTMLButtonElement>('.view')!
const canvas = root.querySelector('canvas')!
const hint = root.querySelector<HTMLElement>('.hint')!
const backButton = root.querySelector<HTMLButtonElement>('.back')!
const soundButton = root.querySelector<HTMLButtonElement>('.sound')!
const meters = root.querySelector<HTMLElement>('.meters')!
const foundList = root.querySelector<HTMLElement>('.found')!
const news = root.querySelector<HTMLElement>('.news')!

const record = loadRecord()
record.hit = Math.min(
  record.hit,
  targetsAt(record.seed, record.layer).length - 1,
)
if (record.layer + record.hit > 0) hint.textContent = '長押しで続きを掘る'

const showRecord = () => {
  meters.textContent = String(record.layer)
  foundList.replaceChildren(
    ...ORES.filter(({ id }) => record.found[id]).map(({ id, name, color }) => {
      const item = document.createElement('li')
      item.style.setProperty('--ore', color)
      item.title = name
      item.ariaLabel = `${name} ${record.found[id]}`
      item.textContent = String(record.found[id])
      return item
    }),
  )
}
showRecord()

const renderer = createGlStage(canvas, { antialias: true })
if (renderer) start(renderer)

function start(renderer: THREE.WebGLRenderer) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#010206')
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 80)
  camera.rotation.order = 'YXZ'
  scene.add(camera)

  const rock = material('ROCK')
  // 同じ 3 つの形を、近い岩の細かいものと遠い岩の粗いもので用意する
  const SHAPES = [1, 2, 3]
  const rocks = [
    ...SHAPES.map((seed) => instanced(rockGeometry(seed, 7), rock, 240)),
    ...SHAPES.map((seed) => instanced(rockGeometry(seed, 3), rock, 340)),
  ]
  const rubble = instanced(rockGeometry(4, 3), rock, 460)
  const crystals = instanced(
    new THREE.CylinderGeometry(0.42, 0.5, 1, 6)
      .translate(0, 0.5, 0)
      .toNonIndexed(),
    material('CRYSTAL'),
    240,
  )
  const tips = instanced(
    new THREE.ConeGeometry(0.42, 0.42, 6).translate(0, 1.21, 0).toNonIndexed(),
    crystals.material as THREE.Material,
    240,
  )
  const lanternGlass = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.075).scale(0.8, 1.25, 0.8),
    new THREE.MeshBasicMaterial(),
    MAX_LAMPS,
  )
  const lanternCap = instanced(
    new THREE.CylinderGeometry(0.03, 0.075, 0.05, 8).translate(0, 0.075, 0),
    material('TOOL', '#3a3230'),
    MAX_LAMPS,
  )
  lanternGlass.frustumCulled = false
  const specks = createSpecks(260)
  scene.add(
    ...rocks,
    rubble,
    crystals,
    tips,
    lanternGlass,
    lanternCap,
    specks.points,
  )

  const pickaxe = createPickaxe()
  camera.add(pickaxe)

  // --- 岩を並べる ---

  const matrix = new THREE.Matrix4()
  const quaternion = new THREE.Quaternion()
  const euler = new THREE.Euler()
  const position = new THREE.Vector3()
  const scale = new THREE.Vector3()
  const color = new THREE.Color()
  const up = new THREE.Vector3(0, 1, 0)
  const direction = new THREE.Vector3()

  // 奥へ進むと、岩の色がゆっくり移る
  const strata = ['#5f7bb5', '#8a66a6', '#b06f52', '#4f9484', '#97824a'].map(
    (hex) => new THREE.Color(hex),
  )
  const rockColor = (layer: number, shade: number, target: THREE.Color) => {
    const t = Math.max(0, layer) / 70
    const from = strata[Math.floor(t) % strata.length]
    const to = strata[(Math.floor(t) + 1) % strata.length]
    return target.lerpColors(from, to, t % 1).multiplyScalar(0.72 + shade * 0.5)
  }

  /** 奥のものほど後ろに並ぶ。最後の 1 つがいちばん新しい */
  const lamps: { at: THREE.Vector3; color: THREE.Color }[] = []
  /** z の近くを照らすランプの番号を、近い順に target へ入れる。なければ -1 */
  const lampsNear = (z: number, target: THREE.Vector4) => {
    const near = lamps
      .map(({ at }, i) => ({ i, d: Math.abs(at.z - z) }))
      .filter(({ d }) => d < 10)
      .sort((a, b) => a.d - b.d)
    for (let i = 0; i < LAMPS_PER_ROCK; i++)
      target.setComponent(i, near[i]?.i ?? -1)
    return target
  }

  /** いま置いているものの升。x と z は真ん中、open はまわりの 9 升のうち道になっている所 */
  const cell = { x: 0, z: 0, open: 0, lamps: new THREE.Vector4() }
  const inCell = (x: number, row: number) => {
    const z = record.layer - row - 0.5
    if (z !== cell.z) lampsNear(z, cell.lamps)
    cell.x = x
    cell.z = z
    cell.open = 0
    for (let i = 0; i < 9; i++)
      if (isOpen(record.layer, x + (i % 3) - 1, row - (Math.floor(i / 3) - 1)))
        cell.open |= 1 << i
  }

  const put = (
    mesh: THREE.InstancedMesh,
    seed: number,
    p: THREE.Vector3,
    q: THREE.Quaternion,
    s: THREE.Vector3,
    c: THREE.Color,
  ) => {
    const i = mesh.count
    if (i >= mesh.instanceMatrix.count) return
    mesh.setMatrixAt(i, matrix.compose(p, q, s))
    mesh.setColorAt(i, c)
    const { aSeed, aCell, aLamps } = mesh.geometry.attributes as Record<
      string,
      THREE.BufferAttribute
    >
    aSeed.setX(i, seed)
    aCell.setXYZ(i, cell.x, cell.z, cell.open)
    aLamps.setXYZW(i, ...cell.lamps.toArray())
    mesh.count++
  }
  const flush = (mesh: THREE.InstancedMesh) => {
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor!.needsUpdate = true
    for (const name of ['aSeed', 'aCell', 'aLamps'])
      mesh.geometry.getAttribute(name).needsUpdate = true
  }

  const putRock = ({ x, y, row: layer }: Spot, cracked: boolean) => {
    inCell(x, layer)
    const r = (n: number) => hash(record.seed, layer, x * 8 + y, n)
    // 90 度ずつ回して、同じ形が並んで見えないようにする
    const quarter = () => Math.floor(random01() * 4) * (Math.PI / 2)
    let n = 20
    const random01 = () => r(n++)
    quaternion.setFromEuler(
      euler.set(
        quarter() + (r(1) - 0.5) * 0.2,
        quarter() + (r(2) - 0.5) * 0.2,
        quarter() + (r(3) - 0.5) * 0.2,
      ),
    )
    position.set(
      x + (r(4) - 0.5) * 0.12,
      y + (r(5) - 0.5) * 0.12,
      record.layer - layer - 0.5,
    )
    // 床は平らにそろえる
    if (y < 0) position.y = y - 0.04 + (r(5) - 0.5) * 0.05
    scale.setScalar(1.02 + r(6) * 0.12)
    // 崩れる前の一打で、少しだけ奥へずれる
    if (cracked) {
      position.z -= 0.05
      scale.multiplyScalar(0.97)
    }
    const shape = Math.floor(r(7) * SHAPES.length)
    put(
      rocks[position.z > COARSE ? shape + SHAPES.length : shape],
      r(8),
      position,
      quaternion,
      scale,
      rockColor(layer, r(9), color),
    )
  }

  const putCrystals = (layer: number, vein: Vein) => {
    const side = Math.sign(vein.x)
    inCell(vein.x, layer)
    color.set(vein.ore.color)
    for (let i = 0; i < 9; i++) {
      const r = (n: number) => hash(record.seed, layer, 40 + i, n)
      position.set(
        vein.x - side * 0.42,
        vein.y + (r(1) - 0.5) * 0.62,
        record.layer - layer - 0.5 + (r(2) - 0.5) * 0.62,
      )
      direction.set(-side, (r(3) - 0.4) * 1.3, (r(4) - 0.4) * 1.3).normalize()
      quaternion.setFromUnitVectors(up, direction)
      const width = 0.1 + r(5) * 0.11
      scale.set(width, 0.2 + r(6) * 0.24, width)
      put(crystals, r(7), position, quaternion, scale, color)
      put(tips, r(7), position, quaternion, scale, color)
    }
  }

  const glows: { at: THREE.Vector3; color: THREE.Color }[] = []
  /** いちばん新しいランプの明るさ */
  let fresh = 1

  const build = () => {
    for (const mesh of [...rocks, crystals, tips, lanternCap]) mesh.count = 0
    lamps.length = 0
    rubbleBase = 0
    rubble.count = 0
    glows.length = 0
    const now = record.layer
    const from = now - BEHIND
    shared.uFace.value = 0
    cell.z = Number.NaN

    for (let row = from; row <= now - LAMP_BEHIND; row++) {
      const lamp = lampAt(record.seed, row)
      if (!lamp || lamps.length >= MAX_LAMPS) continue
      // どの石でも同じくらいの明るさで灯るようにする
      const tone = new THREE.Color(lamp.color)
      tone.multiplyScalar(
        1 / (0.35 + tone.r * 0.3 + tone.g * 0.6 + tone.b * 0.1),
      )
      position.set(lamp.side * 0.78, 1.5, now - row - 0.5)
      shared.uLampAt.value[lamps.length].set(lamp.side * 0.66, 1.5, position.z)
      lamps.push({ at: position.clone(), color: tone })
    }
    lamps.forEach(({ at }, i) => {
      inCell(Math.sign(at.x) * 0.5, now - at.z - 0.5)
      quaternion.identity()
      scale.setScalar(1)
      lanternGlass.setMatrixAt(i, matrix.compose(at, quaternion, scale))
      put(lanternCap, 0, at, quaternion, scale, color.set('#fff'))
    })

    const next = targetsAt(record.seed, now)[record.hit]
    for (const spot of rocksBetween(record, from, now + AHEAD))
      putRock(
        spot,
        taps > 0 && spot.row === now && spot.x === next.x && spot.y === next.y,
      )
    for (let row = now; row < now + AHEAD; row++) {
      const vein = veinAt(record.seed, row)
      if (!vein) continue
      putCrystals(row, vein)
      glows.push({
        at: new THREE.Vector3(vein.x * 0.6, vein.y, now - row - 0.5),
        color: new THREE.Color(vein.ore.color),
      })
    }
    for (let row = from; row < now; row++)
      for (let i = 0; i < 5; i++) {
        const r = (n: number) => hash(record.seed, row, 70 + i, n)
        const edge = r(1) < 0.5 ? -1 : 1
        inCell(edge * 0.5, row)
        position.set(edge * (0.55 + r(2) * 0.4), 0.05, now - row - r(3))
        quaternion.setFromEuler(euler.set(r(4) * 6, r(5) * 6, 0))
        scale.setScalar(0.07 + r(6) * 0.15)
        rockColor(row, r(7), color)
        put(rubble, r(8), position, quaternion, scale, color)
      }
    rubbleBase = rubble.count
    for (const mesh of [...rocks, crystals, tips, lanternCap, rubble])
      flush(mesh)
    lanternGlass.count = lamps.length
    lanternGlass.instanceMatrix.needsUpdate = true
    // このあと毎フレーム置くかけらは、面のすぐ手前の升にあるものとして描く
    inCell(0.5, now - 1)
    lampsNear(2.5, shared.uLamps.value)
  }
  let rubbleBase = 0
  /** いまの岩を打った回数 */
  let taps = 0
  build()

  // --- 崩れたかけらと土ぼこり ---

  interface Chip {
    at: THREE.Vector3
    speed: THREE.Vector3
    turn: THREE.Euler
    spin: number
    size: number
    color: THREE.Color
    seed: number
    age: number
  }
  interface Dust {
    at: THREE.Vector3
    speed: THREE.Vector3
    age: number
    life: number
    size: number
  }
  const chips: Chip[] = []
  const dusts: Dust[] = []
  const dustColor = new THREE.Color('#c99a6c')
  const moteColor = new THREE.Color('#ffd9a8')
  const motes = Array.from({ length: 46 }, () => ({
    at: new THREE.Vector3(random(-0.9, 0.9), random(0.1, 1.9), random(0, 5)),
    phase: random(0, 6.28),
  }))

  const crumble = (cell: Cell, z: number, count: number) => {
    const side = Math.abs(cell.x) > 1 ? -Math.sign(cell.x) : 0
    for (let i = 0; i < count; i++) {
      chips.push({
        at: new THREE.Vector3(
          cell.x + random(-0.36, 0.36) + side * 0.4,
          cell.y + random(-0.36, 0.36),
          z + random(0, 0.4),
        ),
        speed: new THREE.Vector3(
          random(-0.5, 0.5) + side * 0.8,
          random(-0.2, 0.9),
          random(0.1, 1.1),
        ),
        turn: new THREE.Euler(random(0, 6), random(0, 6), 0),
        spin: random(-7, 7),
        size: count > 5 ? 0.1 + Math.random() ** 2 * 0.24 : random(0.04, 0.09),
        color: rockColor(record.layer, Math.random(), new THREE.Color()),
        seed: Math.random(),
        age: 0,
      })
    }
    if (chips.length > 170) chips.splice(0, chips.length - 170)
    for (let i = 0; i < count; i++)
      dusts.push({
        at: new THREE.Vector3(
          cell.x * 0.8 + random(-0.4, 0.4),
          cell.y + random(-0.4, 0.4),
          z + random(0.1, 0.5),
        ),
        speed: new THREE.Vector3(
          random(-0.25, 0.25),
          random(-0.12, 0.2),
          random(0.05, 0.45),
        ),
        age: 0,
        life: random(1, 2.2),
        size: random(0.25, 0.6),
      })
  }

  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.075).scale(0.75, 1.3, 0.75),
    material('CRYSTAL'),
  )
  gem.geometry.setAttribute(
    'aSeed',
    new THREE.BufferAttribute(
      new Float32Array(gem.geometry.getAttribute('position').count),
      1,
    ),
  )
  gem.visible = false
  scene.add(gem)
  const gemFrom = new THREE.Vector3()
  let gemAge = 0

  // --- 拍 ---

  let sound: ReturnType<typeof createMineSound> | undefined
  let muted = false
  let holding = false
  let digging = false
  let committed = false
  let booked = false
  let phase = 0
  let waited = 0
  let rest = 1
  let walk = 0
  let shake = 0
  let lookBack = false
  let yaw = 0
  let nextDrip = 3
  let newsTimer = 0
  let reduced = false
  let hitAt: Cell = targetsAt(record.seed, record.layer)[record.hit]
  // 開いた直後に視線が動かないよう、はじめから次の岩を向いておく
  const target = new THREE.Vector2(hitAt.x, hitAt.y)

  const press = () => {
    if (!sound && window.AudioContext) {
      sound = createMineSound()
      sound.mute(muted)
    }
    sound?.resume()
    hint.classList.add('is-hidden')
    setLookBack(false)
    holding = true
    if (digging) return
    digging = true
    committed = true
    booked = false
    phase = WINDUP
    waited = 0
  }
  const release = () => {
    holding = false
  }

  const strike = () => {
    const targets = targetsAt(record.seed, record.layer)
    const cell = targets[record.hit]
    taps++
    if (taps < TAPS) {
      crumble(cell, 0, 4)
      shake = 0.4
      build()
      return
    }
    taps = 0
    crumble(cell, 0, 13)
    shake = 1
    if ('ore' in cell) {
      const { id, name, color: hex } = (cell as Vein).ore
      record.found[id] = (record.found[id] ?? 0) + 1
      ;(gem.material as THREE.ShaderMaterial).uniforms.uTint.value.set(hex)
      gemFrom.set(cell.x * 0.62, cell.y, -0.5)
      gemAge = 0
      gem.visible = true
      sound?.gem()
      news.textContent = name
      news.classList.add('is-shown')
      clearTimeout(newsTimer)
      newsTimer = window.setTimeout(
        () => news.classList.remove('is-shown'),
        2600,
      )
    }
    record.hit++
    if (record.hit >= targets.length) {
      record.hit = 0
      record.layer++
      walk += 1
      // 原点を 1 m 奥へ移した分、散らばっているものを手前へずらす
      for (const { at } of [...chips, ...dusts]) at.z += 1
      gemFrom.z += 1
      if (lampAt(record.seed, record.layer - LAMP_BEHIND)) fresh = 0
      sound?.step()
    }
    saveRecord(record)
    showRecord()
    build()
    hitAt = targetsAt(record.seed, record.layer)[record.hit]
  }

  const beat = (dt: number) => {
    if (!digging) {
      rest = Math.min(1, rest + dt / 0.5)
      return
    }
    phase += dt / BEAT
    if (!holding && !committed && phase < WINDUP) {
      digging = false
      rest = 0
      return
    }
    if (phase >= WINDUP) committed = true
    // 音の準備が遅れると、最初の 1 打だけ間が詰まる。振りかぶったまま少しだけ待つ
    if (phase >= WINDUP && !booked && sound && !sound.ready() && waited < 0.8) {
      waited += dt
      phase = WINDUP
      return
    }
    // 振り下ろすと決まったらすぐに予約する。ぎりぎりだと、フレームが落ちたときに音が遅れる
    if (phase >= WINDUP && !booked) {
      booked = true
      sound?.hit((1 - phase) * BEAT, taps + 1 >= TAPS)
    }
    if (phase < 1) return
    phase -= 1
    booked = false
    committed = false
    strike()
  }

  /** 0 が振り下ろしたところ、1 が振りかぶったところ */
  const swing = () => {
    const smooth = (t: number) => t * t * (3 - 2 * t)
    if (!digging) return lerp(swingAt, 0.55, smooth(rest))
    if (phase >= STRIKE)
      return RAISE * (1 - ((phase - STRIKE) / (1 - STRIKE)) ** 2.2)
    return RAISE * smooth(clamp((phase - 0.08) / (WINDUP - 0.08), 0, 1))
  }
  let swingAt = 0.55

  // --- 描く ---

  let aspect = 1
  const eye = new THREE.Vector3()
  const speckAt = new THREE.Vector3()

  const frame = (dt: number, elapsed: number) => {
    beat(dt)
    const raised = swing()
    if (digging) swingAt = raised

    const still = reduced
    walk = still ? 0 : damp(walk, 0, 4.2, dt)
    shake = damp(shake, 0, 14, dt)
    yaw = still
      ? lookBack
        ? Math.PI
        : 0
      : damp(yaw, lookBack ? Math.PI : 0, 3.4, dt)
    fresh = damp(fresh, 1, 1.6, dt)
    for (let i = 0; i < MAX_LAMPS; i++) {
      const light = shared.uLampColor.value[i]
      if (!lamps[i]) {
        light.setRGB(0, 0, 0)
        continue
      }
      const power = i === lamps.length - 1 ? fresh : 1
      light.copy(lamps[i].color).multiplyScalar(power * 1.5)
      lanternGlass.setColorAt(
        i,
        color.copy(lamps[i].color).multiplyScalar(0.2 + power * 1.1),
      )
    }
    if (lanternGlass.instanceColor)
      lanternGlass.instanceColor.needsUpdate = true
    shared.uTime.value = still ? 0 : elapsed

    const bob = still ? 0 : Math.sin(Math.min(1, walk) * Math.PI) * 0.035
    const breath = still ? 0 : Math.sin(elapsed * 1.1) * 0.006
    eye.set(0, 1.2 + bob + breath, (aspect < 1 ? 3 : 2.55) + walk)
    camera.position.copy(eye)
    target.x = damp(target.x, hitAt.x, 5, dt)
    target.y = damp(target.y, hitAt.y, 5, dt)
    camera.rotation.set(
      -0.09 + (target.y - 1) * 0.045 - (still ? 0 : shake * 0.008),
      yaw - target.x * 0.045,
      0,
    )
    shared.uHead.value.set(0.22, eye.y + 0.32, eye.z - 0.5 * Math.cos(yaw))
    shared.uHeadPower.value = 1 - 0.75 * (0.5 - 0.5 * Math.cos(yaw))

    // つるはし。刃の先が、いま崩す岩に届くように柄ごと寄せる
    const reach = 1 - raised
    const narrow = Math.min(1, aspect)
    pickaxe.position.set(
      lerp(0.6 * narrow - 0.02, 0.34 * narrow + target.x * 0.3, reach),
      lerp(-0.78, -0.8 + (target.y - 1) * 0.42, reach) -
        Math.sin(yaw / 2) * 1.4,
      lerp(-0.92, -1.02, reach),
    )
    pickaxe.rotation.set(
      lerp(0.62, -0.72, reach),
      lerp(-0.16, 0.1, reach),
      lerp(-0.2, 0.22, reach),
    )
    pickaxe.visible = Math.sin(yaw / 2) < 0.9

    rubble.count = rubbleBase
    for (let i = chips.length - 1; i >= 0; i--) {
      const chip = chips[i]
      chip.age += dt
      const floor = chip.size * 0.36
      chip.speed.y -= 7.5 * dt
      chip.at.addScaledVector(chip.speed, dt)
      if (chip.at.y < floor) {
        chip.at.y = floor
        chip.speed.y = Math.abs(chip.speed.y) > 0.6 ? -chip.speed.y * 0.28 : 0
        const grip = Math.exp(-9 * dt)
        chip.speed.x *= grip
        chip.speed.z *= grip
        chip.spin *= grip
      }
      if (Math.abs(chip.at.x) > 0.88) {
        chip.at.x = Math.sign(chip.at.x) * 0.88
        chip.speed.x *= -0.3
      }
      chip.turn.x += chip.spin * dt
      const shrink = clamp((7 - chip.age) / 1.2, 0, 1)
      if (!shrink) {
        chips.splice(i, 1)
        continue
      }
      put(
        rubble,
        chip.seed,
        chip.at,
        quaternion.setFromEuler(chip.turn),
        scale.setScalar(chip.size * shrink),
        chip.color,
      )
    }
    flush(rubble)

    specks.begin()
    for (const { at, color: c } of glows) specks.add(at, c, 0.05, 1.1)
    lamps.forEach(({ at, color: c }, i) =>
      specks.add(at, c, 0.22 * (i === lamps.length - 1 ? fresh : 1), 1.4),
    )
    for (let i = dusts.length - 1; i >= 0; i--) {
      const dust = dusts[i]
      dust.age += dt
      if (dust.age > dust.life) {
        dusts.splice(i, 1)
        continue
      }
      dust.speed.multiplyScalar(Math.exp(-1.6 * dt))
      dust.at.addScaledVector(dust.speed, dt)
      const t = dust.age / dust.life
      specks.add(
        dust.at,
        dustColor,
        0.05 * Math.min(1, t * 8) * (1 - t),
        dust.size * (1 + t),
      )
    }
    if (!still)
      for (const { at, phase: p } of motes) {
        speckAt.set(
          at.x + Math.sin(elapsed * 0.23 + p) * 0.12,
          at.y + Math.sin(elapsed * 0.31 + p * 2) * 0.1,
          ((at.z + walk + record.layer) % 5) - 0.2,
        )
        specks.add(
          speckAt,
          moteColor,
          0.24 + 0.2 * Math.sin(elapsed * 0.7 + p * 3),
          0.018,
        )
      }
    specks.end()

    if (gem.visible) {
      gemAge += dt
      const t = clamp((gemAge - 0.1) / 1.7, 0, 1)
      const ease = t * t * (3 - 2 * t)
      gem.position.set(
        lerp(gemFrom.x, -0.5 * narrow, ease),
        lerp(gemFrom.y, 0.62, ease) + Math.sin(t * Math.PI) * 0.22,
        lerp(gemFrom.z, eye.z - 0.9, ease),
      )
      gem.rotation.y += dt * 1.6
      gem.scale.setScalar(1 - clamp((t - 0.8) / 0.2, 0, 1))
      if (t >= 1) gem.visible = false
    }

    // 手を止めて少し経つと、水の滴る音だけがする
    if (digging) nextDrip = 2.4
    else if (sound && (nextDrip -= dt) < 0) {
      sound.drip()
      nextDrip = random(3.5, 9)
    }
    renderer.render(scene, camera)
  }

  onResize(root, ({ width, height }) => {
    if (!width || !height) return
    renderer.setSize(width, height, false)
    aspect = width / height
    camera.aspect = aspect
    camera.fov = aspect < 1 ? 74 : 60
    camera.updateProjectionMatrix()
    specks.uScale.value =
      (height * renderer.getPixelRatio()) /
      (2 * Math.tan((camera.fov * Math.PI) / 360))
    renderer.render(scene, camera)
  })
  onReducedMotion((value) => {
    reduced = value
  })
  loop(frame)

  // --- 操作 ---

  const setLookBack = (value: boolean) => {
    lookBack = value
    backButton.ariaPressed = String(value)
  }

  view.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !e.isPrimary) return
    view.setPointerCapture(e.pointerId)
    press()
  })
  view.addEventListener('pointerup', release)
  view.addEventListener('pointercancel', release)
  view.addEventListener('lostpointercapture', release)
  view.addEventListener('contextmenu', (e) => e.preventDefault())
  // 押し続けている指が少し縦にずれても、記事のスクロールに取られて止まらないようにする。
  // 触ってすぐ縦になぞったときは、今までどおり記事が動く
  let touchedAt = 0
  view.addEventListener('touchstart', () => (touchedAt = performance.now()), {
    passive: true,
  })
  view.addEventListener(
    'touchmove',
    (e) => {
      if (e.cancelable && performance.now() - touchedAt > 220)
        e.preventDefault()
    },
    { passive: false },
  )
  view.addEventListener('keydown', (e) => {
    if (e.key !== ' ' && e.key !== 'Enter') return
    e.preventDefault()
    if (!e.repeat) press()
  })
  view.addEventListener('keyup', release)
  view.addEventListener('blur', release)

  backButton.onclick = () => {
    release()
    setLookBack(!lookBack)
  }
  soundButton.onclick = () => {
    muted = !muted
    soundButton.ariaPressed = String(!muted)
    sound?.mute(muted)
  }
  onRunningChange((running) => {
    if (running) sound?.resume()
    else {
      release()
      sound?.suspend()
    }
  })
}
