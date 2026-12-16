import { cornerDisplay, displays, fascia, yellowPanel } from './cream-print'
import { stock } from './merchandise'
import { eastShops } from './store-layout'
import {
  type Face,
  type shopParts,
  west,
  north,
  south,
  steel,
} from './store-materials'
import { bay, queue, landingRail } from './layout'
import type { Prints } from './west-print'

type Front = ReturnType<typeof shopParts>['face']
const dark = 0x302a28

function bake({ add }: Face) {
  const rand = stock(512)
  for (const side of [-1, 1]) {
    const x = side < 0 ? -0.63 : 0.79
    add(x, 0.925, -0.347, 0.91, 0.216, 0.465, steel)
    add(x, 1.044, -0.347, 0.926, 0.029, 0.48, 0xecdbac)
    for (let j = -1; j <= 1; j++) {
      const at = x + 0.29 * j
      add(at, 1.124, -0.567, 0.281, 0.161, 0.194, 0xfdb60b)
      add(
        at,
        1.246,
        -0.662,
        0.286,
        0.175,
        0.013,
        0xffce28,
        'paint',
        'slab',
        -0.24,
      )
      for (const s of [-1, 1])
        add(
          at + s * 0.134,
          1.21,
          -0.572,
          0.012,
          0.113,
          0.159,
          0xffd740,
          'paint',
          'slab',
          0,
          -0.19 * s,
        )
    }
    // 底の列は少しずつずらし、一段上のシューを下の二つの間に載せる。
    for (let row = 0; row < 3; row++) {
      const layers = side < 0 ? 4 : 2
      const count = side < 0 ? 8 : 7
      for (let k = 0; k < layers; k++) {
        for (let j = 0; j < count - k; j++) {
          const size = 0.099 + 0.021 * rand()
          const at =
            x + (j - (count - k - 1) * 0.5) * 0.109 + 0.014 * (rand() - 0.5)
          if (k === layers - 1 && ((row === 0 && j % 3 === 1) || rand() < 0.25))
            continue
          const high = 1.095 + 0.073 * k + (k ? 0.033 : 0.008) * (rand() - 0.5)
          const chocolate = side > 0 && j < 3
          const tint = chocolate
            ? 0x803e21
            : rand() < 0.47
              ? 0xeb9b48
              : 0xd98135
          add(
            at,
            high,
            -0.18 - row * 0.105 - 0.012 * k + 0.046 * rand(),
            size,
            size * (0.84 + 0.19 * rand()),
            size,
            tint,
            'crust',
            'choux',
            rand() * 0.36 - 0.18,
            1.21 * rand() - 0.61,
            rand() * 6.28,
          )
        }
      }
    }
  }
  // 奥の作業棚、積んだ天板、クリームを詰める機械。
  for (const y of [1.809, 2.13]) {
    add(0, y, -1.789, 3.41, 0.029, 0.412, steel)
    for (let i = -4; i <= 4; i++) {
      const x = i * 0.365
      if (i > 0) {
        for (let j = 0; j < 4; j++) {
          add(
            x,
            y + 0.043 + j * 0.049,
            -1.79,
            0.336,
            0.035,
            0.328,
            0xb7b9b6,
            'metal',
          )
          add(x, y + 0.053 + j * 0.049, -1.62, 0.329, 0.011, 0.021, 0xeeeae1)
        }
      } else
        add(
          x,
          y + 0.139,
          -1.782,
          0.241,
          0.25,
          0.288,
          i % 2 ? 0xeee4cc : 0xe4b657,
        )
    }
  }
  for (const x of [-1.61, 0, 1.61])
    add(x, 1.712, -1.621, 0.026, 0.99, 0.026, steel)
  add(0.243, 1.214, -1.423, 0.34, 0.545, 0.321, steel)
  add(0.267, 1.534, -1.423, 0.45, 0.27, 0.45, steel, 'metal', 'shade', Math.PI)
  add(0.243, 1.294, -1.171, 0.084, 0.392, 0.082, steel, 'metal', 'drum', -0.92)
  add(0.243, 1.182, -1.014, 0.048, 0.103, 0.048, dark, 'metal', 'drum')
}

function queuePosts({ add }: Face) {
  const span = queue.d / 2
  for (const [u, v] of [
    [-span, queue.offset],
    [span, queue.offset],
    [queue.side, -0.149],
  ]) {
    add(u, 0.012, v, 0.343, 0.01, 0.343, 0x413832, 'paint', 'drum')
    add(u, 0.023, v, 0.325, 0.019, 0.325, steel, 'metal', 'drum')
    add(u, 0.058, v, 0.057, 0.074, 0.057, steel, 'metal', 'shade')
    add(u, 0.46, v, 0.046, 0.869, 0.046, steel, 'metal', 'drum')
    add(u, 0.889, v, 0.069, 0.104, 0.069, steel, 'metal', 'drum')
    add(u, 0.943, v, 0.062, 0.007, 0.062, dark, 'paint', 'drum')
  }
  // ポールの間だけベルトの自重で約3cm下がる。
  for (let i = 0; i < 16; i++) {
    const u = (i + 0.5) / 16
    add(
      queue.d * (u - 0.5),
      0.89 - 0.124 * u * (1 - u),
      queue.offset,
      queue.d / 16 + 0.001,
      0.048,
      0.008,
      0xbb0720,
      'paint',
      'slab',
      0,
      (0.124 * (2 * u - 1)) / queue.d,
    )
  }
}

export function creamShop(face: Front, f: Face) {
  const { add, glass } = f
  const z = eastShops[0]
  fascia(f, 4.35, true)
  add(0, 2.498, -1.33, 4.655, 0.074, 2.628, 0xf6f4ed)
  add(0, 2.175, -0.133, 3.78, 0.59, 0.166, dark)
  for (const s of [-1, 1]) {
    add(s * 2.031, 1.23, -0.129, 0.275, 2.46, 0.268, steel)
    for (const i of [-1, 1])
      add(
        s * 2.031 + i * 0.125,
        1.23,
        0.009,
        0.008,
        2.46,
        0.01,
        0x635b51,
        'metal',
      )
    add(s * 2.178, 1.23, -1.681, 0.106, 2.46, 1.84, 0xece5d9)
    const corner = face(23.49, z + s * 2.46, west + (s * Math.PI) / 4)
    fascia(corner, 1.069)
    yellowPanel(corner, 0.952)
    corner.add(0, 1.62, -0.087, 0.958, 1.684, 0.076, 0xcda237)
    corner.glass(0, 1.621, 0.009, 0.935, 1.631)
    cornerDisplay(corner, s < 0)
    const flag = face(23.67, z + s * 2.832, west)
    flag.add(0, 2.405, 0, 0.377, 0.017, 0.019, steel)
    flag.picture(
      0,
      2.167,
      0.013,
      0.321,
      0.452,
      (c) => {
        c.scale(0.001, 0.001)
        c.fillStyle = '#b32b43'
        c.fillRect(0, 0, 321, 452)
        c.fillStyle = '#fff2da'
        c.textAlign = 'center'
        c.font = 'bold 51px serif'
        c.fillText('SPRING', 160, 83, 299)
        for (let i = 0; i < 5; i++) {
          const a = i * Math.PI * 0.4
          c.beginPath()
          c.ellipse(
            160 + Math.cos(a) * 53,
            228 + Math.sin(a) * 53,
            64,
            32,
            a,
            0,
            7,
          )
          c.fill()
        }
        c.font = 'bold 34px sans-serif'
        c.fillText('春の限定セット', 160, 402)
      },
      1.18,
    )

    const wall = face(24.816, z + s * 2.8, s < 0 ? north : south)
    fascia(wall, 1.979)
    wall.add(0, 1.237, -0.079, 1.971, 2.474, 0.144, 0xe3ddd0)
    wall.add(0, 0.075, 0.001, 1.971, 0.15, 0.038, steel)
    wall.add(-s * 0.922, 1.234, 0.005, 0.13, 2.468, 0.091, steel)
    for (const x of [-0.38, 0.394])
      wall.add(x, 1.243, -0.005, 0.007, 2.442, 0.008, 0x958d82)
    add(s * 1.805, 1.382, -0.043, 0.023, 1.12, 0.051, steel)
    add(s * 1.483, 1.903, -0.652, 0.058, 0.023, 0.978, 0xfffbdd, 'light')
  }
  yellowPanel(f, 3.789, true)
  add(0, 0.408, -0.377, 3.785, 0.791, 0.688, 0xf1eee3)
  glass(0, 1.351, -0.009, 3.772, 1.091)
  for (const u of [-0.42, 0.95]) {
    add(
      u,
      1.421,
      0.006,
      0.094,
      0.026,
      0.094,
      steel,
      'metal',
      'drum',
      Math.PI / 2,
    )
    add(
      u,
      1.421,
      0.023,
      0.059,
      0.013,
      0.059,
      0x413930,
      'paint',
      'drum',
      Math.PI / 2,
    )
  }
  bake(f)
  displays(f)
  queuePosts(f)
}

function panels(f: Face, width: number) {
  const n = Math.ceil(width / 0.89)
  const r = stock(235)
  f.add(0, 1.52, -0.041, width, 3.04, 0.066, 0xafa496)
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 6; j++) {
      f.add(
        width * ((i + 0.5) / n - 0.5),
        0.39 + j * 0.482,
        -0.015,
        width / n - 0.005,
        0.479,
        0.042,
        r() < 0.4 ? 0xe1d7c4 : 0xe6dbca,
        'stone',
      )
    }
  }
  f.add(0, 0.076, 0, width, 0.152, 0.054, steel)
}

function frame(f: Face, x: number, red = false) {
  f.add(x, 1.506, 0.03, 0.817, 1.115, 0.051, 0x756d61, 'metal')
  f.picture(
    x,
    1.506,
    0.059,
    0.758,
    1.056,
    (c) => {
      c.scale(0.001, 0.001)
      c.fillStyle = red ? '#af2f35' : '#eedc32'
      c.fillRect(0, 0, 758, 1056)
      c.fillStyle = '#fff7dd'
      c.fillRect(36, 428, 686, 584)
      for (let i = 0; i < 14; i++) {
        c.fillStyle = ['#149674', '#f08879', '#ffd775', '#fff7df'][i % 4]
        c.beginPath()
        c.arc(
          125 + ((i * 171) % 515),
          147 + ((i * 91) % 176),
          54 + (i % 4) * 14,
          0,
          7,
        )
        c.fill()
      }
      c.fillStyle = red ? '#9d241d' : '#126c4f'
      c.textAlign = 'center'
      c.font = 'bold 88px sans-serif'
      c.fillText(red ? '春のおやつ市' : '花と暮らす', 379, 553, 628)
      c.font = 'bold 44px sans-serif'
      c.fillText(red ? '季節の焼き菓子を集めて' : '週末の花の市', 379, 629, 604)
      for (let i = 0; i < 7; i++) {
        for (let j = 0; j < 3; j++)
          c.fillRect(92 + j * 197, 709 + 35 * i, 154 - i * j * 2, 11)
      }
    },
    1.19,
  )
}

export function northLanding(face: Front, prints: Prints) {
  // 幅木の厚みだけ見込みを取り、乗降スペースの東端は既存の壁に合わせる。
  const edge = bay.east - 0.241
  const wall = face(edge, (-17.44 + bay.south - 0.24) / 2, west)
  panels(wall, 17.44 + bay.south - 0.24)
  frame(wall, -0.75)
  const post = face(bay.east - 0.82, -17.67, west)
  panels(post, 0.461)
  panels(face((edge + bay.east - 0.82) / 2, -17.42, south), 0.58)
  post.picture(
    0,
    1.461,
    0.024,
    0.391,
    0.443,
    (c) => {
      c.scale(0.001, 0.001)
      c.fillStyle = '#28232b'
      c.fillRect(0, 0, 391, 443)
      c.fillStyle = '#ef6014'
      c.fillRect(16, 147, 359, 32)
      c.fillStyle = '#fff'
      c.font = 'bold 45px sans-serif'
      c.fillText('中央線（快速）', 15, 67, 355)
      c.font = '32px sans-serif'
      c.fillText('Chūō Line (Rapid)', 17, 115, 351)
      c.fillText('中野・新宿', 17, 245)
      c.fillText('東京方面', 17, 292)
      c.fillText('5・6 番線', 17, 381)
    },
    1.14,
    622,
  )
  post.picture(
    0,
    0.968,
    0.024,
    0.316,
    0.425,
    (c) => {
      c.scale(0.001, 0.001)
      c.fillStyle = '#fff'
      c.fillRect(0, 0, 316, 425)
      c.fillStyle = '#255e8a'
      c.beginPath()
      c.arc(158, 159, 106, Math.PI, 2 * Math.PI)
      c.fill()
      c.fillRect(151, 153, 13, 109)
      c.font = 'bold 49px sans-serif'
      c.fillText('雨漏り注意', 29, 365, 269)
    },
    1.21,
    550,
  )
  const turn = face((edge + 25.73) / 2, bay.south - 0.244, north)
  panels(turn, edge - 25.73)
  const jamb = face(25.717, -13.299, west)
  panels(jamb, 0.608)
  const back = face(25.737, -5.96, west)
  panels(back, 3.13)
  frame(back, 0, true)
  back.add(0, 0.053, 0.173, 0.29, 0.073, 0.277, 0xa7221a)
  back.add(0, 0.252, 0.178, 0.163, 0.363, 0.163, 0xb5171c, 'paint', 'drum')
  back.add(0, 0.234, 0.179, 0.166, 0.092, 0.166, 0xffefe1, 'paint', 'drum')
  back.add(0, 0.459, 0.178, 0.047, 0.091, 0.045, steel)
  back.add(0.046, 0.507, 0.178, 0.154, 0.028, 0.039, dark)
  back.add(
    -0.109,
    0.317,
    0.178,
    0.028,
    0.331,
    0.032,
    dark,
    'paint',
    'slab',
    0,
    -0.13,
  )
  for (const s of [-1, 1]) {
    const at = -19 + s * 1.083
    const side = face(bay.east + 1.44, at, s < 0 ? south : north)
    for (let i = -8; i <= 8; i++)
      side.add(i * 0.186, 1.176, -0.009, 0.177, 2.44, 0.017, 0xdbecff, 'stone')
    for (let i = 0; i < 3; i++) {
      const x = bay.east + 0.195 + i * 1.08
      side.add(
        -s * (x - bay.east - 1.44),
        1.437,
        0.026,
        0.642,
        0.911,
        0.042,
        steel,
      )
      prints.face(x, at - 0.051 * s, s < 0 ? 1 : -1)(
        i === 0 ? 'panel1' : i === 1 ? 'panel4' : 'panel2',
        0,
        1.437,
        0,
        0.584,
        0.853,
        1.27,
      )
    }
  }
  // 下り勾配の上まで白い天井を延ばし、側板と天井の間から外が見えないようにする。
  const roof = face(bay.east + 1.447, -19, south)
  roof.add(0, 2.418, 0, 3.15, 0.104, 2.21, 0xc5c7cc, 'stone')
  for (let i = -9; i <= 9; i++)
    roof.add(i * 0.16, 2.36, 0, 0.155, 0.024, 2.192, 0xe7edf8, 'stone')
  for (const u of [-0.88, 0.88])
    roof.add(u, 2.337, 0, 0.136, 0.022, 0.136, 0xf6fbff, 'light', 'drum')
  // 上りの出口を示す床の矢印。段の向きはここから見下ろす向きと逆になる。
  const arrow = face(bay.east - 1.59, -19, south)
  arrow.add(0, 0.012, 0, 0.348, 0.013, 0.348, 0xfaf9ef, 'paint', 'drum')
  for (const [y, w, tint] of [
    [0.021, 0.069, 0x252527],
    [0.024, 0.048, 0xffbf23],
  ]) {
    arrow.add(0.012, y, 0, 0.201, 0.003, w, tint)
    for (const s of [-1, 1])
      arrow.add(
        -0.063,
        y,
        s * 0.043,
        0.128,
        0.003,
        w,
        tint,
        'paint',
        'slab',
        0,
        0,
        -s * 0.77,
      )
  }
  const rail = face(landingRail.x, landingRail.z, south)
  for (const h of [0.09, 0.877])
    rail.add(0, h, 0, landingRail.w, 0.049, 0.047, steel)
  for (let i = -5; i <= 5; i++)
    rail.add(
      (i * landingRail.w) / 10,
      0.456,
      0,
      0.029,
      0.858,
      0.029,
      steel,
      'metal',
      'drum',
    )
}
