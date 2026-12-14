import { northEnd, upperEntrance } from './amenities'
import type { Box } from './boxes'
import { surface, type Coating } from './finishes'
import {
  blocks,
  hall,
  height as floor,
  islands,
  westStair,
  eastStair,
  type Block,
} from './layout'
import type { Sign } from './signs'

const navy = 0x233443
const steel = surface(0x9b9c97, 'metal')
const cream = surface(0xe3e1db, 'panel')
const dark = 0x333943
const amber = 0xddb84b

function gates(b: Block, box: Box, sign: Sign) {
  const west = b.x === hall.west
  const length = west ? b.d : b.w
  const count = Math.round(length / 1.2)
  for (let i = 0; i <= count; i++) {
    const off = length * (i / count - 0.5)
    function part(
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      color: Coating,
    ) {
      if (west) box(b.x + x, floor + y, b.z + off + z, w, h, d, color)
      else box(b.x + off + z, floor + y, b.z - x, d, h, w, color)
    }
    part(0, 0.47, 0, 1.72, 0.9, 0.3, steel)
    part(0, 0.94, 0, 1.86, 0.12, 0.34, navy)
    part(0, 0.1, 0, 1.74, 0.2, 0.31, dark)
    part(0.86, 0.62, 0, 0.072, 0.68, 0.304, 0x84b943)
    part(0.9, 0.67, 0, 0.055, 0.34, 0.25, 0x1b1d20)
    part(0.93, 0.687, 0, 0.022, 0.206, 0.19, 0x061f1f)
    for (let j = 0; j < 6; j++) {
      part(
        0.944,
        0.745 - j * 0.011,
        0,
        0.004,
        0.012,
        0.019 + j * 0.022,
        0x5cffe9,
      )
    }
    part(0.944, 0.647, 0, 0.004, 0.085, 0.044, 0x5cffe9)
    part(0.933, 0.532, 0, 0.008, 0.008, 0.147, 0x849f92)
    part(0.915, 0.42, 0, 0.013, 0.062, 0.108, surface(0x9b9c97, 'metal'))
    part(0.922, 0.425, 0, 0.006, 0.027, 0.068, 0x252f31)
    part(0.88, 0.28, 0, 0.075, 0.11, 0.272, 0x1b1d20)
    part(0.656, 0.996, 0, 0.41, 0.038, 0.267, 0x0b1519)
    for (const s of [-1, 1]) {
      part(
        0.12,
        0.516,
        0.153 * s,
        1.25,
        0.61,
        0.011,
        surface(0xbfc4c1, 'metal'),
      )
      part(0.187, 0.792, 0.16 * s, 1.27, 0.021, 0.012, 0x323838)
      for (let j = 0; j < 3; j++)
        part(-0.5, 0.31 + j * 0.032, 0.16 * s, 0.24, 0.009, 0.015, 0x353c3e)
      part(0.831, 0.911, 0.159 * s, 0.099, 0.085, 0.016, 0x4aab70)
    }
    part(0.57, 1.02, 0, 0.243, 0.027, 0.217, 0x356299)
    part(0.57, 1.034, 0, 0.204, 0.008, 0.181, 0x67b7ff)
    part(0.57, 1.039, 0, 0.155, 0.004, 0.135, 0x377cb8)
    part(-0.48, 1.075, 0, 0.19, 0.16, 0.31, navy)
    if (i < count && !(west && (i === 2 || i === 9))) {
      const wing = (length / count - 0.3) / 2
      for (const s of [-1, 1])
        part(
          0.35,
          0.59,
          length / count / 2 + (s * wing) / 2,
          0.075,
          0.52,
          wing - 0.014,
          0x147640,
        )
    }
  }
  if (west) {
    box(-33, floor + 4.5, 0, 10, 0.3, 35, cream)
    for (const z of [-13, -8, 8, 13])
      box(-33, floor + 2.2, z, 0.8, 4.4, 0.8, steel)
    box(-27.8, floor + 3.26, 0, 0.32, 0.71, 11.9, 0xb7b3ab)
    box(-27.8, floor + 2.905, 0, 0.38, 0.053, 11.9, 0xfffbed)
    sign('south-exit', 0, -27.628, floor + 3.26, 2.975, 5.95, 0.65, 1)
    sign('north-exit', 0, -27.628, floor + 3.26, -2.975, 5.95, 0.65, 1)
  } else {
    box(0, floor + 3.19, 24.9, 4, 0.94, 0.24, 0x415238)
    sign('south-name', 0, 0, floor + 3.25, 24.765, 2.23, 0.52, 2)
    box(0, floor + 2.648, 24.9, 1.73, 0.3, 0.23, 0x353432)
    sign('atre-gate', 0, 0, floor + 2.648, 24.764, 1.63, 0.247, 2)
  }
}

export function concourse(box: Box, sign: Sign) {
  for (const b of blocks) {
    const { x, z, w, d, bottom, h } = b
    if (
      b.kind === 'drinks' ||
      b.kind === 'rack' ||
      b.kind === 'bench' ||
      b.kind === 'bins' ||
      b.kind === 'fire'
    )
      continue
    if (b.kind === 'support' || b.kind === 'amenity' || b.kind === 'shop')
      continue
    if (b.kind === 'gate') gates(b, box, sign)
    else if (b.kind === 'upper') upperEntrance(box, sign)
    else if (b.kind === 'lift') {
      box(x, h / 2, z, w, h, d, surface(0xd0ccc0, 'panel'))
      // 広い囲いと細いサッシを分け、掲示のない側も乳白のガラスで受ける。
      for (const side of [-1, 1]) {
        if (side > 0 && z <= 0) continue
        const face = z + side * (d / 2 + 0.012)
        box(
          x,
          floor + 1.56,
          face,
          w - 0.07,
          3.1,
          0.022,
          surface(0xb9c6b9, 'glass'),
        )
        for (const i of [-1, 0, 1])
          box(
            x + i * (w / 2 - 0.03),
            floor + 1.56,
            face + side * 0.017,
            0.047,
            3.12,
            0.048,
            steel,
          )
        box(x, floor + 0.076, face + side * 0.019, w, 0.152, 0.05, navy)
      }
      if (z <= 0) {
        // 横通路を北へ進むと、エレベーターの側面に発車標、下に掲示枠が見える。
        const front = z + d / 2
        box(
          x,
          floor + 1.56,
          front + 0.014,
          w,
          3.12,
          0.024,
          surface(0xb0b7ae, 'glass'),
        )
        for (const k of [-1, 1]) {
          box(
            x + k * 0.959,
            floor + 1.565,
            front + 0.029,
            0.081,
            3.13,
            0.064,
            steel,
          )
          box(
            x + k * 0.677,
            floor + 3.27,
            front + 0.051,
            0.026,
            2.17,
            0.051,
            dark,
          )
          box(
            x + k * 0.417,
            floor + 1.653,
            front + 0.054,
            0.828,
            1.039,
            0.043,
            steel,
          )
          box(
            x + k * 0.417,
            floor + 1.653,
            front + 0.079,
            0.773,
            0.976,
            0.02,
            0xf4f1da,
          )
          for (let i = 0; i < 4; i++) {
            const at = x + k * (0.109 + i * 0.206)
            box(
              at,
              floor + 0.994,
              front + 0.109,
              0.181,
              0.231,
              0.048,
              i % 2 ? 0xd7da83 : 0xe9e2d0,
            )
            box(
              at,
              floor + 1.062,
              front + 0.135,
              0.134,
              0.016,
              0.006,
              i % 2 ? 0x716854 : 0x496a48,
            )
            for (let j = 0; j < 3; j++)
              box(
                at,
                floor + 1.029 - 0.018 * j,
                front + 0.135,
                0.113,
                0.009,
                0.006,
                0x887867,
              )
            box(at, floor + 0.92, front + 0.152, 0.197, 0.094, 0.047, steel)
          }
        }
        box(x, floor + 0.07, front + 0.035, w, 0.14, 0.089, dark)
        box(x, floor + 2.53, front + 0.058, 1.789, 0.689, 0.074, 0x28252c)
        if (z === 0) {
          box(
            21.63,
            floor + 2.94,
            1.293,
            0.561,
            0.15,
            0.561,
            0x56362a,
            0,
            Math.PI / 2,
            'post',
          )
          box(21.63, floor + 3.73, 1.304, 0.028, 1.075, 0.038, dark)
        }
      }
      for (const base of [0, floor]) {
        for (const side of [-1, 1]) {
          const front = x + side * (w / 2 + 0.025)
          if (base === floor && side === 1 && z >= 0) {
            for (const k of [-1, 1]) {
              box(
                front,
                base + 1.59,
                z + 1.157 * k,
                0.111,
                3.16,
                0.075,
                0x9c876f,
              )
              box(
                front,
                base + 1.59 + 1.492 * k,
                z,
                0.115,
                0.102,
                2.28,
                0x9c876f,
              )
            }
            box(front + 0.048, base + 2.354, z, 0.068, 0.454, 2.268, 0x544136)
            sign('es-glass', z, front + 0.09, base + 2.354, z, 2.238, 0.412, 1)
            if (!z)
              sign(
                'lockers',
                0,
                front + 0.08,
                base + 2.031,
                z - 0.96,
                0.335,
                0.151,
                1,
              )
            continue
          }
          box(front, base + 1.2, z, 0.08, 2.4, 1.73, navy)
          for (const k of [-1, 1])
            box(
              front + side * 0.05,
              base + 1.1,
              z + k * 0.37,
              0.06,
              2.2,
              0.72,
              surface(0xbfc4c1, 'metal'),
            )
          box(
            front + side * 0.07,
            base + 1.15,
            z + 0.97,
            0.05,
            0.44,
            0.15,
            dark,
          )
          for (const k of [-1, 1]) {
            box(
              front + side * 0.087,
              base + 1.365,
              z + k * 0.347,
              0.032,
              0.965,
              0.143,
              0x2d393b,
            )
          }
          if (base === floor && z === 19)
            sign(
              'lift-local',
              0,
              front + side * 0.086,
              base + 2.475,
              z,
              1.78,
              0.453,
              side,
            )
        }
      }
      box(x - 1.25, 3.04, z, 0.28, 0.78, 2.82, navy)
      sign('landing', z, x - 1.4, 3.04, z, 2.72, 0.71, -1)
    } else {
      const column = b.kind === 'column'
      box(
        x,
        bottom + h / 2,
        z,
        w,
        h,
        d,
        column ? 0xd1cdc1 : cream,
        0,
        0,
        column ? 'post' : undefined,
      )
      box(x, bottom + 0.16, z, w + 0.055, 0.32, d + 0.055, navy)
      box(x, bottom + h - 0.24, z, w + 0.11, 0.48, d + 0.11, dark)
      if (column) {
        if (bottom === floor) box(x, 10.48, z, 0.55, 0.65, 0.74, steel)
        box(x, bottom + 2.38, z, w + 0.04, 0.13, d + 0.04, amber)
        box(x, bottom + 2.61, z, w + 0.03, 0.3, d + 0.03, navy)
      }
    }
  }
  box(-37.95, floor + 2.25, 0, 0.25, 4.5, 35, 0xa9987a)
  for (let z = -14; z <= 14; z += 2) {
    box(-37.7, floor + 1.55, z, 0.32, 3.1, 1.85, 0x576d75)
    box(-37.5, floor + 3.2, z, 0.34, 0.14, 2, 0xffde9a)
  }
  ceiling(box, sign)
  northEnd(box, sign)
  box(-23.51, floor + 0.012, -12.85, 0.317, 0.024, 15.72, amber)
  for (const delta of [-0.108, -0.036, 0.036, 0.108])
    box(-23.51 + delta, floor + 0.027, -12.85, 0.02, 0.008, 15.72, 0xe1bc56)
  function board(
    x: number,
    z: number,
    width: number,
    h: number,
    id: string,
    turn: number,
    line = 0,
    y = floor + 2.92,
    back?: string,
  ) {
    const horizontal = turn === 0 || turn === 2
    const color = 0x252528
    box(
      x,
      y,
      z,
      horizontal ? width + 0.087 : 0.129,
      h + 0.078,
      horizontal ? 0.129 : width + 0.087,
      color,
    )
    const cap = Math.abs(z + 5) < 5 && x > -21 && x < 7 ? 10.5 : 10.37
    for (const s of [-1, 1]) {
      const offset = s * width * 0.39
      box(
        x + (horizontal ? offset : 0),
        (y + cap) / 2,
        z + (horizontal ? 0 : offset),
        0.036,
        cap - y,
        0.036,
        0x403f39,
      )
      box(
        x + (horizontal ? offset : 0),
        y + h * 0.5 + 0.052,
        z + (horizontal ? 0 : offset),
        0.096,
        0.048,
        0.082,
        steel,
      )
    }
    sign(
      id,
      line,
      x + (horizontal ? 0 : turn * 0.071),
      y,
      z + (horizontal ? (turn === 0 ? 0.071 : -0.071) : 0),
      width,
      h,
      turn,
    )
    if (back) sign(back, line, x - turn * 0.071, y, z, width, h, -turn)
  }
  for (const z of islands) {
    board(westStair + 0.08, z, 3.18, 0.482, 'stairs-west', 1, z)
    board(eastStair - 0.09, z, 3.18, 0.482, 'stairs-east', -1, z)
    board(hall.east - 0.17, z, 2.83, 0.44, 'stairs-east', -1, z, floor + 2.59)
    for (const side of [-1, 1]) {
      const x = (side < 0 ? westStair : eastStair) + side * 8.44
      box(x, 5.14, z, 0.28, 1.02, 3.98, 0xc2beb4)
      sign('up-down', 0, x - side * 0.149, 4.91, z, 3.79, 0.474, -side)
    }
  }
  board(-8.25, 4.68, 3.76, 0.596, 'junction', -1, 0, 9.13)
  board(-24.1, -7.73, 1.82, 0.46, 'wc-arrow', 1)
  board(21.87, 6.05, 2.53, 0.442, 'cross-passage', 0)
  for (const z of [-10.19, 4.06]) {
    board(
      6.91,
      z,
      1.96,
      0.499,
      'to-platforms',
      -1,
      z,
      8.98,
      z < 0 ? 'exit-restroom' : undefined,
    )
    board(
      20.46,
      z,
      2.86,
      0.467,
      'end-passage',
      -1,
      z,
      8.84,
      z < 0 ? 'north-corner' : undefined,
    )
  }
  // 広場の縦の誘導線から北の店先を通り、東で各ホームのエレベーターへ分かれる。
  // 茶色の石張りより上に敷き、角と分岐だけを点状ブロックにする。
  const crossX = 21.34,
    aisleZ = -10.23
  function guide(x: number, z: number, length: number, across: boolean) {
    const n = Math.ceil(length / 0.32)
    const pitch = length / n
    for (let j = 0; j < n; j++) {
      const s = pitch * (j + 0.5 - n / 2)
      box(
        x + (across ? s : 0),
        floor + 0.012,
        z + (across ? 0 : s),
        across ? pitch - 0.004 : 0.325,
        0.018,
        across ? 0.325 : pitch - 0.004,
        amber,
      )
    }
    for (const side of [-0.108, -0.036, 0.036, 0.108])
      box(
        x + (across ? 0 : side),
        floor + 0.024,
        z + (across ? side : 0),
        across ? length : 0.021,
        0.006,
        across ? 0.021 : length,
        0xe9be4b,
      )
  }
  guide((crossX - 1) / 2, aisleZ, crossX + 1, true)
  guide(crossX, 0, 38, false)
  for (const z of islands) guide(crossX + 0.246, z, 0.492, true)
  for (const [x, z] of [
    [-1, aisleZ],
    [crossX, aisleZ],
    ...islands.map((z) => [crossX, z]),
  ]) {
    box(x, floor + 0.031, z, 0.622, 0.018, 0.622, 0xf3b437)
  }
  for (const z of [-5, 5]) {
    box(-25.5, floor + 0.008, z, 4, 0.016, 0.32, amber)
    for (const delta of [-0.108, -0.036, 0.036, 0.108])
      box(-25.5, floor + 0.019, z + delta, 4, 0.006, 0.022, 0xe1bc56)
  }
  for (const z of [-15.8, -5, 5, 15.8]) {
    box(-12.25, floor + 0.008, z, 22.5, 0.016, 0.32, amber)
    for (const delta of [-0.108, -0.036, 0.036, 0.108])
      box(-12.25, floor + 0.019, z + delta, 22.5, 0.006, 0.022, 0xe1bc56)
  }
  box(-1, floor + 0.013, 2.5, 0.33, 0.02, 43, amber)
  for (const z of [-15.8, -5, 5, 15.8])
    box(-1, floor + 0.027, z, 0.64, 0.02, 0.64, 0xf1a831)
  for (const z of islands) {
    box(-0.5, floor + 0.015, z, 14, 0.02, 0.32, amber)
    for (const x of [westStair + 0.5, -1, eastStair - 0.5])
      box(x, floor + 0.03, z, 0.64, 0.02, 0.64, 0xf1a831)
  }
}

// 主改札から見える吹き抜け。梁の下が案内板、上が季節の垂れ幕。
function ceiling(box: Box, sign: Sign) {
  for (const [x, z, w, d] of [
    [-24.5, -5, 7, 10],
    // 4階の踊り場の手前は床も照明も通さない。
    [11.5, -8, 9, 4],
    [11.5, -0.93, 9, 1.86],
    [21, -5, 10, 10],
    [-1, -17.5, 54, 15],
    [-1, 12.5, 54, 25],
  ]) {
    box(x, 10.6, z, w, 0.2, d, 0x969a98)
    for (let i = 0; i < w; i++)
      box(x - w / 2 + i, 10.48, z, 0.028, 0.035, d, 0x525662)
    for (let j = 2.5; j < d; j += 5) {
      const lane = z - d / 2 + j
      box(x, 10.37, lane, w, 0.26, 0.48, 0x354552)
      box(x, 10.21, lane, w, 0.08, 0.22, 0xf8efd3)
      if (j + 2.12 > d) continue
      for (let i = 2; i < w; i += 5) {
        box(x - w / 2 + i, 10.33, lane + 1.92, 3.6, 0.19, 0.38, 0x48505b)
        box(x - w / 2 + i, 10.22, lane + 1.92, 3.49, 0.04, 0.28, 0xffffeb)
      }
    }
  }
  box(-7, 14.6, -5, 28, 0.18, 10, 0xb49873)
  for (let i = 0; i < 40; i++)
    box(-7, 14.48, -10 + i / 4, 28, 0.03, 0.022, 0x4b4144)
  for (const z of [-10, 0]) {
    box(-7, 12.47, z, 28, 4.22, 0.22, 0x95b8c7)
    box(-7, 11.12, z, 28, 1.68, 0.32, 0xc2c7c7)
    box(-7, 11.35, z, 28, 0.27, 0.36, 0x507481)
    for (let i = 0; i <= 28; i++) box(i - 21, 12.47, z, 0.05, 4.2, 0.38, steel)
  }
  for (const x of [-21, 7]) {
    if (x < 0) box(x - 4, 12.45, -5, 0.22, 4.15, 10, 0x342e2c)
    else {
      box(11, 12.45, -8, 0.22, 4.15, 4, 0x674734)
      box(11, 12.45, -0.93, 0.22, 4.15, 1.86, 0x674734)
    }
    box(x + (x > 0 ? 2 : -2), 14.56, -5, 4.1, 0.1, 10, 0x4b4438)
    if (x > 0) {
      for (let i = -4; i <= 4; i++) {
        if (i >= -1 && i <= 3) continue
        box(8.3, 12.42, -5 + i, 0.17, 4.1, 0.075, 0x312d2a)
        box(9.13, 13.81, -5 + i, 0.22, 0.07, 0.22, 0xffce7b, 0, 0, 'post')
        box(7.11, 12.04, -5 + i, 0.053, 1.55, 0.055, 0x69675e)
      }
      box(7.1, 12.79, -5, 0.088, 0.054, 9.98, surface(0xaeb2ae, 'metal'))
    }
    box(x, 11.3, -5, 0.3, 0.54, 10, 0xe4d5bb)
  }
  for (const x of [-21, -14, -7, 0, 7]) {
    box(x, 10.45, -5, 0.15, 0.13, 10, cream)
    box(x, 12.46, -5, 0.16, 4, 0.15, cream)
    for (const s of [-1, 1]) {
      box(x, 11.97, -5 + 2.5 * s, 0.14, 0.12, 5.83, cream, 0, -s * 0.54)
      box(x, 14.31, -5 + 2.5 * s, 0.51, 0.11, 0.51, 0xfffbed, 0, 0, 'post')
      if (x < 7)
        box(x + 3.5, 11.7, -5 + 4.79 * s, 7.44, 0.12, 0.12, cream, s * 0.35)
    }
  }
  for (const s of [-1, 1]) {
    const z = -5 + s * 2.53
    box(-7, 12.63, z, 0.11, 0.1, 2.4, steel)
    for (const turn of [-1, 1])
      sign('season', s, -7 + turn * 0.02, 11.32, z, 2.3, 2.55, turn)
  }
}
