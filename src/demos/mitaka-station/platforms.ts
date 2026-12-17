import type { Box } from './boxes'
import { surface } from './finishes'
import {
  eastLimit,
  halfLength,
  halfWidth,
  islands,
  westPlatform,
} from './layout'
import { skyline } from './skyline'
import type { Sign } from './signs'

export type PlatformParts = { box: Box; sign: Sign }
export function platforms(box: Box, sign: Sign, platform: PlatformParts) {
  skyline(box)
  const steel = surface(0x435462, 'metal')
  // 軌道の鋼材と区別し、側壁を受ける柱、斜めの覆いは塗装面とする。
  const casing = surface(0xd0c9b9, 'panel')
  const rim = surface(0xb2b6ae, 'metal')
  const concrete = surface(0x9a9997, 'paving')
  box(0, -1.2, 0, 684, 0.2, 200, 0x534c49)
  for (const z of islands) {
    const end = halfLength(z)
    if (westPlatform(z)) {
      platform.box(
        -(end + 36) / 2,
        -0.55,
        z,
        end - 36,
        1.1,
        halfWidth * 2,
        concrete,
      )
      box((end - 36) / 2, -0.55, z, end + 36, 1.1, halfWidth * 2, concrete)
    } else box(0, -0.55, z, 2 * end, 1.1, halfWidth * 2, concrete)
    for (const side of [-1, 1]) {
      const edge = z + side * halfWidth
      const track = edge + side * 1.75
      const margin = (part: Box, x: number, w: number) => {
        part(x, 0.01, edge - side * 0.77, w, 0.02, 0.32, 0xd5ad49)
        part(x, 0.01, edge - side * 0.14, w, 0.025, 0.24, 0xeae1cc)
        part(x, 0.012, edge - side * 0.29, w, 0.018, 0.091, 0xdd5039)
      }
      if (westPlatform(z)) {
        margin(platform.box, -(end + 36) * 0.5, end - 36)
        margin(box, (end - 36) * 0.5, end + 36)
      } else margin(box, 0, 2 * end)
      // 新しいレールの下に古い頭部を重ねず、区画の両端でつなぐ。
      const detailed = track < -6
      function pair(rail: Box, x: number, w: number) {
        for (const k of [-1, 1]) {
          rail(x, -0.97, track + k * 0.535, w, 0.16, 0.075, steel)
          rail(x, -0.88, track + k * 0.535, w, 0.025, 0.1, rim)
        }
      }
      if (detailed) {
        pair(box, -234, 202)
        pair(platform.box, -84.5, 97)
        pair(box, 149.5, 371)
      } else pair(box, 0, 670)
      for (let x = -150; x < 151; x += 0.84) {
        const tie = detailed && x > -133 && x < -36 ? platform.box : box
        tie(x, -1.05, track, 0.23, 0.12, 2.5, 0x362e2b)
      }
      box(0, 4.21, track, 620, 0.025, 0.025, steel)
      box(0, 5, track, 620, 0.025, 0.025, steel)
      for (let x = -160; x < 160; x += 5)
        box(x, 4.6, track, 0.024, 0.8, 0.024, steel)
      const west = side < 0 && westPlatform(z)
      const roof = west ? platform.box : box
      const notice = west ? platform.sign : sign
      const start = side > 0 ? 38.5 : 36
      const mid = ((start + end) / 2) * side
      roof(mid, 4.54, z, end - start, 0.16, 11, 0x858a79)
      roof(mid, 4.29, z, end - start, 0.36, 0.47, steel)
      for (const k of [-1, 1]) {
        roof(mid, 4.4, z + k * 5.39, end - start, 0.36, 0.21, steel)
        roof(mid, 4.25, z + k * 3.2, end - start, 0.2, 0.19, rim)
        roof(mid, 4.1, z + k * 3.2, end - start, 0.08, 0.16, 0xfff5dc)
      }
      for (const k of [-1, 1]) {
        for (const delta of [1.35, 1.47, 1.61, 4.5]) {
          roof(
            mid,
            4.08,
            z + delta * k,
            end - start,
            0.05,
            0.065,
            delta > 1.5 ? steel : 0x918477,
          )
        }
        for (let x = start + 2; x < end; x += 2)
          roof(x * side, 4.01, z + k * 1.47, 0.065, 0.06, 0.56, rim)
      }
      for (let x = start + 1; x < end; x += 4) {
        roof(x * side, 4.3, z, 0.18, 0.25, 10.8, steel)
        roof(x * side, 4.16, z, 0.27, 0.044, 10.8, rim)
      }
      for (let x = 44; x < end; x += 32) {
        const at = side * x
        roof(at, 3.1, z, 0.17, 0.88, 3.77, steel)
        for (const k of [-1, 1]) {
          roof(at, 3.7, z + k * 1.28, 0.056, 1.15, 0.05, steel)
          notice(
            k === side ? 'up' : 'station',
            z,
            at + k * 0.091,
            3.1,
            z,
            3.68,
            0.8,
            k,
          )
        }
      }
      roof(end * side, 1, z, 0.12, 0.09, 11, steel)
      for (let k = -5; k <= 5; k++)
        roof(end * side, 0.5, z + k, 0.08, 1, 0.07, steel)
    }
    for (const s of [-1, 1]) {
      const x = s > 0 ? eastLimit(z) + 6.25 : -32
      for (const k of [-1, 1]) {
        box(x, 5.52, z + 3.45 * k, s > 0 ? 12.5 : 8, 0.18, 4.1, steel)
      }
      if (s > 0) {
        box(x, 7.77, z, 13.4, 0.28, 4.5, casing, -s * 0.415)
        for (const k of [-1, 1]) {
          box(x, 6.35, z + 2.18 * k, 13.4, 2.72, 0.12, casing, -s * 0.415)
        }
      } else if (z === 19) {
        // 上りの頭上に約2 mを残し、覆いの上端を自由通路の床下に収める。
        box(x, 5.945, z, 8, 0.1, 4.5, casing)
        for (const k of [-1, 1])
          box(x, 5.467, z + 2.18 * k, 8, 0.87, 0.12, casing)
      } else box(x, 5.52, z, 8, 0.18, 3, steel)
    }
    for (const x of [-26, 0, 25]) {
      for (const k of [-1, 1]) {
        const at = z + 3.64 * k
        box(x, 4.89, at, 14, 0.18, 0.35, steel)
        box(x, 4.77, at, 13.88, 0.07, 0.24, 0xffefd3)
        for (const s of [-1, 1])
          box(x + 6 * s, 5.26, at, 0.05, 0.72, 0.05, steel)
      }
    }
  }
  for (let x = -144; x <= 144; x += 24) {
    box(x, 5.4, 0, 0.25, 0.32, 58, steel)
    for (const s of [-1, 1])
      box(x, 2.13, s * 28, 0.27, 6.64, 0.27, surface(0x857c6a, 'enamel'))
  }
  // 屋根の向こうに見える建物を手前と奥の二列に分ける。
  for (const s of [-1, 1]) {
    for (let i = 0; i < 33; i++) {
      const x = i * 10 - 160
      const h = 4 + ((i * 17 + 13 * s + 23) % 11)
      const z = s * (36 + (i % 3))
      box(x, h / 2 - 1, z, 9.8, h, 9, i % 2 ? 0xc1ad95 : 0x8396a3)
      box(x + 2, h - 0.5, z, 3, 2, 4, steel)
      for (let y = 1; y < h - 1; y += 2.7) {
        box(x, y, z - 4.51 * s, 8.9, 1.55, 0.1, 0x485667)
        box(x, y - 0.92, z - 4.8 * s, 9.8, 0.26, 1, rim)
        for (let k = -3; k < 5; k += 2)
          box(
            x + k,
            y,
            z - 4.61 * s,
            1.37,
            1.3,
            0.15,
            (i + k) % 4 === 0 ? 0xffc376 : 0x72899b,
          )
      }
      const high = 12 + ((i * 13 + 7 * s + 12) % 21)
      box(x + 5, high / 2, s * 62, 9.95, high, 13, 0x8993a3)
    }
  }
}
