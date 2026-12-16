import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Face } from './store-materials'

// 曲げた背と後ろ脚が連続する。各席でこの形を共有し、引き具合と向きだけ変える。
function bentwood() {
  const pieces: T.BufferGeometry[] = []
  function bend(points: number[][], radius: number) {
    const curve = new T.CatmullRomCurve3(
      points.map(([x, y, z]) => new T.Vector3(x, y, z)),
    )
    pieces.push(new T.TubeGeometry(curve, points.length * 4, radius, 8))
  }
  const bow = [
    [0.203, 0.72, -0.125],
    [0.185, 0.796, -0.195],
    [0.127, 0.827, -0.243],
    [0, 0.834, -0.268],
    [-0.127, 0.827, -0.243],
    [-0.185, 0.796, -0.195],
    [-0.203, 0.72, -0.125],
  ]
  bend(
    [
      [0.19, 0.02, -0.198],
      [0.166, 0.398, -0.146],
      ...bow,
      [-0.166, 0.398, -0.146],
      [-0.19, 0.02, -0.198],
    ],
    0.017,
  )
  bend(
    bow.map(([x, y, z]) => [x, y - 0.056, z + 0.008]),
    0.016,
  )
  for (const s of [-1, 1]) {
    pieces.push(
      new T.CylinderGeometry(0.019, 0.012, 0.407, 10)
        .rotateZ(0.082 * s)
        .rotateX(-0.063)
        .translate(0.176 * s, 0.207, 0.153),
    )
    bend(
      [
        [s * 0.171, 0.177, 0.151],
        [s * 0.179, 0.171, 0],
        [s * 0.174, 0.18, -0.169],
      ],
      0.011,
    )
    bend(
      [
        [s * 0.192, 0.64, -0.13],
        [s * 0.145, 0.611, -0.191],
        [s * 0.078, 0.523, -0.201],
        [s * 0.055, 0.426, -0.164],
      ],
      0.012,
    )
  }
  pieces.push(
    new T.CylinderGeometry(0.232, 0.218, 0.044, 32)
      .scale(1, 1, 0.935)
      .translate(0, 0.411, 0),
  )
  const frame = mergeGeometries(pieces)
  for (const g of pieces) g.dispose()
  return frame
}

function turned(points: number[][]) {
  return new T.LatheGeometry(
    points.map(([r, y]) => new T.Vector2(r, y)),
    48,
  )
}

export const cafeShapes = {
  bentwood,
  cushion: () =>
    turned([
      [0, 0],
      [0.205, 0],
      [0.215, 0.011],
      [0.208, 0.028],
      [0.18, 0.035],
      [0, 0.042],
    ]),
  roundTop: () =>
    turned([
      [0, -0.046],
      [0.483, -0.046],
      [0.498, -0.037],
      [0.5, -0.009],
      [0.497, -0.003],
      [0.489, 0],
      [0, 0],
    ]),
  pedestal: () =>
    turned([
      [0, 0.002],
      [0.216, 0.002],
      [0.214, 0.013],
      [0.185, 0.021],
      [0.054, 0.037],
      [0.033, 0.066],
      [0.029, 0.636],
      [0.059, 0.674],
      [0.128, 0.681],
      [0.128, 0.701],
      [0, 0.701],
    ]),
}

export function seating({ add }: Face) {
  const timber = 0xa7713b
  for (const [i, [x, z, d, a]] of [
    [3.65, -0.665, 0.727, 0.47],
    [5.718, -0.792, 0.807, -0.22],
    [7.37, -0.704, 0.722, 0.11],
    [9.36, -0.777, 0.763, -0.26],
    [3.18, -2.32, 0.689, -0.46],
    [4.87, -2.526, 0.712, 0.12],
    [6.73, -2.442, 0.778, 0.21],
    [8.856, -2.418, 0.723, -0.25],
    [3.154, -3.949, 0.716, 0.24],
    [9.136, -4.136, 0.782, -0.4],
  ].entries()) {
    // 床から数mmだけ浮かせ、窓のガラスを描く前に脚の下へ柔らかい影を落とす。
    add(x, 0.008, z, 1.31, 1, 1.22, 0x210f0b, 'paint', 'contact')
    add(x, 0.738, z, d, 1, d, 0xc28c51, 'wood', 'roundTop')
    add(x, 0.001, z, 1, 1, 1, 0x37302a, 'metal', 'pedestal')
    for (const s of [-1, 1]) {
      const pull = d / 2 + 0.161 + 0.071 * Math.sin(i * 12 + s)
      const u = x + s * pull * Math.cos(a),
        v = z + s * pull * Math.sin(a)
      const yaw = (-s * Math.PI) / 2 - a + 0.16 * Math.cos(i * 3 + s)
      add(u, 0.009, v, 0.84, 1, 0.82, 0x2c170e, 'paint', 'contact')
      add(u, 0, v, 1, 1, 1, timber, 'wood', 'bentwood', 0, 0, yaw)
      add(
        u,
        0.425,
        v,
        1,
        1,
        0.94,
        i % 3 ? 0xa5794e : 0x61442e,
        'paint',
        'cushion',
        0,
        0,
        yaw,
      )
    }
    if (i % 3 !== 2) {
      add(x - 0.123, 0.744, z, 0.161, 0.011, 0.164, 0xf5e9d6, 'paint', 'drum')
      add(x - 0.123, 0.79, z, 0.086, 0.092, 0.086, 0xf8e6cd, 'paint', 'drum')
      add(x - 0.123, 0.837, z, 0.076, 0.002, 0.076, 0x372319, 'paint', 'drum')
      add(
        x - 0.073,
        0.79,
        z,
        0.053,
        0.054,
        0.054,
        0xf8e6cd,
        'paint',
        'ring',
        Math.PI / 2,
      )
    }
  }
}
