import { posts } from './store-layout'
import {
  type Face,
  type shopParts,
  south,
  north,
  steel,
} from './store-materials'

type Front = ReturnType<typeof shopParts>['face']

// 通路中央には白い細板。両端は一段低い軒の光を天井に返す。
function soffit({ add }: Face, width: number, depth: number) {
  add(0, 3.43, 0, width, 0.14, depth, 0xafa994)
  const n = Math.round(depth / 0.128)
  for (let i = 0; i < n; i++) {
    const z = depth * ((i + 0.5) / n - 0.5)
    add(
      0,
      3.349,
      z,
      width,
      0.026,
      depth / n - 0.005,
      i % 3 ? 0xdfddd6 : 0xd7d7cb,
    )
  }
  for (const s of [-1, 1]) {
    const z = s * (depth / 2 - 0.11)
    add(0, 3.173, z, width, 0.262, 0.18, 0xf7e9d0)
    add(0, 3.279, z - s * 0.093, width, 0.112, 0.034, 0xfff7ed, 'light')
    add(0, 3.31, z - s * 0.228, width, 0.044, 0.263, 0xfaf5e8)
  }
  for (let x = -width / 2 + 0.65; x < width / 2; x += 2.95) {
    add(x, 3.312, 0, 0.177, 0.042, 0.177, steel, 'metal', 'drum')
    add(x, 3.285, 0, 0.133, 0.017, 0.133, 0xfff7ee, 'light', 'drum')
    add(x + 0.18, 3.311, 0.28, 0.071, 0.046, 0.071, 0xe8e5df, 'paint', 'drum')
    add(x + 0.75, 3.331, -0.25, 0.487, 0.022, 0.349, 0xb5b8ae)
    for (let j = -4; j <= 4; j++)
      add(x + 0.75, 3.315, -0.25 + j * 0.033, 0.448, 0.011, 0.016, 0x5c6060)
  }
}

export function passageCeilings(face: Front) {
  // 北のエスカレーター側は吹き抜けを残す。
  soffit(face(13.8, -10.3, south), 13.28, 3.8)
  soffit(face(13.8, 3.76, south), 13.28, 3.5)
}

export function marketFacade(face: Front) {
  const facade = face(14.373, 5.49, north)
  const { add, glass } = facade
  // 柱の上の鏡面の帯の下まで桟を回す。カウンターはさらに奥にある。
  add(0, 2.524, -0.27, 6.69, 0.078, 0.551, 0xe3dbcc)
  add(0, 2.842, -0.438, 6.68, 0.57, 0.079, 0x625448, 'metal')
  glass(0, 2.842, -0.405, 6.64, 0.535)
  for (const y of [2.55, 3.112]) add(0, y, -0.19, 6.74, 0.047, 0.398, steel)
  for (let i = -3; i <= 3; i++)
    add(i * 1.105, 2.833, -0.183, 0.027, 0.53, 0.379, steel)
  for (let i = 0; i < 14; i++) {
    const x = -3.18 + i * 0.483
    add(x, 2.478, -0.225, 0.135, 0.024, 0.135, 0x9a8b72, 'metal', 'drum')
    add(x, 2.46, -0.225, 0.108, 0.018, 0.108, 0xffebc2, 'light', 'drum')
  }
  for (const post of posts) {
    const { add } = face(post.x, post.z, north)
    add(0, 1.254, 0, post.w, 2.508, post.d, steel)
    for (const s of [-1, 1]) {
      add(
        s * (post.w * 0.5 - 0.009),
        1.245,
        post.d / 2,
        0.017,
        2.49,
        0.017,
        0x544737,
      )
      add(
        (s * post.w) / 2,
        1.254,
        -0.024,
        0.008,
        2.506,
        0.046,
        0x725943,
        'metal',
      )
    }
    add(0, 0.086, 0, post.w + 0.016, 0.17, post.d + 0.016, 0x594d40, 'metal')
    add(0, 2.447, 0, post.w + 0.011, 0.08, post.d + 0.017, 0x3e392e)
  }
  // カウンター側を照らす埋め込みの灯と吹出口。
  for (const z of [6.18, 6.35])
    add(0, 2.474, 5.49 - z, 6.53, 0.034, 0.053, 0x503d32)
  for (let i = 0; i < 8; i++) {
    const x = -2.98 + i * 0.855
    add(x, 2.467, -1.089, 0.171, 0.044, 0.171, 0x9b8368, 'metal', 'drum')
    add(x, 2.436, -1.089, 0.127, 0.022, 0.127, 0xffdda1, 'light', 'drum')
  }
}
