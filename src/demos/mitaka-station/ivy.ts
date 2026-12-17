import * as T from 'three'
import artUrl from './assets/plaza.ktx2?url'
import { passengerDecoder } from './people/decoder'
// 南の入口の館名を囲む葉だけを従来の画像から読む。
export function ivy(scene: T.Scene) {
  const xyz: number[] = [],
    uv: number[] = [],
    rgb: number[] = [],
    indices: number[] = []
  function card(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    angle: number,
    variant: number,
    tint: number,
  ) {
    const start = xyz.length / 3
    const u = 512 + (variant % 2) * 128,
      v = Math.floor(variant / 2) * 256
    const sw = 128,
      sh = 256
    const a = Math.cos(angle),
      b = Math.sin(angle)
    for (const [s, t] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      const span = (s - 0.5) * w,
        drape = (1 - t) * w * 0.24
      xyz.push(
        x + span * a + drape * b,
        y - (1 - t) * h,
        z - span * b + drape * a,
      )
      uv.push((u + 2 + s * (sw - 4)) / 768, (v + 2 + (1 - t) * (sh - 4)) / 768)
      rgb.push(tint, tint, tint)
    }
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3)
  }
  // 吹き抜けを別のモデルに移す前の、入口の葉を置き始める時点の乱数。
  let seed = 1968205111
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function trail(x: number, y: number, z: number, a: number, scale: number) {
    const h = (0.26 + 0.59 * rand() ** 3) * scale
    card(
      x,
      y + rand() * 0.055,
      z,
      (0.134 + 0.17 * rand()) * scale,
      h,
      a + (rand() - 0.5) * 1.91,
      Math.floor(rand() * 6),
      0.46 + 0.84 * rand(),
    )
  }
  for (let i = 0; i < 64; i++) {
    const x = (i - 31.5) * 0.055
    // 館名の手前を避け、葉を下地と立体文字の間へ回す。
    const lettering = Math.abs(x + 0.224) < 0.83
    trail(x, 9.42, lettering ? 24.477 : 24.31, Math.PI, 1.25)
    if (lettering)
      card(x, 9.43, 24.443, 0.19, 0.417, Math.PI, i % 6, 0.26 + (i % 5) * 0.45)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  const decoder = passengerDecoder()
  decoder
    .texture(artUrl)
    .then((map) => {
      map.anisotropy = 4
      const mesh = new T.Mesh(
        g,
        new T.MeshBasicMaterial({
          map,
          side: T.DoubleSide,
          alphaTest: 0.38,
          vertexColors: true,
        }),
      )
      mesh.name = '南の入口のつる草'
      scene.add(mesh)
    })
    .catch(() => g.dispose())
    .finally(decoder.dispose)
}
