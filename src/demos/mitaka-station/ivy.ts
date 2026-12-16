import * as T from 'three'
import artUrl from './assets/plaza.ktx2?url'
import { passengerDecoder } from './people/decoder'
import { lantern, crossBeam, galleryEdge } from './atrium-layout'
import type { Box } from './boxes'

// つるのまとまりを単位にし、垂れ幕と合わせて一度に描く。
// 画像は scripts/mitaka-plaza.mjs の左 512 列が幕、右が 2 列 × 3 段の葉。
export function ivy(scene: T.Scene, box: Box) {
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
    const poster = variant < 0
    const u = poster ? 0 : 512 + (variant % 2) * 128,
      v = poster ? 0 : Math.floor(variant / 2) * 256
    const sw = poster ? 512 : 128,
      sh = poster ? 768 : 256
    const a = Math.cos(angle),
      b = Math.sin(angle)
    for (const [s, t] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      const span = (s - 0.5) * w,
        drape = poster ? 0 : (1 - t) * w * 0.24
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
  let seed = 3831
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
  for (let i = 0; i < 192; i++) {
    const a = (i * Math.PI) / 96,
      r = 1.46 + 0.29 * rand()
    trail(
      lantern.x + r * Math.sin(a),
      lantern.y - 0.573,
      lantern.z + r * Math.cos(a),
      a,
      1.99,
    )
  }
  for (let i = 0; i < 157; i++) {
    const z = -9.84 + i * 0.132
    trail(crossBeam.x - 0.12, crossBeam.y - 0.225, z, -Math.PI / 2, 0.82)
    if (i % 2 === 0)
      trail(crossBeam.x + 0.12, crossBeam.y - 0.225, z, Math.PI / 2, 0.73)
  }
  for (let i = 0; i < 148; i++) {
    const z = -9.71 + i * 0.139
    trail(galleryEdge - 0.067, 10.335, z, -Math.PI / 2, 0.64)
  }
  for (let i = 0; i < 64; i++) {
    const x = (i - 31.5) * 0.055
    // 館名の手前を避け、葉を下地と立体文字の間へ回す。
    const lettering = Math.abs(x + 0.224) < 0.83
    trail(x, 9.42, lettering ? 24.477 : 24.31, Math.PI, 1.25)
    if (lettering)
      card(x, 9.43, 24.443, 0.19, 0.417, Math.PI, i % 6, 0.26 + (i % 5) * 0.45)
  }
  // 西側から見ると紙面の右が南。表裏で色の濃さを変えない。
  card(1.26, 13.31, -4.67, 2.44, 3.66, -Math.PI / 2, -1, 1.41)
  for (const y of [13.32, 9.65])
    box(1.26, y, -4.67, 0.053, 0.05, 2.62, 0x56504b, 0, 0, 'pipe')
  for (const s of [-1, 1])
    box(1.26, 13.91, -4.67 + s * 1.125, 0.016, 1.17, 0.016, 0x5a5858)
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
      mesh.name = '吹き抜けのつる草と垂れ幕'
      scene.add(mesh)
    })
    .catch(() => g.dispose())
    .finally(decoder.dispose)
}
