import * as T from 'three'
import { architecture } from './render'
const material = architecture()

// 同じ区画の部材をまとめる。遠いホームは区画ごと視野から外れる。
export function boxes(scene: T.Object3D) {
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
    const shape = new T.BoxGeometry()

    for (const items of groups.values()) {
      const mesh = new T.InstancedMesh(shape, material, items.length)
      const tint = new T.Color()
      items.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, tint.setHex(color))
      })
      scene.add(mesh)
    }
  }
  return { box, finish }
}
export type Box = ReturnType<typeof boxes>['box']
