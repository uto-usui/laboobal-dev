import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Matter } from './look'

function paver() {
  const outline = new T.Shape()
  outline.moveTo(-0.4, -0.5)
  for (const [x, y] of [
    [1, -1],
    [1, 1],
    [-1, 1],
    [-1, -1],
  ]) {
    // 角の手前まで直線で進み、角を曲線で落とす。
    const along = x * y < 0
    outline.lineTo(along ? x * 0.4 : x * 0.5, along ? y * 0.5 : y * 0.4)
    outline.quadraticCurveTo(
      x * 0.5,
      y * 0.5,
      along ? x * 0.5 : x * 0.4,
      along ? y * 0.4 : y * 0.5,
    )
  }
  return new T.ExtrudeGeometry(outline, {
    depth: 1,
    bevelEnabled: false,
    curveSegments: 4,
  })
    .center()
    .rotateX(-Math.PI / 2)
}

function bridgeArch() {
  const shape = new T.Shape()
  shape.moveTo(-0.5, 0)
  shape.lineTo(-0.5, -1)
  shape.lineTo(-0.431, -1)
  shape.bezierCurveTo(-0.406, 0, 0.406, 0, 0.431, -1)
  shape.lineTo(0.5, -1)
  shape.lineTo(0.5, 0)
  shape.closePath()
  return new T.ExtrudeGeometry(shape, {
    depth: 1,
    bevelEnabled: false,
    curveSegments: 14,
  }).center()
}

/** 同じ並びが毎回出る乱数。木の形を開くたびに変えない。 */
function dice(seed: number) {
  let n = seed
  return () => {
    n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d) + 0x9e3779b9
    n ^= n >>> 13
    return (n >>> 0) / 4294967296
  }
}

type Clump = [x: number, y: number, z: number, r: number, squash?: number]
// 丸い葉のかたまりを重ね、外側に小さな葉を散らして輪郭を崩す。
// 高さも幅も 1 に収め、日の当たる上を明るく、重なりの奥を暗く焼き込む。
function foliage(clumps: Clump[], leaves: number, size: number, seed: number) {
  const pos: number[] = [],
    normal: number[] = [],
    color: number[] = []
  const v = new T.Vector3(),
    n = new T.Vector3(),
    c = new T.Vector3(),
    u = new T.Vector3(),
    w = new T.Vector3()
  const random = dice(seed)
  const push = (p: T.Vector3, dir: T.Vector3, tone: number) => {
    pos.push(p.x, p.y, p.z)
    normal.push(dir.x, dir.y, dir.z)
    const top = T.MathUtils.clamp(p.y + 0.5, 0, 1)
    const k = tone * (0.68 + 0.5 * top)
    color.push(k * (0.9 + 0.2 * top), k, k * (1.06 - 0.26 * top))
  }
  for (const [x, y, z, r, squash = 1] of clumps) {
    const ball = new T.IcosahedronGeometry(1, 2).getAttribute('position')
    for (let i = 0; i < ball.count; i++) {
      if (i % 3 === 0) {
        // ほかのかたまりの奥に埋まった面は作らない。
        v.set(0, 0, 0)
        for (let k = i; k < i + 3; k++)
          v.addScaledVector(n.fromBufferAttribute(ball, k), r / 3)
        v.y *= squash
        v.add(c.set(x, y, z))
        const buried = clumps.some(
          ([a, b, d, size, flat = 1]) =>
            size !== r &&
            Math.hypot(v.x - a, (v.y - b) / flat, v.z - d) < size * 0.86,
        )
        if (buried) {
          i += 2
          continue
        }
      }
      n.fromBufferAttribute(ball, i)
      const bump =
        1 + 0.07 * Math.sin(n.x * 7 + x * 20) * Math.sin(n.z * 8 + n.y * 6)
      v.copy(n).multiplyScalar(r * bump)
      v.y *= squash
      v.add(c.set(x, y, z))
      // 面の向きをかたまり全体の中心からの向きに寄せ、細かな陰でうるさくしない。
      n.lerp(u.copy(v).normalize(), 0.35).normalize()
      push(v, n, 0.94)
    }
  }
  for (let i = 0; i < leaves; i++) {
    const [x, y, z, r, squash = 1] = clumps[i % clumps.length]
    n.set(random() * 2 - 1, random() * 1.7 - 0.7, random() * 2 - 1).normalize()
    v.copy(n).multiplyScalar(r * 1.02)
    v.y *= squash
    v.add(c.set(x, y, z))
    u.set(random() - 0.5, random() - 0.5, random() - 0.5)
      .cross(n)
      .normalize()
    w.copy(n).multiplyScalar(0.75).addScaledVector(c.crossVectors(n, u), 0.7)
    const s = size * (0.7 + random() * 0.7),
      tone = 0.86 + random() * 0.42
    const tip = v.clone().addScaledVector(w, s * 1.5)
    const left = v
      .clone()
      .addScaledVector(u, s * 0.5)
      .addScaledVector(w, s * 0.5)
    const right = v
      .clone()
      .addScaledVector(u, -s * 0.5)
      .addScaledVector(w, s * 0.5)
    for (const p of [v, left, tip, v, tip, right]) push(p, n, tone)
  }
  return bake(pos, normal, color)
}

function bake(pos: number[], normal: number[], color: number[]) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  return g
}

function tuft() {
  const pos: number[] = [],
    normal: number[] = [],
    color: number[] = []
  const random = dice(5)
  for (let i = 0; i < 9; i++) {
    const a = random() * 7,
      d = random() * 0.42,
      h = 0.5 + random() * 0.5,
      t = a + random() - 0.5
    const x = Math.cos(a) * d,
      z = Math.sin(a) * d
    const lean = 0.12 + d * 0.5
    const bx = Math.sin(t) * 0.055,
      bz = Math.cos(t) * 0.055
    pos.push(x - bx, 0, z - bz, x + bx, 0, z + bz)
    pos.push(x + Math.cos(a) * lean, h, z + Math.sin(a) * lean)
    // 芝の面と同じ上向きの光を受け、根元で芝に溶ける。
    for (let k = 0; k < 3; k++) normal.push(0, 1, 0)
    color.push(0.82, 0.88, 0.8, 0.82, 0.88, 0.8, 1.2, 1.18, 0.86)
  }
  return bake(pos, normal, color)
}

/** 茎の先に開いた五枚の花びら。 */
function bloom() {
  const pos: number[] = [],
    normal: number[] = [],
    color: number[] = []
  const add = (r: number, t: number, y: number, tone: number[]) => {
    pos.push(Math.cos(t) * r, y, Math.sin(t) * r)
    normal.push(0, 1, 0)
    color.push(...tone)
  }
  const petal = [1, 1, 1],
    heart = [1, 0.72, 0.3],
    stem = [0.3, 0.52, 0.24]
  add(0.09, 0, 0, stem)
  add(0.09, 3.1, 0, stem)
  add(0, 0, 0.9, stem)
  for (let i = 0; i < 5; i++) {
    const t = (i * Math.PI * 2) / 5
    for (const [r, u, y, tone] of [
      [0.05, 0, 0.86, heart],
      [0.44, 0.42, 0.95, petal],
      [0.5, 0, 1, petal],
      [0.05, 0, 0.86, heart],
      [0.5, 0, 1, petal],
      [0.44, -0.42, 0.95, petal],
    ] as const)
      add(r, t + u, y, [...tone])
  }
  return bake(pos, normal, color)
}

// どの形も幅・高さ・奥行きが 1。置くときに仕上がりの大きさを渡す。
export const shapes = {
  arch: bridgeArch(),
  spoke: new T.TorusGeometry(0.47, 0.03, 6, 22),
  gable: new T.ExtrudeGeometry(
    new T.Shape([
      new T.Vector2(-0.5, 0),
      new T.Vector2(0, 1),
      new T.Vector2(0.5, 0),
    ]),
    { depth: 1, bevelEnabled: false },
  ).center(),
  bevel: new RoundedBoxGeometry(1, 1, 1, 2, 0.1),
  slab: paver(),
  ring: new T.TorusGeometry(0.34, 0.16, 10, 28),
  rim: new T.TorusGeometry(0.465, 0.035, 6, 28),
  point: new T.ConeGeometry(0.5, 1, 18),
  box: new T.BoxGeometry(),
  wall: new T.BoxGeometry(),
  tile: new T.BoxGeometry(),
  plank: new T.BoxGeometry(),
  pane: new T.BoxGeometry(),
  mark: new T.BoxGeometry(),
  sheen: new T.BoxGeometry(),
  egg: new T.SphereGeometry(0.5, 16, 10),
  glow: new T.SphereGeometry(0.5, 14, 10),
  leaf: new T.SphereGeometry(0.5, 12, 8),
  puff: new T.IcosahedronGeometry(0.5, 1),
  tube: new T.CylinderGeometry(0.5, 0.5, 1, 20),
  pool: new T.CylinderGeometry(0.5, 0.5, 1, 32),
  panel: new T.SphereGeometry(0.5, 5, 12, 0, Math.PI / 3),
  cone: new T.CylinderGeometry(0.47, 0.18, 1, 14),
  // 三つの木: 実のなる丸い木、細い糸杉、傘を広げた松。
  round: foliage(
    [
      [0, -0.06, 0, 0.36],
      [0.2, 0.1, 0.12, 0.27],
      [-0.2, 0.06, 0.14, 0.26],
      [-0.08, 0.2, -0.14, 0.27],
      [0.1, 0.24, 0, 0.23],
      [0.14, -0.16, -0.2, 0.24],
      [-0.14, -0.18, -0.14, 0.24],
      [0.02, -0.14, 0.24, 0.22],
    ],
    150,
    0.052,
    11,
  ),
  cypress: foliage(
    [
      [0, -0.3, 0, 0.36, 0.55],
      [0.05, -0.12, 0.05, 0.37, 0.6],
      [-0.05, 0.08, -0.03, 0.31, 0.62],
      [0.02, 0.25, 0.02, 0.22, 0.75],
      [0, 0.38, 0, 0.12, 1],
    ],
    150,
    0.043,
    23,
  ),
  pine: foliage(
    [
      [0, 0.1, 0, 0.36, 0.72],
      [0.29, -0.04, 0.12, 0.23, 0.8],
      [-0.27, 0, 0.17, 0.24, 0.8],
      [-0.2, 0.02, -0.24, 0.24, 0.85],
      [0.17, 0.04, -0.26, 0.23, 0.85],
      [0.05, 0, 0.3, 0.21, 0.8],
    ],
    150,
    0.045,
    37,
  ),
  bush: foliage(
    [
      [0, 0, 0, 0.4],
      [0.22, -0.1, 0.12, 0.26],
      [-0.2, -0.08, 0.14, 0.27],
      [0, -0.06, -0.24, 0.26],
    ],
    46,
    0.12,
    41,
  ),
  tuft: tuft(),
  bloom: bloom(),
  cloth: new T.PlaneGeometry(1, 1, 5, 4),
}
export type Shape = keyof typeof shapes | 'shade' | 'halo'

export const matters: Partial<Record<keyof typeof shapes, Matter>> = {
  wall: 'wall',
  gable: 'wall',
  tile: 'tile',
  plank: 'wood',
  arch: 'wood',
  pane: 'glass',
  glow: 'glow',
  sheen: 'glow',
  round: 'leaf',
  cypress: 'leaf',
  pine: 'leaf',
  bush: 'leaf',
  tuft: 'grass',
  bloom: 'grass',
  cloth: 'cloth',
  pool: 'pool',
}

// 下端だけわずかに青い陰を含ませ、同じ色の面が重なっても輪郭を読めるようにする。
for (const name of ['bevel', 'tube', 'leaf'] as const) {
  const pos = shapes[name].getAttribute('position')
  const colors: number[] = []
  for (let i = 0; i < pos.count; i++) {
    const low = 0.5 - pos.getY(i)
    colors.push(1 - low * 0.18, 1 - low * 0.16, 1 - low * 0.08)
  }
  shapes[name].setAttribute('color', new T.Float32BufferAttribute(colors, 3))
}
