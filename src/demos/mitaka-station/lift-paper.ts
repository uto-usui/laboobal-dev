import * as T from 'three'
import paperUrl from './assets/lift-paper.ktx2?url'
import { passengerDecoder } from './people/decoder'
import { blocks, height } from './layout'

// 掲示とポケットの紙は自作の図柄。案内、枠の内側、チラシで同じ一枚を使う。
export function liftPaper(scene: T.Scene) {
  const vertices: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  function put(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    side: boolean,
    u: number,
    v: number,
    sw: number,
    sh: number,
  ) {
    const i = vertices.length / 3
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      const across = w * (a - 0.5)
      vertices.push(
        x + (side ? 0 : across),
        y + h * (b - 0.5),
        z + (side ? across : 0),
      )
      uv.push(
        (u + 1 + a * (sw - 2)) / 1024,
        (v + 1 + (1 - b) * (sh - 2)) / 1024,
      )
    }
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  for (const b of blocks) {
    if (b.kind !== 'lift') continue
    const { x, z, w, d } = b
    const wall = x - w / 2
    if (z <= 0) {
      for (const k of [0, 1])
        put(
          x + (k - 0.5) * 0.812,
          height + 1.796,
          z + d / 2 + 0.104,
          0.745,
          0.98,
          false,
          k * 470,
          0,
          460,
          600,
        )
      for (let i = 0; i < 8; i++)
        put(
          x + (i - 3.5) * 0.191,
          height + 1.175,
          z + d / 2 + 0.136,
          0.163,
          0.198,
          false,
          396 + i * 78,
          632,
          72,
          125,
        )
    }
    put(
      wall - 0.014,
      height + 1.51,
      z + 1.035,
      0.645,
      0.976,
      true,
      0,
      620,
      360,
      400,
    )
    put(
      wall - 0.014,
      height + 1.403,
      z - 0.932,
      0.333,
      0.454,
      true,
      400,
      790,
      239,
      216,
    )
    put(
      wall + 0.004,
      height + 1.406,
      z + 0.502,
      0.055,
      0.206,
      true,
      668,
      800,
      108,
      188,
    )
    put(
      wall + 0.002,
      height + 0.962,
      z + 0.502,
      0.04,
      0.04,
      true,
      797,
      804,
      85,
      85,
    )
  }
  const shape = new T.BufferGeometry()
  shape.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  shape.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  shape.setIndex(indices)
  const decoder = passengerDecoder()
  decoder
    .texture(paperUrl)
    .then((map) => {
      map.anisotropy = 4
      scene.add(new T.Mesh(shape, new T.MeshBasicMaterial({ map })))
    })
    .catch(() => shape.dispose())
    .finally(decoder.dispose)
}
