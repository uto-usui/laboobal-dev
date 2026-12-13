import * as T from 'three'
import type { Box } from './boxes'
import type { Sign } from './signs'
import { height as floor } from './layout'

const metal = 0x9b9c97,
  frame = 0x3f3b38,
  wood = 0x674335,
  ivory = 0xe4d6bf,
  glowing = 0xfff9e5

// 改札を入って北を向いたとき、精算機、そば店、化粧室の順に見える。
export function northEnd(box: Box, sign: Sign) {
  const x = -23.72,
    z = -20.72
  // 北側の低い天井で、梁と壁の間に残る隙間を閉じる。
  box(-24.2, floor + 3.32, -19.37, 7.34, 0.17, 3.18, ivory)
  box(-24.2, floor + 3.84, -17.78, 7.34, 1.11, 0.19, 0xd3c3aa)
  for (let i = 0; i < 4; i++) {
    box(-26.92 + i * 1.76, floor + 3.226, -18.36, 1.69, 0.041, 0.091, glowing)
    box(-27.73 + i * 1.76, floor + 3.183, -18.36, 0.027, 0.089, 0.14, metal)
  }
  // 化粧室は扉を付けず、明るい天井と奥で左右に分かれる目隠しを作る。
  box(x, floor + 3.45, z - 0.1, 3.98, 2.1, 0.31, wood)
  box(x, floor + 2.345, z - 0.05, 3.96, 0.074, 0.35, metal)
  for (let i = -24; i <= 24; i++)
    box(x + i * 0.08, floor + 3.78, z + 0.065, 0.01, 1.34, 0.014, frame)
  sign('wc-wall', 0, x, floor + 2.816, z + 0.076, 3.95, 0.831, 0)
  for (const s of [-1, 1]) {
    box(x + s * 1.878, floor + 1.19, z - 1.97, 0.25, 2.38, 4.13, wood)
    box(x + s * 1.73, floor + 1.15, z - 0.23, 0.06, 2.3, 0.085, metal)
    box(x + s * 1.716, floor + 1.18, z - 2.27, 0.066, 2.36, 3.71, ivory)
    box(x + s * 1.88, floor + 0.078, z + 0.068, 0.258, 0.156, 0.061, frame)
  }
  box(x, floor + 0.008, z - 2, 3.55, 0.016, 4.11, 0xdcccb8)
  box(x, floor + 2.405, z - 2, 3.55, 0.116, 4.1, ivory)
  for (const k of [-1, 1])
    box(x + 0.57 * k, floor + 2.334, z - 1.24, 1.087, 0.051, 1.88, glowing)
  box(x, floor + 1.16, z - 2.43, 2.12, 2.32, 0.13, 0xf8ece0)
  box(x, floor + 0.088, z - 2.33, 2.13, 0.176, 0.078, 0x998572)
  for (const s of [-1, 1]) {
    box(x + s * 0.826, floor + 1.23, z - 2.355, 0.46, 2.12, 0.041, 0xfbf1dc)
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 30; j++) {
        const palette =
          s > 0
            ? [0x609cbe, 0x658daf, 0x8eb5cd]
            : [0xd47885, 0xcd6071, 0xe892a1]
        box(
          x + s * (0.65 + i * 0.07),
          floor + 0.213 + 0.07 * j,
          z - 2.325,
          0.064,
          0.065,
          0.017,
          palette[(i + j * 2 + i * j) % 3],
        )
      }
  }
  // 茶色の縦桟に挟まれたそば店の入口。奥のカウンターは見えるところまで。
  const stall = x - 2.99
  box(stall, floor + 3.31, z - 0.11, 2.04, 2.38, 0.33, 0xc5ad86)
  box(stall, floor + 1.16, z - 2.56, 1.99, 2.32, 0.29, 0x3c2d21)
  box(stall, floor + 1.02, z - 1.49, 1.8, 0.073, 0.36, 0xd79d52)
  box(stall, floor + 0.52, z - 1.52, 1.8, 0.99, 0.26, 0x4a3022)
  box(stall, floor + 2.195, z - 1.18, 1.86, 0.072, 1.91, 0x6b422e)
  for (const s of [-1, 1]) {
    const jamb = stall + s * 0.86
    box(jamb, floor + 1.045, z - 0.33, 0.32, 2.09, 0.78, 0xba976d)
    for (let i = -1; i <= 1; i++)
      box(
        jamb + i * 0.098,
        floor + 1.05,
        z + 0.069,
        0.022,
        2.1,
        0.025,
        0x442d23,
      )
    box(stall + s * 0.52, floor + 1.896, z - 0.95, 0.061, 0.41, 0.059, frame)
    box(
      stall + s * 0.52,
      floor + 1.705,
      z - 0.95,
      0.29,
      0.12,
      0.29,
      glowing,
      0,
      0,
      'post',
    )
  }
  box(stall, floor + 2.16, z + 0.071, 2.04, 0.36, 0.22, metal)
  sign('soba', 0, stall, floor + 2.16, z + 0.189, 1.91, 0.284, 0)
  sign('tempura', 0, stall + 0.839, floor + 1.062, z + 0.102, 0.28, 1.65, 0)
  // 精算機の傾いた画面、読取面と投入口。
  const machines = -26.12
  box(-26.18, floor + 1.59, -11.86, 3.4, 3.17, 0.18, 0xb2997d)
  box(-24.448, floor + 2.24, -11.192, 0.141, 4.45, 1.39, 0xcab49a)
  box(-24.42, floor + 0.137, -11.192, 0.224, 0.267, 1.39, metal)
  for (let i = 0; i < 3; i++)
    box(-24.367, floor + 2.22, -10.78 - 0.43 * i, 0.036, 4.44, 0.018, wood)
  box(machines, floor + 3.21, -10.97, 3.49, 2.58, 0.61, ivory)
  sign('adjustment', 0, machines, floor + 2.357, -10.65, 3.25, 0.69, 0)
  for (let i = -1; i <= 1; i++) {
    const u = machines + i * 1.04
    box(u, floor + 0.99, -11.21, 1.018, 1.98, 1.09, 0xcac6bc)
    box(u, floor + 1.09, -10.571, 0.924, 1.067, 0.158, 0xa8acad, 0, -0.155)
    box(u, floor + 1.3, -10.499, 0.81, 0.49, 0.075, frame, 0, -0.155)
    box(u, floor + 1.308, -10.453, 0.718, 0.403, 0.023, 0xe0ece4, 0, -0.155)
    for (let j = 0; j < 4; j++) {
      const v = 1.19 + j * 0.08
      box(
        u - 0.141,
        floor + v,
        -10.414 - j * 0.0125,
        0.351,
        0.052,
        0.012,
        j === 3 ? 0xefbd26 : 0x4d8099,
        0,
        -0.155,
      )
      box(
        u + 0.174,
        floor + v,
        -10.414 - j * 0.0125,
        0.207,
        0.052,
        0.012,
        j === 0 ? 0xa33c37 : 0xe2ba73,
        0,
        -0.155,
      )
    }
    box(u + 0.263, floor + 0.704, -10.41, 0.284, 0.148, 0.115, 0x474a48)
    box(u + 0.263, floor + 0.708, -10.341, 0.206, 0.036, 0.017, 0x92dc96)
    box(u - 0.189, floor + 0.67, -10.437, 0.405, 0.127, 0.091, 0x222a2b)
    box(u - 0.189, floor + 0.601, -10.361, 0.429, 0.047, 0.146, metal)
    box(u, floor + 1.783, -10.6, 0.973, 0.16, 0.16, 0xdacf58)
    box(u, floor + 0.986, -10.51, 0.987, 0.11, 0.36, metal)
    box(u - 0.215, floor + 1.049, -10.485, 0.27, 0.046, 0.18, 0x3d758e)
    box(u + 0.204, floor + 0.89, -10.61, 0.29, 0.066, 0.126, frame)
    box(u, floor + 0.641, -10.61, 0.58, 0.115, 0.122, frame)
  }
}

export function upperEntrance(box: Box, sign: Sign) {
  const z = -3.93
  const slope = Math.atan(0.5)
  for (const side of [-1, 1]) {
    const lane = z + 0.858 * side
    for (let i = 0; i < 27; i++) {
      const h = (i + 1) / 6
      const x = 7 + (i + 0.5) / 3
      box(x, floor + h / 2, lane, 1 / 3, h, 1.49, 0x403f3b)
      box(x - 0.147, floor + h + 0.004, lane, 0.034, 0.012, 1.33, 0xe1b641)
    }
    box(6.76, floor + 0.016, lane, 0.49, 0.033, 1.46, metal)
    const rail = z + 1.62 * side
    for (let j = 0; j <= 6; j++)
      box(
        6.52 - 0.12 * j,
        floor + 0.427,
        rail,
        0.028,
        0.845,
        0.028,
        metal,
        0,
        0,
        'post',
      )
    box(6.16, floor + 0.866, rail, 0.78, 0.055, 0.055, metal, 0, 0, 'pipe')
    box(6.16, floor + 0.133, rail, 0.78, 0.038, 0.038, metal, 0, 0, 'pipe')
  }
  for (const offset of [-1.64, 0, 1.64]) {
    const u = z + offset
    box(11.5, floor + 2.66, u, 10.06, 0.978, 0.14, 0xabbcaf, slope)
    box(11.5, floor + 3.18, u, 10.06, 0.097, 0.157, 0x392e31, slope)
    box(11.5, floor + 2.28, u, 10.06, 0.148, 0.204, metal, slope)
    box(7.04, floor + 0.52, u, 0.78, 0.9, 0.16, 0xa9bbaf, 0, 0, 'round')
    box(7.07, floor + 1.01, u, 0.84, 0.104, 0.198, 0x382d2e, 0, 0, 'pipe')
    box(
      6.91,
      floor + 0.612,
      u,
      0.816,
      0.182,
      0.836,
      0x392e31,
      0,
      Math.PI / 2,
      'post',
    )
    box(
      6.91,
      floor + 0.612,
      u,
      0.723,
      0.188,
      0.761,
      metal,
      0,
      Math.PI / 2,
      'post',
    )
    box(
      6.91,
      floor + 0.612,
      u,
      0.659,
      0.19,
      0.682,
      0xabc4ae,
      0,
      Math.PI / 2,
      'post',
    )
  }
  // 上階の店名案内は右柱、館名は上の梁に付く。
  box(7.12, floor + 2.21, -2.32, 0.51, 4.42, 0.57, frame)
  box(6.84, floor + 1.624, -2.32, 0.142, 2.31, 0.667, 0x252529)
  box(6.765, floor + 2.101, -2.32, 0.037, 1.213, 0.593, 0x547e92)
  box(6.766, floor + 1.035, -2.32, 0.035, 0.779, 0.591, ivory)
  sign('level4', 0, 6.742, floor + 1.027, -2.32, 0.587, 0.743, -1)
  for (let k = 0; k < 5; k++) {
    box(
      6.736,
      floor + 1.77 + 0.151 * k,
      -2.32,
      0.03,
      0.13,
      0.589,
      k % 2 ? 0xbb8e54 : 0x325485,
    )
    for (let j = -1; j <= 1; j++)
      box(
        6.712,
        floor + 1.77 + 0.151 * k,
        -2.32 + j * 0.155,
        0.038,
        0.118,
        0.118,
        k % 2 ? 0xfedb88 : 0x8ea9ce,
        Math.PI / 2,
        0,
        'post',
      )
  }
  box(7.08, floor + 4.44, z, 0.39, 0.18, 3.32, 0x6e5338)
  for (let j = 0; j < 45; j++) {
    const leaf = 0.068 + 0.089 * Math.cos(j * 1.55) ** 2
    box(
      6.84,
      floor + 4.49 - leaf * 0.4,
      z + (j - 22) * 0.071,
      0.103,
      leaf,
      0.087,
      [0x567038, 0x38502e, 0x6e7944][j % 3],
      0,
      Math.sin(j * 5) * 0.56,
      'round',
    )
  }
  box(7.2, floor + 3.842, z, 0.487, 1.07, 3.34, 0xded0b0)
  sign('upper-name', 0, 6.947, floor + 3.817, z, 2.345, 0.611, -1)
}

// アトレ口の向こう側。ガラス越しの座席と光だけを見せる。
export function southEnd(box: Box) {
  box(0, floor + 2.21, 30.29, 8.1, 4.43, 0.16, 0x624a37)
  box(0, floor + 3.78, 27.55, 8.21, 0.26, 5.62, 0xcea773)
  box(0, floor + 3.52, 27.99, 7.4, 0.089, 0.119, glowing)
  for (const s of [-1, 1]) {
    box(3.49 * s, floor + 1.84, 27.67, 0.139, 3.77, 5.44, 0x4c3226)
    for (let j = 0; j < 8; j++)
      box(
        s * 2.98,
        floor + 1.87,
        25.45 + j * 0.56,
        0.067,
        3.71,
        0.085,
        0x362c25,
      )
    box(1.672 * s, floor + 0.34, 28.481, 0.516, 0.688, 0.427, 0x443126)
    box(1.672 * s, floor + 0.816, 28.481, 1.181, 0.099, 1.052, 0xc39260)
    box(
      1.672 * s,
      floor + 2.936,
      28.481,
      0.243,
      0.296,
      0.241,
      glowing,
      0,
      0,
      'post',
    )
    for (let i = 0; i < 7; i++)
      box(s * 0.37, floor + 0.86 + i * 0.32, 30.16, 2.54, 0.06, 0.125, 0xc1a67e)
  }
}

// 4階でエスカレーターを降りたところ。3階から見通せる棚と照明まで作る。
export function upperLanding(scene: T.Scene, box: Box, sign: Sign) {
  const z = -3.93
  box(16.01, 14.54, z, 10.12, 0.18, 4.21, 0xc69972)
  box(18.79, 10.585, z, 5.58, 0.172, 4.16, 0xc09c76)
  for (const side of [-1, 1]) {
    const edge = z + side * 2.03
    box(15.92, 12.56, edge, 10.12, 3.89, 0.133, 0xc6ad89)
    box(11.49, 10.45, edge, 9.12, 0.293, 0.161, 0x846041)
    box(11.49, 10.318, edge, 9.12, 0.097, 0.172, 0xffebc0)
    box(
      12.65,
      11.55,
      edge - 0.081 * side,
      7.04,
      0.07,
      0.068,
      metal,
      0,
      0,
      'pipe',
    )
    for (let i = 0; i < 11; i++) {
      const x = 8.99 + 0.68 * i
      box(x, 11.09, edge - 0.08 * side, 0.048, 0.957, 0.036, metal)
      box(x, 13.77, edge - 0.16 * side, 0.075, 1.275, 0.23, wood)
      box(x, 13.12, edge - 0.153 * side, 0.11, 0.04, 0.22, glowing)
    }
  }
  // 傾斜の先で手すりを水平に戻す。
  for (const offset of [-1.64, 0, 1.64]) {
    box(16.43, 11.03, z + offset, 0.9, 1.02, 0.138, 0xa9beaf)
    box(16.43, 11.492, z + offset, 0.91, 0.104, 0.167, 0x342625, 0, 0, 'pipe')
    box(
      16.841,
      11.34,
      z + offset,
      0.36,
      0.17,
      0.414,
      0x342625,
      0,
      Math.PI / 2,
      'post',
    )
  }
  box(20.87, 12.51, z, 0.18, 4, 4.26, 0x916d4d)
  box(19.76, 13.12, z, 0.16, 0.55, 4.1, 0x811c39)
  sign('muji', 0, 19.661, 13.12, z, 3.59, 0.47, -1)
  for (let j = 0; j < 6; j++) {
    const y = 10.82 + j * 0.325
    box(20.26, y, z, 0.86, 0.035, 3.821, 0xc08f60)
    for (let i = -6; i <= 6; i++) {
      const h = 0.134 + 0.088 * Math.cos(i + j) ** 2
      box(
        20.13,
        y + 0.018 + h / 2,
        z + i * 0.287,
        0.37,
        h,
        0.253,
        i % 4 === 0 ? 0xc6a073 : 0xf6eadd,
      )
    }
  }
  for (const offset of [-1.56, 1.56]) {
    box(15.65, 14.4, z + offset, 9.32, 0.064, 0.113, glowing)
    for (let i = 0; i < 6; i++)
      box(
        11.64 + i * 1.52,
        14.392,
        z + offset * 0.49,
        0.18,
        0.084,
        0.18,
        glowing,
        0,
        0,
        'post',
      )
  }
  // 円形の照明は斜め下から見上げると幅の違う楕円が重なる。
  const light = new T.MeshBasicMaterial({ color: new T.Color(3.6, 2.79, 1.93) })
  for (const [i, r] of [1.73, 1.29, 0.87].entries()) {
    const ring = new T.Mesh(
      new T.RingGeometry(r - 0.128, r, 64).rotateX(Math.PI / 2),
      light,
    )
    ring.position.set(12.15, 13.73 - i * 0.11, z)
    scene.add(ring)
    for (const side of [-1, 1])
      box(
        12.15,
        14.076 - 0.055 * i,
        z + side * (r - 0.046),
        0.02,
        0.68 + 0.11 * i,
        0.023,
        metal,
      )
  }
}
