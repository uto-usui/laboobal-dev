import { stock, ticket } from './merchandise'
import { mealTable } from './store-layout'
import { type Face, steel } from './store-materials'
import { fairPoster, deliPoster } from './store-signs'

const iron = 0x39312e

// 伊勢丹の木箱の最上段は、奥へひな壇を一段継ぎ足して横札を挟む。
export function marketDisplay(f: Face, top: number) {
  const { add, picture } = f
  const rand = stock(620)
  add(0, top + 0.2, -0.34, 1.27, 0.4, 0.21, 0xa5744f, 'wood')
  for (const s of [-1, 1]) {
    add(0.24 * s, top + 0.57, -0.421, 0.012, 0.36, 0.012, steel)
    add(0.24 * s, top + 0.687, -0.411, 0.039, 0.049, 0.025, steel)
    const x = 0.521 * s
    add(x, top + 0.48, -0.337, 0.12, 0.16, 0.12, 0xb6be74, 'paint', 'drum')
    for (let j = -2; j <= 2; j++) {
      const y = top + 0.671 + rand() * 0.15
      add(
        x + 0.021 * j,
        (y + top + 0.5) / 2,
        -0.329,
        0.006,
        y - top - 0.5,
        0.006,
        0x5e4a28,
        'wood',
        'slab',
        0,
        -0.156 * j,
      )
      for (let k = 0; k < 8; k++) {
        add(
          x + 0.042 * j + 0.04 * Math.sin(k * 2.4),
          y + 0.032 * Math.cos(k * 2.4),
          -0.319 + rand() * 0.084,
          0.039,
          0.041,
          0.04,
          [0xf1a4ac, 0xffe4d5, 0xffcfc9][k % 3],
          'paint',
          'globe',
        )
      }
    }
  }
  add(0, top + 0.884, -0.422, 0.91, 0.36, 0.012, 0xfff3ed)
  picture(0, top + 0.884, -0.414, 0.91, 0.36, fairPoster)
  for (let i = -3; i <= 3; i++) {
    const x = 0.118 * i
    const y = top + 0.513 + rand() * 0.033
    add(
      x,
      y,
      -0.326,
      0.117,
      0.253,
      0.127,
      i < 0 ? 0xfdd5d5 : 0xfff6e6,
      'wrap',
      'pouch',
      -0.13,
      rand() * 0.18 - 0.09,
    )
    add(
      x,
      y,
      -0.261,
      0.033,
      0.147,
      0.006,
      i === 3 ? 0xa3b72b : 0x9b2043,
      'paint',
      'slab',
      -0.13,
    )
    if (i % 3 === 0) ticket(f, x, top + 0.361, -0.219, 0x94353a, rand)
  }
  // 棚の横の緑色の台に、パンフレットを斜めに立てる。
  const leaflets = 0.853
  add(leaflets, 0.547, 0.15, 0.404, 1.09, 0.59, 0x214236)
  for (let i = 0; i < 3; i++) {
    const x = leaflets - 0.137 + 0.135 * i
    for (let j = 0; j < 5; j++) {
      add(
        x,
        1.224,
        0.017 + j * 0.067,
        0.126,
        0.274,
        0.022,
        [0xada3bf, 0xfff0d2, 0xe3b532, 0xe8efc8, 0xecb6a1][(i + j) % 5],
        'wrap',
        'slab',
        -0.18 - rand() * 0.17,
        rand() * 0.27 - 0.135,
      )
    }
    add(x, 1.117, 0.39, 0.134, 0.09, 0.023, 0x263b2c)
  }
  // 黒い折り畳み台の前に、緑の縦長の写真が2枚並ぶ。
  const stand = leaflets + 0.589
  for (const s of [-1, 1]) {
    const center = stand + s * 0.186
    for (const a of [-1, 1]) {
      add(
        stand + s * 0.326,
        0.462,
        0.169,
        0.031,
        0.914,
        0.028,
        iron,
        'paint',
        'slab',
        a * 0.395,
      )
    }
    add(center, 0.614, 0.44, 0.351, 0.517, 0.012, 0x234532)
    picture(center, 0.614, 0.448, 0.351, 0.517, (c) => {
      c.strokeStyle = '#e5ebcb'
      c.lineWidth = 0.008
      c.strokeRect(0, 0, 0.351, 0.517)
      c.fillStyle = '#f2eccd'
      c.fillRect(0.08, 0.069, 0.202, 0.014)
      c.fillRect(0.124, 0.095, 0.137, 0.006)
      for (let j = 0; j < 2; j++) {
        const u = j ? 0.228 : 0.115,
          v = j ? 0.397 : 0.215
        c.fillStyle = '#a3b149'
        c.beginPath()
        c.arc(0.35 - u, v, 0.047, 0, 2 * Math.PI)
        c.fill()
        for (let i = -2; i <= 2; i++) {
          c.fillStyle = ['#a36231', '#c38b56', '#edd5ab'][Math.abs(i)]
          c.beginPath()
          c.ellipse(
            u + 0.025 * i,
            v + 0.006 * i * i,
            0.026,
            0.061,
            -0.28 * i + 0.19 * s,
            0,
            2 * Math.PI,
          )
          c.fill()
        }
      }
    })
  }
  add(stand, 0.891, 0.17, 0.793, 0.036, 0.52, 0x5c3629, 'wood')
  for (let j = 0; j < 9; j++) {
    add(
      stand + ((j % 5) - 2) * 0.139,
      1.0 + rand() * 0.037,
      j < 5 ? 0.311 : 0.086,
      0.137,
      0.213,
      0.173,
      j % 2 ? 0xe9b971 : 0xb26832,
      'wrap',
      'pouch',
      -0.43,
      rand() * 0.49 - 0.28,
    )
  }
  // 籠を載せた金網ワゴン。
  const x = 0.649,
    z = 0.794
  for (const dx of [-0.31, 0.31])
    for (const dz of [-0.193, 0.193]) {
      add(x + dx, 0.365, z + dz, 0.017, 0.62, 0.017, steel)
      add(
        x + dx,
        0.037,
        z + dz,
        0.073,
        0.034,
        0.073,
        iron,
        'paint',
        'drum',
        Math.PI / 2,
      )
    }
  for (const y of [0.113, 0.374, 0.641]) {
    for (const s of [-1, 1]) {
      add(x, y, z + 0.193 * s, 0.624, 0.023, 0.011, steel)
      add(x + 0.31 * s, y, z, 0.011, 0.023, 0.391, steel)
    }
    for (let j = -9; j <= 9; j++)
      add(x + j * 0.032, y, z, 0.005, 0.006, 0.39, steel)
    for (let j = -3; j <= 3; j++)
      add(x, y, z + j * 0.05, 0.614, 0.005, 0.005, steel)
  }
  for (const [i, u] of [x - 0.126, x + 0.147].entries()) {
    if (i === 0) {
      for (let j = 0; j < 2; j++)
        add(
          u,
          0.692 + 0.077 * j,
          z,
          0.236,
          0.074,
          0.218,
          0xe3c497,
          'wrap',
          'slab',
          0,
          0,
          0.089 * j,
        )
      add(u, 0.866, z - 0.13, 0.029, 0.426, 0.029, iron)
    }
    const y = i === 0 ? 1.048 : 0.661
    for (let j = 0; j < 5; j++)
      add(
        u,
        y + j * 0.016,
        z,
        0.274 + j * 0.019,
        0.017,
        0.243 + j * 0.017,
        j % 2 ? 0xa46b37 : 0xce985a,
        'wood',
        'drum',
      )
    if (!i)
      for (let j = -1; j <= 1; j++)
        add(
          u + 0.099 * j,
          y + 0.141,
          z,
          0.104,
          0.163,
          0.124,
          j ? 0xffdfd4 : 0xd8906d,
          'wrap',
          'pouch',
          0,
          0.12 * j,
        )
    ticket(f, u, y + 0.058, z + 0.136, 0x86653b, rand)
  }
}

// 横札と同じ黄色の紙が台の前板にも並ぶ。
export function deliDisplay({ add, picture }: Face) {
  const rand = stock(622)
  add(0, 0.582, -0.017, 1.434, 0.625, 0.974, 0xc89557, 'wood')
  add(0, 0.911, -0.017, 1.459, 0.042, 0.993, iron)
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.337
    add(x, 0.63, 0.476, 0.326, 0.467, 0.009, 0xf2c445)
    add(x, 0.459, 0.482, 0.288, 0.069, 0.006, 0x932519)
    for (let j = 0; j < 6; j++) {
      add(
        x + 0.084 * Math.cos(j),
        0.609 + 0.056 * Math.sin(j),
        0.488,
        0.093,
        0.078,
        0.003,
        j % 2 ? 0xdd8923 : 0xb3541f,
        'paint',
        'globe',
      )
    }
    for (const y of [0.775, 0.812])
      add(x, y, 0.482, 0.194, 0.014, 0.005, 0x693712)
  }
  for (let i = 0; i < 5; i++) {
    for (let row = 0; row < 3; row++) {
      const n = 1 + Math.floor(rand() * 4) + row
      for (let j = 0; j < n; j++) {
        const x = (i - 2) * 0.28 + rand() * 0.016,
          z = 0.36 - row * 0.271 + rand() * 0.029,
          y = 0.95 + j * 0.058
        add(x, y, z, 0.264, 0.036, 0.194, 0x1f1a19)
        add(x, y + 0.026, z, 0.268, 0.021, 0.199, 0xac8544, 'wrap')
        add(x - 0.033, y + 0.01, z, 0.058, 0.058, 0.204, 0xf0e4c9)
      }
    }
  }
  for (const u of [-0.58, 0.218])
    add(u, 1.306, -0.391, 0.013, 0.77, 0.013, steel)
  add(-0.181, 1.633, -0.377, 1.07, 0.34, 0.014, 0xe8b950)
  picture(-0.181, 1.633, -0.367, 1.07, 0.34, deliPoster)
}

function leaves(
  { add }: Face,
  x: number,
  y: number,
  z: number,
  span: number,
  tilt: number,
) {
  const rand = stock(Math.round(771 * x + y * 100))
  add(x, y, z, span, 0.01, 0.013, 0x642721, 'wood', 'slab', 0, tilt)
  for (let j = 0; j < 31; j++) {
    const along = span * (rand() - 0.5)
    const size = 0.071 + rand() * 0.071
    add(
      x + along * Math.cos(tilt),
      y + along * Math.sin(tilt) + rand() * 0.079 - 0.027,
      z + rand() * 0.094,
      size,
      size,
      size,
      [0xba2d17, 0xab2514, 0xe46026, 0x92241e, 0xffae36][j % 5],
      'paint',
      'maple',
      rand() * 1.86 - 0.93,
      rand() * 6.28,
      rand() * 2.6 - 1.3,
    )
  }
}

export function mapleTrim(f: Face) {
  leaves(f, 0, 2.231, -0.291, 0.77, 0.01)
  for (const s of [-1, 1]) leaves(f, s * 0.49, 2.079, -0.299, 0.36, -1.26 * s)
}

// 米八の入口脇の台。奥側の竿から縦札が下がり、脚がのぞく高さまで布が垂れる。
export function takeaway(f: Face) {
  const { add } = f
  const { w, d } = mealTable
  const rand = stock(312)
  add(0, 0.754, 0, w, 0.034, d, iron)
  for (const s of [-1, 1]) {
    const u = s * (w / 2 - 0.042)
    for (const t of [-1, 1]) {
      add(u, 0.405, t * 0.191, 0.023, 0.708, 0.023, iron)
      add(
        u,
        0.034,
        t * 0.191,
        0.068,
        0.028,
        0.068,
        iron,
        'paint',
        'drum',
        Math.PI / 2,
      )
    }
    add(u, 0.177, 0, 0.019, 0.021, 0.391, iron)
  }
  add(0, 0.214, -0.194, w - 0.07, 0.022, 0.018, iron)
  add(0, 0.774, 0, w - 0.095, 0.012, d, 0xc5bf83)
  add(
    0,
    0.583,
    d / 2 + 0.004,
    w - 0.095,
    0.39,
    0.049,
    0xb6b685,
    'paint',
    'drape',
  )
  for (const [i, count] of [3, 1, 2, 2, 1, 4].entries()) {
    const x = (i - 2.5) * 0.259
    const color = [0xf2dbac, 0x4f3022, 0x672b28, 0xe5c497, 0x472825, 0xd6bd93][
      i
    ]
    for (let j = 0; j < count; j++) {
      const y = 0.809 + 0.064 * j
      const z = 0.024 + rand() * 0.028
      const spin = 0.165 * (rand() - 0.5)
      add(x, y, z, 0.226, 0.056, 0.156, color, 'wood', 'slab', 0, 0, spin)
      add(
        x,
        y + 0.031,
        z,
        0.23,
        0.009,
        0.161,
        0x5f4130,
        'wrap',
        'slab',
        0,
        0,
        spin,
      )
      add(
        x - 0.041,
        y + 0.037,
        z,
        0.042,
        0.004,
        0.164,
        0xf2e4cc,
        'paint',
        'slab',
        0,
        0,
        spin,
      )
    }
    if (i === 1 || i === 3 || i === 4)
      ticket(f, x, 0.781, 0.169, 0x633a20, rand)
  }
  add(0, 1.147, -0.163, 0.018, 0.765, 0.018, steel)
  add(0, 1.522, -0.158, 1.31, 0.014, 0.018, iron)
  for (const x of [-0.423, 0.431]) {
    add(x, 1.31, -0.146, 0.236, 0.421, 0.013, 0xe9d395)
    // 縦書きの紙は判読できないため、列の濃淡とかすれを描く。
    f.picture(
      x,
      1.31,
      -0.138,
      0.236,
      0.421,
      (c) => {
        const paper = c.createLinearGradient(0, 0, 0.04, 0.421)
        paper.addColorStop(0, '#f3e9dd')
        paper.addColorStop(1, '#ceab63')
        c.fillStyle = paper
        c.fillRect(0, 0, 0.236, 0.421)
        c.filter = 'blur(1.1px)'
        for (let i = -1; i <= 1; i++) {
          c.fillStyle = i > 0 ? '#98382c' : '#46301d'
          for (let j = 0; j < (i === 0 ? 8 : 6); j++) {
            const u = 0.115 + i * 0.065,
              v = 0.07 + j * 0.041 - i * 0.015
            for (let k = 0; k < 9; k++) {
              const w = k % 2 ? 0.005 : 0.026
              c.fillRect(
                u + 0.023 * (rand() - 0.5) - w / 2,
                v + rand() * 0.027,
                w,
                0.03 - w,
              )
            }
          }
        }
      },
      0.74,
    )
    leaves(f, x, 1.501, -0.128, 0.428, x * 0.35)
  }
}
