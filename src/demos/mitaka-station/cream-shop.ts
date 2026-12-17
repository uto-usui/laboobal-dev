import { wallPoster } from './cream-print'
import { stock } from './merchandise'
import {
  type Face,
  type shopParts,
  west,
  north,
  south,
  steel,
} from './store-materials'
import { bay, landingRail } from './layout'
import type { Prints } from './west-print'

type Front = ReturnType<typeof shopParts>['face']
const dark = 0x302a28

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
  f.picture(x, 1.506, 0.059, 0.758, 1.056, (c) => wallPoster(c, red), 1.22)
  f.glass(x, 1.506, 0.064, 0.768, 1.06)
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
        i === 0 ? 'event' : i === 1 ? 'stair1' : 'stair3',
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
