import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { brushedSteel, frostedGlass } from './architectural-materials'
import type { Box } from './boxes'
import { surface } from './finishes'
import { deli } from './store-layout'

const paint = surface(0xeeeae0, 'truss')
const beam = surface(0x3b3031, 'metal')
const soffit = surface(0xb0815c, 'soffit')
export const lantern = { x: 7.64, z: -2.16, radius: 3.52, y: 13.98 }

// 吹き抜けの東端は4階の踊り場。梁は開口を横切らず、両端の柱に載せる。
function truss(
  box: Box,
  x: number,
  z: number,
  length: number,
  alongX: boolean,
) {
  function member(
    at: number,
    y: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
  ) {
    if (alongX) box(x + at, y, z, w, h, d, paint, angle)
    else box(x, y, z + at, d, h, w, paint, 0, -angle)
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
        if (alongX) box(x + u, y, z + 0.09, 0.032, 0.036, 0.038, beam)
        else box(x - 0.09, y, z + u, 0.038, 0.036, 0.032, beam)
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

function chandelier(scene: T.Scene, room: T.IUniform) {
  const { x, z, y, radius } = lantern
  const rims: T.BufferGeometry[] = [],
    lights: T.BufferGeometry[] = []
  for (let j = 0; j < 4; j++) {
    const r = radius - j * 0.455,
      h = -j * 0.152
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
      new T.BoxGeometry(2.59, 0.096, 0.079)
        .translate(2.43, 0.143, 0)
        .rotateY(a),
    )
    for (let j = 0; j < 4; j++) {
      const h = 0.138 + j * 0.152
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
  for (let i = 0; i < 8; i++) {
    rims.push(
      new T.BoxGeometry(0.019, 0.69, 0.019)
        .translate(1.51, -0.196, 0)
        .rotateY((i * Math.PI) / 4),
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
      color: new T.Color(3.1, 1.74, 2.82),
      side: T.DoubleSide,
    }),
  )
  // 右柱の上の乳白ガラス。上部のフィルムには通路用の背景取得を行わない。
  const tube = new T.InstancedMesh(
    new T.PlaneGeometry(),
    frostedGlass(room, y),
    4,
  )
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    tube.setMatrixAt(
      i,
      new T.Matrix4()
        .makeRotationY(a)
        .scale(new T.Vector3(1.29, 3.39, 1))
        .setPosition(x + 0.65 * Math.sin(a), 11.81, z + 0.65 * Math.cos(a)),
    )
  }
  scene.add(tube)
}

export function atrium(scene: T.Scene, room: T.IUniform, box: Box) {
  const south = deli.z - 0.42
  const { x, z } = lantern
  chandelier(scene, room)
  for (const i of [-1, 1]) {
    for (const j of [-1, 1])
      box(x + 0.66 * i, 11.88, z + 0.66 * j, 0.073, 3.64, 0.073, 0x302528)
    for (const h of [10.42, 11.13, 13.31, 13.49]) {
      box(x, h, z + 0.666 * i, 1.4, 0.055, 0.048, 0x271f24)
      box(x + 0.666 * i, h, z, 0.048, 0.055, 1.4, 0x271f24)
    }
  }
  // 主改札側は狭く、東側は惣菜店の上まで天井が高い。
  for (const [cx, cz, w, d] of [
    [-12.4, -5, 17.2, 10],
    [-0.25, 0.5, 7.1, 21],
    [7.2, 0.5, 7.8, 21],
  ]) {
    box(
      cx,
      14.61,
      cz,
      w,
      0.2,
      d,
      cx === 7.2 ? soffit : surface(0xe6e2d7, 'slats'),
    )
    for (let k = 1; k < d; k += 3.1)
      for (const side of [-1, 1]) {
        box(
          cx + w * 0.336 * side,
          14.488,
          cz - d / 2 + k,
          0.134,
          0.054,
          0.83,
          0xfff9f0,
        )
      }
  }
  for (const limit of [-10, 11]) {
    const cx = limit < 0 ? -5.1 : 3.65,
      w = limit < 0 ? 31.8 : 14.9
    box(cx, 12.49, limit, w, 4.15, 0.206, 0x513d39)
    box(cx, 10.93, limit, w, 1.11, 0.347, paint)
    box(cx, 11.53, limit, w, 0.054, 0.37, beam)
    box(cx, 14.26, limit, w, 0.123, 0.43, 0xffebc4)
    for (let i = 0; i < w; i += 1.22) {
      box(cx - w / 2 + i, 12.85, limit, 0.056, 2.77, 0.317, beam)
    }
  }
  for (const at of [-21, -14, -7]) truss(box, at, -5, 10, false)
  truss(box, 3.35, 0.5, 21, false)
  for (const at of [-8.27, -2.43, 3.45, 9.3]) truss(box, -0.21, at, 7.08, true)
  box(-21, 12.47, -5, 0.17, 4.24, 10, 0x392729)
  box(-3.8, 12.47, 5.5, 0.17, 4.24, 11, paint)
  // 木天井の黒い格子と高窓。エスカレーターの奥は上階へ通じる。
  for (let i = 0; i < 12; i++) {
    box(3.67 + i * 0.65, 14.438, 0.5, 0.071, 0.12, 20.92, 0x302127)
  }
  for (const [start, end] of [
    [-10, -6],
    [-1.86, south],
  ]) {
    const cz = (start + end) / 2,
      d = end - start
    box(11.08, 12.49, cz, 0.15, 4.12, d, soffit)
    box(8.93, 10.62, cz, 4.4, 0.31, d, soffit)
    box(6.93, 10.42, cz, 0.47, 0.22, d, paint)
    box(6.75, 10.29, cz, 0.106, 0.034, d, 0xfff7df)
    box(7.23, 11.08, cz, 0.16, 0.62, d, beam)
    for (let i = 0.3; i < d; i += 0.65)
      box(6.778, 10.57, start + i, 0.11, 0.17, 0.087, beam)
    for (let i = 0.52; i < d; i += 1.37) {
      box(7.25, 12.72, start + i, 0.135, 2.96, 0.071, beam)
      box(8.74, 13.65, start + i, 0.24, 0.038, 0.24, 0xfff9dd, 0, 0, 'post')
    }
    for (const top of [11.39, 13.6, 14.23])
      box(7.26, top, cz, 0.143, 0.068, d, beam)
    for (let i = 0.25; i < d; i += 0.63) {
      box(9.5, 11.15, start + i, 0.52, 0.82, 0.52, 0x4e3631)
      box(9.5, 11.56, start + i, 0.58, 0.04, 0.57, 0xe3c297)
    }
  }
}
