import * as T from 'three'
import {
  crossBeam,
  galleryEdge,
  lantern,
  ceiling,
  entrance,
} from './atrium-layout'
import { brushedSteel } from './architectural-materials'
import type { Box } from './boxes'

// 同じ断面のステンレスを一度に描く。カフェ入口の見切りと階段脇の柱で共用する。
export function trimBatch(scene: T.Object3D, room: T.IUniform) {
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
    if (!frames.length) return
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

// 1 m 間隔の照度計算と、踏段の上の空きを調べるための主要断面。
// 実際に描く部材は GLB の中にあり、この体積を重ねて描かない。
export function atrium(scene: T.Scene, volume: Box) {
  const group = new T.Group()
  group.name = 'Atrium'
  scene.add(group)
  const { x, y, joints } = crossBeam
  const ivory = 0xd4d4ca
  volume(x, y - 0.14, 0.5, 0.33, 0.53, 21, ivory)
  for (const z of joints)
    volume((x - 3.8) / 2, y, z, x + 3.8, 0.12, 0.13, ivory)
  volume(-12.4, ceiling + 0.08, -5, 17.2, 0.16, 10, ivory)
  volume(6.1, ceiling + 0.08, 0.5, 19.8, 0.16, 21, 0xd7ac7f)
  volume(x, 12.92, 0.5, 0.18, 3.2, 21, ivory)
  volume(lantern.x + 0.234, 10.78, lantern.z, 1.473, 3.26, 1.035, ivory)
  volume(
    lantern.x,
    lantern.y - 0.29,
    lantern.z,
    2 * lantern.radius,
    0.58,
    2 * lantern.radius,
    0xd0bdd2,
  )
  const top = 6 + entrance.rise
  for (const [a, b] of [
    [-10, -6],
    [-1.86, 11],
  ]) {
    volume(
      (galleryEdge + 11.1) / 2,
      top - 0.15,
      (a + b) / 2,
      11.1 - galleryEdge,
      0.3,
      b - a,
      0xb48f68,
    )
    volume(galleryEdge + 0.09, top + 0.55, (a + b) / 2, 0.08, 1.1, b - a, ivory)
  }
  for (const [a, b] of [
    [-10, -2.455],
    [-1.49, 5.89],
  ])
    volume(7.029, 9.793, (a + b) / 2, 0.231, 1.31, b - a, 0xd7ccba)
  return group
}
