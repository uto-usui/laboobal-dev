import { northEnd } from './amenities'
import { entrance } from './atrium-layout'
import type { Box } from './boxes'
import { surface, type Coating } from './finishes'
import {
  blocks,
  hall,
  eastLimit,
  height as floor,
  islands,
  eastStair,
  gatePitch,
  platformPart,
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
  const length = west ? gatePitch * 14 : b.w
  const count = west ? 14 : Math.round(length / 1.2)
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
      else box(b.x + off + z, floor + y, b.z + 8.36 - x, d, h, w, color)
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
    if (i < count && !(west && (i === 2 || i === 11))) {
      const wing = (length / count - 0.3) / 2
      for (const s of [-1, 1])
        part(
          west ? 0 : 0.35,
          west ? 0.57 : 0.59,
          length / count / 2 + (s * wing) / 2,
          0.075,
          west ? 0.315 : 0.52,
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
    // 南の改札機は入口から奥へ下がる。通行は従来どおり商業施設の境まで。
    box(0, floor + 2.548, 30.49, 3.12, 0.351, 0.23, 0x962732)
    sign('atre-gate', 0, 0, floor + 2.548, 30.365, 3.04, 0.31, 2)
  }
}

export function boards(box: Box, sign: Sign) {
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
  return board
}

export function concourse(
  box: Box,
  sign: Sign,
  light: Box,
  stairs: Box,
  ticket: Box,
  gateSign: Sign,
  platform: Box,
  eastBase: { box: Box; sign: Sign },
) {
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
    if (platformPart(b)) {
      // 待合室などは、細かい形が来ない場合も歩ける通路の境を見せる。
      if (b.kind === 'amenity') {
        platform(x, bottom + h * 0.5, z, w, h, d, 0xd5d2c9)
        platform(x, bottom + h - 0.228, z, w + 0.06, 0.228, d + 0.06, 0xd47435)
        for (const k of [-1, 1])
          platform(
            x,
            bottom + h * 0.52,
            z + k * d * 0.5,
            w - 0.11,
            h * 0.65,
            0.041,
            0x668087,
          )
      }
      if (b.kind === 'column')
        platform(
          x,
          bottom + h * 0.5,
          z,
          w,
          h,
          d,
          0xe1dcca,
          0,
          0,
          x === -40 ? 'post' : undefined,
        )
      continue
    }
    if (b.kind === 'support' || b.kind === 'amenity' || b.kind === 'shop')
      continue
    if (b.kind === 'gate') {
      if (x === hall.west) gates(b, ticket, gateSign)
      else gates(b, box, sign)
    } else if (b.kind === 'wall' && x === hall.west) {
      // 北の係員室と南の案内板の正面に、仮の壁を残さない。
      const side = Math.sign(z)
      const end = side < 0 ? 10.75 : 9
      box(
        x,
        bottom + h / 2,
        (side * (hall.south + end)) / 2,
        w,
        h,
        hall.south - end,
        cream,
      )
      ticket(x, bottom + h / 2, (side * (7 + end)) / 2, w, h, end - 7, cream)
    } else if (
      b.kind === 'wall' &&
      z === hall.south &&
      x > 0 &&
      x < hall.east
    ) {
      // 東通路の突き当たりにあるガラスの部分だけを差し替える。
      const cut = 19.12,
        start = x - w / 2,
        end = x + w / 2
      box((start + cut) / 2, bottom + h / 2, z, cut - start, h, d, cream)
      eastBase.box((cut + end) / 2, bottom + h / 2, z, end - cut, h, d, cream)
    } else if (b.kind === 'wall' && z === hall.south && x > hall.east) {
      eastBase.box(x, bottom + h / 2, z, w, h, d, cream)
    } else if (b.kind === 'upper' || b.kind === 'lift') continue
    else {
      const column = b.kind === 'column'
      const temporary = column && bottom === floor
      if (temporary) {
        light(x, bottom + h / 2, z, w, h, d, 0xd1cdc1)
        stairs(x, 10.48, z, 0.55, 0.65, 0.74, steel)
      }
      const part = temporary ? stairs : box
      part(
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
      part(x, bottom + 0.16, z, w + 0.055, 0.32, d + 0.055, navy)
      part(x, bottom + h - 0.24, z, w + 0.11, 0.48, d + 0.11, dark)
      if (column) {
        part(x, bottom + 2.38, z, w + 0.04, 0.13, d + 0.04, amber)
        part(x, bottom + 2.61, z, w + 0.03, 0.3, d + 0.03, navy)
      }
    }
  }
  ticket(-37.95, floor + 2.25, 0, 0.25, 4.5, 35, 0xa9987a)
  for (let z = -14; z <= 14; z += 2) {
    ticket(-37.7, floor + 1.55, z, 0.32, 3.1, 1.85, 0x576d75)
    ticket(-37.5, floor + 3.2, z, 0.34, 0.14, 2, 0xffde9a)
  }
  ceiling(box, light, stairs)
  northEnd(box, sign)
  box(-23.51, floor + 0.012, -12.85, 0.317, 0.024, 15.72, amber)
  for (const delta of [-0.108, -0.036, 0.036, 0.108])
    box(-23.51 + delta, floor + 0.027, -12.85, 0.02, 0.008, 15.72, 0xe1bc56)
  const board = boards(box, sign)
  const wallSign = boards(eastBase.box, eastBase.sign)
  for (const z of islands) {
    const east = eastLimit(z)

    wallSign(east - 0.92, z, 2.29, 0.414, 'stairs-east', -1, z, floor + 2.693)
    eastBase.box(east - 0.42, floor + 2.69, z, 0.68, 0.68, 2.85, cream)
    for (const side of [-1, 1]) {
      eastBase.box(
        east - 0.45,
        floor + 1.52,
        z + side * 1.33,
        0.7,
        3.04,
        0.46,
        cream,
      )
      eastBase.box(
        east - 0.45,
        floor + 0.06,
        z + side * 1.33,
        0.72,
        0.12,
        0.475,
        steel,
      )
      eastBase.box(
        east + 1.38,
        floor + 1.18,
        z + side * 1.12,
        3.15,
        2.48,
        0.05,
        0x9faeba,
      )
    }
    eastBase.box(east - 1.13, floor + 0.012, z, 0.31, 0.018, 2.21, amber)
  }
  board(1.354, 22.79, 1.85, 0.518, 'stairs-east', -1, 19, floor + 2.961)
  board(-4.97, 4.68, 3.76, 0.596, 'junction', -1, 0, 9.13)
  board(-24.1, -7.73, 1.82, 0.46, 'wc-arrow', 1)
  wallSign(21.87, 6.05, 2.53, 0.442, 'cross-passage', 0, 0, 8.68)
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
    wallSign(
      z < 0 ? 20.51 : 20.46,
      z < 0 ? -9.62 : z,
      z < 0 ? 3.35 : 2.86,
      z < 0 ? 0.438 : 0.467,
      'end-passage',
      -1,
      z,
      z < 0 ? 8.781 : 8.72,
      z < 0 ? 'north-corner' : undefined,
    )
  }
  // 広場の縦の誘導線から北の店先を通り、東で各ホームのエレベーターへ分かれる。
  // 茶色の石張りより上に敷き、角と分岐だけを点状ブロックにする。
  const crossX = 21.211,
    northX = 20.305,
    turnZ = -(40 * 19) / 63,
    aisleZ = -10.23
  function guide(
    x: number,
    z: number,
    length: number,
    across: boolean,
    part: Box = box,
  ) {
    const n = Math.ceil(length / 0.32)
    const pitch = length / n
    for (let j = 0; j < n; j++) {
      const s = pitch * (j + 0.5 - n / 2)
      part(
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
      part(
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
  // スーパーの手前で線が折れ、北側だけはガラスの壁に沿う。
  guide(crossX, (19 + turnZ) / 2, 19 - turnZ, false, eastBase.box)
  guide(northX, (-19 + turnZ) / 2, 19 + turnZ, false, eastBase.box)
  guide((crossX + northX) / 2, turnZ, crossX - northX, true, eastBase.box)
  for (const z of islands) {
    const x = z < 0 ? northX : crossX
    const length = crossX - x + 0.573
    guide(x + length / 2, z, length, true, eastBase.box)
    eastBase.box(x, floor + 0.031, z, 0.43, 0.018, 0.43, 0xf3b437)
  }
  for (const [x, z] of [
    [crossX, aisleZ],
    [crossX, turnZ],
    [northX, turnZ],
  ])
    eastBase.box(x, floor + 0.031, z, 0.336, 0.018, 0.336, 0xf3b437)
  box(-1, floor + 0.031, aisleZ, 0.622, 0.018, 0.622, 0xf3b437)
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
  // 5・6番線の西階段から北壁の窓に沿って折れる。
  guide(-7.037, -22.006, 0.42, false)
  guide(-3.587, -22.216, 6.9, true)
  box(-7.037, floor + 0.034, -22.216, 0.494, 0.012, 0.489, 0xefbd44)
  guide(-1, 1.68, 41.36, false)
  guide(-1, 22.36, 10.8, true)
  for (const z of [-15.8, -5, 5, 15.8])
    box(-1, floor + 0.027, z, 0.64, 0.02, 0.64, 0xf1a831)
  for (const z of islands) {
    // 西側は下り口の端に沿わせ、階段の中央から伸びる案内と重ねない。
    if (z === 19) guide(-0.5, z, 14, true)
    else {
      guide(2.75, z, 7.5, true)
      guide(-4.2, z + (z < 0 ? 1.38 : -0.76), 6.4, true)
    }
    for (const x of z === 0 ? [-1, eastStair - 0.5] : [-1])
      box(x, floor + 0.03, z, 0.64, 0.02, 0.64, 0xf1a831)
  }
}

// 主改札から見える吹き抜け。梁の下が案内板、上が季節の垂れ幕。
function ceiling(box: Box, light: Box, stairs: Box) {
  // 広場側の折り上げ天井は西階段の区画に入る。
  stairs(-12.4, 10.6, 3.44, 17.2, 0.2, 6.88, surface(0xe5dfd1, 'slats'))
  // 灯具は階段と一緒に差し替える。照度の計算には共通の発光面を使う。
  const lamp: Box = (...args) => {
    light(...args)
    stairs(...args)
  }
  for (const [x, z, w, d] of [
    [-24.5, -5, 7, 10],
    // 4階の踊り場の手前は床も照明も通さない。
    [13.5, -8, 5, 4],
    [13.5, -0.93, 5, 1.86],
    [21, -5, 10, 10],
    [-1, -17.5, 54, 15],
    [-24.5, 5.5, 7, 11],
    [-12.4, 8.94, 17.2, 4.12],
    [18.5, 5.5, 15, 11],
    [-1, 18, 54, 14],
  ]) {
    const slats = surface(0xe5dfd1, 'slats')
    if (x === 21 && z === -5) {
      // 4 階の床は踊り場の側で張る。天井を一枚で通すと上端の踏段にかぶる。
      const left = entrance.z - 2.08,
        right = entrance.z + 2.08
      box(x, 10.6, (-10 + left) / 2, w, 0.2, left + 10, slats)
      box(x, 10.6, right / 2, w, 0.2, -right, slats)
      box((21.58 + 26) / 2, 10.6, entrance.z, 26 - 21.58, 0.2, 4.16, slats)
    } else box(x, 10.6, z, w, 0.2, d, slats)

    for (let j = 2.5; j < d; j += 5) {
      const lane = z - d / 2 + j
      // 北の窓の前は横梁を切り、窓に直交する照明レールへつなぐ。
      if (lane === -22.5) {
        for (const [center, width] of [
          [-19.5, 17],
          [13, 26],
        ]) {
          stairs(center, 10.37, lane, width, 0.26, 0.48, 0x354552)
          lamp(center, 10.21, lane, width, 0.08, 0.22, 0xf8efd3)
        }
        continue
      }
      if (lane > 11) {
        stairs(x, 10.347, lane, w, 0.295, 0.26, cream)
        stairs(x, 10.171, lane, w, 0.07, 0.074, steel)
        for (let i = 1; i < w; i += 2.2) {
          stairs(
            x - w / 2 + i,
            10.467,
            lane + 1.4,
            0.19,
            0.064,
            0.19,
            steel,
            0,
            0,
            'post',
          )
          stairs(
            x - w / 2 + i,
            10.431,
            lane + 1.4,
            0.145,
            0.014,
            0.145,
            0xfffaef,
            0,
            0,
            'post',
          )
        }
        continue
      }
      stairs(x, 10.37, lane, w, 0.26, 0.48, 0x354552)
      lamp(x, 10.21, lane, w, 0.08, 0.22, 0xf8efd3)
      if (j + 2.12 > d) continue
      for (let i = 2; i < w; i += 5) {
        stairs(x - w / 2 + i, 10.33, lane + 1.92, 3.6, 0.19, 0.38, 0x48505b)
        lamp(x - w / 2 + i, 10.22, lane + 1.92, 3.49, 0.04, 0.28, 0xffffeb)
      }
    }
  }
}
