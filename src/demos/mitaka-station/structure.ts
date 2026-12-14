import type { Box } from './boxes'
import { handrailSteel, surface } from './finishes'
import { halfLength, islands, ramps, height, run } from './layout'

const steel = 0xa59f93
const black = 0x333437
const ivory = 0xe3e1db
const paintColor = 0xc1beb2
const silver = surface(0xaeb2ae, 'metal')
const cable = 0x232327

export function structure(box: Box) {
  for (const z of islands) {
    // ホーム中央の梁を起点に斜材を両軒へ渡す。照明器具の近くはケーブルを束ねる。
    for (const s of [-1, 1]) {
      const end = halfLength(z)
      const from = s > 0 ? 38.5 : 36
      const span = end - from,
        mid = (s * (end + from)) / 2
      for (const k of [-1, 1]) {
        const edge = z + 4.96 * k
        box(mid, 4.19, edge, span, 0.12, 0.18, black)
        box(mid, 4.04, edge, span, 0.105, 0.105, silver, 0, 0, 'pipe')
        box(mid, 3.94, z + k * 0.6, span, 0.075, 0.44, steel)
        for (let i = 0; i < 4; i++)
          box(
            mid,
            4.015,
            z + k * (0.435 + i * 0.11),
            span,
            0.055,
            0.065,
            i === 2 ? 0x7f6b5b : cable,
            0,
            0,
            'pipe',
          )
        for (let i = 0; i < span; i += 1.4) {
          const x = s * (from + i)
          box(x, 4.381, z + k * 2.67, 0.076, 0.14, 5.32, steel)
          box(x, 4.3, z + k * 2.67, 0.127, 0.023, 5.32, black)
          box(x, 4.043, z + k * 0.6, 0.055, 0.265, 0.57, 0x635e57)
        }
        for (let x = 40; x < end; x += 8) {
          const at = x * s
          box(at, 3.78, z + 2.59 * k, 0.168, 0.122, 5.21, steel)
          box(at, 3.706, z + 2.59 * k, 0.204, 0.035, 5.21, 0x6b655d)
          for (let j = 0; j < 6; j++) {
            const offset = z + k * (0.61 + j * 0.83)
            box(
              at,
              4.036,
              offset,
              0.093,
              1.03,
              0.072,
              ivory,
              0,
              (j % 2 ? 1 : -1) * 0.938,
            )
            box(at, 3.842, offset, 0.24, 0.158, 0.17, steel)
          }
          for (const dir of [-1, 1]) {
            box(at + dir * 0.136, 3.71, z + 1.01 * k, 0.049, 0.052, 1.76, black)
            box(at + dir * 0.16, 3.65, z + 0.42 * k, 0.064, 0.39, 0.27, steel)
          }
          box(
            at,
            3.37,
            z + 0.867 * k,
            0.12,
            1.61,
            0.121,
            paintColor,
            0,
            -k * 1.05,
          )
          box(at, 2.56, z + k * 0.38, 0.28, 0.423, 0.201, paintColor)
          box(at, 3.79, edge, 0.23, 0.58, 0.29, steel)
          // 吊り金具とランプの継ぎ目。
          for (let i = 0; i < 4; i++) {
            const clip = at + (i - 1.5) * 2
            box(clip, 4.104, z + 3.2 * k, 0.076, 0.17, 0.231, 0x464947)
          }
        }
      }
    }
    // 橋の下では階段の天井を塞がず、側方の通路にだけ設備を通す。
    for (const k of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const dz = z + k * (2.51 + i * 0.116)
        box(
          0,
          5.09,
          dz,
          70,
          0.087,
          0.086,
          i === 0 ? silver : cable,
          0,
          0,
          'pipe',
        )
      }
      for (let x = -33; x <= 33; x += 3) {
        box(x, 5.014, z + 2.73 * k, 0.1, 0.091, 0.86, 0x838885)
        box(x, 5.31, z + 2.35 * k, 0.071, 0.66, 0.065, steel)
        box(x, 5.31, z + 3.12 * k, 0.071, 0.66, 0.065, steel)
        box(x, 5.33, z + 3.9 * k, 0.18, 0.46, 3, 0x63625d)
        box(x, 5.076, z + 3.9 * k, 0.29, 0.061, 3, steel)
      }
    }
  }
  for (const r of ramps) {
    const angle = -r.sign * Math.atan(height / run)
    const length = Math.hypot(height, run)
    const mid = r.top + (r.sign * run) / 2
    for (const side of [-1, 1]) {
      const z = r.z + side * (r.width / 2 - 0.154)
      box(
        mid,
        height / 2 + 0.165,
        z + side * 0.073,
        length,
        0.22,
        0.048,
        black,
        angle,
      )
      if (!r.belt) {
        for (const h of [0.699, 0.948]) {
          box(
            mid,
            height / 2 + h,
            z,
            length,
            0.052,
            0.052,
            handrailSteel,
            angle,
            0,
            'pipe',
          )
          for (let i = 0; i <= 8; i++) {
            const s = i / 8
            const x = r.top + r.sign * run * s
            const y = height * (1 - s) + h
            box(
              x,
              y - 0.075,
              z + side * 0.054,
              0.03,
              0.03,
              0.134,
              handrailSteel,
              0,
              0,
              'pipe',
            )
            box(
              x,
              y - 0.047,
              z,
              0.028,
              0.074,
              0.028,
              handrailSteel,
              0,
              0,
              'post',
            )
            box(
              x,
              y - 0.076,
              z + side * 0.088,
              0.082,
              0.082,
              0.035,
              steel,
              0,
              0,
              'pipe',
            )
            if (i === 0 || i === 8) {
              // 傾斜の端で水平になり、丸い端部で壁側へ折り返す。
              const end = r.sign * (i === 0 ? -1 : 1)
              box(
                x + 0.159 * end,
                y,
                z,
                0.342,
                0.052,
                0.052,
                handrailSteel,
                0,
                0,
                'pipe',
              )
              box(
                x + 0.314 * end,
                y,
                z + 0.047 * side,
                0.052,
                0.052,
                0.146,
                handrailSteel,
                0,
                0,
                'pipe',
              )
            } else if (i % 3 === 0)
              box(x, y, z, 0.073, 0.058, 0.058, black, angle, 0, 'pipe')
          }
        }
      }
      // 扉近くの壁に点検口と戸当たりを入れる。
      const front = r.z + side * (r.width / 2 + 0.023)
      for (const d of [1.94, 4.42, 6.9]) {
        const x = r.top + r.sign * d
        box(x, 1.09, front, 2.42, 2.035, 0.04, 0x475157)
        box(x, 1.09, front + side * 0.027, 2.36, 1.97, 0.03, 0x738287)
        box(x + 0.91, 1.05, front + side * 0.058, 0.051, 0.182, 0.034, silver)
        for (let j = 0; j < 6; j++)
          box(
            x,
            0.37 + 0.038 * j,
            front + side * 0.052,
            1.69,
            0.013,
            0.02,
            0x344043,
          )
      }
    }
  }

  // 吹き抜けの下端を流れる木桟、緑と直管。遠くからも二層の境目が分かるようにする。
  for (const s of [-1, 1]) {
    const z = -5 + s * 4.71
    box(-7, 10.34, z, 28, 0.33, 0.35, 0x554539)
    box(-7, 10.161, z, 28, 0.038, 0.084, 0xfffbed)
    for (let i = 0; i < 180; i++) {
      const x = -20.93 + i * 0.155
      const dz = z + s * 0.056 * Math.cos(i * 7)
      box(x, 10.345, z - s * 0.189, 0.072, 0.29, 0.047, 0xab8153)
      box(
        x,
        10.53,
        dz,
        0.21,
        0.12 + 0.16 * (1 + Math.sin(i * 11)),
        0.29,
        i % 3 === 0 ? 0x506442 : 0x304537,
        Math.sin(i) * 0.48,
      )
    }
  }
}
