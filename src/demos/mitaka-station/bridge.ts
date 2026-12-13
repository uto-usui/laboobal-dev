import { CatmullRomCurve3, Vector3 } from 'three'
import type { Box } from './boxes'
import { islands } from './layout'

const start = -43,
  end = 37
const concrete = 0x6e6962
const beam = 0x494842
const duct = 0x97968d
const rubber = 0x2a292b

// 橋の下ではホームと列車の両方に同じ遮光を掛ける。入口には数mの半影が残る。
export const shadeGLSL = /* glsl */ `
  float covered(vec3 p){
    float entrance=smoothstep(${start - 3}.,${start + 6}.,p.x);
    float exitLight=1.-smoothstep(${end - 9}.,${end + 3}.,p.x);
    return entrance*exitLight*(1.-smoothstep(28.,32.,abs(p.z)))*(1.-smoothstep(5.35,6.,p.y));
  }
  float concourseShadow(vec3 p){
    float edge=abs(mod(p.z+9.5,19.)-9.5);
    float track=smoothstep(3.45,6.12,edge);
    return 1.-covered(p)*mix(.56,.84,track);
  }
`

function bridgeSide(box: Box, s: number) {
  const mid = (start + end) / 2,
    length = end - start
  const at = s * 29.23
  box(mid, 2.03, at, length, 6.39, 0.53, concrete)
  box(mid, 0.28, at - s * 0.36, length, 1.86, 0.32, 0x565451)
  box(mid, 1.35, at - s * 0.4, length, 0.17, 0.46, beam)
  for (let x = start + 1; x < end; x += 4.9) {
    box(x, 2.07, at - s * 0.52, 0.62, 6.52, 0.63, 0x44413c)
    box(x, 4.17, at - s * 0.67, 0.94, 1.45, 0.71, 0x4e4d47)
    box(x + 0.57, 1.91, at - s * 0.88, 0.106, 5.44, 0.106, duct, 0, 0, 'post')
    for (let i = 0; i < 5; i++)
      box(
        x + 0.57,
        i + 0.33,
        at - s * 0.88,
        0.17,
        0.059,
        0.17,
        rubber,
        0,
        0,
        'post',
      )
  }
  for (let i = 0; i < 7; i++) {
    const y = i < 4 ? 1.55 + i * 0.151 : 3.32 + (i - 4) * 0.195
    box(
      mid,
      y,
      at - s * 0.99,
      length,
      0.11,
      0.11,
      [rubber, beam, duct][i % 3],
      0,
      0,
      'pipe',
    )
  }
  for (const k of [-1, 1]) {
    const x = k > 0 ? end : start
    box(x + k * 5.4, 1.11, at, 11, 4.32, 0.38, 0x6e6c66)
    for (let i = 0; i < 4; i++)
      box(
        x + k * (i * 3 + 0.48),
        1.41,
        at - s * 0.31,
        0.42,
        5.02,
        0.58,
        0x585754,
      )
  }
}

// ケーブルの曲線を短い円柱でつなぎ、他の配管と同じ描画にまとめる。
function cable(box: Box, points: number[][], diameter: number, color: number) {
  const path = new CatmullRomCurve3(
    points.map(([x, y, z]) => new Vector3(x, y, z)),
  )
  const samples = path.getPoints(22)
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1],
      b = samples[i]
    const delta = b.clone().sub(a)
    const center = a.clone().lerp(b, 0.5)
    const tilt = Math.atan2(-delta.x, Math.hypot(delta.y, delta.z))
    box(
      center.x,
      center.y,
      center.z,
      diameter,
      delta.length() + diameter * 0.32,
      diameter,
      color,
      tilt,
      Math.atan2(delta.z, delta.y),
      'post',
    )
  }
}

function junction(box: Box, z: number, k: number) {
  const side = (d: number) => z + k * d
  const offset = k > 0 ? 0.12 : 0
  for (let i = 0; i < 3; i++) {
    const lane = side(0.33 + i * 0.143)
    const at = -4.93 + 0.21 * i + 3 * offset
    cable(
      box,
      [
        [at, 4.53, lane],
        [at + 0.26, 4.32, lane],
        [-3.95, 4.19 + 0.07 * i, lane],
        [-3.16, 4.33, side(0.47 + i * 0.117)],
        [-1.82, 4.05 + offset + 0.048 * i, side(0.59 + i * 0.111)],
        [-0.51, 4.21 + offset, side(0.46 + i * 0.113)],
        [-0.02, 4.04, side(0.55 + i * 0.112)],
        [0.145, 3.82, side(0.57 + i * 0.112)],
        [0.204, 3.28 + 0.07 * i, side(0.56 + i * 0.12)],
        [0.72, 3.1 + 0.07 * i, side(0.56 + i * 0.12)],
      ],
      i === 0 ? 0.061 : 0.045,
      [0x332e2a, 0x66655c, 0x393b3e][i],
    )
    box(at, 4.53, lane, 0.113, 0.134, 0.134, duct, 0, 0, 'pipe')
    box(
      0.176,
      3.63,
      side(0.57 + i * 0.112),
      0.086,
      0.071,
      0.084,
      0x999683,
      0,
      0,
      'post',
    )
  }
  for (const x of [-3.16, -0.51]) {
    box(x, 4.17, side(0.62), 0.08, 0.056, 0.82, duct)
    for (const d of [0.27, 0.97])
      box(x, 4.36, side(d), 0.044, 0.47, 0.042, beam)
  }
  cable(
    box,
    [
      [-3.15, 4.31, side(0.91)],
      [-2.53, 4.0, side(1.05)],
      [-1.83, 3.83, side(1.28)],
      [-1.17, 3.94, side(1.83)],
      [-0.78, 4.51, side(2.13)],
    ],
    0.039,
    rubber,
  )
  // 扉の縁、ラッチ、広告灯を固定する溝。面からわずかに離して影が残るようにする。
  box(0.146, 2.89, side(0.16), 0.048, 0.026, 0.32, beam)
  box(0.147, 3.24, side(0.322), 0.047, 1.78, 0.023, beam)
  box(0.108, 2.72, side(0.234), 0.074, 0.167, 0.051, 0x41443f)
  box(0.13, 3.06, side(0.15), 0.072, 0.116, 0.21, k > 0 ? 0xcaa555 : 0xd8d6c6)
  for (let j = 0; j < 3; j++)
    box(0.091, 3.09 - j * 0.027, side(0.15), 0.009, 0.012, 0.128, beam)
  box(0.044, 2.209, side(0.556), 0.088, 0.136, 1.085, 0x4d514e)
  box(-0.002, 2.127, side(0.556), 0.085, 0.042, 1.088, rubber)
  box(-0.009, 2.075, side(0.556), 0.056, 0.048, 1.044, 0x9b9c97)
  for (const d of [0.066, 1.028]) {
    box(0.013, 1.11, side(d), 0.052, 2.01, 0.045, beam)
    for (const y of [0.27, 1.82]) {
      box(-0.018, y, side(d), 0.045, 0.149, 0.051, duct)
      box(-0.045, y, side(d), 0.017, 0.024, 0.024, rubber, 0, 0, 'pipe')
    }
  }
}

export function bridge(box: Box) {
  // 線路上は張り出しを続け、階段やエスカレーターの上は開けておく。
  for (const [z, w] of [
    [-26.9, 5.8],
    [-9.5, 8.4],
    [9.5, 8.4],
    [26.9, 5.8],
  ]) {
    box(-3, 5.56, z, end - start, 0.67, w, concrete)
    box(-3, 5.19, z, end - start, 0.112, w, 0x59564f)
    for (let x = start; x <= end; x += 5) {
      box(x, 4.98, z, 0.41, 0.45, w, beam)
      box(x, 4.715, z, 0.63, 0.097, w, 0x383834)
      box(x, 5.21, z, 0.79, 0.065, w, 0x383834)
    }
    for (const s of [-1, 1]) {
      box(-3, 5.07, z + w * 0.452 * s, 80, 0.32, 0.22, beam)
      box(-3, 4.89, z + w * 0.452 * s, 80, 0.044, 0.42, 0x4d4d47)
      box(-3, 4.62, z + w * 0.445 * s, 80, 0.095, 0.095, rubber, 0, 0, 'pipe')
    }
  }
  for (const s of [-1, 1]) bridgeSide(box, s)
  for (const z of islands) {
    for (const [x, w] of [
      [-39.5, 7],
      [31.5, 11],
    ]) {
      for (const k of [-1, 1]) {
        box(x, 5.42, z + k * 3.48, w, 0.42, 3.72, concrete)
        box(x, 4.97, z + k * 4.43, w, 0.64, 0.42, beam)
      }
    }
    box(-39.5, 5.42, z, 7, 0.42, 3.48, concrete)
    // 番線標の奥に支えと機器を束ね、両脇を人が歩く。
    box(1.34, 2.73, z, 0.88, 5.45, 0.88, 0xc6c2b6, 0, 0, 'post')
    box(1.34, 0.43, z, 0.977, 0.86, 0.977, 0x867765, 0, 0, 'post')
    box(0.62, 2.36, z, 0.55, 4.74, 0.68, 0x878880)
    box(0.31, 3.32, z, 0.27, 1.98, 0.72, 0xb4b5a9)
    box(0.41, 2.29, z, 0.53, 0.115, 0.91, 0x4f524e)
    for (let i = 0; i < 8; i++)
      box(0.167, 3.79 - i * 0.045, z, 0.031, 0.019, 0.54, 0x57594f)
    for (const k of [-1, 1]) {
      junction(box, z, k)
      box(1.18, 3.13, z + k * 0.71, 0.48, 1.8, 0.28, 0x979b90)
      box(0.895, 3.26, z + k * 0.71, 0.113, 1.27, 0.31, 0xb1aca0)
      box(0.89, 2.47, z + k * 0.71, 0.119, 0.085, 0.31, 0x434545)
      // 梁の下で管を直角に曲げて機器箱の上へ引き込む。
      for (let pipe = 0; pipe < 3; pipe++) {
        const x = 0.705 + 0.116 * pipe
        const y = 4.21 + 0.146 * pipe
        const outer = z + k * (1.86 + 0.145 * pipe)
        const inner = z + k * (0.68 + 0.075 * pipe)
        const c = pipe === 0 ? rubber : duct
        box(x, 3.64, inner, 0.083, y - 3.88 + 0.81, 0.083, c, 0, 0, 'post')
        box(
          x,
          y - 0.144,
          inner + 0.117 * k,
          0.083,
          0.37,
          0.083,
          c,
          0,
          -k * 0.82,
          'post',
        )
        box(
          x,
          y,
          (inner + outer) / 2 + k * 0.079,
          0.083,
          0.083,
          Math.abs(outer - inner) - 0.16,
          c,
          0,
          0,
          'pipe',
        )
        box(x, y + 0.152, outer, 0.083, 0.44, 0.083, c, 0, -k * 0.68, 'post')
        box(
          x - 2.68,
          y + 0.303,
          outer + 0.11 * k,
          5.41,
          0.083,
          0.083,
          c,
          0,
          0,
          'pipe',
        )
      }
    }
    for (let i = -7; i <= 6; i++) {
      box(i, 5.03, z, 0.22, 0.73, 4.69, beam)
      box(i, 4.65, z, 0.3, 0.062, 4.71, duct)
    }
    for (const k of [-1, 1]) {
      box(-0.53, 4.29, z + k * 1.22, 14.4, 0.37, 0.44, 0x85877e)
      box(-0.53, 4.095, z + k * 1.22, 14.4, 0.052, 0.52, 0x5d605d)
      for (let x = -7; x < 7; x += 1.75) {
        box(x, 4.3, z + k * 1.22, 0.041, 0.428, 0.51, 0x484a44)
        box(x, 4.85, z + k * 1.51, 0.055, 1.48, 0.061, duct)
      }
      for (let i = 0; i < 3; i++)
        box(
          -0.45,
          4.53,
          z + k * (0.33 + i * 0.143),
          14.54,
          0.092,
          0.092,
          i === 0 ? duct : rubber,
          0,
          0,
          'pipe',
        )
      box(0.44, 1.092, z + k * 0.545, 0.62, 2.06, 1.02, 0x484b49)
      box(0.112, 1.1, z + k * 0.545, 0.068, 2.04, 1.009, 0x9da69f)
      box(0.057, 1.097, z + k * 0.545, 0.06, 1.958, 0.934, 0xe3e1db)
    }
    box(0.43, 2.21, z, 0.71, 0.159, 2.23, 0x5e615d)
  }
}
