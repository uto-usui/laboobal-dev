import { type Face, steel } from './store-materials'
import { mealTable, packTable } from './store-layout'
import type { Print } from './west-print'

const oak = 0xd4b789
const white = 0xfffaf1
const red = 0x602426
const lead = 0x282627

// 正面から右へ行くほど u が増える。値札と献立の絵は売場用に作った例。
export function riceFront({ add }: Face, put: Print, w: number) {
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
    put(
      (['panel0', 'panel1', 'panel2'] as const)[j],
      x,
      1.593,
      -2.263,
      0.471,
      0.682,
      j === 1 ? 1.76 : 1.01,
    )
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
  for (const x of [-1.23, -0.557]) {
    add(x, 1.661, -2.119, 0.584, 0.854, 0.061, white)
    put(x < -1 ? 'panel3' : 'panel4', x, 1.661, -2.082, 0.526, 0.796)
  }
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.904
    add(x, 2.338, -0.32, 0.015, 0.293, 0.014, lead)
    add(x, 2.417, -0.32, 0.126, 0.132, 0.126, lead, 'metal', 'shade', Math.PI)
    add(x, 1.916, -0.895, 0.159, 0.236, 0.162, 0xffde91, 'light')
    add(x, 2.213, -0.895, 0.013, 0.402, 0.013, lead)
    for (const d of [-1, 1])
      add(x, 1.916 + d * 0.113, -0.895, 0.169, 0.01, 0.176, 0xbb7d3e, 'wood')
    for (let j = 0; j < 6; j++)
      add(x, 1.842 + 0.028 * j, -0.806, 0.163, 0.004, 0.004, 0xcd9554)
  }
  add(0, 2.085, -0.303, 1.334, 0.38, 0.068, 0xffe5b1, 'wood')
  put('chicken', 0, 2.085, -0.263, 1.176, 0.321)
  for (let i = -2; i <= 2; i++) {
    add(i * 0.609, 2.443, -1.24, 0.023, 0.054, 1.84, white)
    if (i % 2)
      add(i * 0.609, 2.444, -1.41, 0.453, 0.025, 0.443, 0xe1f6ff, 'light')
  }
  for (let i = 0; i < 4; i++)
    add(0, 2.444, -0.343 - i * 0.522, w, 0.044, 0.022, white)
  // 串は手前に持ち手を残す。ガラスの棚とケースの脚元は同じ調子の淡い木。
  add(0, 0.354, -0.027, w - 0.08, 0.435, 0.037, 0xe9d0ab, 'wood')
  for (let i = 0; i < 6; i++)
    add(0, 0.184 + 0.039 * i, -0.004, w - 0.084, 0.011, 0.018, 0xb1855f, 'wood')
  put('chicken', 0, 0.492, -0.003, 0.561, 0.146)
  glass(0, 1.013, -0.42, w - 0.122, 0.522, -Math.PI / 2)
  for (const y of [0.634, 0.81]) {
    add(0, y, -0.023, w - 0.108, 0.018, 0.032, steel)
    add(0, y + 0.012, -0.027, w - 0.12, 0.008, 0.02, 0xfffbde, 'light')
  }
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 0.324
    const id = (['price0', 'price1', 'price2', 'price3'] as const)[i % 4]
    add(x, 0.727, -0.042, 0.094, 0.151, 0.013, lead)
    put(id, x, 0.727, -0.032, 0.082, 0.139)
  }
}

export function packs({ add, glass }: Face, put: Print) {
  const { w, d } = packTable
  add(0, 0.386, 0, w - 0.035, 0.769, d - 0.051, lead)
  add(0, 0.786, 0, w, 0.037, d, 0x9e9b99)
  add(0, 0.431, d / 2, 0.999 * w, 0.728, 0.033, 0x959392, 'paint', 'drape')
  for (let i = 0; i < 6; i++) {
    const x = ((i - 2.5) * w) / 6 + 0.007 * Math.sin(i * 2)
    for (let layer = 0; layer < 2 + (i % 3); layer++) {
      const y = 0.816 + layer * 0.065
      add(x, y, 0.005, 0.209, 0.017, 0.248, 0xf7f5dd)
      for (let j = 0; j < 12; j++) {
        const a = j * 8.32 + i + layer
        add(
          x + ((j % 4) - 1.5) * 0.043,
          y + 0.029 + 0.005 * Math.sin(a),
          0.076 - 0.074 * Math.floor(j / 4),
          0.048,
          0.041,
          0.069,
          [0x7f3816, 0xc89146, 0xb06525, 0x874225, 0x6e8b40][
            (i + j + layer) % 5
          ],
          'food',
          'globe',
          0.075 * Math.sin(a),
          0.25 * Math.cos(a),
          0.23 * Math.sin(a),
        )
      }
      for (const sign of [-1, 1]) {
        add(x + sign * 0.104, y + 0.034, 0.126, 0.004, 0.052, 0.006, steel)
        add(x, y + 0.059, 0.006 + sign * 0.125, 0.214, 0.006, 0.005, steel)
      }
      add(x + 0.033, y + 0.033, 0.134, 0.051, 0.051, 0.003, 0xe6d3ac, 'wrap')
      glass(x, y + 0.035, 0.131, 0.208, 0.051)
      glass(x, y + 0.059, 0.006, 0.21, 0.25, -Math.PI / 2)
      add(x + 0.033, y + 0.061, 0.049, 0.051, 0.003, 0.163, 0xfcf6e2, 'wrap')
      for (const s of [-1, 1])
        add(x + s * 0.105, y + 0.061, 0.006, 0.005, 0.004, 0.25, steel)
    }
    if (i % 2) {
      add(x, 0.894, 0.204, 0.119, 0.194, 0.013, lead)
      put(i === 3 ? 'price4' : 'price5', x, 0.894, 0.213, 0.105, 0.182)
    }
  }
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
      for (let k = 0; k < 2 + j + s * (j === 0 ? 1 : 0); k++) {
        const y = 0.81 + k * 0.061
        add(u, y, 0, 0.218, 0.056, 0.181, j === 1 ? 0x773829 : 0xd9b37c, 'wood')
        add(u, y + 0.03, 0, 0.224, 0.01, 0.185, 0x5e3927, 'wood')
        add(u - 0.029, y + 0.037, 0, 0.052, 0.005, 0.19, white)
      }
    }
    put(s < 0 ? 'price6' : 'price5', x, 0.856, 0.151, 0.08, 0.146)
  }
}
