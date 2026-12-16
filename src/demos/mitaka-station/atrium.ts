import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { crossBeam, galleryEdge, lantern } from './atrium-layout'
import { brushedSteel } from './architectural-materials'
import type { Box } from './boxes'
import { surface } from './finishes'
import { deli } from './store-layout'

const paint = surface(0xeeeae0, 'truss')
const beam = surface(0x3b3031, 'metal')
const soffit = surface(0xb0815c, 'soffit')
const light = surface(0xfff6df, 'opal')

// 改札側の細長い吹き抜けに架かる横トラス。
function gateTruss(box: Box, x: number) {
  const z = -5,
    length = 10
  function member(
    at: number,
    y: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
  ) {
    box(x, y, z + at, d, h, w, paint, 0, -angle)
  }
  const count = Math.round(length / 2.53)
  const span = length / count
  for (const y of [10.38, 13.91]) {
    member(0, y, length, 0.185, 0.093)
    for (const side of [-1, 1]) member(0, y + side * 0.105, length, 0.031, 0.27)
  }
  for (let i = 0; i <= count; i++) {
    const at = i * span - length / 2
    member(at, 12.12, 0.105, 3.46, 0.14)
    for (const y of [10.54, 13.78]) {
      member(at, y, 0.356, 0.436, 0.163)
      for (const s of [-1, 1]) {
        const u = at + s * 0.113
        box(x - 0.09, y, z + u, 0.038, 0.036, 0.032, beam)
      }
    }
    if (i < count)
      member(
        at + span / 2,
        12.13,
        Math.hypot(span, 3.46),
        0.12,
        0.119,
        (i % 2 ? 1 : -1) * Math.atan2(3.46, span),
      )
  }
}

// 同じ断面のステンレスを一度に描く。カフェ入口の見切りと階段脇の柱で共用する。
export function trimBatch(scene: T.Scene, room: T.IUniform) {
  const frames: T.Matrix4[] = []
  const add = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => {
    frames.push(new T.Matrix4().makeScale(w, h, d).setPosition(x, y, z))
  }
  function finish() {
    const trim = new T.InstancedMesh(
      new T.BoxGeometry(),
      brushedSteel(room, 0xe1d7cb),
      frames.length,
    )
    frames.forEach((m, i) => trim.setMatrixAt(i, m))
    scene.add(trim)
  }
  return { add, finish }
}

function chandelier(scene: T.Scene) {
  const { x, z, y, radius } = lantern
  const rims: T.BufferGeometry[] = [],
    lights: T.BufferGeometry[] = []
  for (let j = 0; j < 4; j++) {
    const r = radius - j * 0.455,
      h = -j * 0.166
    lights.push(
      new T.RingGeometry(r - 0.178, r, 112)
        .rotateX(Math.PI / 2)
        .translate(0, h, 0),
    )
    for (const edge of [r - 0.18, r]) {
      rims.push(
        new T.CylinderGeometry(edge, edge, 0.107, 112, 1, true).translate(
          0,
          h + 0.041,
          0,
        ),
      )
      rims.push(
        new T.RingGeometry(edge - 0.018, edge + 0.018, 112)
          .rotateX(Math.PI / 2)
          .translate(0, h - 0.013, 0),
      )
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    rims.push(
      new T.BoxGeometry(radius - 1.45, 0.074, 0.065)
        .translate((radius + 1.45) / 2, 0.143, 0)
        .rotateY(a),
    )
    // 天井からの吊り棒と、植え込みの外周を照らす小さな筒形の灯具。
    const hanger = 14.51 - y - 0.14
    rims.push(
      new T.BoxGeometry(0.032, hanger, 0.032)
        .translate(radius - 0.14, 0.14 + hanger / 2, 0)
        .rotateY(a),
    )
    rims.push(
      new T.BoxGeometry(0.025, 0.51, 0.025).translate(1.78, -0.1, 0).rotateY(a),
    )
    rims.push(
      new T.CylinderGeometry(0.086, 0.067, 0.115, 12)
        .translate(1.78, -0.387, 0)
        .rotateY(a),
    )
    lights.push(
      new T.CircleGeometry(0.063, 12)
        .rotateX(Math.PI / 2)
        .translate(1.78, -0.448, 0)
        .rotateY(a),
    )
    for (let j = 0; j < 4; j++) {
      const h = 0.138 + j * 0.166
      rims.push(
        new T.BoxGeometry(0.034, h, 0.039)
          .translate(radius - j * 0.455, h * -0.5 + 0.143, 0)
          .rotateY(a),
      )
    }
  }
  rims.push(
    new T.CylinderGeometry(1.51, 1.51, 0.14, 72, 1, true).translate(
      0,
      -0.55,
      0,
    ),
  )
  for (let i = 0; i < 12; i += 2) {
    rims.push(
      new T.BoxGeometry(0.019, 0.69, 0.019)
        .translate(1.51, -0.196, 0)
        .rotateY((i * Math.PI) / 6),
    )
  }
  const black = new T.MeshBasicMaterial({ color: 0x241b24, side: T.DoubleSide })
  function assemble(list: T.BufferGeometry[], material: T.Material) {
    const mesh = new T.Mesh(mergeGeometries(list), material)
    mesh.position.set(x, y, z)
    scene.add(mesh)
    for (const g of list) g.dispose()
  }
  assemble(rims, black)
  assemble(
    lights,
    new T.MeshBasicMaterial({
      color: new T.Color(2.4, 1.42, 2.1),
      side: T.DoubleSide,
    }),
  )
}

function canopy(box: Box, edge: number, lip: number) {
  // 輪の西端に沿って白い天井を一段下げる。中央の幕はその手前に吊る。
  const white = surface(0xe6e2d7, 'slats')
  const rise = 14.51 - lip
  const run = edge - 1.37
  box(
    edge - run / 2 + 0.047,
    lip + rise / 2 + 0.04,
    0.5,
    Math.hypot(run, rise),
    0.12,
    20.99,
    white,
    -Math.atan2(rise, run),
  )
  box(edge + 0.05, lip + rise / 2, 0.5, 0.085, rise, 20.96, paint)
  // 照明の手前は羽板を傾けて、広場の遠くからは隙間越しに光が見えるようにする。
  const span = 0.81
  const bottom = lip - 1.27
  const walnut = surface(0x674735, 'wood')
  for (let j = 0; j <= 8; j++) {
    const t = j / 8
    const angle = ((25 - 7 * t) * Math.PI) / 180
    const pitch = Math.tan(angle)
    const length = span / Math.cos(angle)
    box(
      edge - span / 2,
      lip - (lip - bottom) * t - (span * pitch) / 2,
      0.5,
      length,
      0.009,
      20.96,
      j < 7 ? white : walnut,
      angle,
    )
  }
  for (const z of [-9.93, -8.26, -5.02, -1.03, 1.65, 4.31, 6.84, 9.3, 10.93])
    box(edge, (lip + bottom) / 2, z, 0.027, lip - bottom, 0.024, beam)
  box(edge, bottom, 0.5, 0.089, 0.046, 20.96, beam)
  for (const s of [-1, 1]) {
    const z = -4.67 + s * 1.43
    box(0.91, 14.01, z, 0.026, 0.97, 0.026, beam)
    box(0.91, 13.47, z, 0.237, 0.098, 0.237, paint, 0, 0, 'post')
    box(0.91, 13.41, z, 0.217, 0.038, 0.217, light, 0, 0, 'post')
    box(1.25, 13.316, z + 0.1 * s, 0.027, 0.027, 0.784, beam)
    box(1.25, 13.91, z + 0.14 * s, 0.028, 1.17, 0.027, beam)
  }
  for (let i = 0; i < 14; i++) {
    const z = 0.5 + (i - 6.5) * 1.5
    box(
      edge - 0.046,
      bottom - 0.026,
      z,
      0.11,
      0.024,
      0.116,
      light,
      0,
      0,
      'post',
    )
  }
}

// 広場の横梁は縦のトラスを受ける。柱の真上に継ぎ板を置き、斜材は左右に開く。
function plazaTrusses(box: Box) {
  const { x, y } = crossBeam
  const north = -10,
    south = 11
  const ends = [-8.26, -1.03, 4.31, 9.3]
  const start = -3.8
  const edge = lantern.x - lantern.radius - 0.11
  const lip = 12.08
  for (const side of [-1, 1])
    box(x, y + side * 0.082, 0.5, 0.175, 0.021, 21, paint)
  box(x, y, 0.5, 0.066, 0.147, 21, paint)
  canopy(box, edge, lip)
  for (const [i, z] of ends.entries()) {
    // 照明の手前では縦材を天井の折れで止め、下の横梁には斜材を渡す。
    const stop = i === 1 ? edge : x
    if (i === 1) {
      box(edge - 0.04, y, z, 0.18, 0.13, 0.158, paint)
      for (const h of [-0.032, 0.032])
        box(edge - 0.136, y + h, z, 0.016, 0.021, 0.021, beam)
    }
    box((start + stop) / 2, y, z, stop - start, 0.048, 0.036, paint)
    for (const sign of [-1, 1])
      box(
        (start + edge) / 2,
        y + sign * 0.028,
        z,
        edge - start,
        0.014,
        0.096,
        paint,
      )
    box(x - 0.071, y, z, 0.233, 0.211, 0.264, paint)
    box(x - 0.165, y - 0.245, z, 0.073, 0.29, 0.29, paint)
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        box(
          x - 0.216,
          y - 0.251 + a * 0.073,
          z + b * 0.074,
          0.036,
          0.028,
          0.028,
          beam,
        )
    for (const offset of [-0.084, 0.084])
      for (const h of [-0.067, 0.067])
        box(x - 0.195, y + h, z + offset, 0.036, 0.033, 0.033, beam)
    for (const sign of [-1, 1]) {
      const end = sign < 0 ? (ends[i - 1] ?? north) : (ends[i + 1] ?? south)
      const dz = (end - z) * 0.5
      // 中央の斜材は照明の外へ逃がす。天井側の取付点を共有する。
      const bay = sign < 0 ? i - 1 : i
      const offset = bay === 0 ? 4 : bay === 1 ? 2.83 : 0
      const top = offset ? 13.55 : 12.38
      const rise = top - y
      if (offset) {
        box(
          x + offset / 2,
          y + rise / 2,
          z + dz / 2,
          Math.hypot(offset, dz, rise),
          0.051,
          0.045,
          paint,
          Math.atan2(Math.hypot(rise, dz), offset),
          Math.atan2(dz, rise),
        )
      } else {
        box(
          x,
          (top + y) / 2,
          z + dz / 2,
          0.046,
          0.06,
          Math.hypot(dz, rise),
          paint,
          0,
          -Math.atan(rise / dz),
        )
      }
      if (sign > 0 || i === 0) {
        box(
          x + offset,
          (top + 14.51) / 2,
          z + dz,
          0.046,
          14.51 - top,
          0.046,
          paint,
        )
        box(x + offset, top, z + dz, 0.074, 0.142, 0.207, paint)
      }
    }
    // 縦材は白い天井の折れに合わせて最後の一間だけ低くする。
    const count = 3,
      span = (1.37 - start) / count
    for (let j = 0; j < count; j++) {
      const u = start + span * (j + 0.5)
      const rise = 13.91 - y
      box(
        u,
        y + rise / 2,
        z,
        Math.hypot(span, rise),
        0.077,
        0.068,
        paint,
        (j % 2 ? -1 : 1) * Math.atan2(rise, span),
      )
      box(u - span / 2, y + rise / 2, z, 0.068, rise, 0.069, paint)
      box(u - span / 2, y + 0.127, z, 0.236, 0.29, 0.087, paint)
    }
    box((start + 1.37) * 0.5, 13.91, z, 1.37 - start, 0.15, 0.114, paint)
    box(1.37, (13.91 + y) * 0.5, z, 0.065, 13.91 - y, 0.065, paint)
    box(
      (1.37 + edge) / 2,
      (lip + y) / 2,
      z,
      Math.hypot(edge - 1.37, lip - y),
      0.055,
      0.064,
      paint,
      Math.atan2(lip - y, edge - 1.37),
    )
    box(edge, (lip + y) / 2, z, 0.065, lip - y, 0.065, paint)
  }
}

function lightColumn(box: Box) {
  const { x, z, y } = lantern
  const base = 9.4,
    top = y - 0.455
  box(
    x,
    (base + top) / 2,
    z,
    0.899,
    top - base,
    0.878,
    surface(0xfff4d9, 'stucco'),
  )
  for (const i of [-1, 1]) {
    for (const j of [-1, 1])
      box(
        x + 0.463 * i,
        (base + top) / 2,
        z + 0.453 * j,
        0.068,
        top - base,
        0.069,
        0x291f22,
      )
    for (const h of [9.415, 9.585, 11.972, 12.114, top]) {
      box(x, h, z + 0.459 * i, 0.982, 0.039, 0.041, 0x291f22)
      box(x + 0.469 * i, h, z, 0.041, 0.039, 0.982, 0x291f22)
    }
  }
}

export function atrium(scene: T.Scene, box: Box) {
  chandelier(scene)
  lightColumn(box)
  plazaTrusses(box)
  const join = crossBeam.x
  const east = 11.1
  for (const [from, to, cz, d] of [
    [-21, -3.8, -5, 10],
    [-3.8, join, 0.5, 21],
    [join, east, 0.5, 21],
  ]) {
    const cx = (from + to) / 2,
      w = to - from
    const wood = from === join
    box(cx, 14.61, cz, w, 0.2, d, wood ? soffit : surface(0xe6e2d7, 'slats'))
    for (let k = 1; k < d; k += 3.1)
      for (const side of [-1, 1]) {
        const u = cx + w * 0.336 * side
        box(u, 14.488, cz - d / 2 + k, 0.22, 0.046, 0.22, light, 0, 0, 'post')
      }
  }
  for (const at of [-21, -14, -7]) gateTruss(box, at)
  box(-21, 12.47, -5, 0.17, 4.24, 10, 0x392729)
  box(-3.8, 12.47, 5.5, 0.17, 4.24, 11, paint)
  for (const side of [-1, 1]) {
    const z = side < 0 ? -10 : 11
    const start = side < 0 ? -21 : -3.8
    const cx = (16 + start) / 2,
      w = 16 - start
    box(cx, 12.49, z, w, 4.15, 0.206, 0x513d39)
    box(cx, 10.93, z, w, 1.11, 0.347, paint)
    box(cx, 11.53, z, w, 0.054, 0.37, beam)
    box(cx, 14.26, z, w, 0.123, 0.43, light)
    for (let i = start; i < east; i += 1.22)
      box(i, 12.85, z, 0.056, 2.77, 0.317, beam)
  }
  for (const x of [6.95, 7.52, 8.09]) {
    box(x, 14.446, -3.35, 0.066, 0.125, 13.29, 0x302127)
  }
  // 黒い桟は木天井の手前だけ。奥の天井には埋め込み灯が並ぶ。
  for (let j = 0; j < 4; j++)
    box(9.21 + j * 0.481, 14.449, 0.5, 0.081, 0.119, 20.92, 0x302127)
  for (const z of [-7.41, -0.18, 3.27, 6.37, 9.47]) {
    for (const x of [11.66, 13.88]) {
      box(x, 14.476, z, 1.56, 0.067, 0.232, 0x775741)
      for (const offset of [-0.58, 0, 0.58])
        box(x + offset, 14.427, z, 0.172, 0.04, 0.172, light, 0, 0, 'post')
    }
  }

  // エスカレーター上の天井は踊り場に続く。両脇だけ木天井を奥の壁まで延ばす。
  for (const [a, b] of [
    [-10, -6],
    [-1.86, 11],
  ]) {
    box(13.55, 14.61, (a + b) / 2, 4.9, 0.2, b - a, soffit)
  }
  gallery(box)
}

function gallery(box: Box) {
  // エスカレーターの両側だけに床を張り、手すりと高窓は前後に分ける。
  for (const [start, end] of [
    [-10, -6],
    [-1.86, deli.z - 0.42],
  ]) {
    const cz = (start + end) / 2,
      d = end - start
    box((galleryEdge + 11.1) / 2, 10.52, cz, 11.1 - galleryEdge, 0.3, d, soffit)
    box(galleryEdge + 0.075, 10.29, cz, 0.15, 0.28, d, paint)
    for (let k = 0; k < 3; k++) {
      box(galleryEdge - 0.128, 10.224 + 0.104 * k, cz, 0.078, 0.024, d, paint)
    }
    for (let j = 0.25; j < d; j += 1.29) {
      box(galleryEdge - 0.12, 10.316, start + j, 0.075, 0.322, 0.024, beam)
    }
    // 南の幕板は惣菜店の木の横桟の手前で止める。
    const width = Math.min(end, 5.89) - start
    box(
      galleryEdge + 0.335,
      9.75,
      start + width / 2,
      0.22,
      0.873,
      width,
      surface(0xf9efdc, 'fascia'),
    )
    box(galleryEdge + 0.21, 9.31, start + width / 2, 0.043, 0.047, width, beam)
    box(galleryEdge + 0.21, 10.147, cz, 0.045, 0.039, d, beam)
    box(galleryEdge + 0.041, 10.183, cz, 0.101, 0.022, d, light)
    const sill = 15.62
    box(sill, 12.49, cz, 0.11, 4.12, d, soffit)
    for (const h of [11.55, 13.49]) {
      box(sill - 0.17, h, cz, 0.104, 0.044, d, light)
    }
    for (let i = 0.4; i < d; i += 1.38) {
      box(sill - 0.083, 12.68, start + i, 0.073, 3.62, 0.052, beam)
      box(galleryEdge + 0.172, 11.136, start + i, 0.022, 0.932, 0.028, beam)
    }
    for (const h of [10.72, 11.595])
      box(galleryEdge + 0.172, h, cz, 0.036, 0.029, d, beam)
    for (const h of [11.4, 13.71])
      box(sill - 0.082, h, cz, 0.119, 0.076, d, beam)
  }
}
