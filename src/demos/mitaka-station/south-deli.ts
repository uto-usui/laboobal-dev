import { packedMeals } from './packed-meals'
import { type Face, steel } from './store-materials'
import { mealTable, packTable } from './store-layout'
import type { Print } from './west-print'

const oak = 0xd4b789
const white = 0xfffaf1
const red = 0x602426
const lead = 0x282627

// 正面から右へ行くほど u が増える。値札と献立の絵は売場用に作った例。
export function riceFront({ add, glass }: Face, put: Print, w: number) {
  add(0, 2.06, -0.36, w - 0.04, 0.126, 0.127, 0x6d3023, 'wood')
  add(0, 2.073, -0.276, 0.87, 0.276, 0.063, lead)
  put('rice', 0, 2.073, -0.24, 0.813, 0.23, 1.12)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const u = side * (0.21 + i * 0.044)
      const y = 2.193 + 0.04 * Math.sin(i * 2) + (0.076 * i) / 8
      add(
        u,
        y,
        -0.261,
        0.011,
        0.179,
        0.012,
        0x533627,
        'wood',
        'slab',
        0,
        side * 0.69,
      )
      add(
        u + side * 0.033,
        y + 0.059,
        -0.247,
        0.066,
        0.024,
        0.032,
        0x547347,
        'paint',
        'globe',
        0,
        side * 0.47,
      )
      add(
        u,
        y + 0.069,
        -0.225,
        0.034,
        0.038,
        0.036,
        i % 2 ? 0xb72a28 : 0xfc5254,
        'food',
        'globe',
      )
    }
  }
  add(0, 0.367, -0.028, w - 0.08, 0.432, 0.032, red, 'wood')
  for (const u of [-0.88, 0.88])
    put('bamboo', u, 0.36, -0.009, 0.795, 0.38, 1.14)
  for (let j = 0; j < 3; j++) {
    const x = -1.195 + j * 0.783
    add(x, 1.593, -2.31, 0.516, 0.727, 0.08, lead)
    glass(x, 1.593, -2.252, 0.473, 0.683)
    put(
      (['panel0', 'panel1', 'panel2'] as const)[j],
      x,
      1.593,
      -2.263,
      0.471,
      0.682,
      j === 1 ? 1.31 : 1.06,
    )
  }
  // 季節の献立は手前の透明板に留め、奥の額と前後を分ける。
  for (const [i, u] of [-0.86, 0.47, 1.26].entries()) {
    add(u, 1.299, -0.108, 0.33, 0.438, 0.012, white)
    put(
      (['panel2', 'riceList', 'panel1'] as const)[i],
      u,
      1.299,
      -0.098,
      0.305,
      0.419,
      1.19,
    )
    glass(u, 1.299, -0.088, 0.331, 0.445)
    add(u, 1.52, -0.072, 0.097, 0.027, 0.014, steel)
  }
  add(0, 1.25, -2.42, w, 2.49, 0.09, 0xefece8)
  for (let j = 0; j < 5; j++)
    add(0.8 + j * 0.199, 1.41, -2.29, 0.028, 2.03, 0.032, 0x38291c, 'wood')
  for (let j = 0; j < 8; j++)
    add(1.19, 0.95 + j * 0.187, -2.284, 0.81, 0.028, 0.028, 0x38291c, 'wood')
  for (const s of [-1, 1])
    add(
      1.03 + s * 0.2,
      1.793,
      -2.238,
      0.393,
      0.963,
      0.02,
      white,
      'paint',
      'drape',
    )
  add(
    1.03,
    1.52,
    -2.199,
    0.428,
    0.014,
    0.428,
    0xb22c3f,
    'paint',
    'drum',
    Math.PI / 2,
  )
  add(1.03, 1.737, -2.186, 0.009, 0.947, 0.013, 0x302024)
}

export function skewers({ add, glass }: Face, put: Print, w: number) {
  add(0, 1.25, -2.212, w, 2.49, 0.071, 0xe7cca2, 'wood')
  add(0.584, 1.448, -2.156, 1.205, 1.62, 0.035, 0x7796a0)
  glass(0.584, 1.448, -2.126, 1.184, 1.6)
  for (let i = 0; i <= 6; i++)
    add(
      -0.021 + i * 0.201,
      1.448,
      -2.102,
      i % 3 === 0 ? 0.052 : 0.014,
      1.627,
      0.051,
      oak,
      'wood',
    )
  for (let i = 0; i <= 8; i++)
    add(0.584, 0.64 + i * 0.202, -2.104, 1.211, 0.019, 0.049, oak, 'wood')
  for (const x of [-1.253, -0.557]) {
    add(x, 1.732, -2.119, 0.604, 0.847, 0.061, 0xb18657, 'wood')
    put(
      x < -1 ? 'panel3' : 'panel4',
      x,
      1.732,
      -2.082,
      0.566,
      0.811,
      x < -1 ? 1.64 : 1.38,
    )
    glass(x, 1.732, -2.076, 0.568, 0.814)
  }
  // 串焼きの小さな額は左の袖壁に掛け、奥の二枚に照明がかぶらないようにする。
  add(-1.539, 1.718, -1.28, 0.049, 0.43, 0.655, 0xb18657, 'wood')
  put('grill', -1.51, 1.718, -1.28, 0.619, 0.404, 1.29, 0, 0, Math.PI / 2)
  for (let i = -1; i <= 1; i++) {
    const x = i < 0 ? -1.352 : i === 0 ? -0.38 : 1.14
    add(x, 2.338, -0.32, 0.015, 0.293, 0.014, lead)
    add(x, 2.417, -0.32, 0.126, 0.132, 0.126, lead, 'metal', 'shade', Math.PI)
    add(x, 2.116, -0.895, 0.159, 0.236, 0.162, 0xffde91, 'light')
    add(x, 2.35, -0.895, 0.013, 0.24, 0.013, lead)
    for (const d of [-1, 1])
      add(x, 2.116 + d * 0.113, -0.895, 0.169, 0.01, 0.176, 0xbb7d3e, 'wood')
    for (let j = 0; j < 6; j++)
      add(x, 2.042 + 0.028 * j, -0.806, 0.163, 0.004, 0.004, 0xcd9554)
  }
  add(0, 2.246, -0.303, 1.334, 0.38, 0.068, 0xffe5b1, 'wood')
  put('chicken', 0, 2.246, -0.263, 1.176, 0.321)
  for (let i = -2; i <= 2; i++) {
    add(i * 0.609, 2.443, -1.24, 0.023, 0.054, 1.84, white)
    if (i % 2)
      add(i * 0.609, 2.444, -1.41, 0.453, 0.025, 0.443, 0xe1f6ff, 'light')
  }
  for (let i = 0; i < 4; i++)
    add(0, 2.444, -0.343 - i * 0.522, w, 0.044, 0.022, white)
  // 透明な上棚の縁と手前の縦札を別々に見せる。
  add(0, 0.354, -0.027, w - 0.08, 0.435, 0.037, 0xe9d0ab, 'wood')
  for (let i = 0; i < 6; i++)
    add(0, 0.184 + 0.039 * i, -0.004, w - 0.084, 0.011, 0.018, 0xb1855f, 'wood')
  put('chicken', 0, 0.492, -0.003, 0.561, 0.146)
  glass(0, 0.96, -0.225, w - 0.112, 0.391, -Math.PI / 2)
  glass(0, 0.789, -0.024, w - 0.112, 0.338)
  add(0, 0.962, -0.028, w - 0.1, 0.013, 0.033, steel)
  for (const s of [-1, 1])
    add(s * (w / 2 - 0.075), 0.794, -0.033, 0.022, 0.335, 0.023, steel)
  for (const y of [0.634, 0.81]) {
    add(0, y, -0.023, w - 0.108, 0.018, 0.032, steel)
    add(0, y + 0.012, -0.027, w - 0.12, 0.008, 0.02, 0xfffbde, 'light')
  }
  for (let i = 0; i < 9; i++) {
    const x = ((i - 4.32) * (w - 0.072)) / 9
    const id = (['price0', 'price1', 'price2', 'price3'] as const)[i % 4]
    add(x, 0.727, -0.042, 0.094, 0.151, 0.013, lead)
    add(x, 0.652, -0.027, 0.099, 0.01, 0.024, steel)
    put(id, x, 0.727, -0.032, 0.082, 0.139)
  }
}

export function packs(f: Face, put: Print) {
  const { add } = f
  const { w, d } = packTable
  add(0, 0.386, 0, w - 0.035, 0.769, d - 0.051, lead)
  add(0, 0.786, 0, w, 0.037, d, 0x9e9b99)
  add(0, 0.431, d / 2, 0.999 * w, 0.728, 0.033, 0x959392, 'paint', 'drape')
  packedMeals(f, put)
}

export function foldingTables({ add }: Face, put: Print) {
  const { w, d } = mealTable
  for (const s of [-1, 1]) {
    const x = (s * w) / 4,
      cloth = s < 0 ? 0xd1da75 : 0xf3efe6
    add(x, 0.762, 0, w / 2 - 0.012, 0.037, d, cloth)
    add(x, 0.598, d / 2, w / 2 - 0.028, 0.359, 0.025, cloth, 'paint', 'corner')
    for (const k of [-1, 1]) {
      const u = x + k * (w / 4 - 0.049)
      for (const t of [-1, 1]) add(u, 0.39, t * 0.178, 0.021, 0.75, 0.022, lead)
      add(u, 0.15, 0, 0.022, 0.02, 0.382, lead)
    }
    add(x, 0.247, -0.176, w / 2 - 0.09, 0.018, 0.02, lead)
    const pole = s * (w / 2 - 0.042)
    add(pole, 0.546, -0.179, 0.036, 1.092, 0.036, steel, 'metal', 'drum')
    add(pole, 0.032, -0.146, 0.216, 0.033, 0.216, steel, 'metal', 'drum')
    put(s < 0 ? 'path0' : 'path1', pole, 1.102, -0.138, 0.228, 0.135)
    for (let j = -1; j <= 1; j++) {
      const u = x + j * 0.236
      const count = j === 0 ? 2 : s === j ? 3 : 1
      for (let k = 0; k < count; k++) {
        const y = 0.782 + k * 0.049
        const dx = u + 0.007 * Math.sin(4 * j + 3 * k)
        const v = 0.032 + 0.007 * Math.cos(j * 3 + k)
        const walnut = j === 1 || (j === 0 && s > 0)
        // 木の折りと薄いかぶせ蓋の段差に、影になる隙間を取る。
        add(
          dx,
          y + 0.019,
          v,
          0.207,
          0.038,
          0.177,
          walnut ? 0x804027 : 0xdab07b,
          'wood',
        )
        add(dx, y + 0.039, v, 0.21, 0.003, 0.181, 0x492816)
        add(
          dx,
          y + 0.045,
          v,
          0.216,
          0.008,
          0.187,
          walnut ? 0x9c562e : 0xe4c48d,
          'wood',
        )
        const band = dx + (j === 1 ? -0.033 : 0.018)
        add(band, y + 0.05, v, 0.047, 0.002, 0.19, 0xf0e7db)
        add(band, y + 0.024, v + 0.094, 0.047, 0.047, 0.002, 0xe9d9c2)
        put('sticker4', band, y + 0.024, v + 0.096, 0.046, 0.033)
        put('sticker4', band, y + 0.0515, v, 0.044, 0.032, 1, 0, -Math.PI / 2)
      }
    }
    add(x, 0.845, 0.157, 0.076, 0.133, 0.012, 0x4b3024)
    put(s < 0 ? 'price6' : 'price5', x, 0.845, 0.165, 0.068, 0.124)
  }
}
