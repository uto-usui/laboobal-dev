import { type Face, steel } from './store-materials'

// 品出しのずれと売れた跡は、移動や再描画で変わらないよう売り場ごとの種から決める。
export function stock(seed: number) {
  let state = Math.imul(seed, 0x9e3779b1)
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

// 印字の内容は資料から読めないので、品名と金額の位置を色と幅で描き分ける。
export function ticket(
  { add }: Face,
  x: number,
  y: number,
  z: number,
  ink: number,
  rand: () => number,
  large = false,
) {
  const w = (large ? 0.19 : 0.119) * (0.85 + 0.37 * rand())
  const h = w * (0.48 + rand() * 0.24)
  const roll = (rand() - 0.5) * 0.29
  const pitch = -0.12 - rand() * 0.32
  const rise = large ? 0.094 + 0.147 * rand() : 0.006 + 0.026 * rand()
  const mx = x + (rand() - 0.5) * 0.092
  add(mx, y + 0.005, z, 0.054, 0.013, 0.038, steel)
  add(mx, y + rise / 2, z, 0.007, rise + 0.01, 0.008, steel)
  // 紙と印字の傾きをそろえる。厚みのぶんだけ印字を表に出す。
  function mark(
    u: number,
    v: number,
    a: number,
    b: number,
    tone: number,
    paper = false,
  ) {
    const dx = u * w * Math.cos(roll) - v * h * Math.sin(roll)
    const dy = u * w * Math.sin(roll) + v * h * Math.cos(roll)
    const offset = paper ? 0 : 0.005
    add(
      mx + dx,
      y + rise + h * 0.5 + dy * Math.cos(pitch) - offset * Math.sin(pitch),
      z + dy * Math.sin(pitch) + offset * Math.cos(pitch),
      a * w,
      b * h,
      paper ? 0.006 : 0.003,
      tone,
      'paint',
      'slab',
      pitch,
      roll,
    )
  }
  const style = rand()
  if (style < 0.21) {
    mark(0, 0, 1, 1, ink, true)
    mark(0, 0.18, 0.77, 0.127, 0xfffae2)
    mark(0, -0.16, 0.47, 0.166, 0xffdec1)
    return
  }
  if (style > 0.77) {
    mark(0, 0, 1, 1, 0xffda81, true)
    mark(-0.29, 0, 0.22, 0.74, ink)
    mark(0.12, 0.19, 0.5, 0.11, 0x3a2b23)
    mark(0.17, -0.204, 0.38, 0.18, ink)
    return
  }
  mark(0, 0, 1, 1, rand() > 0.35 ? 0xfff3d4 : 0xfffdf4, true)
  mark(0, 0.418, 1, 0.139, ink)
  mark(0.176, -0.248, 0.42, 0.17, ink)
  for (let k = 0; k < 6; k++)
    mark(-0.38 + k * 0.134, 0.127, 0.06 + rand() * 0.045, 0.125, 0x49413b)
  mark(-0.23, -0.157, 0.313, 0.055, 0x7e6e60)
}

const paper = [
  0x975839, 0xd79469, 0xa73740, 0xf0cf9a, 0x719557, 0x314542, 0xde9c38,
  0xcc6f7b, 0x604331, 0xeac8c1,
]

// 市場の中央にある島棚。手前の袋菓子、瓶の列、箱を重ねた贈答品をまとめて置く。
export function assortment(
  face: Face,
  w: number,
  y: number,
  z: number,
  variant: number,
  cold: boolean,
) {
  const { add } = face
  const rand = stock(variant * 6121 + Math.floor(y * 391 + z * 710))
  let left = -w / 2 + 0.018
  while (left < w / 2 - 0.089) {
    const group = Math.floor(rand() * 5)
    const gap = 0.009 + rand() * 0.013
    const size = [0.088, 0.118, 0.156, 0.184, 0.114][group]
    const count = Math.min(
      Math.floor((w / 2 - left) / (size + gap)),
      2 + Math.floor(rand() * 4),
    )
    if (!count) break
    const color = paper[Math.floor(rand() * paper.length)]
    const h =
      [0.182, 0.202, 0.122, 0.078, 0.222][group] * (0.85 + rand() * 0.27)
    const missing = rand() > 0.71 ? Math.floor(rand() * count) : -1
    for (let k = 0; k < count; k++) {
      if (k === missing) continue
      const x = left + size / 2 + k * (size + gap)
      const v = z + 0.073 - 0.063 * rand()
      const turn = (rand() - 0.5) * 0.21
      if (group === 0) {
        add(x, y + h * 0.5, v, size, h, size, color, 'wrap', 'drum')
        add(x, y + h + 0.021, v, 0.042, 0.054, 0.042, 0x793e29, 'paint', 'drum')
        add(x, y + h + 0.051, v, 0.051, 0.023, 0.051, 0xf5ca74, 'metal', 'drum')
      } else if (group === 1 || group === 4) {
        add(
          x,
          y + h * 0.5,
          v,
          size,
          h,
          0.093,
          color,
          'wrap',
          'pouch',
          -0.064,
          (rand() - 0.5) * 0.153,
          turn,
        )
      } else {
        const layers = 1 + Math.floor(rand() * (group === 3 ? 3 : 2))
        for (let m = 0; m < layers; m++) {
          const px = x + 0.009 * (rand() - 0.5),
            py = y + h * (m + 0.5)
          add(
            px,
            py,
            v,
            size,
            h - 0.005,
            0.155,
            color,
            'wrap',
            'slab',
            0,
            0,
            turn,
          )
          add(
            px,
            py + h * 0.4,
            v,
            size + 0.004,
            0.012,
            0.163,
            0xffdfaf,
            'paint',
            'slab',
            0,
            0,
            turn,
          )
        }
      }
    }
    if (rand() > 0.19)
      ticket(
        face,
        left + (size * count) / 2,
        y - 0.016,
        z + 0.251,
        variant % 2 ? 0x8b2835 : 0x995436,
        rand,
      )
    left += count * (gap + size) + (rand() > 0.66 ? 0.062 : 0.013)
  }
  if (!cold)
    add(0, y + 0.256, z - 0.084, w - 0.05, 0.011, 0.051, 0xffbc60, 'light')
}

export function islandTop(f: Face, top: number, group: number) {
  const rand = stock(417 + group)
  const { add } = f
  add(0, top, 0, 1.29, 0.041, 0.54, 0xbd8c59, 'wood')
  if (group === 1) {
    for (const s of [-1, 1]) {
      const x = s * 0.31
      for (let j = 0; j < 7; j++)
        add(
          x,
          top + 0.03 + 0.019 * j,
          0,
          0.39 + j * 0.024,
          0.021,
          0.31 + j * 0.022,
          j % 2 ? 0xb78a55 : 0x8f5d36,
          'wood',
          'drum',
        )
      for (let j = 0; j < 14; j++) {
        const r = j < 9 ? 0.173 : 0.088
        const a = 2.4 * j
        add(
          x + r * Math.cos(a),
          top + (j < 9 ? 0.179 : 0.258),
          r * 0.87 * Math.sin(a),
          0.121,
          0.134,
          0.11,
          s < 0 ? 0xdf9a39 : 0xc7482c,
          'food',
          'globe',
          0,
          0.08,
        )
      }
      ticket(f, x, top + 0.027, 0.258, 0x83292d, rand, s > 0)
    }
    return
  }
  const count = [3, 2, 4][group]
  for (let i = 0; i < count; i++) {
    const w = 1.24 / count
    const u = w * (i + 0.5 - count / 2)
    const paperColor = paper[(group * 5 + i * 3) % paper.length]
    add(u, top + 0.055, 0, w - 0.029, 0.079, 0.422, 0xae7745, 'wood')
    for (let k = 0; k < 3; k++) {
      const y = top + 0.1 + 0.061 * k
      add(
        u,
        y - 0.027,
        0.133 - k * 0.127,
        w - 0.035,
        0.052,
        0.126,
        0xe6ad64,
        'wood',
      )
      const n = Math.floor(w / 0.109)
      for (let j = 0; j < n; j++) {
        if (rand() < 0.13) continue
        const size = 0.148 + rand() * 0.124
        const x = u + (j + 0.5 - n / 2) * 0.107
        add(
          x,
          y + size / 2,
          0.128 - k * 0.127,
          0.096,
          size,
          0.08,
          paperColor,
          'wrap',
          'pouch',
          -0.136,
          0.13 * (rand() - 0.5),
          rand() * 0.38 - 0.19,
        )
      }
    }
    ticket(f, u, top + 0.079, 0.236, 0xb03129, rand, i === group)
  }
}

// 商品名と価格は実際の販売情報ではなく、陳列を見比べるための仮の組み合わせ。
const riceCards = [
  ['季節のおこわ', 648],
  ['五目おこわ', 540],
  ['山菜弁当', 972],
  ['赤飯', 486],
  ['幕の内弁当', 1188],
  ['おこわ二種', 756],
] as const
const chickenCards = [
  ['唐揚げ弁当', 864],
  ['鶏そぼろ', 756],
  ['焼鳥重', 1080],
  ['手羽先', 540],
  ['鶏めし', 702],
  ['つくね串', 324],
] as const
function mealPrice(
  f: Face,
  x: number,
  rise: number,
  item: readonly [string, number],
  chicken: boolean,
) {
  const y = 0.968 + rise,
    z = -0.447,
    w = 0.204,
    h = 0.106
  f.add(x, 0.969, z, 0.085, 0.009, 0.058, 0x413129)
  f.add(x, 0.969 + rise / 2, z, 0.008, rise, 0.008, steel)
  f.add(x, y + h / 2, z, w + 0.009, h + 0.009, 0.01, 0x4d392e, 'wood')
  f.picture(
    x,
    y + h / 2,
    z + 0.006,
    w,
    h,
    (c) => {
      c.scale(w / 204, h / 106)
      c.fillStyle = chicken ? '#fff5df' : '#ffefd6'
      c.fillRect(0, 0, 204, 106)
      c.fillStyle = chicken ? '#4f3326' : '#8a241a'
      c.fillRect(0, 0, 204, 8)
      c.fillRect(5, 46, 193, 2)
      c.fillRect(0, 99, 204, 6)
      c.font = 'bold 27px "Hiragino Mincho ProN",serif'
      c.fillText(item[0], 10, 41, 184)
      c.fillStyle = '#ac2c1d'
      c.textAlign = 'right'
      c.font = 'bold 40px Georgia,serif'
      c.fillText(item[1].toLocaleString('ja-JP'), 163, 89)
      c.font = 'bold 20px sans-serif'
      c.fillText('円', 191, 89)
      c.textAlign = 'left'
      c.font = '16px sans-serif'
      c.fillStyle = '#42352c'
      c.fillText('税込', 10, 89)
    },
    0.94,
    1450,
  )
}

// 弁当箱は台の上に一列にそろえず、空いた場所を残しながら銘柄ごとに積む。
export function boxedMeals(f: Face, chicken: boolean) {
  const { add } = f
  const rand = stock(chicken ? 71 : 985)
  const piles = chicken
    ? [-0.81, -0.48, 0.04, 0.52, 0.884, 1.19]
    : [-0.87, -0.43, -0.014, 0.286, 0.86, 1.23]
  const heights = chicken ? [1, 3, 2, 1, 4, 2] : [2, 1, 4, 2, 1, 3]
  // 作業台のさらに奥。鶏の売場は焼き台とソース、米の売場にはせいろとしゃもじ。
  if (chicken) {
    add(0.51, 1.19, -1.752, 1.07, 0.198, 0.39, 0x35322d, 'metal')
    for (let j = 0; j < 12; j++)
      add(0.051 + j * 0.084, 1.296, -1.752, 0.024, 0.019, 0.38, steel)
    for (let j = 0; j < 4; j++) {
      add(
        -0.82 + j * 0.11,
        1.215,
        -1.72,
        0.087,
        0.259,
        0.087,
        j === 2 ? 0xd49b39 : 0x76281e,
        'wrap',
        'drum',
      )
      add(
        -0.82 + j * 0.11,
        1.372,
        -1.72,
        0.031,
        0.053,
        0.031,
        0x7b2718,
        'paint',
        'drum',
      )
    }
  } else {
    for (const x of [-0.36, 0.41]) {
      const n = x < 0 ? 2 : 3
      for (let j = 0; j < n; j++) {
        add(
          x,
          1.158 + j * 0.15,
          -1.76,
          0.568,
          0.147,
          0.568,
          0xd79b57,
          'wood',
          'drum',
        )
        add(
          x,
          1.19 + j * 0.15,
          -1.76,
          0.583,
          0.023,
          0.583,
          0x845e41,
          'wood',
          'drum',
        )
      }
      add(
        x,
        1.092 + n * 0.15,
        -1.76,
        0.596,
        0.057,
        0.596,
        0xe3b678,
        'wood',
        'drum',
      )
      add(x, 1.152 + n * 0.15, -1.76, 0.121, 0.072, 0.077, 0x784925, 'wood')
    }
  }
  piles.forEach((x, i) => {
    const w = (
      chicken
        ? [0.236, 0.259, 0.327, 0.264, 0.235, 0.213]
        : [0.278, 0.308, 0.247, 0.236, 0.32, 0.242]
    )[i]
    const round = chicken ? i === 1 || i === 4 : i === 1 || i === 3
    const tint = chicken
      ? [0xbf8b43, 0x472b21, 0x963e1b][i % 3]
      : [0x552219, 0x8b352a, 0xb89755][i % 3]
    const h = round ? 0.086 : 0.053 + 0.023 * rand()
    const depth = -0.695 + 0.089 * rand()
    for (let j = 0; j < heights[i]; j++) {
      const px = x + 0.031 * rand() - 0.016
      const pitch = 0.16 * (rand() - 0.5)
      const y = 0.97 + h * (j + 0.5)
      const shape = round ? 'drum' : 'slab'
      add(px, y, depth, w, h - 0.008, 0.232, tint, 'paint', shape, 0, 0, pitch)
      add(
        px,
        y + h * 0.43,
        depth,
        w + 0.006,
        0.013,
        0.239,
        j % 3 === 2 ? 0xc8a57b : 0xf1e1bd,
        'wood',
        shape,
        0,
        0,
        pitch,
      )
      if (round) {
        add(
          px,
          y + h * 0.51,
          depth,
          w * 0.81,
          0.008,
          0.19,
          i % 2 ? 0xb24a2a : 0x5b311f,
          'wrap',
          'drum',
        )
        add(
          px,
          y - h * 0.17,
          depth,
          w + 0.004,
          0.008,
          0.237,
          0xefbc75,
          'paint',
          'drum',
        )
      } else
        add(
          px,
          y,
          depth,
          w * 0.244,
          h + 0.005,
          0.242,
          i % 2 ? 0xd6b577 : 0xece9cf,
          'wrap',
          'slab',
          0,
          0,
          pitch,
        )
    }
    const item = (chicken ? chickenCards : riceCards)[i]
    mealPrice(
      f,
      x,
      [0.014, 0.067, 0.015, 0.021, 0.094, 0.024][i],
      item,
      chicken,
    )
  })
}
