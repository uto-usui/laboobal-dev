import * as THREE from 'three'
import { loop, onResize } from '../../shared/dom'
import { createGlStage } from '../../shared/gl'
import { clamp, damp, lerp, random } from '../../shared/math'
import { onReducedMotion } from '../../shared/motion'
import { isRunning, onRunningChange } from '../../shared/visibility'
import { carve, emptyPiece, type Piece } from './chunks'
import { planCuts } from './cuts'
import {
  beamGeometry,
  chipGeometry,
  BLADE_TIP,
  CHUNK_SCALE,
  createPickaxe,
  createSky,
  createSpecks,
  emberGeometry,
  instanced,
  LAMPS_PER_ROCK,
  MAX_FOSSILS,
  MAX_LAMPS,
  material,
  rockGeometry,
  shared,
} from './look'
import {
  AHEAD,
  type Cell,
  createMine,
  hash,
  fossilsIn,
  framesIn,
  JUNCTION_EVERY,
  LAMP_BEHIND,
  lampAt,
  ORES,
  OUTSIDE,
  type Path,
  pathSeed,
  ROOM,
  STONES,
  stoneAt,
  targetsAt,
  toMine,
  toPath,
  type Vein,
  veinAt,
} from './mine'
import { loadRecord, saveRecord } from './record'
import {
  BEAM_BOXES,
  BEAMS,
  HEARTH_BOX,
  hearthGems,
  outdoors,
  PASSAGE_BEAMS,
  PASSAGE_BOXES,
  PILE,
  ROOM_LIGHTS,
  evenOut,
  roomGain,
  roomLights,
  roomMean,
  roomStones,
} from './room'
import {
  type Block,
  CHIP_RADIUS,
  type Chip,
  isFree,
  moveChips,
  type Pebble,
  type Rock,
  settle,
  toBlock,
  wakeNear,
} from './rubble'
import { createMineSound } from './sound'

/** 1 拍の秒数。最後まで変えない */
const BEAT = 0.36
/** 振りかぶる高さ。大きく振ると、一打ずつが重い仕事に見える */
const RAISE = 0.6
/** 1 拍の中で、振り下ろし始めるところ */
const STRIKE = 0.8
/** 当たってから、つるはしが岩で止まっている時刻（拍に対する割合） */
const STUCK = 0.14
/** 当たる瞬間の、カメラから刃の先までの奥行き（m） */
const TIP_DEPTH = 1.9
/** 押してから最初に当たるまでを短くするため、振りかぶったところから始める */
const WINDUP = 0.55
/** 歩いているときに足音を予約する拍の位置 */
const STEP = 0.3
/** 1 拍に歩く長さ（m）。1 m から始め、押し続けると RAMP 拍かけて伸びる。足音の間隔は変えない */
const STRIDE =
  (import.meta.env.DEV &&
    Number(new URLSearchParams(location.search).get('stride'))) ||
  2
const RAMP = 12
/** 掘っている面にこれだけ近づいたら、歩くのをやめて掘る（m）。1 m 掘り進んだ直後も含める */
const ARRIVE = 1.2
/**
 * 始まりの部屋で立つ所（m）。横長と、横が狭く見える縦長で分ける。
 * どちらも、押してから 2 歩で岩に着き、3 拍目に最初の一打が当たる
 */
const HOME = { wide: -1.8, tall: -2.2 }
/** 歩いて戻るとき、立つ所のこれだけ手前で向き直り始める（m） */
const TURNING = 0.15
/** 向き直りながら、立つ所へ寄る速さ。大きいほど早く着く。行きすぎない大きさにする */
const SETTLE = 8
/** 奥を向いたとみなす角度（ラジアン） */
const FACING = 0.5
/** 原点を移して岩を並べ直す間隔（m）。1 m ごとだと、速く歩くときに毎秒 8 回になる */
const SHIFT = 6
/** 原点から入口側と奥側へ描く長さ（m） */
const BEHIND = 47
const BEYOND = 42
/** 交差点に立ったとき、真ん中からどれだけ後ろで横の岩を見るか（m） */
const CORNER = 0.65
/** 枝道をこれだけ進むまでは、まだ交差点にいるとみなす（m） */
const MOUTH = 0.9
/** 横を向くのにかける秒数 */
const PIVOT = 0.9
/** ワープで、暗くなる秒数と明るくなる秒数 */
const DARKEN = 0.25
const BRIGHTEN = 0.35
/** 移る先がこれより近いときは、ワープを出さない（m） */
const NEARBY = 3.5
/** 水の滴が聞こえるようになる、0 m からの道のり（m） */
const DAMP = 10
/** これより遠い岩は、分割の粗い形で描く（m） */
const COARSE = 15

/** 落ちたかたまりの半径の上限（m）。2 つに割れた大きいかたまりが、通路をふさいだり床に刺さったりしないようにする */
const CHUNK_MAX = 0.22
const fallen = ({ radius }: Piece) => Math.min(CHUNK_SCALE, CHUNK_MAX / radius)
/** かたまりが fallen の大きさになるまでの秒数。手前へ近づきながら縮むので、目立ちにくい */
const CHUNK_SHRINK = 0.3
/** かたまりが、下から順に離れる時刻（秒）。崩れる音の 1 粒ずつに合わせ、いくつに割れても最初と最後の粒を使う */
const LOOSEN = [0.026, 0.058, 0.099, 0.13]
/** 入口側へ転がす秒数。ここまでに画面の下へ出る */
const ROLLING = 2.5
/** 手前への初速（m/s）と、入口側へ流す力（m/s²）。床が約 15 度傾いているのと同じ */
const THROW = 1.4
const PULL = 2
/** 目の真下から奥へこの長さまでは、いつも画面の下に隠れている（m） */
const UNDERFOOT = 1
/** 採った鉱石が、浮かぶ石へ集まる秒数 */
const GATHER = 0.12
/** 離れた所に残る石の数の上限 */
const MAX_LEFT = 120

const root = document.querySelector<HTMLElement>('.mine')!
const view = root.querySelector<HTMLButtonElement>('.view')!
const canvas = root.querySelector('canvas')!
const hint = root.querySelector<HTMLElement>('.hint')!
const backButton = root.querySelector<HTMLButtonElement>('.back')!
const leftButton = root.querySelector<HTMLButtonElement>('.left')!
const rightButton = root.querySelector<HTMLButtonElement>('.right')!
const warpButton = root.querySelector<HTMLButtonElement>('.warp')!
const soundButton = root.querySelector<HTMLButtonElement>('.sound')!
const meters = root.querySelector<HTMLElement>('.meters')!
const foundList = root.querySelector<HTMLElement>('.found')!
const news = root.querySelector<HTMLElement>('.news')!

const record = loadRecord()
const { seed, main, branches } = record
const mine = createMine(seed, main, branches)
if (main.len + main.hit > 0) hint.textContent = '長押しで続きを掘る'

const showRecord = () => {
  meters.textContent = String(
    branches.reduce((sum, { len }) => sum + len, main.len),
  )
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
  const rockMeshes = (mat: THREE.Material, fine: number, coarse: number) => [
    ...SHAPES.map((shape) => instanced(rockGeometry(shape, 7), mat, fine)),
    ...SHAPES.map((shape) => instanced(rockGeometry(shape, 3), mat, coarse)),
  ]
  const rocks = [
    ...rockMeshes(rock, 400, 800),
    // 始まりの部屋の岩
    ...rockMeshes(material('ROOM'), 200, 200),
  ]
  const beams = instanced(
    beamGeometry(),
    material('WOOD'),
    BEAMS.length + PASSAGE_BEAMS.length * 6,
  )
  const sky = createSky()
  const rubble = instanced(chipGeometry(), rock, 1500)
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
  /** 炉に積んだ石 */
  const embers = instanced(
    emberGeometry(),
    crystals.material as THREE.Material,
    PILE,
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
  const specks = createSpecks(300)
  scene.add(
    ...rocks,
    beams,
    sky.group,
    rubble,
    crystals,
    tips,
    embers,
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

  /** いまいる道。描くときは、この道の奥を -z にする */
  let path = record.last
  let aspect = 1
  const home = () => (aspect < 1 ? HOME.tall : HOME.wide)
  /** 掘り始めから何 m の所にいるか。掘っている面の前で path.len と同じになる。まだ何も掘っていない人は部屋から始める */
  let here = path.len + path.hit ? path.len : home()
  /** ここまでは明るくする奥行き。掘り終えた 1 m が、1 コマで明るくならないよう、少し遅れて path.len に着く */
  let bright = path.len
  /** z = 0 に置く奥行きの番号。何千 m 掘っても座標が大きくならないよう、いる所に合わせて移す */
  let origin = path.len

  /** 1 が奥、-1 が入口の側 */
  let facing = 1
  let yaw = 0
  /** 横を向いている途中か。はじめの向きと場所から、決まった秒数でなめらかに移る */
  let pivot:
    | {
        t: number
        seconds: number
        yaw: number
        x: number
        z: number
        near: number
        glare: number
        stowed: number
      }
    | undefined
  /** カメラが、道の真ん中のいつもの場所からずれている長さ */
  const slide = new THREE.Vector2()
  /** 枝道へ入る前に、本道でどちらを向いていたか。0 は本道ではなく向かいの枝道 */
  let cameFrom = 0

  const angleOf = ({ side }: Path) => (side * Math.PI) / 2
  /** ほかの道の中の場所を、描く場所に直す。deep は掘り始めからの長さ */
  const place = (
    from: Path,
    x: number,
    y: number,
    deep: number,
    to: THREE.Vector3,
  ) => {
    if (from === path) return to.set(x, y, origin - deep)
    const cell = toMine(from, x, deep - 0.5)
    const at = toPath(path, cell.x, cell.row)
    return to.set(at.x, y, origin - at.row - 0.5)
  }
  const spin = new THREE.Quaternion()
  const spinFrom = (from: Path) =>
    spin.setFromAxisAngle(up, angleOf(path) - angleOf(from))

  interface LampHere {
    /** 掛かっている道と奥行きの番号と壁。枝道の口から移したものは、枝道の 0 番 */
    path: Path
    row: number
    side: number
    at: THREE.Vector3
    color: THREE.Color
    id: number
    /** 始まりの部屋の光の番号 */
    room?: number
  }
  const lamps: LampHere[] = []
  const lampId = ({ at, side }: Path, row: number) => at * side * 1e6 + row
  /** ランプのある所までの、道に沿った長さ。岩の向こうの光が届かないよう、口から見える所だけを道の外とつなぐ */
  const lampDistance = (lamp: LampHere, from: Path, row: number) => {
    // 部屋の岩は、どれも部屋の 4 つの光で照らす
    if (lamp.room !== undefined && from === main && row < 0) return -1
    if (lamp.path === from) return Math.abs(lamp.row - row)
    const atMouth = (branch: Path, i: number) =>
      i >= branch.at - 2 && i <= branch.at + 1
    if (!lamp.path.side)
      return row < 2 || atMouth(from, lamp.row)
        ? row + 1.5 + Math.abs(lamp.row + 0.5 - from.at)
        : Number.POSITIVE_INFINITY
    if (!from.side)
      return atMouth(lamp.path, row) ? lamp.row + 1.5 : Number.POSITIVE_INFINITY
    return lamp.path.at === from.at
      ? lamp.row + row + 3
      : Number.POSITIVE_INFINITY
  }
  /** その 1 m を照らすランプの番号を、近い順に target へ入れる。なければ -1 */
  const lampsNear = (from: Path, row: number, target: THREE.Vector4) => {
    const near = lamps
      .map((lamp, i) => ({ i, d: lampDistance(lamp, from, row) }))
      .filter(({ d }) => d < 10)
      .sort((a, b) => a.d - b.d)
    for (let i = 0; i < LAMPS_PER_ROCK; i++)
      target.setComponent(i, near[i]?.i ?? -1)
    return target
  }

  /** いま置いているものの升。x と z は描く場所での真ん中、open はまわりの 9 升のうち道になっている所 */
  const cell = {
    from: path,
    x: Number.NaN,
    row: 0,
    /** 本道から見た升 */
    mine: { x: 0, row: 0 },
    at: new THREE.Vector3(),
    open: 0,
    lamps: new THREE.Vector4(),
  }
  const inCell = (from: Path, x: number, row: number) => {
    if (from === cell.from && x === cell.x && row === cell.row) return
    if (from !== cell.from || row !== cell.row || Number.isNaN(cell.x))
      lampsNear(from, row, cell.lamps)
    cell.from = from
    cell.x = x
    cell.row = row
    cell.mine = toMine(from, x, row)
    place(from, x, 0, row + 0.5, cell.at)
    const at = toPath(path, cell.mine.x, cell.mine.row)
    cell.open = 0
    for (let i = 0; i < 9; i++) {
      const next = toMine(
        path,
        at.x + (i % 3) - 1,
        at.row + 1 - Math.floor(i / 3),
      )
      if (mine.isOpen(next.x, next.row, path)) cell.open |= 1 << i
    }
  }

  /** 模様に使う番号は折り返す。大きいままだと、細かい所が粗くなる */
  const wrap = (n: number) => THREE.MathUtils.euclideanModulo(n, 64)
  const put = (
    mesh: THREE.InstancedMesh,
    look: { seed: number; kind?: number; wall?: boolean; room?: number[] },
    p: THREE.Vector3,
    q: THREE.Quaternion,
    s: THREE.Vector3,
    c: THREE.Color,
    fossil = 0,
  ) => {
    const i = mesh.count
    if (i >= mesh.instanceMatrix.count) return
    mesh.setMatrixAt(i, matrix.compose(p, q, s))
    mesh.setColorAt(i, c)
    const { aSeed, aCell, aLamps, aRoom } = mesh.geometry.attributes as Record<
      string,
      THREE.BufferAttribute
    >
    const { x, row } = cell.mine
    if (look.room) aRoom.set(look.room, i * 3)
    aSeed.setXYZW(
      i,
      look.seed,
      look.kind ?? 0,
      wrap(x + 32) - 32,
      look.wall ? wrap(row) : -1,
    )
    aCell.setXYZ(i, cell.at.x, cell.at.z, cell.open + fossil * 512)
    aLamps.setXYZW(i, ...cell.lamps.toArray())
    mesh.count++
  }
  const flush = (mesh: THREE.InstancedMesh) => {
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor!.needsUpdate = true
    for (const name of ['aSeed', 'aCell', 'aLamps', 'aRoom']) {
      const attribute = mesh.geometry.getAttribute(name)
      if (attribute) attribute.needsUpdate = true
    }
  }

  type Seat = Rock & { seed: number; kind: number; color: THREE.Color }
  const keyOf = (x: number, y: number, row: number) =>
    ((row + 64) * 65536 + x + 32768) * 8 + y + 0.5
  /** 岩の場所と向き。本道から見た升だけで決まるので、一度求めたら使い回す */
  const placed = new Map<number, Seat>()
  const placeRock = (x: number, y: number, row: number) => {
    const key = keyOf(x, y, row)
    const known = placed.get(key)
    if (known) return known
    const r = (n: number) => hash(seed, row, x * 8 + y, n)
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
    const kind = stoneAt(seed, x, y, row)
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
    if (placed.size > 9000) placed.clear()
    placed.set(key, rock)
    return rock
  }
  /** 道の中の場所で見た岩。枝道では、本道の岩を 90 度回したものになる */
  const seatIn = (from: Path, x: number, y: number, row: number): Seat => {
    const at = toMine(from, x, row)
    const rock = placeRock(at.x, y, at.row)
    if (!from.side) return rock
    return {
      ...rock,
      x,
      z: -from.side * (rock.x - at.x),
      row,
      turn: new THREE.Quaternion()
        .setFromAxisAngle(up, angleOf(from))
        .multiply(rock.turn),
    }
  }
  /** いまいる枝道から見た岩。道を移るまで使い回す */
  const seats = new Map<number, Seat>()
  const seatHere = (x: number, y: number, row: number) => {
    if (!path.side) return placeRock(x, y, row)
    const key = keyOf(x, y, row)
    let seat = seats.get(key)
    if (!seat) {
      if (seats.size > 6000) seats.clear()
      seat = seatIn(path, x, y, row)
      seats.set(key, seat)
    }
    return seat
  }

  /** 描く側。1 が奥、-1 が入口の側、0 は向きを変える途中で両側 */
  let shown = 1
  /** カメラの後ろは描かない。頂点の計算が半分ほどになる。進む向きにしか動かないので、次に並べ直すまで足りなくならない */
  const inView = (z: number) =>
    !shown || (z - (origin - here + 2.8)) * shown < 1.3

  /** もう置いた岩 */
  const standing = new Set<number>()
  /** 転がる石が当たる岩。横を向いて描かなくなった所でも、床の下へ抜けないようにする */
  const solid = new Map<number, Rock | undefined>()
  const rockAt = (x: number, y: number, row: number) => {
    const key = keyOf(x, y, row)
    if (!solid.has(key)) {
      const at = toMine(path, x, row)
      solid.set(
        key,
        mine.isDug(at.x, y, at.row) ? undefined : seatHere(x, y, row),
      )
    }
    return solid.get(key)
  }

  /** 割った岩 */
  interface Crack {
    key: number
    rock: Seat
    cuts: ReturnType<typeof planCuts>
    pieces: Piece[]
  }
  /** 1 打目で割れ目の入った岩。本道から見た升で覚えるので、ほかの道へ移っても残る */
  const cracks = new Map<number, Crack>()
  /** 割りかけのまま覚えておく岩の数。形を 1 つずつ持つので、増やしすぎるとメモリを使う */
  const CRACKS = 12
  /** 次に打つ岩。割る計算は、当たる前に済ませておく */
  let ready: Crack | undefined
  const chunkMaterial = material('CHUNK')
  /** 使い終わったかたまり */
  const spare: Piece[] = []
  const takePiece = () => {
    const piece = spare.pop() ?? emptyPiece(chunkMaterial)
    if (!piece.mesh.parent) scene.add(piece.mesh)
    return piece
  }
  const putAway = (pieces: Piece[]) => {
    for (const { mesh } of pieces) mesh.visible = false
    spare.push(...pieces)
  }
  const nextRock = () => {
    const { x, y } = targetsAt(seed, path.len, path)[path.hit]
    const at = toMine(path, x, path.len)
    return { x, y, at, key: keyOf(at.x, y, at.row) }
  }
  /** 次に打つ岩を、1 回に 1 つずつかたまりにする */
  const carveNext = () => {
    const { x, y, at, key } = nextRock()
    if (cracks.has(key)) return
    if (ready?.key !== key) {
      if (ready) putAway(ready.pieces)
      // 壁の鉱石の岩は、坑道の側の面を割る
      const wall = Math.abs(x) > 1 ? (-Math.sign(x) * Math.PI) / 2 : 0
      const towards = new THREE.Quaternion().setFromAxisAngle(
        up,
        wall - angleOf(path),
      )
      const rand = (n: number) => hash(seed, at.row, at.x * 8 + y, 60 + n)
      const rock = placeRock(at.x, y, at.row)
      // 道ごとに違う所から数え始める
      const order =
        path.len * 5 + path.hit + hash(seed, path.at, path.side, 59) * 89
      const cuts = planCuts(towards, rock.kind, order, rand)
      ready = { key, rock, cuts, pieces: [] }
    }
    const { rock, cuts, pieces } = ready
    if (pieces.length >= cuts.length) return
    const piece = takePiece()
    const whole = rocks[SHAPES.indexOf(rock.shape)].geometry
    carve(piece, rock, whole, cuts[pieces.length])
    const { mesh } = piece
    const { aSeed, aHeight } = mesh.geometry.attributes as Record<
      string,
      THREE.BufferAttribute
    >
    aSeed.setXYZW(0, rock.seed, rock.kind, wrap(at.x + 32) - 32, wrap(at.row))
    aHeight.setX(0, y)
    mesh.setColorAt(0, rock.color)
    aSeed.needsUpdate = aHeight.needsUpdate = true
    mesh.instanceColor!.needsUpdate = true
    pieces.push(piece)
  }
  const crackNext = () => {
    do carveNext()
    while (ready!.pieces.length < ready!.cuts.length)
    cracks.set(ready!.key, ready!)
    ready = undefined
    if (cracks.size <= CRACKS) return
    const [oldest] = cracks.values()
    putAway(oldest.pieces)
    cracks.delete(oldest.key)
  }
  /** at はかたまりの真ん中 */
  const drawPiece = (
    { mesh, center }: Piece,
    at: THREE.Vector3,
    turn: THREE.Quaternion,
    size: number,
  ) => {
    position.copy(center).multiplyScalar(-size).applyQuaternion(turn).add(at)
    mesh.setMatrixAt(0, matrix.compose(position, turn, scale.setScalar(size)))
    const { aCell, aLamps } = mesh.geometry.attributes as Record<
      string,
      THREE.BufferAttribute
    >
    aCell.setXYZ(0, cell.at.x, cell.at.z, cell.open)
    aLamps.setXYZW(0, ...cell.lamps.toArray())
    mesh.instanceMatrix.needsUpdate = true
    aCell.needsUpdate = aLamps.needsUpdate = true
    mesh.visible = true
  }
  /** 割れる前の岩の中で、かたまりの真ん中がある所。rock は岩の真ん中 */
  const pieceAt = ({ center }: Piece, rock: THREE.Vector3) => {
    quaternion.setFromAxisAngle(up, angleOf(path))
    return center.clone().applyQuaternion(quaternion).add(rock)
  }

  /** 部屋の岩のまわりの 27 升のうち、空いている所。最初に崩す岩とその奥は、坑道の岩のまま描く */
  const roomAround = (y: number) => {
    const { x, row } = cell.mine
    if (row > 0 || (!row && Math.abs(x) < 1 && y > 0 && y < 2)) return
    const at = toPath(path, x, row)
    const bits = [0, 0, y]
    for (let i = 0; i < 27; i++) {
      const next = toMine(
        path,
        at.x + (i % 3) - 1,
        at.row + 1 - (Math.floor(i / 3) % 3),
      )
      const high = y + Math.floor(i / 9) - 1
      if (!mine.isOpenAt(next.x, high, next.row, path)) continue
      if (i < 13) bits[0] |= 1 << i
      else bits[1] |= 1 << (i - 13)
    }
    return bits
  }

  /** 描いている化石。面での真ん中と、岩の中へ向かう向き */
  const fossils: { at: THREE.Vector3; into: THREE.Vector3; size: number }[] = []
  /** 縦長の画面には横の壁がほとんど映らない。画面を回したときに移らないよう、開いたときに決める */
  const onRoof = root.clientWidth < root.clientHeight
  const putFossils = (from: Path, start: number, to: number) => {
    const own = pathSeed(seed, from)
    for (const row of fossilsIn(seed, from, start - 1, to + 1)) {
      const i = fossils.length
      if (i === MAX_FOSSILS) return
      const r = (n: number) => hash(own, row, 92, n)
      const [x, y] = onRoof ? [-0.42, 2.05] : [-0.95, 1.46]
      const spot = (side: number, deep: number) =>
        place(from, x + side, y, row + 0.5 + deep, new THREE.Vector3())
      const at = spot(0, 0)
      const along = spot(0, 1).sub(at)
      const into = onRoof ? up : spot(-1, 0).sub(at)
      const size = 0.52 + r(1) * 0.08
      shared.uFossilAt.value[i].set(...at.toArray(), r(2) < 0.5 ? -size : size)
      shared.uFossilTo.value[i].set(
        along.x,
        along.z,
        r(3) * Math.PI * 2,
        onRoof ? 1 : 0,
      )
      shared.uFossilLook.value[i].set(
        1.9 + r(4) * 0.5,
        13 + Math.floor(r(5) * 6),
        0.1 + r(6) * 0.08,
        r(7) * Math.PI * 2,
      )
      fossils.push({ at, into, size })
    }
  }
  /** その岩に付く化石の番号。面のすぐ奥の岩に限らないと、奥の岩や天井にも輪郭が写る */
  const fossilOn = (p: THREE.Vector3) =>
    fossils.findIndex(({ at, into, size }) => {
      const off = p.clone().sub(at)
      const deep = off.dot(into)
      return deep > 0.3 && deep < 0.75 && off.length() < size + 0.9
    }) + 1

  const putRock = (from: Path, spot: { x: number; y: number; row: number }) => {
    inCell(from, spot.x, spot.row)
    const { x, row } =
      from === path ? spot : toPath(path, cell.mine.x, cell.mine.row)
    const { y } = spot
    const key = keyOf(x, y, row)
    if (standing.has(key)) return
    const rock = seatHere(x, y, row)
    standing.add(key)
    position.set(rock.x, rock.y, origin - row - 0.5 + rock.z)
    if (!inView(position.z)) return
    const crack = cracks.get(keyOf(cell.mine.x, y, cell.mine.row))
    if (crack) {
      const middle = position.clone()
      for (const piece of crack.pieces) {
        const at = pieceAt(piece, middle)
        drawPiece(piece, at, quaternion, 1)
      }
      return
    }
    const shape = SHAPES.indexOf(rock.shape)
    const far = Math.max(Math.abs(position.x), Math.abs(position.z)) > COARSE
    const room = roomAround(y)
    put(
      rocks[shape + (far ? SHAPES.length : 0) + (room ? SHAPES.length * 2 : 0)],
      { seed: rock.seed, kind: rock.kind, wall: true, room },
      position,
      rock.turn,
      scale.setScalar(rock.scale),
      room ? evenOut(rock.color, mean) : rock.color,
      room ? 0 : fossilOn(position),
    )
  }

  /** その 1 m の床に、はじめから落ちている石。at.z は、升の真ん中からのずれで持つ */
  type Litter = Pebble & {
    turn: THREE.Quaternion
    look: { seed: number; kind: number }
    color: THREE.Color
  }
  const littered = new Map<number, Litter[]>()
  const mean = roomMean(seed)
  const furniture = roomStones(seed).map((stone) => {
    const row = Math.floor(-stone.d)
    return {
      row,
      at: new THREE.Vector3(stone.x, stone.y, stone.d + row + 0.5),
      size: stone.size,
      turn: new THREE.Quaternion().setFromEuler(stone.turn),
      look: stone,
      color: evenOut(stoneColor(stone.kind, stone.shade, stone.warmth), mean),
    }
  })
  const litterAt = (from: Path, row: number) => {
    // 部屋には、炉を囲む石と腰かけの足だけを置く
    if (row < 0) return furniture.filter((stone) => stone.row === row)
    const id = lampId(from, row)
    const known = littered.get(id)
    if (known) return known
    const own = pathSeed(seed, from)
    const hole = veinAt(seed, row, from)
    // 掘り終えたあとの壁と床に合わせて置く
    const walls = (x: number, y: number, at: number) => {
      if (y > 0 && y < 2) {
        if (Math.abs(x) < 1) return undefined
        if (at === row && hole?.x === x && hole.y === y) return undefined
        if (from.side) {
          // 枝道の口の外は本道で、壁は本道の石を採った穴になっていることもある
          if (at < 0) return undefined
          const out = toMine(from, x, at)
          if (!at && mine.isDug(out.x, y, out.row)) return undefined
        }
      }
      return seatIn(from, x, y, at)
    }
    /** すぐ前後に立つ柱。まだ立っていないうちから、石を置かずに空けておく */
    const posts = framesIn(seed, from, row, row + 2).flatMap((deep) =>
      PASSAGE_BOXES.map(({ at, half }) => ({
        at: at.clone().setZ(row + 0.5 - deep + at.z),
        half,
      })),
    )
    const litter: Litter[] = []
    for (let i = 0; i < 5; i++) {
      const r = (n: number) => hash(own, row, 70 + i, n)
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
        if (posts.some((post) => toBlock(post, at, radius).gap < 0)) continue
        // すぐ横の壁から落ちた石にする
        const { kind } = seatIn(from, edge * 1.5, 0.5, row)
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
    littered.set(id, litter)
    return litter
  }

  /** gather は、採れた石へ集まる割合 */
  const putCrystals = (
    from: Path,
    layer: number,
    vein: Vein,
    gather = 0,
    to?: THREE.Vector3,
  ) => {
    const side = Math.sign(vein.x)
    const own = pathSeed(seed, from)
    inCell(from, vein.x, layer)
    spinFrom(from)
    color.set(vein.ore.color)
    for (let i = 0; i < 9; i++) {
      const r = (n: number) => hash(own, layer, 40 + i, n)
      place(
        from,
        vein.x - side * 0.42,
        vein.y + (r(1) - 0.5) * 0.62,
        layer + 0.5 - (r(2) - 0.5) * 0.62,
        position,
      )
      direction.set(-side, (r(3) - 0.4) * 1.3, (r(4) - 0.4) * 1.3).normalize()
      quaternion.setFromUnitVectors(up, direction).premultiply(spin)
      const width = 0.1 + r(5) * 0.11
      scale.set(width, 0.2 + r(6) * 0.24, width)
      if (to) position.lerp(to, gather)
      scale.multiplyScalar(1 - gather)
      put(crystals, { seed: r(7) }, position, quaternion, scale, color)
      put(tips, { seed: r(7) }, position, quaternion, scale, color)
    }
  }

  // --- 始まりの部屋 ---

  /** 部屋の光の色。急に変わって見えないよう、少しずつ目標へ近づける */
  const gain = roomGain(mean)
  const roomGlow = ROOM_LIGHTS.map(() => new THREE.Color())
  let roomGoal = roomGlow
  let gems: ReturnType<typeof hearthGems> = []
  /** 炉の石、部屋の明るさ、外の時刻を、いまの記録に合わせる。掘っている間だけ呼ぶので、炉も外も目に入っていない */
  const renewRoom = () => {
    const {
      sky: colors,
      light,
      night,
    } = outdoors(branches.reduce((sum, { len }) => sum + len, main.len))
    colors.forEach((c, i) => sky.uniforms.uSky.value[i].copy(c))
    sky.uniforms.uNight.value = night
    gems = hearthGems(record.found)
    roomGoal = roomLights(record.found, light)
  }
  renewRoom()
  roomGlow.forEach((c, i) => c.copy(roomGoal[i]))

  /** かけらが当たる角材と、炉に積んだ石 */
  const blocks: Block[] = []
  const placeBox = ({ at, half }: Block, from: Path, deep: number): Block => {
    const across = !path.side !== !from.side
    const turned = across ? half.clone().set(half.z, half.y, half.x) : half
    return {
      at: place(from, at.x, at.y, deep - at.z, new THREE.Vector3()),
      half: turned,
    }
  }
  const putRoom = () => {
    spinFrom(main)
    for (const { at, size, turn, seed: own } of BEAMS) {
      const [x, y, d] = at
      place(main, x, y, -d, position)
      if (!inView(position.z)) continue
      inCell(main, Math.floor(x) + 0.5, Math.floor(-d))
      quaternion.setFromEuler(euler.set(...turn)).premultiply(spin)
      scale.set(...size)
      // 木の明るさは、石の明るさに合わせた光の強さで変えない
      color.set('#75604a').multiplyScalar(1 / gain)
      put(beams, { seed: own }, position, quaternion, scale, color)
    }
    for (const gem of gems) {
      const [x, y, d] = gem.at
      place(main, x, y, -d, position)
      if (!inView(position.z)) continue
      inCell(main, Math.floor(x) + 0.5, Math.floor(-d))
      quaternion.setFromEuler(gem.turn).premultiply(spin)
      scale.set(0.15, 0.12, 0.18).multiplyScalar(gem.size)
      color.set(gem.color)
      put(
        embers,
        { seed: gem.seed, kind: 1 },
        position,
        quaternion,
        scale,
        color,
      )
    }
    blocks.push(...BEAM_BOXES.map((box) => placeBox(box, main, 0)))
    if (gems.length) blocks.push(placeBox(HEARTH_BOX, main, 0))
    for (const [i, { at, half }] of [...BEAM_BOXES, HEARTH_BOX]
      .map((box) => placeBox(box, main, 0))
      .entries()) {
      shared.uBoxAt.value[i].copy(at)
      shared.uBoxHalf.value[i].copy(half)
    }
  }
  /** 掘った道の木枠。ランプと同じ長さだけ掘り進むと、カメラの後ろに立つ */
  const putFrames = (from: Path, start: number, to: number) => {
    const end = Math.min(to, from.len - LAMP_BEHIND + 1)
    for (const deep of framesIn(seed, from, start, end)) {
      spinFrom(from)
      for (const { at, size, turn, seed: own } of PASSAGE_BEAMS) {
        place(from, at[0], at[1], deep, position)
        if (!inView(position.z)) continue
        inCell(from, Math.floor(at[0]) + 0.5, deep)
        quaternion.setFromEuler(euler.set(...turn)).premultiply(spin)
        scale.set(...size)
        color.set('#75604a').multiplyScalar(0.85)
        // 木目だけを、場所ごとにずらす
        const look = { seed: (own + deep * 0.31) % 1 }
        put(beams, look, position, quaternion, scale, color)
      }
      place(from, 0, 0, deep, position)
      if (Math.abs(position.z) < 9 && Math.abs(position.x) < 9)
        blocks.push(...PASSAGE_BOXES.map((box) => placeBox(box, from, deep)))
    }
  }
  const putRoomLights = () => {
    for (const [i, { at, halo }] of ROOM_LIGHTS.entries()) {
      const [x, y, d] = at
      place(main, x, y, -d, position)
      // 柱のランプだけをゆらす
      shared.uLampAt.value[lamps.length].set(...position.toArray(), i ? -1 : 7)
      lamps.push({
        path: main,
        row: Math.floor(-d),
        side: Math.sign(x),
        at: place(main, x, halo?.y ?? y, -d, new THREE.Vector3()),
        color: roomGlow[i],
        id: -1 - i,
        room: i,
      })
    }
  }

  const glows: { at: THREE.Vector3; color: THREE.Color }[] = []
  /** 灯ったばかりのランプの明るさ */
  const fresh = new Map<number, number>()
  const isLit = (from: Path, row: number) =>
    row <= from.len - LAMP_BEHIND || from.lit.includes(row)

  /** かけらが当たる、床の石 */
  const pebbles: Pebble[] = []
  /** 道ごとの、床の石を置いてある長さ。目の前で増えないよう、画面の下に隠れてから置く */
  const strewn = new Map<number, number>()
  const strewnIn = (from: Path) =>
    strewn.get(lampId(from, 0)) ?? Math.max(0, from.len - 2)

  /** 掘り進んでも、いる道の床の石がすぐに増えないようにする */
  const keepStrewn = () => strewn.set(lampId(path, 0), strewnIn(path))
  keepStrewn()

  /** 掘る面からカメラまで。交差点では後ろの壁に入らないよう近づけ、枝道を進むと少しずつ離す */
  const backAt = (from: Path, at: number) => {
    const full = aspect < 1 ? 3 : 2.55
    if (!from.side) return full
    const room = full - 1 - CORNER
    return full - room * Math.exp(-Math.max(0, at) / room)
  }

  interface Reach {
    path: Path
    from: number
    to: number
  }
  /** いる所から見える道と、その範囲 */
  const inReach = () => {
    const near = origin - BEHIND
    const far = origin + BEYOND
    if (!path.side) {
      const eyeAt = here - backAt(path, here)
      // 横から本道へ向き直っている間は、これから向く側だけでよい
      const own = {
        path,
        from:
          pivot && facing > 0 ? Math.max(near, Math.floor(eyeAt) - 8) : near,
        to: pivot && facing < 0 ? Math.min(far, Math.ceil(eyeAt) + 8) : far,
      }
      const reach: Reach[] = [own]
      for (const branch of branches) {
        if (branch.at < own.from || branch.at > own.to) continue
        const away = Math.abs(branch.at - eyeAt)
        // 離れるほど、口から見える所は浅くなる
        const deep = !shown && away < 4 ? BEYOND : away < 14 ? 5 : 2
        reach.push({ path: branch, from: 0, to: deep })
      }
      return reach
    }
    const { at, side } = path
    const reach: Reach[] = [
      { path, from: Math.max(0, near), to: far },
      {
        path: main,
        from: at - (!shown && cameFrom < 0 ? BEYOND : 5),
        to: at + (!shown && cameFrom > 0 ? BEYOND : 5),
      },
    ]
    for (const branch of branches) {
      if (branch === path) continue
      if (branch.at === at && branch.side === -side) {
        if (!shown || facing < 0)
          reach.push({ path: branch, from: 0, to: BEYOND - Math.min(here, 30) })
      } else if (!shown && branch.at > reach[1].from && branch.at < reach[1].to)
        reach.push({
          path: branch,
          from: 0,
          to: Math.abs(branch.at - at) < 14 ? 5 : 2,
        })
    }
    return reach
  }

  const build = () => {
    for (const mesh of [...rocks, beams, crystals, tips, embers, lanternCap])
      mesh.count = 0
    lamps.length = blocks.length = 0
    standing.clear()
    solid.clear()
    rubble.count = 0
    glows.length = 0
    shared.uFace.value = origin - bright
    shared.uToMine.value.setFromMatrix4(matrix.makeRotationY(-angleOf(path)))
    const reach = inReach()

    shared.uRoomGain.value = 1
    if (reach.some(({ path: from, from: start }) => !from.side && start < 10)) {
      putRoomLights()
      shared.uRoomGain.value = gain
    }
    // 描かない所に掛かっているランプも、光は届く
    for (const { path: from, from: start, to } of reach) {
      const spill = from === path ? 0 : from.side ? Math.min(to, 4) : 10
      const end = Math.min(from.len, to + spill)
      const first = from.side ? start : start - spill
      for (let row = Math.max(0, first); row < end; row++) {
        const lamp = lampAt(seed, row, from)
        if (!lamp || !isLit(from, row) || lamps.length >= MAX_LAMPS) continue
        // どの石でも同じくらいの明るさで灯るようにする
        const tone = new THREE.Color(lamp.color)
        tone.multiplyScalar(
          1 / (0.35 + tone.r * 0.3 + tone.g * 0.6 + tone.b * 0.1),
        )
        const spot = mine.lampSpot(from, row, lamp.side)
        place(spot.path, spot.side * 0.66, 1.5, spot.row + 0.5, position)
        // ゆらぎは奥行きの番号で決める。並べ直しても明るさが飛ばない
        shared.uLampAt.value[lamps.length].set(
          position.x,
          position.y,
          position.z,
          THREE.MathUtils.euclideanModulo(row, 64),
        )
        lamps.push({
          path: spot.path,
          row: spot.row,
          side: spot.side,
          at: place(
            spot.path,
            spot.side * 0.78,
            1.5,
            spot.row + 0.5,
            new THREE.Vector3(),
          ),
          color: tone,
          id: lampId(from, row),
        })
      }
    }
    cell.x = Number.NaN
    lamps.forEach((lamp, i) => {
      inCell(lamp.path, lamp.side * 0.5, lamp.row)
      quaternion.identity()
      // 部屋の光で、形があるのは柱のランプだけ
      scale.setScalar(lamp.room ? 0 : lamp.room === 0 ? 1.25 : 1)
      lanternGlass.setMatrixAt(i, matrix.compose(lamp.at, quaternion, scale))
      if (lamp.room) return
      put(
        lanternCap,
        { seed: 0 },
        lamp.at,
        quaternion,
        scale,
        color.set('#fff'),
      )
    })

    for (const { pieces } of cracks.values())
      for (const { mesh } of pieces) mesh.visible = false
    fossils.length = 0
    for (const { path: from, from: start, to } of reach)
      putFossils(from, start, to)
    for (const { path: from, from: start, to } of reach)
      for (const spot of mine.rocksAlong(from, start, to, from === path))
        putRock(from, spot)
    if (reach.some(({ path: from, from: start }) => !from.side && start < 0))
      putRoom()
    for (const { path: from, from: start, to } of reach)
      putFrames(from, start, to)
    for (const { path: from, from: start, to } of reach)
      for (
        let row = Math.max(start, from.len);
        row < Math.min(to, from.len + AHEAD);
        row++
      ) {
        const vein = veinAt(seed, row, from)
        if (!vein || (from !== path && !from.hit)) continue
        putCrystals(from, row, vein)
        glows.push({
          at: place(from, vein.x * 0.6, vein.y, row + 0.5, new THREE.Vector3()),
          color: new THREE.Color(vein.ore.color),
        })
      }
    pebbles.length = 0
    for (const { path: from, from: start, to } of reach) {
      spinFrom(from)
      for (let row = start; row < Math.min(strewnIn(from), to); row++)
        for (const stone of litterAt(from, row)) {
          place(from, stone.at.x, stone.at.y, row + 0.5 - stone.at.z, position)
          quaternion.multiplyQuaternions(spin, stone.turn)
          if (Math.abs(position.z) < 9 && Math.abs(position.x) < 9)
            pebbles.push({ at: position.clone(), size: stone.size })
          if (!inView(position.z)) continue
          inCell(from, Math.floor(stone.at.x) + 0.5, row)
          scale.setScalar(stone.size)
          put(rubble, stone.look, position, quaternion, scale, stone.color)
        }
    }
    rubbleBase = rubble.count
    crystalBase = crystals.count
    for (const mesh of [
      ...rocks,
      beams,
      crystals,
      tips,
      embers,
      lanternCap,
      rubble,
    ])
      flush(mesh)
    lanternGlass.count = lamps.length
    lanternGlass.instanceMatrix.needsUpdate = true
    lampsNear(path, Math.round(here - 3), shared.uLamps.value)
  }
  let rubbleBase = 0
  let crystalBase = 0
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
  /** 割れた岩のかたまり */
  interface Chunk extends Chip {
    piece: Piece
    /** 岩から離れるまでの秒数。それまでは動かず、chips にも入れない */
    wait: number
    /** 離れてからの秒数 */
    loose: number
  }
  const chunks: Chunk[] = []
  const dusts: Dust[] = []
  const dustColor = new THREE.Color('#8d8478')
  const moteColor = new THREE.Color('#ffd9a8')
  const motes = Array.from({ length: 74 }, () => ({
    at: new THREE.Vector3(random(-0.9, 0.9), random(0.1, 1.9), random(0, 8)),
    phase: random(0, 6.28),
  }))

  /** 割れ目の入った岩を、かたまりごとに離す */
  const breakUp = ({ rock, pieces }: Crack, cell: Cell, row: number) => {
    const seat = seatHere(cell.x, cell.y, row)
    const middle = new THREE.Vector3(
      seat.x,
      seat.y,
      origin - row - 0.5 + seat.z,
    )
    const wall = Math.abs(cell.x) > 1 ? -Math.sign(cell.x) * 0.8 : 0
    const upward = [...pieces].sort((a, b) => a.center.y - b.center.y)
    const loose = upward.map((piece, i): Chunk => {
      const at = pieceAt(piece, middle)
      // 割れ目から離れる向き。上へは跳ねさせない。爆発したように見える
      const away = at.clone().sub(middle).setZ(0).normalize()
      return {
        at,
        speed: new THREE.Vector3(
          away.x * 0.3 + wall,
          Math.min(0, away.y) * 0.1,
          THROW - i * 0.08,
        ),
        turn: quaternion.clone(),
        spin: new THREE.Vector3(1.6, 0, -Math.sign(away.x + wall) * 0.6),
        size: (piece.radius * fallen(piece)) / CHIP_RADIUS,
        color: rock.color,
        seed: rock.seed,
        kind: rock.kind,
        calm: 0,
        asleep: false,
        roll: ROLLING,
        pull: new THREE.Vector3(0, 0, PULL),
        piece,
        wait: LOOSEN[
          Math.round((i / (pieces.length - 1)) * (LOOSEN.length - 1))
        ],
        loose: 0,
      }
    })
    chunks.push(...loose)
    return loose
  }

  /** z は、打った岩の升の真ん中 */
  const crumble = (cell: Cell, row: number, broken?: Chunk[]) => {
    const z = origin - row - 0.5
    const side = Math.abs(cell.x) > 1 ? -Math.sign(cell.x) : 0
    const { kind } = seatHere(cell.x, cell.y, row)
    if (broken) wakeNear(chips, cell.x, cell.y, z)
    // 小石が多いと、床がつぶつぶして見える
    for (let i = 0; i < (broken ? 2 : 1); i++) {
      // 岩やかたまりの中に置くと、当たり判定で表へ押し出される。空中に急に現れない
      const along = random(-0.24, 0.24)
      chips.push({
        at:
          broken?.[i].at.clone() ??
          new THREE.Vector3(
            cell.x + (side ? side * 0.36 : along),
            cell.y + random(-0.24, 0.24),
            z + (side ? along : 0.36),
          ),
        speed: new THREE.Vector3(
          random(-0.5, 0.5) + side * 0.8,
          0,
          random(0.3, 0.8),
        ),
        turn: new THREE.Quaternion().random(),
        spin: new THREE.Vector3(random(-7, 7), random(-3, 3), random(-3, 3)),
        size: random(0.05, 0.09),
        color: stoneColor(kind, Math.random(), Math.random()),
        seed: Math.random(),
        kind,
        calm: 0,
        asleep: false,
        roll: ROLLING,
        pull: new THREE.Vector3(0, 0, PULL),
      })
    }
    // 光を足して描くので、多いと崩した穴が火のように光る
    const puffs = broken ? 5 : 2
    for (let i = 0; i < (reduced ? Math.floor(puffs / 2) : puffs); i++)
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
  /** 道を移ったときに、浮かぶ途中だった所。そこから続けて動かす */
  let gemBase = 0
  const gemTime = () => clamp((gemAge - 0.1) / 1.7, 0, 1)
  /** 採ったばかりの鉱石。1 コマで消さず、浮かぶ石へ集める */
  let picked: { path: Path; row: number; vein: Vein } | undefined

  // --- 拍 ---

  let sound: ReturnType<typeof createMineSound> | undefined
  let silent = !window.AudioContext
  let muted = false
  let holding = false
  /** 開いてから一度でも押したか */
  let pressed = false
  /** 拍を刻んでいるか */
  let active = false
  /** 刻んでいる拍が、足音ではなく打つ拍か */
  let digging = false
  let committed = false
  let booked = false
  /** 打つ音を予約したときの道 */
  let aimed = path
  let phase = 0
  let waited = 0
  /** 音の準備を待っているか。その間に歩き出すと、最初の一打までの歩数が毎回変わる */
  let waiting = false
  /** 歩いて部屋へ戻り、向き直りながら立つ所へ寄っているところか */
  let homing = false
  const atHome = () => path === main && (homing || here === home())
  /** 部屋で奥を向き切る前に押したか。向き切るまで待つと、最初の一打までの歩数が毎回そろう */
  let early = false
  let rest = 1
  let shake = 0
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
  let hitAt: Cell = targetsAt(seed, path.len, path)[path.hit]
  // 開いた直後に視線が動かないよう、はじめから次の岩を向いておく
  const target = new THREE.Vector2(hitAt.x, hitAt.y)

  const press = () => {
    if (!sound && !silent) {
      try {
        sound = createMineSound()
        sound.mute(muted)
      } catch {
        // 音の装置が使えない端末でも、音なしで掘れるようにする
        silent = true
      }
    }
    sound?.resume()
    pressed = true
    hint.classList.add('is-hidden')
    holding = true
    early = facing > 0 && atHome()
    if ((active && !early) || leaving) return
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
    facing > 0 &&
    path.len - here <= ARRIVE &&
    Math.abs(yaw) < FACING &&
    slide.length() < 0.6
  const turn = () => {
    facing = -facing
    walked = 0
    homing = early = false
    pivot = undefined
    // 横を向いている途中なら、近いほうへ回る
    while (yaw - facingYaw() > Math.PI + 0.01) yaw -= Math.PI * 2
    while (facingYaw() - yaw > Math.PI + 0.01) yaw += Math.PI * 2
  }

  /** 落ちて転がっている石。まだ岩から離れていないかたまりも含む */
  const moving = () => [...chips, ...chunks.filter(({ wait }) => wait > 0)]
  /** 原点を移した分、散らばっているものをずらす */
  const moveOrigin = (next: number) => {
    const shift = next - origin
    for (const { at } of [...moving(), ...dusts]) at.z += shift
    gemFrom.z += shift
    gem.position.z += shift
    origin = next
  }
  const originAt = (at: number) =>
    path.len - SHIFT * Math.round((path.len - at) / SHIFT)

  /** 別の道へ移る。描く向きを移った先に合わせて回し、カメラは前の場所と向きから寄せていく */
  const enter = (next: Path, at: number, toward: 1 | -1) => {
    const from = path
    const oldOrigin = origin
    cameFrom = from.side ? 0 : facing
    const eyeNow = camera.position.clone()
    path = next
    here = at
    origin = originAt(at)
    keepStrewn()
    bright = next.len
    const move = (p: THREE.Vector3) => place(from, p.x, p.y, oldOrigin - p.z, p)
    spinFrom(from)
    for (const chip of moving()) {
      move(chip.at)
      for (const v of [chip.speed, chip.spin, chip.pull])
        v.applyQuaternion(spin)
      chip.turn.premultiply(spin)
    }
    for (const dust of dusts) {
      move(dust.at)
      dust.speed.applyQuaternion(spin)
    }
    move(eyeNow)
    slide.set(eyeNow.x, eyeNow.z - (origin - here + backAt(path, here)))
    yaw += angleOf(path) - angleOf(from)
    facing = toward
    while (yaw - facingYaw() > Math.PI + 0.01) yaw -= Math.PI * 2
    while (facingYaw() - yaw > Math.PI + 0.01) yaw += Math.PI * 2
    pivot = {
      t: 0,
      // 入口の近くでは交差点まで遠い。同じ秒数で寄ると速すぎる
      seconds: PIVOT * Math.max(1, slide.length() / 3.5),
      yaw,
      x: slide.x,
      z: slide.y,
      ...look,
    }
    walked = 0
    speed = 0
    homing = early = advancing = false
    move(gem.position)
    gemFrom.copy(gem.position)
    gemBase = gemTime()
    hitAt = targetsAt(seed, path.len, path)[path.hit]
    if (reduced) target.set(hitAt.x, hitAt.y)
    seats.clear()
    shown = 0
    build()
  }
  const branchFrom = (at: number, side: -1 | 1): Path =>
    mine.branchAt(at, side) ?? { at, side, len: 0, hit: 0, lit: [] }
  /** 交差点の真ん中にカメラが来る所 */
  const mainAt = (at: number) => Math.min(at + backAt(main, 0), main.len)

  /** 枝道の口か本道にいて、横を向けるか。部屋にいる間は、交差点まで遠いので向けない */
  const canLook = () =>
    main.len > JUNCTION_EVERY &&
    (path.side ? here < MOUTH : here > backAt(path, here))
  /** 左（-1）か右（1）へ 90 度向く */
  const lookAside = (hand: -1 | 1) => {
    if (!canLook() || leaving) return
    if (!path.side) {
      const last = Math.floor((main.len - 1) / JUNCTION_EVERY)
      const near = Math.round((here - backAt(path, here)) / JUNCTION_EVERY)
      const at = clamp(near, 1, last) * JUNCTION_EVERY
      enter(branchFrom(at, facing * hand > 0 ? 1 : -1), 0, 1)
      return
    }
    enter(main, mainAt(path.at), path.side * facing * hand < 0 ? 1 : -1)
  }
  const turnBack = () => {
    if (leaving) return
    // 交差点で横の岩を向いているときは、真後ろにある向かいの岩を向く
    if (path.side && facing > 0 && here < MOUTH)
      enter(branchFrom(path.at, path.side > 0 ? -1 : 1), 0, 1)
    else turn()
  }

  // --- ワープ ---

  interface Place {
    label: string
    path: Path
    at: number
    toward: 1 | -1
  }
  const entrance = (): Place => ({
    label: '入口へ',
    path: main,
    at: home(),
    toward: 1,
  })
  const workplace = (): Place => ({
    label: '掘る所へ',
    path: record.last,
    at: record.last.len,
    toward: 1,
  })
  /** いる所からの、道に沿った長さ */
  const distanceTo = (to: Place) => {
    const eyeOf = (p: Path, at: number) => {
      const deep = at - backAt(p, at)
      return p.side ? { row: p.at, x: deep + 1 } : { row: deep, x: 0 }
    }
    const a = eyeOf(path, here)
    const b = eyeOf(to.path, to.at)
    const aside =
      path === to.path ? Math.abs(a.x - b.x) : Math.abs(a.x) + Math.abs(b.x)
    return aside + Math.abs(a.row - b.row)
  }
  /** ワープの行き先。掘る所の近くにいれば入口、それ以外では掘る所 */
  const warpTo = () => {
    // 左右のボタンが出る長さまでは、歩けばすぐ着くので出さない
    if (main.len <= JUNCTION_EVERY) return
    const work = workplace()
    const to = distanceTo(work) > NEARBY ? workplace : entrance
    return distanceTo(to()) > NEARBY ? to : undefined
  }

  /** 暗くなり切ったら移る先。暗くなる間に画面の向きが変わると場所も変わるので、着くときに求める */
  let leaving: (() => Place) | undefined
  /** 0 がいつもの明るさ、1 が真っ暗 */
  let darkness = 0
  const warp = () => {
    if (leaving) return
    leaving = warpTo()
    if (!leaving) return
    // 打つ途中でも、そこでやめる。暗くなってから崩れると、移った先の音に聞こえる
    sound?.cancel()
    if (digging) rest = 0
    active = digging = booked = committed = false
  }
  const arrive = ({ path: next, at, toward }: Place) => {
    leaving = undefined
    chips.length = dusts.length = 0
    for (const { piece } of chunks.splice(0)) putAway([piece])
    gem.visible = false
    picked = undefined

    path = next
    here = at
    origin = originAt(at)
    facing = toward
    yaw = facingYaw()
    pivot = undefined
    slide.set(0, 0)
    cameFrom = 0
    speed = walked = shake = bob = 0
    homing = early = advancing = false
    bright = next.len
    keepStrewn()
    hitAt = targetsAt(seed, next.len, next)[next.hit]
    target.set(hitAt.x, hitAt.y)
    follow = 1e3
    seats.clear()
    // このあと frame が、向きが決まったものとして並べ直す
    shown = 0
    guide()
    if (holding) press()
  }
  const fade = (dt: number) => {
    if (leaving) {
      darkness = Math.min(1, darkness + dt / DARKEN)
      if (darkness === 1) arrive(leaving())
    } else if (darkness) darkness = Math.max(0, darkness - dt / BRIGHTEN)
    else return
    canvas.style.opacity = String(1 - darkness * darkness * (3 - 2 * darkness))
  }

  /** まだ灯っていないランプ。掘っている面のすぐ近くにだけある */
  const dark: { path: Path; row: number }[] = []
  const findDark = () => {
    dark.length = 0
    for (const from of [main, ...branches]) {
      from.lit = from.lit.filter((row) => row > from.len - LAMP_BEHIND)
      for (
        let row = Math.max(0, from.len - LAMP_BEHIND + 1);
        row < from.len;
        row++
      )
        if (lampAt(seed, row, from) && !isLit(from, row))
          dark.push({ path: from, row })
    }
  }
  findDark()
  /** 歩いて離れたランプを灯す */
  const lightUp = () => {
    const away = dark.filter(({ path: from, row }) => {
      if (from === path) return Math.abs(here - row) >= LAMP_BEHIND
      const side = path.side ? here + 1 : 0
      const lampSide = from.side ? row + 1 : 0
      const mainAtOf = (p: Path, at: number) => (p.side ? p.at : at)
      const along = Math.abs(
        mainAtOf(path, here - backAt(path, here)) - mainAtOf(from, row),
      )
      return side + lampSide + along >= LAMP_BEHIND
    })
    if (!away.length) return
    for (const { path: from, row } of away) {
      from.lit.push(row)
      fresh.set(lampId(from, row), 0)
    }
    findDark()
    saveRecord(record, false)
    build()
  }

  const strike = () => {
    const targets = targetsAt(seed, path.len, path)
    const cell = targets[path.hit]
    const row = path.len
    const { key } = nextRock()
    const crack = cracks.get(key)
    if (!crack) {
      shake = 0.4
      crackNext()
      build()
      crumble(cell, row)
      return
    }
    cracks.delete(key)
    shake = 0.6
    if ('ore' in cell) {
      const { id, name, color: hex } = (cell as Vein).ore
      record.found[id] = (record.found[id] ?? 0) + 1
      ;(gem.material as THREE.ShaderMaterial).uniforms.uTint.value.set(hex)
      gemFrom.set(cell.x * 0.62, cell.y, -0.5)
      gemAge = 0
      gemBase = 0
      gem.position.copy(gemFrom)
      gem.visible = true
      picked = { path, row, vein: cell as Vein }
      sound?.gem()
      news.textContent = name
      news.classList.add('is-shown')
      clearTimeout(newsTimer)
      newsTimer = window.setTimeout(
        () => news.classList.remove('is-shown'),
        2600,
      )
    }
    if (path.side && !branches.includes(path)) branches.push(path)
    record.last = path
    path.hit++
    if (path.hit >= targets.length) {
      path.hit = 0
      path.len++
      advancing = true
      moveOrigin(path.len)
      const lit = path.len - LAMP_BEHIND
      if (lampAt(seed, lit, path) && !path.lit.includes(lit))
        fresh.set(lampId(path, lit), 0)
      findDark()
      sound?.step(0.28)
    }
    saveRecord(record, true)
    showRecord()
    renewRoom()
    build()
    crumble(cell, row, breakUp(crack, cell, row))
    hitAt = targetsAt(seed, path.len, path)[path.hit]
  }

  // 掘るときも歩くときも同じ拍で数える。歩いて岩に着いたら、次の足音が鳴るはずのときに打つ
  const beat = (dt: number) => {
    waiting = false
    if (!digging) rest = Math.min(1, rest + dt / 0.5)
    if (!active) return
    early &&= homing || Math.abs(yaw) >= FACING
    if (early) {
      waiting = true
      return
    }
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
        waiting = true
        waited += dt
        phase -= dt / BEAT
        return
      }
      // すぐに予約する。ぎりぎりだと、フレームが落ちたときに音が遅れる
      booked = true
      if (digging && !hitting) rest = 0
      digging = hitting
      aimed = path
      if (hitting) sound?.hit((1 - phase) * BEAT, cracks.has(nextRock().key))
      else sound?.walk((1 - phase) * BEAT)
    }
    if (phase < 1) return
    phase -= 1
    booked = false
    committed = false
    // 当たる前に別の道へ向いたら、向いた先の岩は打たない
    if (digging && aimed === path) strike()
  }

  /** いる所を進める */
  const move = (dt: number) => {
    const { len } = path
    if (homing) {
      // 歩いてきた速さのまま寄せる。すぐに止めると、がくっと見える
      const off = here - home()
      const push = (speed + SETTLE * off) * dt
      const fade = Math.exp(-SETTLE * dt)
      here = home() + (off + push) * fade
      speed = (speed - SETTLE * push) * fade
      if (Math.abs(here - home()) > 0.002 || Math.abs(speed) > 0.02) return
      here = home()
      speed = 0
      homing = false
      // 押したまま戻ってきたときは、短押しの 1 歩を数えない。すぐ放したら、ここに立ち止まる
      walked = early ? 0 : BEAT
      return
    }
    if (facing > 0 && len - here <= ARRIVE) {
      speed = 0
      walked = 0
      here = reduced && advancing ? len : damp(here, len, 4.2, dt)
      // ぴったりにならないと、ちょうど 5 m 離れたはずのランプが灯らない
      if (len - here < 0.001) here = len
      return
    }
    const end = path.side ? 0 : home()
    if (facing < 0 && holding && here - end < (path.side ? 0.3 : TURNING)) {
      if (path.side) {
        enter(main, mainAt(path.at), 1)
        return
      }
      turn()
      homing = true
      return
    }
    const left = facing > 0 ? len - here : here - end
    walked = active ? walked + (waiting ? 0 : dt) : 0
    const stride = lerp(
      1,
      reduced ? Math.min(1.5, STRIDE) : STRIDE,
      Math.min(1, walked / (RAMP * BEAT)),
    )
    // 放したらすぐに緩める。短く押したときだけは、1 拍の間は歩く
    const going = active && !waiting && (holding || walked < BEAT)
    // 着く手前で緩める。向き直っている間は進まない
    const goal = going
      ? facing *
        Math.min(stride / BEAT, left * 4 + 0.3) *
        Math.max(0, Math.cos(yaw - facingYaw()))
      : 0
    const quick = goal * speed >= 0 && Math.abs(goal) > Math.abs(speed)
    speed = damp(speed, goal, quick ? 6 : going ? 14 : 5, dt)
    if (!going && Math.abs(speed) < 0.02) speed = 0
    here = clamp(here + speed * dt, end, len)
  }

  /** 0 が振り下ろしたところ、1 が振りかぶったところ */
  const swing = () => {
    const smooth = (t: number) => t * t * (3 - 2 * t)
    if (!digging) return lerp(swingAt, 0.55, smooth(rest))
    if (phase >= STRIKE)
      return RAISE * (1 - ((phase - STRIKE) / (1 - STRIKE)) ** 2.2)
    return RAISE * smooth(clamp((phase - STUCK) / (WINDUP - STUCK), 0, 1))
  }
  let swingAt = 0.55

  // --- 描く ---

  const eye = new THREE.Vector3()
  const speckAt = new THREE.Vector3()
  const aim = new THREE.Vector3()
  /** カメラから見た狙いの向き。奥へ 1 m 進むごとの横と縦 */
  const ray = new THREE.Vector2()
  /** 刃を振る向き。右の壁の鉱石だけ、右（-1）へ振る */
  let hand = 1
  /** 狙いを追う速さ。開いた直後のコマだけは、すぐに合わせる */
  let follow = 1e3
  const look = { near: 1, glare: 1, stowed: 0 }

  const frustum = new THREE.Frustum()
  const ball = new THREE.Sphere()
  /** 足元を過ぎて画面の外へ出た石だけを片付ける。映っているものは、止まっていても残す */
  const clearPassed = () => {
    if (!chips.length) return
    camera.updateMatrixWorld()
    frustum.setFromProjectionMatrix(
      matrix.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
    )
    for (let i = chips.length - 1; i >= 0; i--) {
      const { at, pull, size } = chips[i]
      const x = at.x - eye.x
      const z = at.z - eye.z
      const passed = (x * pull.x + z * pull.z) / PULL > -UNDERFOOT
      const left = chips.length - i > MAX_LEFT || Math.hypot(x, z) > BEHIND
      if ((passed || left) && !frustum.intersectsSphere(ball.set(at, size)))
        chips.splice(i, 1)
    }
  }

  const showButtons = (buttons: HTMLButtonElement[], shown: boolean) => {
    if (buttons[0].hidden !== shown) return
    const lost = buttons.includes(document.activeElement as HTMLButtonElement)
    for (const button of buttons) button.hidden = !shown
    if (lost && !shown) view.focus({ preventScroll: true })
  }

  const frame = (dt: number, elapsed: number) => {
    fade(dt)
    beat(dt)
    const raised = swing()
    if (digging) swingAt = raised

    const still = reduced
    move(dt)
    const moved = originAt(here)
    shake = damp(shake, 0, 14, dt)
    let ease = 1
    if (still) {
      pivot = undefined
      yaw = facingYaw()
      slide.set(0, 0)
    } else if (pivot) {
      pivot.t = Math.min(1, pivot.t + dt / pivot.seconds)
      ease = pivot.t * pivot.t * (3 - 2 * pivot.t)
      yaw = lerp(pivot.yaw, facingYaw(), ease)
      slide.set(lerp(pivot.x, 0, ease), lerp(pivot.z, 0, ease))
    } else {
      yaw = damp(yaw, facingYaw(), 3.4, dt)
      slide.multiplyScalar(Math.exp(-3.4 * dt))
    }
    const settled = slide.length() < 0.05
    const side =
      settled && Math.abs(yaw) < 0.05
        ? 1
        : settled && Math.abs(yaw - Math.PI) < 0.05
          ? -1
          : 0
    if (moved !== origin || side !== shown) {
      shown = side
      if (moved !== origin) moveOrigin(moved)
      build()
    }
    if (dark.length) lightUp()
    const back = backAt(path, here)
    const hidden = Math.floor(here - back + UNDERFOOT + 1e-6)
    if (facing > 0 && settled && hidden > strewnIn(path)) {
      strewn.set(lampId(path, 0), hidden)
      build()
    }
    const left = path.len - here
    /** 掘る面にどれだけ近いか。離れると、頭のランプを落とし、つるはしを下ろす */
    let near = 1 - clamp((left - ARRIVE) / 4, 0, 1) ** 2
    let glare = near * (0.5 + 0.5 * Math.cos(pivot ? facingYaw() : yaw))
    let stowed = Math.max(Math.abs(Math.sin(yaw / 2)), 1 - near)
    if (pivot) {
      const end = facing > 0 ? 1 - near : 1
      stowed = Math.max(Math.sin(Math.PI * ease), lerp(pivot.stowed, end, ease))
      near = lerp(pivot.near, near, ease)
      glare = lerp(pivot.glare, glare, ease)
      if (pivot.t >= 1) pivot = undefined
    }
    look.near = near
    look.glare = glare
    look.stowed = stowed
    for (const [id, level] of fresh) {
      if (still || level > 0.995) fresh.delete(id)
      else fresh.set(id, damp(level, 1, 1.6, dt))
    }
    roomGlow.forEach((c, i) => c.lerp(roomGoal[i], 1 - Math.exp(-1.6 * dt)))
    for (let i = 0; i < MAX_LAMPS; i++) {
      const light = shared.uLampColor.value[i]
      if (!lamps[i]) {
        light.setRGB(0, 0, 0)
        continue
      }
      const power = fresh.get(lamps[i].id) ?? 1
      light.copy(lamps[i].color).multiplyScalar(power * 1.5)
      lanternGlass.setColorAt(
        i,
        color.copy(lamps[i].color).multiplyScalar(0.2 + power * 1.1),
      )
    }
    if (lanternGlass.instanceColor)
      lanternGlass.instanceColor.needsUpdate = true
    shared.uTime.value = still ? 0 : elapsed
    bright = damp(bright, path.len, 9, dt)
    if (path.len - bright < 0.001) bright = path.len
    shared.uFace.value = origin - bright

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
    eye.set(slide.x, 1.2 + bob + breath, origin - here + back + slide.y)
    camera.position.copy(eye)
    const mouth = place(main, 0, 1.2, -OUTSIDE, speckAt)
    // 岩を描く範囲の端で急に現れないよう、遠くで暗くする
    const seen = clamp((34 - mouth.distanceTo(eye)) / 12, 0, 1)
    sky.group.visible = seen > 0 && (path === main || !shown)
    sky.uniforms.uSeen.value = seen
    place(main, 0, 0, 0, sky.group.position)
    sky.group.quaternion.copy(spinFrom(main))
    target.x = damp(target.x, hitAt.x, 5, dt)
    target.y = damp(target.y, hitAt.y, 5, dt)
    camera.rotation.set(
      -0.09 + (target.y - 1) * 0.045 * near - (still ? 0 : shake * 0.008),
      yaw - target.x * 0.045 * near,
      0,
    )
    const cos = Math.cos(yaw)
    const sin = Math.sin(yaw)
    shared.uHead.value.set(
      eye.x + 0.22 * cos - 0.5 * sin,
      eye.y + 0.32,
      eye.z - 0.22 * sin - 0.5 * cos,
    )
    shared.uHeadPower.value = 0.25 + 0.75 * glare
    shared.uAim.value.set(eye.x + 0.02 * cos, eye.z - 0.02 * sin, cos, -sin)

    // つるはし。当たる瞬間に、刃の先が狙いに重なるように柄ごと動かす
    const wall = 'ore' in hitAt ? Math.sign(hitAt.x) : 0
    camera.updateMatrixWorld()
    camera.worldToLocal(
      aim.set(
        hitAt.x - wall * 0.42,
        hitAt.y,
        origin - path.len - Math.abs(wall) * 0.5,
      ),
    )
    // 岩で止まっている間に次の狙いへ動くと、当たった所からずれて見える
    if (aim.z < -0.5 && !(digging && phase < STUCK)) {
      // 横を向く間は狙いが画面の外にあるので、行きすぎないように抑える
      ray.x = damp(ray.x, clamp(-aim.x / aim.z, -0.5, 0.5), follow, dt)
      ray.y = damp(ray.y, clamp(-aim.y / aim.z, -0.5, 0.5), follow, dt)
      hand = damp(hand, wall > 0 ? -1 : 1, follow, dt)
      follow = 16
    }
    const reach = 1 - raised
    const narrow = Math.min(1, aspect)
    // 刃を横へ振る。まっすぐだと、先が柄の陰に隠れる
    pickaxe.rotation.set(
      -0.53 + ray.y * 0.5,
      0.55 * hand - ray.x * 0.5,
      0.3 * hand - ray.x * 0.5,
    )
    pickaxe.position
      .set(ray.x, ray.y, -1)
      .multiplyScalar(TIP_DEPTH)
      .sub(aim.copy(BLADE_TIP).applyEuler(pickaxe.rotation))
    // 縦長の画面では、振りかぶったときに横へはみ出さないように寄せる
    const inside =
      (Math.max(0, pickaxe.position.x - 0.25) * 1.2 + (1 - hand) * 0.35) *
      (1 - narrow)
    pickaxe.position.set(
      lerp(0.6 * narrow - 0.02 - inside, pickaxe.position.x, reach),
      lerp(-0.78, pickaxe.position.y, reach) - stowed * 1.4,
      lerp(-0.92, pickaxe.position.z, reach),
    )
    pickaxe.rotation.set(
      lerp(0.62, pickaxe.rotation.x, reach),
      lerp(-0.16, pickaxe.rotation.y, reach),
      lerp(-0.2, pickaxe.rotation.z, reach),
    )
    pickaxe.visible = stowed < 0.9

    rubble.count = rubbleBase
    for (const chunk of chunks) {
      if (chunk.wait <= 0) {
        chunk.loose += dt
        continue
      }
      chunk.wait -= dt
      if (chunk.wait <= 0) chips.push(chunk)
    }
    moveChips(chips, pebbles, blocks, rockAt, origin, dt)
    clearPassed()
    for (let i = chunks.length - 1; i >= 0; i--) {
      const chunk = chunks[i]
      const { at, turn, piece, wait, loose } = chunk
      if (wait <= 0 && !chips.includes(chunk)) {
        putAway([piece])
        chunks.splice(i, 1)
        continue
      }
      const t = clamp(loose / CHUNK_SHRINK, 0, 1)
      const shrunk = lerp(1, fallen(piece), t * t * (3 - 2 * t))
      inCell(path, Math.floor(at.x) + 0.5, Math.floor(origin - at.z))
      drawPiece(piece, at, turn, shrunk)
    }
    for (const chip of chips) {
      if ('piece' in chip) continue
      inCell(path, Math.floor(chip.at.x) + 0.5, Math.floor(origin - chip.at.z))
      put(
        rubble,
        chip,
        chip.at,
        chip.turn,
        scale.setScalar(chip.size),
        chip.color,
      )
    }
    flush(rubble)

    specks.begin()
    for (const { at, color: c } of glows) specks.add(at, c, 0.05, 1.1)
    for (const { at, color: c, id, room } of lamps) {
      const halo =
        room === undefined ? { power: 0.22, size: 1.4 } : ROOM_LIGHTS[room].halo
      if (!halo) continue
      // 描く範囲の端で急に現れないよう、遠くで薄くする
      const seen = clamp(
        (BEHIND -
          SHIFT -
          Math.max(Math.abs(at.x - eye.x), Math.abs(at.z - eye.z))) /
          6,
        0,
        1,
      )
      specks.add(at, c, halo.power * seen * (fresh.get(id) ?? 1), halo.size)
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
          eye.x + at.x + Math.sin(elapsed * 0.23 + p) * 0.12,
          at.y + Math.sin(elapsed * 0.31 + p * 2) * 0.1,
          eye.z + ahead - 4,
        )
        // 外への通路には漂わせない。空の前に出ると、昼でも星に見える
        const indoors =
          path === main ? clamp(ROOM - (speckAt.z - origin), 0, 1) : 1
        specks.add(
          speckAt,
          moteColor,
          (0.24 + 0.2 * Math.sin(elapsed * 0.7 + p * 3)) *
            Math.min(1, ahead, 8 - ahead) *
            indoors,
          0.018,
        )
      }
    specks.end()

    if (gem.visible) {
      gemAge += dt
      const t = gemTime()
      const smooth = (v: number) => v * v * (3 - 2 * v)
      const began = smooth(gemBase)
      const ease = gemBase < 1 ? (smooth(t) - began) / (1 - began) : 1
      const lift = (v: number) => Math.sin(v * Math.PI) * 0.22
      gem.position.set(
        lerp(gemFrom.x, -0.5 * narrow, ease),
        lerp(gemFrom.y, 0.62, ease) + lift(t) - lift(gemBase) * (1 - ease),
        lerp(gemFrom.z, eye.z - 0.9, ease),
      )
      gem.rotation.y += dt * 1.6
      gem.scale.setScalar(
        Math.min(1, gemAge / GATHER) * (1 - clamp((t - 0.8) / 0.2, 0, 1)),
      )
      if (t >= 1) gem.visible = false
    }
    if (picked) {
      crystals.count = tips.count = crystalBase
      const gather = Math.min(1, gemAge / GATHER)
      const { path: from, row, vein } = picked
      if (gather < 1) putCrystals(from, row, vein, gather, gem.position)
      else picked = undefined
      flush(crystals)
      flush(tips)
    }

    // 手を止めて少し経つと、水の滴る音だけがする
    // 部屋と入口の近くは乾いた所にし、10 m より奥でだけ鳴らす
    if (active || path.at + here <= DAMP) nextDrip = 2.4
    else if (sound && (nextDrip -= dt) < 0) {
      sound.drip()
      nextDrip = random(3.5, 9)
    }
    showButtons([leftButton, rightButton], canLook())
    if (!leaving) {
      const to = warpTo()?.()
      if (to && warpButton.textContent !== to.label)
        warpButton.textContent = to.label
      showButtons([warpButton], !!to)
    }
    renderer.render(scene, camera)
    carveNext()
  }

  onResize(root, ({ width, height }) => {
    if (!width || !height) return
    renderer.setSize(width, height, false)
    const stay = atHome() && !homing
    aspect = width / height
    if (stay) {
      here = home()
      build()
    }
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
  // かたまりを 1 打目で初めて描くと、シェーダーの用意で 1 コマが長く止まる。開いたときから、大きさ 0 で描いておく
  carveNext()
  const { mesh: first } = ready!.pieces[0]
  first.setMatrixAt(0, matrix.makeScale(0, 0, 0))
  first.visible = true
  // 部屋の材質も、奥から歩いて戻る途中で初めて用意すると止まる
  renderer.compile(scene, camera)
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
    // 記事をスクロールして画面の外へ出ても、フォーカスは残る。受け付けると、見えない所で音楽だけが鳴る
    if (!isRunning()) return
    e.preventDefault()
    if (!e.repeat) press()
  })
  view.addEventListener('keyup', release)
  view.addEventListener('blur', release)

  // マウスや指で押したあとは画面へ戻す。戻さないと、次のスペースがボタンをもう一度押してしまう
  const refocus = (e: MouseEvent) => {
    if (e.detail) view.focus({ preventScroll: true })
  }
  const firstHint = hint.textContent
  const told = new Set<string>()
  /** 向いている方で長押しすると何が起きるかを、初めてのときだけ出す */
  const guide = () => {
    let text = ''
    // 部屋の中は 0 m とみなす
    if (facing > 0 && path.len - Math.max(0, here) <= ARRIVE) {
      if (path.side && !path.len) text = '長押しで別の道を掘る'
      else if (!pressed) text = firstHint ?? ''
    } else if (path.side || facing > 0 || here > home() + 1)
      text = '長押しで歩く'
    const show = !!text && (text === firstHint || !told.has(text))
    if (show) {
      told.add(text)
      hint.textContent = text
    }
    hint.classList.toggle('is-hidden', !show)
  }
  backButton.onclick = (e) => {
    turnBack()
    guide()
    refocus(e)
  }
  leftButton.onclick = (e) => {
    lookAside(-1)
    guide()
    refocus(e)
  }
  rightButton.onclick = (e) => {
    lookAside(1)
    guide()
    refocus(e)
  }
  warpButton.onclick = (e) => {
    warp()
    refocus(e)
  }
  root.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return
    const hand = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!hand || !canLook()) return
    e.preventDefault()
    lookAside(hand)
    guide()
  })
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
