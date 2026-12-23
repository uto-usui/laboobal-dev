import type { Box } from './boxes'
import { surface } from './finishes'
import {
  blocks,
  halfLength,
  height,
  islands,
  localBoards,
  eastDrinks,
  westDrinks,
  platformPart,
  westPlatform,
} from './layout'
import type { PlatformParts } from './platforms'
import type { Sign } from './signs'
import { leafletRack, vending } from './vending'

const alloy = surface(0xaeb2ae, 'metal')
const enamel = 0xd1cdc1
const rubber = 0x28292b

function bench(box: Box, x: number, z: number) {
  for (const side of [-1, 1]) {
    box(x + side * 1.13, 0.215, z, 0.096, 0.43, 0.83, rubber)
    box(x, 0.39, z + side * 0.28, 3, 0.085, 0.09, alloy, 0, 0, 'pipe')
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

function boardCases(box: Box) {
  const { x, y, z, offset, width } = localBoards
  const frame = 0x38393a
  box(x, y, z, 0.22, 0.59, 0.59, frame)
  box(x, 4.34, z, 0.055, 2.2, 0.055, frame)
  for (const side of [-1, 1]) {
    const center = z + side * offset
    box(x, y, center, 0.24, 0.79, width, frame)
    for (const s of [-1, 1]) {
      const mount = center + s * 0.93
      box(x, 4.42, mount, 0.047, 2.13, 0.042, frame)
      box(x, 3.38, mount, 0.146, 0.09, 0.11, alloy)
      box(x, 5.48, mount, 0.185, 0.13, 0.179, frame)
      box(x, y, center + s * (width / 2 - 0.015), 0.256, 0.79, 0.03, 0x55585b)
      box(
        x + s * 0.124,
        y - 0.364,
        center,
        0.022,
        0.026,
        width - 0.06,
        0x55585b,
      )
    }
  }
}

export function fixtures(
  box: Box,
  sign: Sign,
  ticket: Box,
  platform: PlatformParts,
) {
  boardCases(box)
  for (const b of blocks) {
    const part = platformPart(b) ? platform.box : box
    const { x, z, kind, bottom } = b
    if (kind === 'bench') bench(part, x, z)
    if (kind === 'drinks' && b !== westDrinks) vending(part, b)
    if (kind === 'rack') leafletRack(box, b)
    if (kind === 'column' && bottom === 0) {
      part(x, 0.45, z, 0.52, 0.9, 0.61, 0x947b68, 0, 0, 'post')
      for (const side of [-1, 1]) {
        part(x + 0.18 * side, 3.72, z, 0.065, 0.62, 0.61, alloy)
        part(
          x,
          3.68,
          z + side * 0.56,
          0.14,
          1.42,
          0.13,
          enamel,
          0,
          -side * 0.91,
        )
        part(x - 0.185, 2.53, z + 0.3 * side, 0.051, 3.99, 0.053, 0x4b4c48)
        part(x, 1.91, z + 0.3 * side, 0.31, 1.45, 0.049, 0xece6d8)
        part(x, 1.17, z + 0.322 * side, 0.31, 0.085, 0.032, 0x466e5b)
      }
    }
  }
  for (const z of islands) {
    const end = halfLength(z)
    const local = z === 19
    // 東側はエスカレーターの斜めの覆いより手前に出し、両側から数字が見えるようにする。
    for (const s of [-1, 1]) {
      for (const x of [-84, -35, -4, local ? eastDrinks.x : 34, 68, 92]) {
        const west = x < -36 && westPlatform(z)
        const hung = west ? platform.box : box
        const notice = west ? platform.sign : sign
        const at = z + s * (local ? 2.47 : 2.19)
        hung(
          x,
          3.02,
          at,
          0.15,
          local ? 0.86 : 0.72,
          1.83,
          local ? 0x5b5147 : 0x363738,
        )
        for (const k of [-1, 1]) {
          hung(
            x,
            Math.abs(x) < 36 ? 4.45 : 3.88,
            at + k * 0.68,
            0.045,
            Math.abs(x) < 36 ? 2.25 : 1.08,
            0.05,
            0x494c4c,
          )
          const id = s > 0 ? 'odd' : 'even'
          notice(
            local && k > 0 ? `${id}-back` : id,
            z,
            x + k * 0.08,
            3.02,
            at,
            1.78,
            local ? 0.8 : 0.65,
            k,
          )
          if (local) {
            box(x, 2.599, at + k * 0.89, 0.187, 0.036, 0.052, alloy)
            box(x, 3.47, at + k * 0.68, 0.124, 0.069, 0.109, alloy)
          }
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
    ticket(-36.81, height + 1.21, z, 1.21, 2.42, 1.19, 0xcac9c4)
    ticket(-36.15, height + 1.34, z, 0.13, 0.56, 0.88, rubber)
    ticket(-36.07, height + 1.34, z, 0.05, 0.41, 0.69, 0xa4c4ce)
    ticket(-36.11, height + 0.94, z, 0.43, 0.06, 0.99, alloy)
    ticket(-36.18, height + 0.72, z, 0.22, 0.1, 0.6, rubber)
    ticket(-36.11, height + 2.15, z, 0.24, 0.12, 1.19, 0x71aa7b)
  }
  ticket(-36.45, 8.87, 0, 0.95, 0.91, 14, 0x313636)
  for (const side of [-1, 1]) {
    const z = side * 24.73
    for (const x of [-15, -10, -5, 6, 11, 16]) {
      // 北のロッカー背面と南の客席は窓が続く。
      if (x === -5 || x === -10) continue
      box(x, 7.61, z, 3.2, 1.84, 0.085, alloy)
      box(x, 8.61, z - side * 0.14, 3.31, 0.08, 0.37, 0x535453)
      box(x, 8.55, z - side * 0.14, 3.05, 0.04, 0.21, 0xfffbed)
    }
  }
  for (const x of [-27, -22, -17, -12, -7, -2, 3, 8, 13, 18, 23]) {
    for (const z of [-14.3, 4.55, 15.4]) {
      if (z === 4.55 && x >= -3.8 && x < 11) continue
      box(x, 10.42, z, 1.14, 0.12, 0.66, 0x848781)
      for (let i = -4; i <= 4; i++)
        box(x, 10.35, z + 0.061 * i, 1.04, 0.025, 0.025, 0x363738)
    }
  }
}
