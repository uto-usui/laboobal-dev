import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { architecture } from './render'
import { bake } from './irradiance'

export const handrailSteel = 0xb4afa2
const metalColors = new Set([
  handrailSteel,
  0x4c606e,
  0x738591,
  0x9b9c97,
  0xbfc4c1,
  0x899aa0,
  0x435462,
  0xb2b6ae,
  0xaeb2ae,
  0x869ba7,
])
export function stationParts() {
  const material = architecture()
  const grid = bake()
  return { material, grid }
}

// 同じ区画の部材をまとめる。遠いホームは区画ごと視野から外れる。
export function boxes(
  scene: T.Object3D,
  parts: ReturnType<typeof stationParts>,
  fixed = scene instanceof T.Scene,
) {
  const { material, grid } = parts
  const groups = new Map<number, { color: number; matrix: T.Matrix4 }[]>()
  const part = new T.Object3D()
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    tilt = 0,
    cross = 0,
    shape?: 'pipe' | 'round' | 'post' | 'cap',
  ) {
    if (fixed && !tilt && !cross) grid.sample(x, y, z, w, h, d, color)
    const rail =
      color === 0xaeb2ae &&
      h < 0.15 &&
      Math.max(w, d) > 2 &&
      Math.min(w, d) < 0.2
    const gate =
      y > 6 &&
      y < 7.21 &&
      ((x < -26.99 && x > -29 && Math.abs(z) < 7.3) ||
        (z > 24 && Math.abs(x) < 2))
    const profile =
      shape === 'cap'
        ? w > d
          ? 5
          : 6
        : shape === 'post'
          ? 4
          : rail || shape === 'pipe'
            ? w > d
              ? 1
              : 2
            : gate || shape === 'round'
              ? 3
              : 0
    const key = Math.floor((x + 36) / 72) * 8 + profile
    let items = groups.get(key)
    if (!items) {
      items = []
      groups.set(key, items)
    }
    part.position.set(x, y, z)
    part.scale.set(w, h, d)
    part.rotation.set(cross, 0, tilt)
    part.updateMatrix()
    items.push({ color, matrix: part.matrix.clone() })
  }
  function finish() {
    for (const [key, items] of groups) {
      const profile = (key + 400) % 8
      const shape =
        profile === 3
          ? new RoundedBoxGeometry(1, 1, 1, 2, 0.105)
          : profile === 0
            ? new T.BoxGeometry()
            : new T.CylinderGeometry(0.5, 0.5, 1, profile >= 5 ? 40 : 16)
      if (profile >= 5) {
        // 笠木は中央を少し平らにして肩を丸める。断面 |x|³+|z|³=一定 の勾配から法線も作り直す。
        const { position, normal } = shape.attributes
        const v = new T.Vector3()
        for (let i = 0; i < position.count; i++) {
          const x = position.getX(i),
            z = position.getZ(i)
          if (!x && !z) continue
          const r = 0.5 / Math.cbrt(Math.abs(x) ** 3 + Math.abs(z) ** 3)
          position.setXYZ(i, r * x, position.getY(i), r * z)
          if (!normal.getY(i)) {
            v.set(x * Math.abs(x), 0, z * Math.abs(z)).normalize()
            normal.setXYZ(i, v.x, 0, v.z)
          }
        }
      }
      if (profile === 1 || profile === 5) shape.rotateZ(Math.PI / 2)
      if (profile === 2 || profile === 6) shape.rotateX(Math.PI / 2)
      const finish = new Float32Array(items.length * 2)
      const mesh = new T.InstancedMesh(shape, material, items.length)
      shape.setAttribute('finish', new T.InstancedBufferAttribute(finish, 2))
      const tint = new T.Color()
      items.forEach(({ matrix, color }, i) => {
        finish[i * 2] =
          profile >= 5
            ? 0.96
            : color === handrailSteel
              ? 0.875
              : metalColors.has(color)
                ? 0.81
                : 0
        finish[i * 2 + 1] = metalColors.has(color)
          ? 0.31
          : color === 0xaaa6a0
            ? 0.5
            : 0.73
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, tint.setHex(color))
      })
      scene.add(mesh)
    }
  }
  return { box, finish }
}
export type Box = ReturnType<typeof boxes>['box']
