import * as T from 'three'
import { architecture } from './render'
import { bake } from './irradiance'

const metalColors = new Set([
  0x4c606e, 0x738591, 0x9b9c97, 0xbfc4c1, 0x899aa0, 0x435462, 0xb2b6ae,
  0xaeb2ae, 0x869ba7,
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
  ) {
    if (fixed && !tilt && !cross) grid.sample(x, y, z, w, h, d, color)
    const key = Math.floor((x + 36) / 72)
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
    for (const items of groups.values()) {
      const shape = new T.BoxGeometry()
      const finish = new Float32Array(items.length * 2)
      const mesh = new T.InstancedMesh(shape, material, items.length)
      shape.setAttribute('finish', new T.InstancedBufferAttribute(finish, 2))
      const tint = new T.Color()
      items.forEach(({ matrix, color }, i) => {
        finish[i * 2] = metalColors.has(color) ? 0.81 : 0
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
