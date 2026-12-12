import type { Models } from './models'
import type { Block } from './street'

const cream = 0xfff4d6
const red = 0xff5243
const pink = 0xff8db8
const mint = 0x37c7b5
const glass = 0x42728d
const navy = 0x36415b

function kiosk({ place }: Models, b: Block) {
  const h = b.height
  const c = b.kind === 'donut' ? pink : b.accent
  place('tube', cream, 0, h / 2, 0, 5.3, h, 5.3)
  for (let k = 0; k < 12; k++) {
    const a = ((k + 0.5) * Math.PI) / 6
    place(
      'box',
      glass,
      2.57 * Math.sin(a),
      1.5,
      2.57 * Math.cos(a),
      1.16,
      1.43,
      0.095,
      0,
      a,
    )
  }
  place('tube', mint, 0, 0.44, 0, 5.67, 0.88, 5.67)
  place('tube', cream, 0, 0.89, 0, 5.84, 0.17, 5.84)
  place('tube', c, 0, h - 0.3, 0, 6.07, 0.33, 6.07)
  place('tube', cream, 0, h, 0, 5.82, 0.3, 5.82)
  place('tube', mint, 0, h + 0.13, 0, 5.25, 0.07, 5.25)
  if (b.kind === 'donut') {
    place('ring', 0xd77a35, 0, h + 1.48, 0, 3.27, 3.27, 3.1, -0.36, 0.45)
    place('ring', pink, 0.09, h + 1.55, 0.18, 3.22, 3.22, 3, -0.36, 0.45)
    for (let i = 0; i < 15; i++) {
      const a = (i * 2 * Math.PI) / 15
      const x = 1.1 * Math.cos(a)
      const y = 1.1 * Math.sin(a)
      place(
        'bevel',
        [red, cream, 0xffc53a, 0x6345c4][i % 4],
        0.31 + x * 0.9,
        h + 1.72 + y * 0.93 - 0.15 * x,
        0.61 - 0.41 * x - 0.35 * y,
        0.28,
        0.088,
        0.105,
        0,
        0.45,
        i * 1.1,
      )
    }
  } else {
    place('cone', 0xe89741, 0, h + 1, 0, 1.63, 1.86, 1.63)
    for (let i = 0; i < 3; i++)
      place(
        'egg',
        [pink, cream, mint][i],
        0.62 * Math.cos(i * 2.1),
        h + 2,
        0.62 * Math.sin(i * 2.1),
        1.33,
        1.32,
        1.33,
      )
    place('egg', cream, 0, h + 2.74, 0, 1.4, 1.38, 1.4)
    place('egg', red, 0, h + 3.5, 0, 0.45, 0.45, 0.45)
  }
}

function stall({ place }: Models, c: number) {
  place('bevel', 0xac6446, 0, 0.52, 0, 4.2, 1, 2.8)
  place('box', cream, 0, 1, 0, 4.46, 0.16, 3.02)
  for (const x of [-1.9, 1.9])
    for (const z of [-1, 1])
      place('tube', 0x814131, x, 1.78, z, 0.13, 2.1, 0.13)
  for (let k = -4; k <= 4; k++) {
    const stripe = k % 2 ? cream : c
    place('box', stripe, k * 0.52, 2.73, 0, 0.52, 0.13, 3.48, 0.14)
    place('bevel', stripe, k * 0.52, 2.32, 1.71, 0.52, 0.44, 0.15)
  }
  for (let i = -2; i <= 2; i++)
    for (let j = 0; j < 3; j++)
      place(
        'leaf',
        [0xff6356, 0xffbd1a, 0x95d73d][j],
        i * 0.73,
        1.34,
        1 - j * 0.81,
        0.73,
        0.71,
        0.73,
      )
}

function sign({ place }: Models, b: Block) {
  const h = b.height
  if (b.kind === 'bread') {
    place('egg', 0xd57727, 0.5, h + 0.79, 1.27, 3.63, 1.47, 1.6, 0, 0.21, 0.18)
    for (let i = -1; i <= 1; i++)
      place(
        'egg',
        0xffde92,
        0.49 + i * 0.73,
        h + 1.47 + i * 0.13 - Math.abs(i) * 0.07,
        1.39 - i * 0.14,
        0.25,
        0.18,
        0.85,
        0.16,
        0.58,
        0.18,
      )
    place('box', 0xc75236, -1.94, h + 0.63, -1.65, 0.71, 1.27, 0.74)
    place('box', cream, -1.94, h + 1.27, -1.65, 0.93, 0.18, 0.96)
    place('box', navy, -1.94, h + 1.37, -1.65, 0.69, 0.05, 0.73)
  } else if (b.kind === 'coffee') {
    place('tube', cream, 0, h + 0.33, 0, 3.31, 0.2, 3.31)
    place('tube', 0xfdfaf0, 0, h + 1.07, 0, 2.2, 1.42, 2.2)
    place('tube', 0x603431, 0, h + 1.79, 0, 1.91, 0.04, 1.91)
    place('ring', cream, 1.14, h + 1.12, 0, 1.38, 1.28, 0.86)
    place('egg', cream, 0, h + 1.82, 0, 0.44, 0.04, 0.84, 0, 0.9)
  } else if (b.kind === 'books') {
    for (let i = 0; i < 3; i++) {
      const a = (i - 1) * 0.42
      const c = [mint, red, 0xffaa10][i]
      const y = h + 0.54 + i * 0.59
      for (const dy of [-0.24, 0.24])
        place('box', c, 0, y + dy, 0, 2.93, 0.11, 2.27, 0, a)
      place('box', cream, 0, y, 0, 2.82, 0.4, 2.03, 0, a)
      place(
        'box',
        c,
        -1.37 * Math.cos(a),
        y,
        1.37 * Math.sin(a),
        0.19,
        0.54,
        2.24,
        0,
        a,
      )
    }
  } else {
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3
      place(
        'egg',
        pink,
        0.74 * Math.cos(a),
        h + 1.18 + 0.74 * Math.sin(a),
        2.76,
        1.1,
        1.1,
        0.49,
      )
    }
    place('egg', 0xffb525, 0, h + 1.18, 2.98, 1.17, 1.17, 0.54)
  }
}

export function shop(m: Models, b: Block) {
  if (b.round) return kiosk(m, b)
  if (b.kind === 'market') return stall(m, b.accent)
  const { place } = m
  const { height: h, width: w, accent: c } = b
  const wall =
    b.kind === 'bread'
      ? 0xffd881
      : b.kind === 'coffee'
        ? 0x73cebd
        : b.kind === 'flowers'
          ? 0xffcebf
          : 0x91b8ed
  place('bevel', wall, 0, h / 2, 0, w * 2, h, 5.36)
  place('box', c, 0, 0.22, 0, w * 2 + 0.06, 0.44, 5.43)
  const door = -w + 1.17
  place('box', navy, door, 1.09, 2.68, 1.29, 2.18, 0.09)
  place('box', glass, door, 1.32, 2.74, 1.07, 1.43, 0.05)
  place('egg', 0xffba27, door + 0.42, 0.96, 2.82, 0.14, 0.14, 0.14)
  const floors = h > 4 ? 2 : 1
  for (let floor = 0; floor < floors; floor++) {
    const y = 1.36 + 2 * floor
    for (let i = -1; i <= 1; i++) {
      const x = 0.79 + i * (w - 1.37) * 0.71
      place('box', glass, x, y, 2.68, (w - 1.37) * 0.65, 1.32, 0.12)
      place('box', glass, w, y, i * 1.45, 0.09, 1.32, 1.04)
      place('box', cream, w + 0.06, y - 0.68, i * 1.45, 0.21, 0.11, 1.2)
    }
    if (floor) place('box', glass, door, y, 2.68, 1.16, 1.32, 0.1)
    place('box', cream, 0.77, y - 0.65, 2.78, (w - 1.37) * 2.28, 0.14, 0.34)
  }
  const width = (2 * w - 0.35) / 11
  for (let i = -5; i <= 5; i++) {
    const stripe = i % 2 ? c : cream
    place('box', stripe, i * width, 2.49, 3.07, width, 0.16, 1.11, 0.36)
    place('bevel', stripe, i * width, 2.17, 3.55, width, 0.33, 0.16)
  }
  if (b.kind === 'flowers') {
    for (const s of [-1, 1]) {
      place(
        'box',
        mint,
        s * 1.55,
        h + 0.43,
        0,
        3.72,
        0.27,
        6.08,
        0,
        0,
        -s * 0.45,
      )
      place('box', wall, s * 0.79, h + 0.18, 0, 1.63, 1.33, 5.3)
    }
  } else {
    place('slab', c, 0, h, 0, w * 2 + 0.46, 0.36, 5.83)
    place('slab', cream, 0, h + 0.19, 0, w * 2 + 0.1, 0.08, 5.48)
    place(
      'slab',
      b.kind === 'bread' ? 0xffab69 : b.kind === 'coffee' ? 0x60bbae : 0x7990df,
      0,
      h + 0.23,
      0,
      w * 2 - 0.26,
      0.05,
      5.15,
    )
    if (b.kind === 'bread')
      for (let i = -3; i <= 3; i++)
        place(
          'box',
          0xfc915a,
          0,
          h + 0.263,
          i * 0.66,
          w * 2 - 0.48,
          0.024,
          0.065,
        )
  }
  sign(m, b)
}
