import * as T from 'three'
import { onModel } from './equipment'
import { liftPaper } from './lift-paper'
import type { Box } from './boxes'
import type { Sign } from './signs'
import { blocks, height, lockers, bays, eastLimit } from './layout'
import {
  brushedSteel,
  frostedGlass,
  registerGlass,
  rubber,
  wiredGlass,
} from './architectural-materials'

type Part = [
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  angle?: number,
  color?: number,
]

export function elevators(
  scene: T.Scene,
  base: T.Group,
  room: T.IUniform,
  box: Box,
  sign: Sign,
) {
  liftPaper(base, room)
  const zones: T.Box3[] = []
  const steel: Part[] = [],
    seals: Part[] = [],
    panes: Part[] = [],
    windows: Part[] = [],
    shaft: Part[] = [],
    buttons: Part[] = [],
    lamps: Part[] = []
  const dark = 0x292830,
    ivory = 0xf1ead6
  function batch(
    items: Part[],
    geometry: T.BufferGeometry,
    material: T.Material,
  ) {
    const mesh = new T.InstancedMesh(geometry, material, items.length)
    const m = new T.Matrix4()
    items.forEach(([x, y, z, w, h, d, a = 0, color], i) => {
      m.makeRotationY(a)
        .scale(new T.Vector3(w, h, d))
        .setPosition(x, y, z)
      mesh.setMatrixAt(i, m)
      if (color !== undefined) mesh.setColorAt(i, new T.Color(color))
    })
    base.add(mesh)
    return mesh
  }
  for (const b of blocks) {
    if (b.kind !== 'lift') continue
    const { x, z, w, d } = b
    zones.push(
      new T.Box3().setFromCenterAndSize(
        new T.Vector3(x, height + 1.52, z),
        new T.Vector3(w + 0.08, 3.04, d + 0.08),
      ),
    )
    const west = x - w / 2,
      east = x + w / 2,
      south = z + d / 2
    // かごはホーム側で待機。上の囲いには柱、ガイドレール、梁とケーブルを残す。
    box(x, 2.86, z, w - 0.65, 5.72, d - 0.05, 0xbdb7ab)
    box(x, 4.19, z, w, 2.94, d - 0.02, 0xbdb7ab)
    for (const side of [-1, 1])
      box(x, 1.36, z + side * (d / 2 - 0.04), w - 0.03, 2.72, 0.07, 0xbdb7ab)
    for (const side of [-1, 1]) {
      for (const k of [-1, 1]) {
        shaft.push([
          x + k * (w / 2 - 0.155),
          height + 1.505,
          z + side * (d / 2 - 0.15),
          0.155,
          3.01,
          0.158,
          0,
          0x494747,
        ])
        shaft.push([
          x + k * 0.44,
          height + 1.5,
          z + side * 0.98,
          0.023,
          3,
          0.025,
          0,
          0x24222a,
        ])
      }
      shaft.push([
        x,
        height + 2.78,
        z + side * (d / 2 - 0.144),
        w - 0.23,
        0.21,
        0.16,
        0,
        0x3c3b40,
      ])
      shaft.push([
        x,
        height + 1.505,
        z + side * 1.18,
        0.055,
        3.01,
        0.114,
        0,
        0x73726e,
      ])
      shaft.push([
        x,
        height + 1.505,
        z + side * 1.12,
        0.026,
        3.01,
        0.027,
        0,
        0xaeb0ac,
      ])
      for (let i = 0; i < 3; i++)
        shaft.push([
          x,
          height + 0.51 + i,
          z + side * 1.22,
          0.23,
          0.084,
          0.18,
          0,
          0x474849,
        ])
      for (let j = 0; j < 4; j++) {
        shaft.push([
          x + 0.65,
          height + 1.5,
          z + side * (0.24 + 0.039 * j),
          0.017,
          3.0,
          0.018,
          0,
          0x272632,
        ])
      }
      // 両側面。ガラスの目地は方立ての両側に残す。
      shaft.push([
        x + side * (w / 2 - 0.145),
        height + 2.79,
        z,
        0.135,
        0.23,
        d - 0.22,
        0,
        0x434144,
      ])
      const face = z + (side * d) / 2
      steel.push(
        [x, height + 0.056, face, w, 0.108, 0.054],
        [x, height + 3.012, face, w, 0.04, 0.045],
      )
      seals.push([x, height + 0.024, face, w, 0.009, 0.056])
      const across = [-w / 2 + 0.017, -w * 0.28, w * 0.31, w / 2 - 0.017]
      for (const [i, at] of across.entries()) {
        steel.push([x + at, height + 1.52, face, 0.041, 3.02, 0.056])
        if (i === 0) continue
        const edge = across[i - 1]
        panes.push([
          x + (edge + at) / 2,
          height + 1.55,
          face,
          at - edge - 0.033,
          2.91,
          1,
          side > 0 ? 0 : Math.PI,
        ])
      }
    }
    box(west - 0.1, 3.04, z, 0.23, 0.78, 2.82, 0x233443)
    sign('landing', z, west - 0.221, 3.04, z, 2.72, 0.71, -1)
    // 東側は通路の方向案内を載せたガラス面。
    const joints = [-d / 2, -d * 0.34, d * 0.34, d / 2]
    for (const [i, at] of joints.entries()) {
      steel.push([east, height + 1.52, z + at, 0.051, 3.02, 0.043])
      if (!i) continue
      const edge = joints[i - 1]
      panes.push([
        east,
        height + 1.55,
        z + (edge + at) / 2,
        at - edge - 0.033,
        2.91,
        1,
        Math.PI / 2,
      ])
    }
    steel.push(
      [east, height + 0.058, z, 0.054, 0.112, d],
      [east, height + 3.012, z, 0.051, 0.04, d],
    )
    seals.push([east, height + 0.026, z, 0.058, 0.008, d])
    box(east + 0.028, height + 2.12, z, 0.014, 0.43, d, ivory)
    sign('es-glass', z, east + 0.037, height + 2.12, z, d, 0.43, 1)
    if (!z)
      sign('lockers', 0, east + 0.039, height + 1.8, z - 0.96, 0.335, 0.151, 1)

    // 西側の三方枠。片側の操作盤と左右の戸の中心は約 8 cm ずれる。
    for (const k of [-1, 1]) {
      const side = z + (k * (d / 2 + 0.65)) / 2
      const span = d / 2 - 0.65
      steel.push(
        [west, height + 0.055, side, 0.056, 0.109, span],
        [west, height + 3.01, side, 0.052, 0.04, span],
      )
      seals.push([west, height + 0.023, side, 0.06, 0.008, span])
      panes.push([
        west,
        height + 1.55,
        side,
        span - 0.026,
        2.91,
        1,
        -Math.PI / 2,
      ])
      steel.push([west, height + 1.51, z + k * 0.63, 0.049, 3.02, 0.049])
    }
    box(west, height + 2.48, z, 0.055, 0.43, 1.23, 0x54424e)
    sign(
      z === 19 ? 'lift-local' : 'lift-rapid',
      z,
      west - 0.029,
      height + 2.48,
      z,
      1.204,
      0.403,
      -1,
    )
    panes.push([west, height + 2.86, z, 1.21, 0.31, 1, -Math.PI / 2])
    steel.push(
      [west, height + 2.25, z, 0.054, 0.046, 1.26],
      [west, height + 2.705, z, 0.054, 0.025, 1.24],
    )
    for (const [base, side] of [
      [height, -1],
      [0, -1],
      [0, 1],
    ]) {
      const back = x + side * (w / 2 - 0.276)
      const plane = back + side * 0.024
      const mid = z + side * 0.078
      const left = mid + side * 0.488
      const right = mid - side * 0.488
      if (base === 0) {
        for (const k of [-1, 1])
          box(
            x + (side * w) / 2,
            1.36,
            z + k * 0.99,
            0.08,
            2.72,
            0.88,
            0xbab5a9,
          )
        box(x + (side * w) / 2, 2.4, z, 0.08, 0.54, 1.3, 0xbab5a9)
      }
      box(back - side * 0.016, base + 1.07, mid, 0.041, 2.14, 1.012, dark)
      steel.push(
        [back + side * 0.15, base + 2.203, z, 0.3, 0.065, 1.22],
        [plane, base + 2.132, mid, 0.045, 0.096, 0.988],
      )
      steel.push([
        back + side * 0.145,
        base + 1.109,
        left + side * 0.02,
        0.29,
        2.22,
        0.044,
      ])
      const control = right - side * 0.092
      steel.push([back + side * 0.13, base + 1.11, control, 0.26, 2.22, 0.18])
      const panel = back + side * 0.264
      seals.push([panel, base + 1.406, control, 0.013, 0.239, 0.07])
      for (const y of [1.14, 0.81]) {
        buttons.push([
          panel + side * 0.009,
          base + y,
          control,
          0.012,
          0.064,
          0.064,
          0,
          0x524941,
        ])
        buttons.push([
          panel + side * 0.017,
          base + y,
          control,
          0.012,
          0.052,
          0.052,
          0,
          0xf2e7c6,
        ])
        for (const k of [-1, 1])
          box(
            panel + side * 0.025,
            base + y,
            control + k * 0.006,
            0.003,
            0.015,
            0.003,
            0x332c21,
            0,
            k * 0.68,
          )
      }
      buttons.push([
        panel + side * 0.011,
        base + 1.039,
        control,
        0.012,
        0.026,
        0.026,
        0,
        0x504c48,
      ])
      box(
        panel + side * 0.009,
        base + 0.962,
        control,
        0.004,
        0.041,
        0.046,
        0x2678a5,
      )
      box(
        panel + side * 0.009,
        base + 0.609,
        control,
        0.004,
        0.096,
        0.142,
        0xebe0c4,
      )
      for (let i = 0; i < 5; i++)
        box(
          panel + side * 0.013,
          base + 0.581 + i * 0.014,
          control,
          0.003,
          0.004,
          0.105 - 0.013 * (i % 2),
          dark,
        )
      for (const k of [-1, 1]) {
        const center = mid + k * 0.242
        steel.push([plane, base + 1.043, center, 0.043, 2.073, 0.48])
        if (k === 1)
          seals.push([
            plane + side * 0.018,
            base + 1.043,
            mid,
            0.005,
            2.07,
            0.005,
          ])
        // ガラスとゴムの見付けを分け、押さえ縁に奥行きを付ける。
        seals.push([
          plane + side * 0.023,
          base + 1.103,
          center,
          0.014,
          1.294,
          0.208,
        ])
        windows.push([
          plane + side * 0.031,
          base + 1.103,
          center,
          0.188,
          1.254,
          1,
          (side * Math.PI) / 2,
        ])
      }
      steel.push([plane + side * 0.052, base + 0.004, mid, 0.095, 0.008, 0.975])
    }
    if (z <= 0) {
      // 南から読む発車標、掲示枠と透明なポケットの縁。
      for (const k of [-1, 1]) {
        box(
          x + k * 0.691,
          height + 2.713,
          south + 0.084,
          0.049,
          0.637,
          0.058,
          dark,
        )
        box(
          x + k * 0.691,
          height + 3.014,
          south + 0.084,
          0.106,
          0.037,
          0.123,
          dark,
        )
        steel.push([
          x + k * 0.406,
          height + 1.796,
          south + 0.067,
          0.813,
          1.044,
          0.052,
        ])
        box(
          x + k * 0.406,
          height + 1.796,
          south + 0.095,
          0.776,
          1.008,
          0.015,
          ivory,
        )
      }
      box(x, height + 2.639, south + 0.104, 1.726, 0.629, 0.104, 0x2c292a)
      steel.push([x, height + 1.167, south + 0.058, 1.558, 0.238, 0.051])
      for (let i = 0; i < 8; i++) {
        const at = x + (i - 3.5) * 0.191
        steel.push(
          [at, height + 1.07, south + 0.131, 0.188, 0.019, 0.065],
          [at - 0.092, height + 1.137, south + 0.142, 0.008, 0.131, 0.023],
        )
      }
    }
  }
  box(
    21.44,
    height + 2.699,
    1.517,
    0.561,
    0.133,
    0.561,
    0x56362a,
    0,
    Math.PI / 2,
    'post',
  )
  box(21.44, height + 2.86, 1.521, 0.025, 0.345, 0.024, dark)
  // 向かいのロッカーの使用灯もガラス越しに見える。扉の本数と奥行きは推定。
  const front = lockers.x - lockers.w / 2
  box(
    lockers.x,
    height + 1.04,
    lockers.z,
    lockers.w - 0.025,
    2.08,
    lockers.d,
    0x554d46,
  )
  for (let col = -1; col <= 1; col++) {
    const z = lockers.z + col * 0.465
    for (let row = 0; row < 4; row++) {
      const y = height + 0.35 + 0.486 * row
      box(front, y, z, 0.024, 0.475, 0.456, 0xd0c6b1)
      box(front - 0.018, y, z + 0.182, 0.018, 0.155, 0.083, 0x302f30)
      buttons.push([
        front - 0.029,
        y + 0.041,
        z + 0.182,
        0.009,
        0.046,
        0.046,
        0,
        row === 1 && col === 0 ? 0x484646 : 0x47fb87,
      ])
    }
  }
  // 東通路の下がり天井。天井裏に隠れる直管には触れない。
  box(22.59, height + 3.77, 0, 6.82, 1.46, 49.96, 0xc7beb2)
  for (const bay of bays)
    box(bay.x, height + 3.77, bay.z, bay.w, 1.46, bay.d, 0xc7beb2)
  for (let i = 0; i < 20; i++) {
    const z = -22.5 + (i - 1) * 2.4
    for (const x of [20.7, 23.1, 25.5, 27.9]) {
      if (x > eastLimit(z)) continue
      if (Math.abs(z - 19 * Math.round(z / 19)) < 1.54 && x === 23.1) continue
      lamps.push(
        [x, 9.036, z, 0.195, 0.014, 0.195, 0, 0x68564d],
        [x, 9.027, z, 0.173, 0.008, 0.173, 0, 0xfffcf3],
      )
    }
    if (i % 3 !== 0) continue
    for (const x of [21.74, 24.16]) {
      // 店頭だけは点検口の左右に吹出口が並ぶ。
      const center = i === 6 && x === 21.74 ? -10.66 : z + 1.1
      if (Math.abs(center - 19 * Math.round(center / 19)) < 1.85) continue
      box(x, 9.032, center, 0.58, 0.016, 0.58, 0x222021)
      for (let j = 0; j < 5; j++) {
        const size = 0.575 - j * 0.109
        for (const k of [-1, 1]) {
          box(
            x + (k * (size - 0.026)) / 2,
            9.012 - 0.004 * j,
            center,
            0.024,
            0.023,
            size,
            0x948e85,
          )
          box(
            x,
            9.012 - 0.004 * j,
            center + (k * (size - 0.026)) / 2,
            size,
            0.023,
            0.024,
            0x948e85,
          )
        }
      }
    }
  }
  const solid = new T.BoxGeometry(),
    sheet = new T.PlaneGeometry()
  batch(shaft, solid, new T.MeshBasicMaterial())
  batch(steel, solid, brushedSteel(room))
  batch(seals, solid, rubber())
  batch(windows, sheet, wiredGlass(room))
  const release = registerGlass(
    scene,
    batch(panes, sheet, frostedGlass(room, height)),
    zones,
  )
  onModel(scene, 'east', (root) => {
    release()
    // 厚みのあるガラスも、掲示や人物を除いた背景だけをぼかす。
    root.traverse((node) => {
      if (node instanceof T.Mesh && node.material.name === 'LiftGlass')
        registerGlass(scene, node, zones)
    })
  })
  batch(
    buttons,
    new T.CylinderGeometry(0.5, 0.5, 1, 24).rotateZ(Math.PI / 2),
    new T.MeshBasicMaterial(),
  )
  batch(
    lamps,
    new T.CylinderGeometry(0.5, 0.5, 1, 32),
    new T.MeshBasicMaterial({ color: new T.Color(2.4, 2.6, 2.9) }),
  )
}
