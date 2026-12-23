import { boards } from './concourse'
import type { Box } from './boxes'
import { surface, handrailSteel } from './finishes'
import {
  eastStair,
  hasLanding,
  height,
  openingLength,
  run,
  type Ramp,
} from './layout'
import type { posterBatch } from './posters'
import type { Sign } from './signs'
import type { Prints } from './west-print'
import { westSteps } from './west-steps'

const steel = surface(0x4c606e, 'metal')
const trim = 0xe1ded2
const cladding = surface(0xcac5ba, 'panel')
const stone = surface(0xaaa6a0, 'stone')
const black = 0x333437

// 3・4番線の東階段は囲いと案内だけが吹き抜けのモデルに含まれる。
export function inAtrium(r: Ramp) {
  return r.top === eastStair && r.z === 0
}

export function stairEntrance(
  r: Ramp,
  box: Box,
  sign: Sign,
  poster: ReturnType<typeof posterBatch>,
) {
  const { top, z, sign: side } = r
  const west = side < 0
  const board = boards(box, sign)
  board(
    top - side * (west ? 0.08 : 0.09),
    z,
    west && z === 19 ? 2.91 : 3.18,
    0.482,
    west ? 'stairs-west' : 'stairs-east',
    -side,
    z,
  )
  if (!hasLanding(r)) {
    const x = top + side * 8.44
    box(x, 5.14, z, 0.28, 1.02, 3.98, 0xc2beb4)
    sign('up-down', 0, x - side * 0.149, 4.91, z, 3.79, 0.474, -side)
  }
  if (!inAtrium(r))
    box(top - side * 0.5, height + 0.03, z, 0.64, 0.02, 0.64, 0xf1a831)
  const inset = openingLength(r)
  if (inset > 0) {
    for (const side of [-1, 1]) {
      const z = r.z + (side * r.width) / 2
      box(
        r.top + (r.sign * inset) / 2,
        height + 0.53,
        z,
        inset,
        1.06,
        0.1,
        hasLanding(r) ? surface(0xe5e4da, 'stucco') : trim,
      )
      box(
        r.top + (r.sign * inset) / 2,
        height + 1.09,
        z,
        inset,
        0.14,
        0.176,
        surface(0xaeb2ae, 'cap'),
        0,
        0,
        'cap',
      )
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < inset / 2; i++) {
        const x = r.top + r.sign * (1 + 2 * i)
        const z = r.z + side * (r.width / 2 + 0.055)
        box(x, height + 0.54, z, 1.96, 0.96, 0.04, steel)
        poster(
          side > 0 ? 5 - i : i,
          x,
          height + 0.54,
          z + side * 0.024,
          1.84,
          0.85,
          side > 0 ? 0 : 2,
        )
      }
    }
    const end = r.top + r.sign * inset
    box(end, height + 0.53, r.z, 0.14, 1.06, r.width, trim)
    box(
      end,
      height + 1.09,
      r.z,
      0.172,
      0.14,
      r.width,
      surface(0xaeb2ae, 'cap'),
      0,
      0,
      'cap',
    )
  }
}

export function stairFlight(r: Ramp, box: Box, prints: Prints, sign: Sign) {
  if (hasLanding(r)) {
    westSteps(r, box, prints, sign)
    return
  }
  const steps = 36
  for (let i = 0; i < steps; i++) {
    const s = (i + 0.5) / steps
    const x = r.top + r.sign * run * s
    const y = height * (1 - s)
    box(
      x,
      (y - 0.24) / 2 - 0.03,
      r.z,
      run / steps,
      Math.max(0.04, y - 0.18),
      r.width,
      cladding,
    )
    box(x, y - 0.12, r.z, run / steps, 0.24, r.width, stone)
    box(x + r.sign * 0.145, y, r.z, 0.042, 0.014, r.width - 0.08, 0xe0bf55)
  }
  for (const side of [-1, 1]) {
    const z = r.z + side * (r.width / 2 - 0.05)
    for (let i = 0; i <= 8; i++) {
      const s = i / 8
      box(
        r.top + run * r.sign * s,
        height * (1 - s) + 0.423,
        z,
        0.053,
        0.91,
        0.053,
        steel,
        0,
        0,
        'post',
      )
    }
  }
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
        box(x, y - 0.047, z, 0.028, 0.074, 0.028, handrailSteel, 0, 0, 'post')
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
}
