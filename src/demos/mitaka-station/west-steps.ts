import type { Box } from './boxes'
import { surface, handrailSteel } from './finishes'
import {
  footPost,
  centerRail,
  enclosed,
  flightSteps,
  landingSteps,
  landingDepth,
  railOpening,
  height,
  run,
  stairCount,
  stairLevel,
  stairDistance,
  westEnclosure,
  type Ramp,
} from './layout'
import type { Prints } from './west-print'
import type { Sign } from './signs'

const plaster = surface(0xe8e7df, 'stucco')
const steel = surface(0xc1bbaf, 'metal')
const black = surface(0x45433f, 'paving')
const yellow = surface(0xe5c34e, 'safety')
const white = surface(0xfffaef, 'opal')

export function westSteps(r: Ramp, box: Box, prints: Prints, sign: Sign) {
  const { length, thickness, lintel, beamAt, beamDepth } = westEnclosure
  const { top, z, width } = r
  const flight = flightSteps(r)
  const railZ = centerRail(r)
  const count = stairCount(r)
  const landing = landingSteps(r)
  const stone = surface(0xb1afa9, 'stepStone')
  const start = stairDistance(r, flight - 1),
    end = start + landingDepth(r)
  // 踊り場は一枚として敷き、通常の段鼻の代わりに敷石の継ぎ目だけ残す。
  for (let i = 0; i < count; i++) {
    const flat = i === flight - 1
    const a = stairDistance(r, i)
    const w = flat ? landingDepth(r) : stairDistance(r, i + 1) - a
    const x = top - a - w / 2
    const y = stairLevel(r, top - x)
    box(x, y / 2 - 0.1, z, w, y - 0.16, width, plaster)
    box(x, y - 0.06, z, w, 0.12, width, stone)
    for (const j of [-1, 0, 1])
      box(x, y + 0.0008, z + j, w, 0.0016, 0.005, black)
    if (flat) {
      for (const side of [-1, 1])
        box(x + (side * w) / 6, y + 0.001, z, 0.006, 0.002, width, black)
      i += landing - 1
    }
    const lip = x - w / 2
    box(lip + 0.048, y + 0.001, z, 0.09, 0.003, width - 0.19, black)
    for (const t of enclosed(r) ? [0.028, 0.065] : [0.048])
      box(
        lip + t,
        y + 0.003,
        z,
        enclosed(r) ? 0.022 : 0.039,
        0.003,
        width - 0.22,
        yellow,
      )
    for (const side of [-1, 1])
      box(x, y + 0.068, z + side * (width / 2 - 0.07), w, 0.17, 0.048, black)
  }
  if (railZ !== undefined) {
    for (const [a, b] of [
      [0, start],
      [start, (run - railOpening) / 2],
      [(run + railOpening) / 2, end],
      [end, run],
    ]) {
      const ya = stairLevel(r, a),
        yb = stairLevel(r, b)
      const length = Math.hypot(b - a, ya - yb)
      box(
        top - (a + b) / 2,
        (ya + yb) / 2 + 0.905,
        railZ,
        length + 0.01,
        0.048,
        0.048,
        handrailSteel,
        Math.atan2(ya - yb, b - a),
        0,
        'pipe',
      )
      const n = Math.ceil((b - a) / 1.42)
      for (let i = 0; i <= n; i++) {
        const s = a + (i * (b - a)) / n
        box(
          top - s,
          stairLevel(r, s) + 0.454,
          railZ,
          0.048,
          0.915,
          0.048,
          steel,
          0,
          0,
          'post',
        )
      }
    }
  }
  const beam = top - beamAt
  const cap = surface(0xbab7af, 'cap')
  for (const side of [-1, 1]) {
    const wall = z + (side * width) / 2
    const inside = wall - (side * thickness) / 2
    box(top - length / 2, height / 2, wall, length, height, thickness, plaster)
    box(top - length, height / 2, wall, 0.06, height, 0.134, steel)
    // 南の壁は吊り案内より高い。北側は囲い越しに売場を見通す。
    if ((enclosed(r) && side > 0) || (r.z < 0 && side < 0)) {
      box(
        top - beamAt / 2,
        8.77,
        wall,
        beamAt,
        3.38,
        0.098,
        surface(0xe3ded0, 'cladding'),
      )
      box(top + 0.035, 8.25, wall, 0.069, 4.5, 0.171, steel)
    }
    box(
      top - beamAt / 2,
      height - 0.032,
      inside - side * 0.012,
      beamAt,
      0.054,
      0.03,
      cap,
      0,
      0,
      'cap',
    )
    for (const [i, s] of [3.51, 4.84, 6.17, 8.56].entries()) {
      const y = stairLevel(r, s) + 1.72
      const edge = inside - side * 0.026
      box(top - s, y, edge, 0.83, 1.19, 0.045, steel)
      const frame = prints.face(top - s, edge - side * 0.024, side > 0 ? -1 : 1)
      frame(
        (['stair0', 'stair3', 'stair2', 'stair1'] as const)[
          (i + (side > 0 ? 2 : 0)) % 4
        ],
        0,
        y - height,
        0,
        0.777,
        1.13,
        1.18,
      )
    }
    const rail = inside - side * 0.129
    for (const [a, b] of [
      [0, start],
      [start, end],
      [end, run],
    ]) {
      const ya = stairLevel(r, a),
        yb = stairLevel(r, b)
      const x = top - (a + b) / 2
      const angle = Math.atan2(ya - yb, b - a)
      const span = Math.hypot(b - a, ya - yb)
      box(
        x,
        (ya + yb) / 2 + 0.892,
        rail,
        span + 0.012,
        0.048,
        0.048,
        handrailSteel,
        angle,
        0,
        'pipe',
      )
      if (a !== start) {
        const lightAt = a === 0 ? 3.75 : end + 0.46
        const y = stairLevel(r, lightAt) + (a === 0 ? 2.86 : 2.57)
        box(
          top - lightAt,
          y,
          inside - side * 0.042,
          1.56,
          0.146,
          0.084,
          steel,
          angle,
        )
        box(
          top - lightAt,
          y - 0.018,
          inside - side * 0.092,
          1.41,
          0.083,
          0.022,
          white,
          angle,
        )
      }
      for (let i = 0; i < Math.ceil((b - a) / 1.23); i++) {
        const s = a + 0.13 + (i * (b - a)) / Math.ceil((b - a) / 1.23)
        const h = stairLevel(r, s) + 0.797
        box(
          top - s,
          h,
          rail + side * 0.064,
          0.026,
          0.026,
          0.14,
          handrailSteel,
          0,
          0,
          'pipe',
        )
        box(top - s, h + 0.045, rail, 0.026, 0.096, 0.026, steel, 0, 0, 'post')
        box(
          top - s,
          h,
          inside - side * 0.01,
          0.077,
          0.077,
          0.023,
          steel,
          0,
          0,
          'pipe',
        )
      }
    }
    // 水平に延ばした先を半円で下へ返す。
    for (const d of [1, -1]) {
      const x = top - (d === 1 ? 0 : run) + d * 0.25,
        y = (d === 1 ? height : 0) + 0.892
      box(
        x - d * 0.125,
        y,
        rail,
        0.26,
        0.048,
        0.048,
        handrailSteel,
        0,
        0,
        'pipe',
      )
      for (let i = 0; i < 12; i++) {
        const a = ((i + 0.5) * Math.PI) / 12
        box(
          x + d * 0.068 * Math.sin(a),
          y - 0.068 + 0.068 * Math.cos(a),
          rail,
          0.022,
          0.048,
          0.048,
          handrailSteel,
          -d * a,
          0,
          'pipe',
        )
      }
      box(
        x - d * 0.037,
        y - 0.136,
        rail,
        0.08,
        0.048,
        0.048,
        handrailSteel,
        0,
        0,
        'pipe',
      )
      box(
        x - d * 0.075,
        y - 0.136,
        rail + side * 0.065,
        0.046,
        0.046,
        0.141,
        steel,
        0,
        0,
        'pipe',
      )
    }
    for (let j = 0; j <= 9; j++)
      box(
        top - length - j * 0.108,
        0.51,
        rail,
        0.027,
        1.02,
        0.028,
        steel,
        0,
        0,
        'post',
      )
  }
  box(beam, (5.61 + lintel) / 2, z, beamDepth, 5.61 - lintel, width, plaster)
  const front = beam + beamDepth / 2 + 0.024
  box(front, 5.99, z, 0.06, 2.15, width - 0.1, plaster)
  for (let i = -7; i <= 7; i++)
    box(front + 0.033, 5.47, z + i * 0.25, 0.009, 1.05, 0.005, 0xa29e92)
  for (let i = 0; i < 5; i++)
    box(front + 0.034, 5.03 + i * 0.216, z, 0.01, 0.005, width - 0.12, 0x99988c)
  sign('up-down', 0, front + 0.042, 5.43, z, 3.78, 0.5, 1)
  box(front + 0.056, 6.39, z, 0.108, 1.19, 3.66, surface(0x865635, 'wood'))
  prints.face(front + 0.113, z, 1)(
    'ride',
    0,
    6.39 - height,
    0,
    3.48,
    1.027,
    1.26,
    0,
    0,
    Math.PI / 2,
  )
  for (let i = 0; i < 9; i++)
    box(top + 0.37, 6.033, z + (i - 4) * 0.428, 0.52, 0.014, 0.422, 0xedbc47)
}

export function westLanding({ top, z }: Ramp, box: Box, prints: Prints) {
  // 囲い越しに見える物販の棚と案内台。遠景なので商品は色面で表す。
  box(-27.47, 7.54, 18.57, 0.58, 3.07, 7.46, 0x433934)
  box(-27.11, 9.4, 18.57, 0.84, 0.62, 7.5, surface(0xf3e5cc, 'wood'))
  box(-26.685, 9.073, 18.57, 0.06, 0.045, 7.5, white)
  for (let j = 0; j < 4; j++) {
    box(-27.135, 6.48 + j * 0.56, 18.6, 0.101, 0.04, 7.38, steel)
    const goods = [0xc7dced, 0xc59862, 0xf4e8c7, 0x83554c]
    for (let k = 0; k < 26; k++)
      box(
        -27.14,
        6.69 + j * 0.56,
        15.1 + k * 0.274,
        0.132,
        0.32,
        0.255,
        goods[(j + k * 7) % 4],
      )
  }
  box(-26.89, 7.38, 16.03, 0.38, 2.76, 1.36, 0x37363a)
  box(-26.68, 8.74, 16.03, 0.056, 0.358, 1.4, 0x263a58)
  for (let j = 0; j < 3; j++)
    box(
      -26.67,
      7.7 - j * 0.38,
      16.03,
      0.124,
      0.33,
      1.08,
      j === 0 ? 0x668a96 : 0xdcd5c6,
    )
  // 上りエスカレーターの背面に見える掲示枠。
  box(-22.91, 1.408, z, 0.054, 1.93, 1.1, steel)
  prints.face(-22.879, z, 1)(
    'stair3',
    0,
    1.408 - height,
    0,
    0.996,
    1.825,
    1,
    0,
    0,
    Math.PI / 2,
  )
  // ホームのゴム床と誘導線。奥の既設エスカレーターまでの空きは3m。
  box(top - run - 1.51, 0.005, z, 2.99, 0.01, 6.8, surface(0x444344, 'rubber'))
  box(top - run - 0.242, 0.017, z, 0.391, 0.015, 3.68, yellow)
  box(top - run - 1.34, 0.014, z, 0.316, 0.008, 7.64, yellow)
  for (const k of [-1, 1]) {
    box(top - run - 1.55, 0.013, z + 1.77 * k, 2.85, 0.006, 0.058, yellow)
    for (let i = 0; i < 5; i++)
      box(
        top - run - 0.63 - i * 0.46,
        0.014,
        z + 1.62 * k,
        0.042,
        0.008,
        0.286,
        yellow,
      )
  }
  box(footPost.x, 2.79, footPost.z, 0.388, 5.57, 0.388, plaster)
  for (let j = 0; j < 5; j++) {
    const y = 0.75 + j * 0.19
    box(footPost.x, y, footPost.z, 0.405, 0.19, 0.405, 0xf0ede3)
    for (const k of [-1, 1]) {
      box(
        footPost.x + k * 0.205,
        y,
        footPost.z,
        0.008,
        0.078,
        0.429,
        0xbc2736,
        0,
        0.29,
      )
      box(
        footPost.x,
        y,
        footPost.z + k * 0.205,
        0.429,
        0.078,
        0.008,
        0xbc2736,
        -0.29,
      )
    }
  }
}
