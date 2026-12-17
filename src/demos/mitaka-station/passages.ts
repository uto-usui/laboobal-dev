import { type Face, type shopParts, south, steel } from './store-materials'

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
