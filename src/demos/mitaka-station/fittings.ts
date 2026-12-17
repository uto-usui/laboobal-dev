import type { Box } from './boxes'
import { surface } from './finishes'
import type { Label } from './lettering'
import {
  blocks,
  hasLanding,
  halfWidth,
  height,
  islands,
  ramps,
  westDrinks,
  westPlatform,
  platformPart,
} from './layout'

const steel = surface(0xaeb2ae, 'metal')
const dark = 0x26292b

function recycling(box: Box, label: Label, x: number, y: number, z: number) {
  for (let i = 0; i < 3; i++) {
    const at = x + (i - 1) * 0.45
    box(at, y + 0.51, z, 0.444, 1.01, 0.51, 0x868f8d)
    box(at, y + 0.57, z, 0.406, 0.45, 0.52, 0x556063)
    box(at, y + 0.12, z, 0.43, 0.22, 0.52, dark)
    box(at, y + 0.92, z, 0.455, 0.18, 0.57, steel)
    for (const s of [-1, 1]) {
      box(at, y + 0.86, z + s * 0.231, 0.38, 0.115, 0.142, 0x292e33)
      box(at, y + 0.858, z + s * 0.299, 0.32, 0.08, 0.032, 0x0d1315)
      label(
        'waste',
        i,
        at,
        y + 0.689,
        z + s * 0.265,
        0.38,
        0.113,
        s > 0 ? 0 : 2,
      )
    }
    box(at, y + 1.021, z, 0.274, 0.025, 0.176, 0x151d21)
  }
}

function fireCabinet(box: Box, label: Label, x: number, y: number, z: number) {
  box(x, y + 0.44, z, 0.418, 0.86, 0.32, 0x823029)
  for (const s of [-1, 1]) {
    box(x, y + 0.46, z + s * 0.158, 0.355, 0.72, 0.04, 0x302729)
    box(x, y + 0.392, z + s * 0.163, 0.179, 0.551, 0.096, 0xbd2119)
    box(x, y + 0.386, z + s * 0.215, 0.171, 0.135, 0.016, 0xe8debb)
    box(x, y + 0.705, z + s * 0.174, 0.063, 0.106, 0.046, dark)
    box(x + 0.043, y + 0.742, z + s * 0.183, 0.147, 0.036, 0.04, dark)
    box(x - 0.123, y + 0.529, z + s * 0.187, 0.029, 0.313, 0.04, dark, 0.14)
    box(x, y + 1.139, z + s * 0.16, 0.044, 0.59, 0.038, steel)
    box(x, y + 1.466, z + s * 0.17, 0.511, 0.224, 0.051, 0xd7d4c9)
    label('fire', 0, x, y + 1.466, z + s * 0.199, 0.485, 0.188, s > 0 ? 0 : 2)
  }
}

// 車体中心から普通車と2階建ての扉の位置を求め、乗車列が戸袋を向かないようにする。
type Ground = { box: Box; label: Label }
function boarding(
  box: Box,
  label: Label,
  z: number,
  s: number,
  platform: Ground,
) {
  const local = z === 19
  const count = local ? 10 : 12
  const edge = z + s * halfWidth
  for (let car = 1; car <= count; car++) {
    const centre = (count + 1 - 2 * car) * 10
    const deck = !local && (car === 4 || car === 5)
    const cab = car === 1 || car === count
    const orientation = car === count ? -1 : 1
    const doors = deck ? [-7.32, 7.32] : [-6.75, -2.25, 2.25, 6.75]
    for (const offset of doors) {
      const x = centre + orientation * (offset - (cab ? 0.41 : 0))
      const west = x < -36 && westPlatform(z)
      const stripe = west ? platform.box : box
      const arrow = west ? platform.label : label
      const color = deck ? 0x268366 : x < 0 ? 0xab365c : 0x367999
      for (const k of [-1, 1]) {
        stripe(x + 0.56 * k, 0.004, edge - 1.89 * s, 0.044, 0.007, 1.83, color)
        stripe(x + 0.41 * k, 0.004, edge - 2.795 * s, 0.34, 0.008, 0.047, color)
      }
      const facing = s > 0 ? 2 : 0
      stripe(x, 0.006, edge - 1.265 * s, 1.12, 0.012, 0.36, color)
      arrow(
        'car',
        car + (local ? 100 : 0),
        x,
        0.013,
        edge - 1.265 * s,
        1.016,
        0.294,
        facing,
        true,
      )
      arrow('queue', 0, x, 0.008, edge - 2.43 * s, 0.74, 0.202, facing, true)
    }
  }
}

export function fittings(
  box: Box,
  label: Label,
  ticket: Box,
  gateLabel: Label,
  platform: Ground,
) {
  for (const b of blocks) {
    const part = platformPart(b) ? platform.box : box
    const mark = platformPart(b) ? platform.label : label
    const { x, z, bottom: y } = b
    switch (b.kind) {
      case 'bins':
        recycling(part, mark, x, y, z)
        break
      case 'fire':
        fireCabinet(part, mark, x, y, z)
        break
      case 'drinks':
        if (b !== westDrinks) mark.drinks(b)
        break
      case 'column':
        if (y > 0) break
        for (const s of [-1, 1]) {
          const number = y === 0 ? Math.round(x / 8) + 16 : z < 0 ? 1 : 2
          mark(
            'pillar',
            number,
            x + s * (b.w / 2 + 0.022),
            y + 2.613,
            z,
            b.d * 0.91,
            0.207,
            s,
          )
          if (y === 0)
            mark(
              'name',
              0,
              x,
              1.92,
              z + s * 0.326,
              0.285,
              1.38,
              s > 0 ? 0 : 2,
              false,
              true,
            )
        }
        break
      case 'lift':
        for (const s of [-1, 1]) {
          const front = z + s * (b.d / 2 + 0.025)
          part(x, 1.52, front, 1.56, 0.78, 0.046, dark)
          mark(
            'network',
            0,
            x,
            1.66,
            front + s * 0.027,
            1.48,
            0.435,
            s > 0 ? 0 : 2,
          )
          mark(
            'notice',
            0,
            x,
            1.267,
            front + s * 0.027,
            1.48,
            0.191,
            s > 0 ? 0 : 2,
          )
        }
        break
    }
  }
  for (const z of islands) {
    for (const s of [-1, 1]) boarding(box, label, z, s, platform)
    for (const x of [-76, -50, -29, 31, 50, 77]) {
      const grate = x < -36 && westPlatform(z) ? platform.box : box
      for (const side of [-1, 1]) {
        const u = z + side * 3.65
        grate(x, 0.003, u, 0.854, 0.006, 0.42, 0x4b4743)
        grate(x, 0.007, u, 0.808, 0.007, 0.387, steel)
        grate(x, 0.012, u, 0.74, 0.006, 0.318, 0x656764)
        for (let i = -3; i < 4; i++)
          grate(x + 0.09 * i, 0.017, u, 0.018, 0.004, 0.22, 0x414246)
      }
    }
  }
  for (const r of ramps) {
    const side = r.sign === 1 ? -1 : 1
    if (!r.belt) {
      if (!hasLanding(r))
        label(
          'warn',
          0,
          r.top - r.sign * 0.97,
          height + 0.022,
          r.z,
          1.53,
          0.281,
          side,
          true,
        )
      if (!hasLanding(r) || r.z === 19)
        label(
          'way',
          0,
          r.top + r.sign * 12.77,
          0.019,
          r.z,
          1.15,
          0.33,
          -side,
          true,
        )
      for (const s of [-1, 1]) {
        const front = r.z + s * 2.09
        box(r.top + 5.1 * r.sign, 1.65, front, 2.78, 0.72, 0.1, steel)
        label(
          'notice',
          0,
          r.top + 5.1 * r.sign,
          1.65,
          front + s * 0.059,
          2.71,
          0.63,
          s > 0 ? 0 : 2,
        )
      }
    }
  }
  for (let j = -5; j <= 5; j++)
    gateLabel('ticket', 0, -36.037, height + 1.34, j * 1.24, 0.67, 0.386, 1)
  gateLabel('network', 0, -36.11, height + 2.87, -4.88, 3.72, 0.81, 1)
  gateLabel('network', 0, -36.11, height + 2.87, 4.88, 3.72, 0.81, 1)
  for (const s of [-1, 1]) {
    ticket(-25.34, height + 0.006, 2.55 * s, 1.58, 0.012, 0.92, 0xd6b83f)
    gateLabel('way', 0, -25.34, height + 0.015, 2.55 * s, 1.4, 0.77, 1, true)
    for (const x of [-21, -8, 4, 18]) {
      box(x, height + 0.003, s * 11.12, 0.924, 0.006, 0.62, 0x57544f)
      box(x, height + 0.007, s * 11.12, 0.887, 0.006, 0.585, 0xa19d97)
      for (const k of [-1, 1])
        box(
          x + 0.349 * k,
          height + 0.014,
          s * 11.12,
          0.071,
          0.011,
          0.064,
          0x464440,
        )
    }
  }
}
