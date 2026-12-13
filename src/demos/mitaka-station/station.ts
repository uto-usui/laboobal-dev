import * as T from 'three'
import {
  blocks,
  hall,
  halfLength,
  halfWidth,
  height,
  islands,
  ramps,
  run,
} from './layout'

export function station(scene: T.Scene) {
  const items: { color: number; matrix: T.Matrix4 }[] = []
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
  ) {
    part.position.set(x, y, z)
    part.scale.set(w, h, d)
    part.rotation.z = tilt
    part.updateMatrix()
    items.push({ color, matrix: part.matrix.clone() })
  }
  const steel = 0x4c606e
  const stone = 0xb7b7b3
  const trim = 0xe1ded2
  const amber = 0xf6ba42
  const colors = {
    wall: trim,
    gate: steel,
    column: steel,
    shop: 0xcc9870,
    lift: 0x869ba7,
  }
  for (const b of blocks) {
    if (b.kind === 'gate') {
      const count = Math.round(Math.max(b.w, b.d) / 1.2)
      for (let i = 0; i <= count; i++) {
        const off = i / count - 0.5
        const west = b.x === hall.west
        box(
          b.x + (west ? 0 : b.w * off),
          height + 0.5,
          b.z + (west ? b.d * off : 0),
          west ? b.w : 0.32,
          1,
          west ? 0.32 : b.d,
          steel,
        )
      }
    } else box(b.x, b.bottom + b.h / 2, b.z, b.w, b.h, b.d, colors[b.kind])
  }
  // 開口を横切る床が残らないよう、階段の端で床を分割する。
  const cuts = [
    ...new Set([
      hall.west,
      hall.east,
      ...ramps.flatMap((r) => [r.top, r.top + r.sign * run]),
    ]),
  ]
    .filter((x) => x >= hall.west && x <= hall.east)
    .sort((a, b) => a - b)
  for (let i = 1; i < cuts.length; i++) {
    const x = (cuts[i - 1] + cuts[i]) / 2
    const width = cuts[i] - cuts[i - 1]
    let start = -hall.south
    const floor = (end: number) =>
      box(x, height - 0.2, (start + end) / 2, width, 0.4, end - start, stone)
    for (const r of ramps) {
      if ((x - r.top) * r.sign > 0 && (x - r.top) * r.sign < run) {
        floor(r.z - r.width / 2)
        start = r.z + r.width / 2
      }
    }
    floor(hall.south)
  }
  box(-3, height + 4.6, 0, 50, 0.2, 50, trim)
  box(-33, height - 0.2, 0, 10, 0.4, 33, stone)
  box(0, height - 0.2, 28, 6, 0.4, 6, stone)
  for (const z of [-15, -5, 5, 15]) {
    box(-3, height + 0.01, z, 50, 0.02, 0.33, amber)
  }
  box(-1, height + 0.012, 0, 0.33, 0.02, 40, amber)
  for (const r of ramps) {
    const inset = Math.min(
      run,
      r.sign < 0 ? r.top - hall.west : hall.east - r.top,
    )
    if (inset > 0) {
      for (const side of [-1, 1]) {
        const z = r.z + (side * r.width) / 2
        box(
          r.top + (r.sign * inset) / 2,
          height + 0.53,
          z,
          inset,
          1.06,
          0.1,
          trim,
        )
        box(
          r.top + (r.sign * inset) / 2,
          height + 1.09,
          z,
          inset,
          0.06,
          0.13,
          steel,
        )
      }
      const end = r.top + r.sign * inset
      box(end, height + 0.53, r.z, 0.14, 1.06, r.width, trim)
      box(end, height + 1.09, r.z, 0.16, 0.06, r.width, steel)
    }
    const steps = 36
    for (let i = 0; i < steps; i++) {
      const s = (i + 0.5) / steps
      box(
        r.top + r.sign * run * s,
        (height * (1 - s)) / 2 - 0.03,
        r.z,
        run / steps,
        height * (1 - s) + 0.06,
        r.width,
        r.belt ? steel : stone,
      )
    }
    const mid = r.top + (r.sign * run) / 2
    for (const side of [-1, 1]) {
      const z = r.z + side * (r.width / 2 - 0.05)
      box(
        mid,
        height / 2 + 1,
        z,
        Math.hypot(height, run),
        0.09,
        0.1,
        steel,
        -r.sign * Math.atan(height / run),
      )
      for (let i = 0; i <= 8; i++) {
        const s = i / 8
        box(
          r.top + run * r.sign * s,
          height * (1 - s) + 0.45,
          z,
          0.08,
          1.1,
          0.08,
          steel,
        )
      }
    }
  }
  for (const z of islands) {
    box(0, -0.55, z, 2 * halfLength, 1.1, halfWidth * 2, stone)
    for (const s of [-1, 1]) {
      box(0, 0.01, z + s * (halfWidth - 0.65), 2 * halfLength, 0.02, 0.4, amber)
      for (const offset of [1.2, 2.3]) {
        box(0, -0.97, z + s * (halfWidth + offset), 370, 0.18, 0.09, steel)
      }
    }
    for (const side of [-1, 1]) {
      box(68 * side, 4.5, z, 65, 0.2, 11, trim)
      box(68 * side, 4.27, z, 65, 0.3, 0.5, steel)
    }
  }
  box(0, -1.2, 0, 400, 0.2, 100, 0x605757)
  const mesh = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshLambertMaterial(),
    items.length,
  )
  items.forEach(({ matrix, color }, i) => {
    mesh.setMatrixAt(i, matrix)
    mesh.setColorAt(i, new T.Color(color))
  })
  scene.add(mesh)
}
