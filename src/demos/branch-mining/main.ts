import * as THREE from 'three'
import { loop, onResize } from '../../shared/dom'
import { createGlStage } from '../../shared/gl'
import { clamp, damp, lerp, random } from '../../shared/math'
import { onReducedMotion } from '../../shared/motion'
import { onRunningChange } from '../../shared/visibility'
import {
  chipGeometry,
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
  STONES,
  stoneAt,
  targetsAt,
  type Vein,
  veinAt,
} from './mine'
import { loadRecord, saveRecord } from './record'
import {
  CHIP_RADIUS,
  type Chip,
  chipSize,
  isFree,
  moveChips,
  type Pebble,
  type Rock,
  settle,
  wakeNear,
} from './rubble'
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
/** 足音を予約するところ。踏む音は立ち上がりが遅いので、打つ音より早く鳴らし始める */
const STEP = 0.3
/** 1 拍に歩く長さ（m）。1 m から始め、押し続けると RAMP 拍かけて伸びる。足音の間隔は変えない */
const STRIDE =
  (import.meta.env.DEV &&
    Number(new URLSearchParams(location.search).get('stride'))) ||
  2
const RAMP = 12
/** 掘っている面にこれだけ近づいたら、歩くのをやめて掘る（m）。1 m 掘り進んだ直後も含める */
const ARRIVE = 1.2
/** 入口側へ歩いて、奥へ向き直るところ（m） */
const ENTRANCE = 3
/** 原点を移して岩を並べ直す間隔（m）。1 m ごとだと、速く歩くときに毎秒 8 回になる */
const SHIFT = 6
/** 原点から入口側と奥側へ描く長さ（m） */
const BEHIND = 47
const BEYOND = 42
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
  const rubble = instanced(chipGeometry(), rock, 640)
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

  const stones = STONES.map(({ color: hex }) => new THREE.Color(hex))
  /** 同じ種類の石でも、1 つずつ明るさと、赤みと青みの寄り方を変える */
  const stoneColor = (kind: number, shade: number, warmth: number) => {
    const c = stones[kind].clone().multiplyScalar(0.8 + shade * 0.4)
    const lean = (warmth - 0.5) * 0.12
    return c.setRGB(c.r * (1 + lean), c.g, c.b * (1 - lean))
  }

  /** 奥のものほど後ろに並ぶ。最後の 1 つがいちばん新しい */
  const lamps: { at: THREE.Vector3; color: THREE.Color; row: number }[] = []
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
    const z = origin - row - 0.5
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
    look: { seed: number; kind?: number; row?: number },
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
    // 番号は折り返す。大きいままだと、模様の細かい所が粗くなる
    const row =
      look.row === undefined
        ? -1
        : THREE.MathUtils.euclideanModulo(look.row, 64)
    aSeed.setXYZ(i, look.seed, look.kind ?? 0, row)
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

  /** 岩の場所と向き。升の座標だけで決まるので、一度求めたら使い回す */
  const placed = new Map<
    number,
    Rock & { seed: number; kind: number; color: THREE.Color }
  >()
  const keyOf = (x: number, y: number, row: number) =>
    (row * 8 + x + 3.5) * 8 + y + 1.5
  const placeRock = (x: number, y: number, row: number) => {
    const key = keyOf(x, y, row)
    const known = placed.get(key)
    if (known) return known
    const r = (n: number) => hash(record.seed, row, x * 8 + y, n)
    // 90 度ずつ回して、同じ形が並んで見えないようにする
    const quarter = () => Math.floor(random01() * 4) * (Math.PI / 2)
    let n = 20
    const random01 = () => r(n++)
    const turn = new THREE.Quaternion().setFromEuler(
      euler.set(
        quarter() + (r(1) - 0.5) * 0.2,
        quarter() + (r(2) - 0.5) * 0.2,
        quarter() + (r(3) - 0.5) * 0.2,
      ),
    )
    const kind = stoneAt(record.seed, x, y, row)
    const rock = {
      x: x + (r(4) - 0.5) * 0.12,
      // 床は平らにそろえる
      y: y < 0 ? y - 0.04 + (r(5) - 0.5) * 0.05 : y + (r(5) - 0.5) * 0.12,
      z: 0,
      row,
      turn,
      scale: 1.02 + r(6) * 0.12,
      shape: SHAPES[Math.floor(r(7) * SHAPES.length)],
      seed: r(8),
      kind,
      color: stoneColor(kind, r(9), r(10)),
    }
    if (placed.size > 6000) placed.clear()
    placed.set(key, rock)
    return rock
  }

  /** 描く側。1 が奥、-1 が入口の側、0 は振り返る途中で両側 */
  let shown = 1
  /** カメラの後ろは描かない。頂点の計算が半分ほどになる。進む向きにしか動かないので、次に並べ直すまで足りなくならない */
  const inView = (z: number) =>
    !shown || (z - (origin - here + 2.8)) * shown < 1.3

  /** いま置いてある岩。かけらはこれに当たる */
  const standing = new Map<number, Rock>()
  const rockAt = (x: number, y: number, row: number) =>
    standing.get(keyOf(x, y, row))

  const putRock = ({ x, y, row }: Spot, cracked: boolean) => {
    inCell(x, row)
    const look = placeRock(x, y, row)
    let rock: Rock = look
    // 崩れる前の一打で、少しだけ奥へずれる
    if (cracked) rock = { ...rock, z: -0.05, scale: rock.scale * 0.97 }
    standing.set(keyOf(x, y, row), rock)
    position.set(rock.x, rock.y, origin - row - 0.5 + rock.z)
    if (!inView(position.z)) return
    const shape = SHAPES.indexOf(rock.shape)
    put(
      rocks[Math.abs(position.z) > COARSE ? shape + SHAPES.length : shape],
      look,
      position,
      rock.turn,
      scale.setScalar(rock.scale),
      look.color,
    )
  }

  /** その 1 m の床に、はじめから落ちている石。at.z は、升の真ん中からのずれで持つ */
  type Litter = Pebble & {
    turn: THREE.Quaternion
    look: { seed: number; kind: number }
    color: THREE.Color
  }
  const littered = new Map<number, Litter[]>()
  const litterAt = (row: number) => {
    const known = littered.get(row)
    if (known) return known
    const hole = veinAt(record.seed, row)
    // 掘り終えたあとの壁と床に合わせて置く
    const walls = (x: number, y: number, at: number) =>
      (Math.abs(x) < 1 && y > 0 && y < 2) ||
      (at === row && hole?.x === x && hole.y === y)
        ? undefined
        : placeRock(x, y, at)
    const litter: Litter[] = []
    for (let i = 0; i < 5; i++) {
      const r = (n: number) => hash(record.seed, row, 70 + i, n)
      const size = 0.07 + r(6) * 0.15
      const radius = size * CHIP_RADIUS
      // 隣の 1 m の石と、まだ崩していない正面の岩には届かせない
      const room = 0.5 - radius
      for (let retry = 0; retry < 8; retry++) {
        const edge = r(1 + retry * 10) < 0.5 ? -1 : 1
        const at = new THREE.Vector3(
          edge * (0.5 + r(2 + retry * 10) * 0.35),
          0.4,
          clamp(0.5 - r(3 + retry * 10), 0.14 - room, room),
        )
        settle(at, radius, walls, row + 0.5)
        if (Math.abs(at.z) > room + 0.01 || at.y > 0.3) continue
        if (!isFree(at, radius - 0.002, litter, walls, row + 0.5)) continue
        // すぐ横の壁から落ちた石にする
        const { kind } = placeRock(edge * 1.5, 0.5, row)
        litter.push({
          at,
          size,
          turn: new THREE.Quaternion().setFromEuler(
            euler.set(r(4) * 6, r(5) * 6, 0),
          ),
          look: { seed: r(8), kind },
          color: stoneColor(kind, r(7), r(9)),
        })
        break
      }
    }
    if (littered.size > 400) littered.clear()
    littered.set(row, litter)
    return litter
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
        origin - layer - 0.5 + (r(2) - 0.5) * 0.62,
      )
      direction.set(-side, (r(3) - 0.4) * 1.3, (r(4) - 0.4) * 1.3).normalize()
      quaternion.setFromUnitVectors(up, direction)
      const width = 0.1 + r(5) * 0.11
      scale.set(width, 0.2 + r(6) * 0.24, width)
      put(crystals, { seed: r(7) }, position, quaternion, scale, color)
      put(tips, { seed: r(7) }, position, quaternion, scale, color)
    }
  }

  const glows: { at: THREE.Vector3; color: THREE.Color }[] = []
  /** 灯ったばかりのランプの番号と明るさ */
  let freshRow = Number.NaN
  let fresh = 1
  /** 入口から何 m の所にいるか。掘っている面の前で record.layer と同じになる */
  let here = record.layer
  /** z = 0 に置く奥行きの番号。何千 m 掘っても座標が大きくならないよう、いる所に合わせて移す */
  let origin = record.layer

  /** かけらが当たる、床の石 */
  const pebbles: Pebble[] = []
  /** 掘り終えたばかりの 1 m の石。いきなり現れてかけらに重ならないよう、少しずつ大きくする */
  const growing: (Litter & { full: number })[] = []
  let grownRow = Number.NaN
  let grown = 1

  const build = () => {
    for (const mesh of [...rocks, crystals, tips, lanternCap]) mesh.count = 0
    lamps.length = 0
    standing.clear()
    rubble.count = 0
    glows.length = 0
    growing.length = 0
    const now = record.layer
    const from = origin - BEHIND
    const to = Math.min(now + AHEAD, origin + BEYOND)
    shared.uFace.value = origin - now
    cell.z = Number.NaN

    for (let row = from; row <= Math.min(now - LAMP_BEHIND, to); row++) {
      const lamp = lampAt(record.seed, row)
      if (!lamp || lamps.length >= MAX_LAMPS) continue
      // どの石でも同じくらいの明るさで灯るようにする
      const tone = new THREE.Color(lamp.color)
      tone.multiplyScalar(
        1 / (0.35 + tone.r * 0.3 + tone.g * 0.6 + tone.b * 0.1),
      )
      position.set(lamp.side * 0.78, 1.5, origin - row - 0.5)
      // ゆらぎは奥行きの番号で決める。並べ直しても明るさが飛ばない
      shared.uLampAt.value[lamps.length].set(
        lamp.side * 0.66,
        1.5,
        position.z,
        THREE.MathUtils.euclideanModulo(row, 64),
      )
      lamps.push({ at: position.clone(), color: tone, row })
    }
    lamps.forEach(({ at, row }, i) => {
      inCell(Math.sign(at.x) * 0.5, row)
      quaternion.identity()
      scale.setScalar(1)
      lanternGlass.setMatrixAt(i, matrix.compose(at, quaternion, scale))
      put(lanternCap, { seed: 0 }, at, quaternion, scale, color.set('#fff'))
    })

    const next = targetsAt(record.seed, now)[record.hit]
    for (const spot of rocksBetween(record, from, to))
      putRock(
        spot,
        taps > 0 && spot.row === now && spot.x === next.x && spot.y === next.y,
      )
    for (let row = now; row < to; row++) {
      const vein = veinAt(record.seed, row)
      if (!vein) continue
      putCrystals(row, vein)
      glows.push({
        at: new THREE.Vector3(vein.x * 0.6, vein.y, origin - row - 0.5),
        color: new THREE.Color(vein.ore.color),
      })
    }
    pebbles.length = 0
    for (let row = from; row < Math.min(now, to); row++)
      for (const stone of litterAt(row)) {
        position.copy(stone.at)
        position.z += origin - row - 0.5
        // 掘り終えたばかりの 1 m の石は、毎フレーム大きくしながら置く
        if (row === grownRow && grown < 1) {
          growing.push({
            ...stone,
            at: position.clone(),
            size: 0,
            full: stone.size,
          })
          continue
        }
        if (Math.abs(position.z) < 9)
          pebbles.push({ at: position.clone(), size: stone.size })
        if (!inView(position.z)) continue
        inCell(Math.sign(position.x) * 0.5, row)
        scale.setScalar(stone.size)
        put(rubble, stone.look, position, stone.turn, scale, stone.color)
      }
    rubbleBase = rubble.count
    for (const mesh of [...rocks, crystals, tips, lanternCap, rubble])
      flush(mesh)
    lanternGlass.count = lamps.length
    lanternGlass.instanceMatrix.needsUpdate = true
    // このあと毎フレーム置くかけらは、面のすぐ手前の升にあるものとして描く
    inCell(0.5, now - 1)
    lampsNear(origin - here + 2.5, shared.uLamps.value)
  }
  let rubbleBase = 0
  /** いまの岩を打った回数 */
  let taps = 0
  build()

  // --- 崩れたかけらと土ぼこり ---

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
  const motes = Array.from({ length: 74 }, () => ({
    at: new THREE.Vector3(random(-0.9, 0.9), random(0.1, 1.9), random(0, 8)),
    phase: random(0, 6.28),
  }))

  /** z は、崩した岩の升の真ん中。broken のときは、岩がなくなった升にかけらを詰める */
  const crumble = (cell: Cell, row: number, broken: boolean) => {
    const z = origin - row - 0.5
    const side = Math.abs(cell.x) > 1 ? -Math.sign(cell.x) : 0
    const others = [...chips, ...pebbles, ...growing]
    const count = broken ? 13 : 4
    const { kind } = placeRock(cell.x, cell.y, row)
    if (broken) wakeNear(chips, cell.x, cell.y, z)
    for (let i = 0; i < count; i++) {
      let size = broken ? 0.1 + Math.random() ** 2 * 0.24 : random(0.04, 0.09)
      const at = new THREE.Vector3()
      let free = false
      for (let retry = 0; retry < 24 && !free; retry++) {
        if (retry === 12) size *= 0.6
        at.set(
          cell.x + random(-0.42, 0.42) + side * random(0, 0.5),
          cell.y + random(-0.42, 0.42),
          z + (broken ? random(-0.2, 0.75) : random(0.5, 0.75)),
        )
        free = isFree(at, size * CHIP_RADIUS, others, rockAt, origin)
      }
      if (!free) continue
      const chip: Chip = {
        at,
        speed: new THREE.Vector3(
          random(-0.5, 0.5) + side * 0.8,
          random(-0.2, 0.9),
          random(0.1, 1.1),
        ),
        turn: new THREE.Quaternion().random(),
        spin: new THREE.Vector3(random(-7, 7), random(-3, 3), random(-3, 3)),
        size,
        color: stoneColor(kind, Math.random(), Math.random()),
        seed: Math.random(),
        kind,
        age: 0,
        calm: 0,
        tight: 0,
        asleep: false,
      }
      chips.push(chip)
      others.push(chip)
    }
    if (chips.length > 170) chips.splice(0, chips.length - 170)
    for (let i = 0; i < count; i++)
      dusts.push({
        at: new THREE.Vector3(
          cell.x * 0.8 + random(-0.4, 0.4),
          cell.y + random(-0.4, 0.4),
          z + random(0.6, 1),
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
  /** 拍を刻んでいるか */
  let active = false
  /** 刻んでいる拍が、足音ではなく打つ拍か */
  let digging = false
  let committed = false
  let booked = false
  let phase = 0
  let waited = 0
  let rest = 1
  let shake = 0
  /** 1 が奥、-1 が入口の側 */
  let facing = 1
  let yaw = 0
  /** 歩く速さ（m/秒）。入口の側へ歩くとマイナス */
  let speed = 0
  /** 歩き続けている秒数 */
  let walked = 0
  /** 1 m 掘り進んで、次の面へ踏み出しているところか */
  let advancing = false
  let bob = 0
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
    holding = true
    if (active) return
    active = true
    digging = atFace()
    committed = true
    booked = false
    phase = WINDUP
    waited = 0
  }
  const release = () => {
    holding = false
  }

  const facingYaw = () => (facing > 0 ? 0 : Math.PI)
  const atFace = () =>
    facing > 0 && record.layer - here <= ARRIVE && Math.abs(yaw) < 0.5
  const turn = () => {
    facing = -facing
    walked = 0
  }

  /** 原点を移した分、散らばっているものをずらす */
  const moveOrigin = (next: number) => {
    const shift = next - origin
    for (const { at } of [...chips, ...dusts]) at.z += shift
    gemFrom.z += shift
    origin = next
  }

  const strike = () => {
    const targets = targetsAt(record.seed, record.layer)
    const cell = targets[record.hit]
    const row = record.layer
    taps++
    if (taps < TAPS) {
      shake = 0.4
      build()
      crumble(cell, row, false)
      return
    }
    taps = 0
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
      advancing = true
      moveOrigin(record.layer)
      grownRow = row
      grown = 0
      if (lampAt(record.seed, record.layer - LAMP_BEHIND)) {
        freshRow = record.layer - LAMP_BEHIND
        fresh = 0
      }
      sound?.step(0.28)
    }
    saveRecord(record)
    showRecord()
    build()
    crumble(cell, row, true)
    hitAt = targetsAt(record.seed, record.layer)[record.hit]
  }

  // 掘るときも歩くときも同じ拍で数える。歩いて岩に着いたら、次の足音が鳴るはずのときに打つ
  const beat = (dt: number) => {
    if (!digging) rest = Math.min(1, rest + dt / 0.5)
    if (!active) return
    phase += dt / BEAT
    if (!holding && !committed && !booked && phase < WINDUP) {
      active = false
      if (digging) rest = 0
      digging = false
      return
    }
    if (phase >= WINDUP) committed = true
    const hitting = atFace()
    if (phase >= (hitting ? WINDUP : STEP) && !booked) {
      // 音の準備が遅れると、最初の 1 打だけ間が詰まる。振りかぶったまま少しだけ待つ
      if (sound && !sound.ready() && waited < 0.8) {
        waited += dt
        phase -= dt / BEAT
        return
      }
      // すぐに予約する。ぎりぎりだと、フレームが落ちたときに音が遅れる
      booked = true
      if (digging && !hitting) rest = 0
      digging = hitting
      if (hitting) sound?.hit((1 - phase) * BEAT, taps + 1 >= TAPS)
      else sound?.step((1 - phase) * BEAT)
    }
    if (phase < 1) return
    phase -= 1
    booked = false
    committed = false
    if (digging) strike()
  }

  /** いる所を進める */
  const move = (dt: number) => {
    const { layer } = record
    if (facing > 0 && layer - here <= ARRIVE) {
      speed = 0
      walked = 0
      here = reduced && advancing ? layer : damp(here, layer, 4.2, dt)
      return
    }
    const end = Math.min(ENTRANCE, layer)
    if (facing < 0 && holding && here - end < 0.3) turn()
    const left = facing > 0 ? layer - here : here - end
    walked = active ? walked + dt : 0
    const stride = lerp(
      1,
      reduced ? Math.min(1.5, STRIDE) : STRIDE,
      Math.min(1, walked / (RAMP * BEAT)),
    )
    // 放したらすぐに緩める。短く押したときだけは、1 拍の間は歩く
    const going = active && (holding || walked < BEAT)
    // 着く手前で緩める。向き直っている間は進まない
    const goal = going
      ? facing *
        Math.min(stride / BEAT, left * 4 + 0.3) *
        Math.max(0, Math.cos(yaw - facingYaw()))
      : 0
    const quick = goal * speed >= 0 && Math.abs(goal) > Math.abs(speed)
    speed = damp(speed, goal, quick ? 6 : going ? 14 : 5, dt)
    if (!going && Math.abs(speed) < 0.02) speed = 0
    here = clamp(here + speed * dt, end, layer)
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
    move(dt)
    const moved =
      record.layer - SHIFT * Math.round((record.layer - here) / SHIFT)
    shake = damp(shake, 0, 14, dt)
    yaw = still ? facingYaw() : damp(yaw, facingYaw(), 3.4, dt)
    const side =
      Math.abs(yaw) < 0.05 ? 1 : Math.abs(yaw - Math.PI) < 0.05 ? -1 : 0
    if (moved !== origin || side !== shown) {
      shown = side
      if (moved !== origin) moveOrigin(moved)
      build()
    }
    const back = aspect < 1 ? 3 : 2.55
    const left = record.layer - here
    /** 掘る面にどれだけ近いか。離れると、頭のランプを落とし、つるはしを下ろす */
    const near = 1 - clamp((left - ARRIVE) / 4, 0, 1) ** 2
    fresh = damp(fresh, 1, 1.6, dt)
    for (let i = 0; i < MAX_LAMPS; i++) {
      const light = shared.uLampColor.value[i]
      if (!lamps[i]) {
        light.setRGB(0, 0, 0)
        continue
      }
      const power = lamps[i].row === freshRow ? fresh : 1
      light.copy(lamps[i].color).multiplyScalar(power * 1.5)
      lanternGlass.setColorAt(
        i,
        color.copy(lamps[i].color).multiplyScalar(0.2 + power * 1.1),
      )
    }
    if (lanternGlass.instanceColor)
      lanternGlass.instanceColor.needsUpdate = true
    shared.uTime.value = still ? 0 : elapsed

    if (advancing) {
      bob = Math.sin(Math.min(1, left) * Math.PI) * 0.035
      if (left < 0.01 || !atFace()) advancing = false
    } else
      bob = damp(
        bob,
        active && !digging
          ? Math.sin(phase * Math.PI) *
              0.035 *
              Math.min(1, Math.abs(speed) / 2.5)
          : 0,
        18,
        dt,
      )
    if (still) bob = 0
    const breath = still ? 0 : Math.sin(elapsed * 1.1) * 0.006
    eye.set(0, 1.2 + bob + breath, origin - here + back)
    camera.position.copy(eye)
    target.x = damp(target.x, hitAt.x, 5, dt)
    target.y = damp(target.y, hitAt.y, 5, dt)
    camera.rotation.set(
      -0.09 + (target.y - 1) * 0.045 * near - (still ? 0 : shake * 0.008),
      yaw - target.x * 0.045 * near,
      0,
    )
    shared.uHead.value.set(0.22, eye.y + 0.32, eye.z - 0.5 * Math.cos(yaw))
    shared.uHeadPower.value = 0.25 + 0.75 * near * (0.5 + 0.5 * Math.cos(yaw))

    // つるはし。刃の先が、いま崩す岩に届くように柄ごと寄せる
    const reach = 1 - raised
    const stowed = Math.max(Math.sin(yaw / 2), 1 - near)
    const narrow = Math.min(1, aspect)
    pickaxe.position.set(
      lerp(0.6 * narrow - 0.02, 0.34 * narrow + target.x * 0.3, reach),
      lerp(-0.78, -0.8 + (target.y - 1) * 0.42, reach) - stowed * 1.4,
      lerp(-0.92, -1.02, reach),
    )
    pickaxe.rotation.set(
      lerp(0.62, -0.72, reach),
      lerp(-0.16, 0.1, reach),
      lerp(-0.2, 0.22, reach),
    )
    pickaxe.visible = stowed < 0.9

    rubble.count = rubbleBase
    if (growing.length) {
      grown = Math.min(1, grown + dt / 0.6)
      for (const stone of growing) {
        stone.size = stone.full * grown
        scale.setScalar(stone.size)
        put(rubble, stone.look, stone.at, stone.turn, scale, stone.color)
      }
    }
    moveChips(
      chips,
      growing.length ? [...pebbles, ...growing] : pebbles,
      rockAt,
      origin,
      dt,
      growing.length > 0 && grown < 1,
    )
    for (const chip of chips)
      put(
        rubble,
        chip,
        chip.at,
        chip.turn,
        scale.setScalar(chipSize(chip)),
        chip.color,
      )
    flush(rubble)

    specks.begin()
    for (const { at, color: c } of glows) specks.add(at, c, 0.05, 1.1)
    for (const { at, color: c, row } of lamps) {
      // 描く範囲の端で急に現れないよう、遠くで薄くする
      const seen = clamp((BEHIND - SHIFT - Math.abs(at.z - eye.z)) / 6, 0, 1)
      specks.add(at, c, 0.22 * seen * (row === freshRow ? fresh : 1), 1.4)
    }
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
        // 坑道に対しては動かさず、目の前後 4 m に入るものだけを出す
        const ahead = THREE.MathUtils.euclideanModulo(at.z + origin - eye.z, 8)
        speckAt.set(
          at.x + Math.sin(elapsed * 0.23 + p) * 0.12,
          at.y + Math.sin(elapsed * 0.31 + p * 2) * 0.1,
          eye.z + ahead - 4,
        )
        specks.add(
          speckAt,
          moteColor,
          (0.24 + 0.2 * Math.sin(elapsed * 0.7 + p * 3)) *
            Math.min(1, ahead, 8 - ahead),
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
    if (active) nextDrip = 2.4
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

  // マウスや指で押したあとは画面へ戻す。戻さないと、次のスペースがボタンをもう一度押してしまう
  const refocus = (e: MouseEvent) => {
    if (e.detail) view.focus({ preventScroll: true })
  }
  let taught = false
  backButton.onclick = (e) => {
    turn()
    refocus(e)
    if (taught || facing > 0 || record.layer <= ENTRANCE) return
    taught = true
    hint.textContent = '長押しで歩く'
    hint.classList.remove('is-hidden')
  }
  soundButton.onclick = (e) => {
    muted = !muted
    soundButton.ariaPressed = String(!muted)
    sound?.mute(muted)
    refocus(e)
  }
  onRunningChange((running) => {
    if (running) sound?.resume()
    else {
      release()
      sound?.suspend()
    }
  })
}
