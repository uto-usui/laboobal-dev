import type { Box } from './boxes'
import { blocks, halfLength, height, islands } from './layout'
import type { Sign } from './signs'

const alloy = 0xaeb2ae
const enamel = 0xd1cdc1
const rubber = 0x28292b

function vending(box: Box, x: number, y: number, z: number) {
  box(x, y + 0.92, z, 1.21, 1.84, 0.77, 0xdcdcd8, 0, 0, 'round')
  box(x, y + 0.075, z, 1.15, 0.15, 0.8, rubber)
  box(x, y + 0.42, z, 0.87, 0.21, 0.82, rubber)
  box(x, y + 0.41, z, 0.78, 0.14, 0.83, 0x484b4e)
  box(x, y + 1.35, z, 1.12, 0.8, 0.795, 0x99a4ab)
  box(x + 0.44, y + 0.78, z, 0.19, 0.23, 0.9, 0x2c3136)
  box(x + 0.44, y + 0.82, z, 0.13, 0.02, 0.92, 0x79dbbe)
  box(x - 0.17, y + 0.77, z, 0.68, 0.21, 0.79, 0x356474)
  for (const s of [-1, 1]) {
    box(x, y + 1.768, z + s * 0.415, 1.1, 0.022, 0.087, 0xfffbed)
    for (const k of [-1, 1])
      box(x + k * 0.553, y + 1.36, z + s * 0.426, 0.034, 0.83, 0.144, alloy)
  }
  const labels = [0x4188aa, 0x699443, 0xc0472e, 0x9b7640, 0x235082, 0xecebdc]
  for (let j = 0; j < 3; j++) {
    const h = y + 1.06 + 0.26 * j
    box(x, h - 0.09, z, 1.12, 0.072, 0.86, alloy)
    for (let i = 0; i < 10; i++) {
      const at = x - 0.47 + i * 0.104
      for (const s of [-1, 1]) {
        const face = z + s * 0.429
        const color = labels[(j * 3 + Math.floor(i / 2)) % 6]
        const bottle = (i + j) % 3 !== 0
        box(
          at,
          h + 0.008,
          face,
          0.065,
          bottle ? 0.155 : 0.127,
          0.065,
          bottle ? 0xc7d4d4 : alloy,
          0,
          0,
          'post',
        )
        box(at, h + 0.008, face, 0.068, 0.085, 0.068, color, 0, 0, 'post')
        box(at, h + 0.021, face + s * 0.033, 0.036, 0.022, 0.006, 0xe5ddbf)
        if (bottle)
          box(
            at,
            h + 0.099,
            face,
            0.036,
            0.034,
            0.036,
            i % 2 ? 0xece9d8 : color,
            0,
            0,
            'post',
          )
        box(
          at,
          h - 0.095,
          z + s * 0.439,
          0.047,
          0.024,
          0.015,
          0x356174,
          0,
          0,
          'round',
        )
        box(at, h - 0.092, z + s * 0.45, 0.022, 0.006, 0.003, 0x5cffe9)
      }
    }
  }
}

function bench(box: Box, x: number, z: number) {
  for (const side of [-1, 1]) {
    box(x + side * 1.13, 0.215, z, 0.096, 0.43, 0.83, rubber)
    box(x, 0.39, z + side * 0.28, 3, 0.085, 0.09, alloy)
    for (let i = -2; i <= 2; i++) {
      box(
        x + i * 0.6,
        0.47,
        z + side * 0.27,
        0.56,
        0.09,
        0.53,
        0x5d797d,
        0,
        0,
        'round',
      )
      box(
        x + i * 0.6,
        0.757,
        z + side * 0.05,
        0.56,
        0.53,
        0.086,
        0x557376,
        0,
        side * 0.11,
        'round',
      )
      box(
        x + i * 0.6 + 0.28,
        0.568,
        z + side * 0.18,
        0.035,
        0.23,
        0.035,
        alloy,
        0,
        0,
        'post',
      )
      box(
        x + i * 0.6 + 0.28,
        0.69,
        z + side * 0.24,
        0.046,
        0.041,
        0.38,
        alloy,
        0,
        0,
        'pipe',
      )
      for (let k = -3; k <= 3; k++)
        box(
          x + i * 0.6 + 0.046 * k,
          0.771,
          z + side * 0.106,
          0.023,
          0.097,
          0.012,
          0x313f43,
          0,
          side * 0.11,
        )
    }
  }
}

export function fixtures(box: Box, sign: Sign) {
  for (const { x, z, kind, bottom } of blocks) {
    if (kind === 'bench') bench(box, x, z)
    if (kind === 'drinks') vending(box, x, bottom, z)
    if (kind === 'column' && bottom === 0) {
      box(x, 0.45, z, 0.52, 0.9, 0.61, 0x947b68, 0, 0, 'post')
      for (const side of [-1, 1]) {
        box(x + 0.18 * side, 3.72, z, 0.065, 0.62, 0.61, alloy)
        box(x, 3.68, z + side * 0.56, 0.14, 1.42, 0.13, enamel, 0, -side * 0.91)
        box(x - 0.185, 2.53, z + 0.3 * side, 0.051, 3.99, 0.053, 0x4b4c48)
        box(x, 1.91, z + 0.3 * side, 0.31, 1.45, 0.049, 0xece6d8)
        box(x, 1.17, z + 0.322 * side, 0.31, 0.085, 0.032, 0x466e5b)
      }
    }
  }
  for (const z of islands) {
    const end = halfLength(z)
    for (const s of [-1, 1]) {
      for (const x of [-84, -35, -4, 34, 68, 92]) {
        const at = z + s * 2.19
        box(x, 3.02, at, 0.15, 0.72, 1.83, 0x363738)
        for (const k of [-1, 1]) {
          box(
            x,
            Math.abs(x) < 36 ? 4.45 : 3.88,
            at + k * 0.68,
            0.045,
            Math.abs(x) < 36 ? 2.25 : 1.08,
            0.05,
            0x494c4c,
          )
          sign(s > 0 ? 'odd' : 'even', z, x + k * 0.08, 3.02, at, 1.78, 0.65, k)
        }
      }
      for (let x = -end + 8; x < end; x += 8) {
        if (x > -37 && x < 39) continue
        box(x, 4.08, z + s * 4.72, 0.12, 0.42, 0.16, enamel)
        for (let i = 0; i < 6; i++) {
          box(x + i * 0.28, 4.18, z + s * 1.84, 0.18, 0.06, 0.52, 0x42423f)
        }
      }
    }
  }
  // 改札を出た側のきっぷ売り場と案内。操作できる領域は改札まで。
  for (let i = -5; i < 6; i++) {
    const z = i * 1.24
    box(-36.81, height + 1.21, z, 1.21, 2.42, 1.19, 0xcac9c4)
    box(-36.15, height + 1.34, z, 0.13, 0.56, 0.88, rubber)
    box(-36.07, height + 1.34, z, 0.05, 0.41, 0.69, 0xa4c4ce)
    box(-36.11, height + 0.94, z, 0.43, 0.06, 0.99, alloy)
    box(-36.18, height + 0.72, z, 0.22, 0.1, 0.6, rubber)
    box(-36.11, height + 2.15, z, 0.24, 0.12, 1.19, 0x71aa7b)
  }
  box(-36.45, 8.87, 0, 0.95, 0.91, 14, 0x313636)
  sign('きっぷうりば    Tickets', 0, -35.95, 8.87, 0, 5, 0.87, 1)
  for (const side of [-1, 1]) {
    const z = side * 24.73
    for (const x of [-15, -10, -5, 6, 11, 16]) {
      box(x, 7.61, z, 3.2, 1.84, 0.085, alloy)
      sign(
        x > 0 ? 'poster' : 'season',
        side,
        x,
        7.61,
        z - side * 0.05,
        3.08,
        1.72,
        side > 0 ? 2 : 0,
      )
      box(x, 8.61, z - side * 0.14, 3.31, 0.08, 0.37, 0x535453)
      box(x, 8.55, z - side * 0.14, 3.05, 0.04, 0.21, 0xfffbed)
    }
  }
  for (const x of [-27, -22, -17, -12, -7, -2, 3, 8, 13, 18, 23]) {
    for (const z of [-14.3, 4.55, 15.4]) {
      box(x, 10.42, z, 1.14, 0.12, 0.66, 0x848781)
      for (let i = -4; i <= 4; i++)
        box(x, 10.35, z + 0.061 * i, 1.04, 0.025, 0.025, 0x363738)
    }
  }
  for (const z of [-10.21, 0.21]) {
    box(-7, 10.56, z, 28, 0.12, 0.17, 0x424545)
    for (let x = -20.5; x < 7; x += 1.4) {
      box(x, 10.91, z, 0.035, 0.71, 0.035, alloy)
    }
    box(-7, 11.25, z, 28, 0.043, 0.046, alloy)
  }
}
