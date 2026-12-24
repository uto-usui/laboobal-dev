import type { Models } from './models'
import type { Point } from './lanes'
import { step, type Person } from './story-walk'

export const newcomer = 'ラクラン'
const photographer = '写真館の主人'
const printer = 'タムシン'
export const cleaner = 'ネリダ'
const ink = 0x29364a,
  white = 0xfff4dc,
  blue = 0x2364ba

export const tall = (who: string) => (who === newcomer ? 2.5 : 2.37)

/** 歩く手足の出し方。 */
type Gait = {
  /** 接地している側と、体に対する前後の位置（1 から -1）。 */
  side: number
  reach: number
  /** 浮いている靴の高さ。 */
  lift: number
}

function bird({ place }: Models, y: number, z: number, scale: number) {
  place('egg', blue, 0, y, z, 0.24 * scale, 0.11 * scale, 0.04)
  place(
    'egg',
    blue,
    -0.04 * scale,
    y + 0.05 * scale,
    z,
    0.085 * scale,
    0.19 * scale,
    0.04,
    0,
    0,
    0.8,
  )
  place(
    'egg',
    blue,
    0.02 * scale,
    y + 0.04 * scale,
    z,
    0.068 * scale,
    0.12 * scale,
    0.04,
    0,
    0,
    -0.28,
  )
}

function bouquet({ place }: Models, k: number) {
  for (const i of [-1, 1]) {
    const x = 0.31 + i * 0.13,
      y = 1.14 - Math.abs(i) * 0.08
    // 持った手もとから広がるように出す。
    place(
      'tube',
      0x37864c,
      0.31 + i * 0.065 * k,
      0.7 + (y - 0.94) * k,
      0.37,
      0.036 * k,
      0.49 * k,
      0.036 * k,
      0,
      0,
      -i * 0.31,
    )
    const h = 0.7 + (y - 0.7) * k
    place(
      'egg',
      i === 1 ? 0xff9528 : 0xffecaa,
      0.31 + (x - 0.31) * k,
      h,
      0.37,
      0.22 * k,
      0.18 * k,
      0.21 * k,
    )
    place(
      'egg',
      0xffcb32,
      0.31 + (x - 0.31) * k,
      h + 0.065 * k,
      0.37 + 0.05 * k,
      0.092 * k,
      0.08 * k,
      0.09 * k,
    )
  }
}

function person(
  m: Models,
  who: string,
  flowers: number,
  { side, reach, lift }: Gait,
  tuck: number,
  stand: (bounce: boolean) => void,
) {
  const { place } = m
  const moving = who === newcomer
  const owner = who === photographer
  const press = who === printer
  const skin = owner ? 0xe69c63 : 0xffc390
  const shirt = moving ? white : owner ? 0x7b4057 : press ? 0xf4a323 : 0x36b6b3
  const hair = moving
    ? 0x322934
    : owner
      ? 0xada8a1
      : press
        ? 0x873928
        : 0x554453
  const root = (bounce: boolean) => {
    stand(bounce)
    m.stretch(
      (owner ? 1.1 : 1) * (1 - 0.24 * tuck),
      moving ? 1.08 : press ? 0.94 : 1,
      1,
    )
  }
  root(false)
  for (const s of [-1, 1]) {
    const up = s === side ? 0 : lift
    const swing = reach * s
    place(
      'tube',
      moving ? 0x335690 : ink,
      s * 0.15,
      0.36 + up * 0.6,
      swing * 0.16,
      0.21,
      0.64,
      0.21,
      -swing * 0.42,
    )
    place(
      'egg',
      moving ? white : 0x583b37,
      s * 0.15,
      0.12 + up,
      0.06 + (swing * step) / 2,
      0.28,
      0.23,
      0.4,
    )
  }
  root(true)
  for (const s of [-1, 1]) {
    // 腰に当てた手も、歩く間は下ろして振る。
    const hip = press && s === -1 && !reach
    const swing = reach * s
    place(
      'egg',
      shirt,
      s * 0.36,
      1.04,
      -swing * 0.06,
      0.245,
      0.32,
      0.26,
      swing * 0.3,
      0,
      s * (hip ? 0.9 : 0.38),
    )
    place(
      'egg',
      skin,
      s * 0.41,
      0.85,
      0.105 - swing * 0.17,
      0.21,
      0.37,
      0.225,
      -0.52 + swing * 0.5,
      0,
      hip ? -0.86 : 0,
    )
  }
  place('egg', shirt, 0, 0.92, 0, 0.8, 0.91, 0.68)
  if (moving) {
    place('bevel', 0x35648a, 0, 0.91, -0.32, 0.63, 0.66, 0.32)
    for (const s of [-1, 1])
      place('tube', 0x386793, s * 0.26, 1.1, 0.19, 0.066, 0.38, 0.077, -0.45)
    bird(m, 0.99, 0.337, 1)
    if (flowers) bouquet(m, flowers)
  } else if (owner) {
    for (const side of [-1, 1])
      place(
        'tube',
        ink,
        side * 0.17,
        1.09,
        0.29,
        0.041,
        0.54,
        0.041,
        -0.48,
        0,
        -side * 0.24,
      )
    place('bevel', ink, 0, 0.88, 0.39, 0.51, 0.37, 0.23)
    place('box', white, 0, 1.005, 0.39, 0.49, 0.08, 0.23)
    place('tube', 0xe6bc65, 0, 0.87, 0.52, 0.26, 0.12, 0.26, Math.PI / 2)
    place('tube', ink, 0, 0.87, 0.59, 0.2, 0.07, 0.2, Math.PI / 2)
  } else {
    place('bevel', press ? 0x493c69 : white, 0, 0.88, 0.28, 0.56, 0.65, 0.14)
    place('box', press ? 0xffb234 : 0x208d90, 0, 0.88, 0.36, 0.34, 0.14, 0.035)
  }
  place('egg', hair, 0, 1.53, -0.08, 0.99, 0.94, 0.96)
  place('egg', skin, 0, 1.48, 0.092, 0.9, 0.79, 0.87)
  for (const s of [-1, 1]) {
    place('egg', 0x312435, 0.13 * s, 1.5, 0.49, 0.07, 0.17, 0.054)
    place('egg', skin, 0.438 * s, 1.48, 0.05, 0.12, 0.18, 0.15)
    if (owner || who === cleaner)
      place('spoke', ink, 0.147 * s, 1.51, 0.513, 0.266, 0.244, 0.4)
  }
  if (owner) {
    place('egg', 0x514054, -0.05, 1.97, -0.04, 1.2, 0.45, 1.12, 0, 0, 0.16)
    place('tube', 0x392d40, 0, 1.85, 0, 0.99, 0.11, 0.99)
    place('egg', 0xe0aa50, -0.17, 2.19, -0.12, 0.13, 0.11, 0.13)
    for (const side of [-1, 1])
      place('egg', 0xada8a1, side * 0.42, 1.64, -0.12, 0.28, 0.53, 0.58)
  } else if (press) {
    place('egg', hair, 0, 1.88, -0.36, 0.66, 0.65, 0.64)
    place('tube', 0xf7ac25, 0, 1.86, -0.08, 1.01, 0.11, 0.98)
    place('egg', hair, -0.2, 1.78, 0.22, 0.58, 0.31, 0.48, 0, 0, 0.4)
  } else if (who === cleaner) {
    for (const s of [-1, 1])
      place('egg', hair, 0.37 * s, 1.58, -0.043, 0.34, 0.76, 0.76)
    place('bevel', 0x5bd6c9, 0.39, 1.74, 0.23, 0.22, 0.074, 0.09, 0, 0.62)
  } else {
    for (const s of [-1, 0, 1])
      place('egg', hair, s * 0.27, 1.85, 0.17, 0.47, 0.42, 0.54, 0, 0, 0.37)
    place('egg', hair, -0.14, 2, 0, 0.23, 0.37, 0.27, 0, 0, 0.88)
  }
}

/** 物語の人を一人描く。座標は描画の原点から。 */
export function drawPerson(
  m: Models,
  p: Person,
  { x, y, z }: { x: number; y: number; z: number },
  look: { flowers: number; reduced: boolean },
) {
  const phase = p.stride % 1
  const arc = Math.sin(phase * Math.PI) * p.swing
  m.detailLayer(true)
  m.at(x, y, z, p.angle)
  m.contact(0, 0, 1, 0.8)
  person(
    m,
    p.who,
    look.flowers,
    {
      side: Math.floor(p.stride) % 2 ? 1 : -1,
      reach: (1 - 2 * phase) * p.swing * (Math.floor(p.stride) % 2 ? 1 : -1),
      lift: 0.15 * arc,
    },
    p.tuck,
    (bounce) =>
      m.at(x, y + (bounce && !look.reduced ? 0.06 * arc : 0), z, p.angle),
  )
  m.detailLayer(false)
}

export function ticket(m: Models, x: number, z: number) {
  m.detailLayer(true)
  m.at(x, 0.94, z, 0.41)
  for (const side of [-1, 1]) {
    m.place(
      'egg',
      0xffc390,
      side * 0.7,
      -0.1,
      0.17,
      0.4,
      0.19,
      0.2,
      0,
      0,
      -side * 0.22,
    )
    m.place('egg', 0xffc390, side * 0.59, -0.06, 0.27, 0.15, 0.17, 0.15)
  }
  m.rotateX(-0.7)
  m.stretch(1.42, 1.42, 1)
  m.place('sheen', 0xf2e4ca, 0, 0, 0.12, 0.89, 0.49, 0.032)
  m.place('mark', 0x519ec6, 0, 0, 0.14, 0.84, 0.44, 0.01)
  m.place('sheen', 0xf2e4ca, 0, 0, 0.15, 0.8, 0.4, 0.01)
  m.place('egg', blue, 0, -0.045, 0.16, 0.34, 0.17, 0.018, 0, 0, 0.27)
  m.place('egg', blue, 0.134, 0.04, 0.16, 0.143, 0.143, 0.018)
  m.place(
    'point',
    0xffa723,
    0.235,
    0.04,
    0.16,
    0.067,
    0.096,
    0.018,
    0,
    0,
    -Math.PI / 2,
  )
  m.place('sheen', white, 0.153, 0.057, 0.175, 0.033, 0.033, 0.008)
  for (const i of [0, 1]) {
    m.place(
      'egg',
      blue,
      -0.2,
      -0.062 - 0.05 * i,
      0.16,
      0.19,
      0.058,
      0.018,
      0,
      0,
      -0.23 + 0.64 * i,
    )
    m.place(
      'egg',
      0x2886db,
      -0.11 + 0.065 * i,
      0.054,
      0.18,
      0.095,
      0.26,
      0.018,
      0,
      0,
      0.8 - 0.32 * i,
    )
  }
  m.detailLayer(false)
}

type Actor = Point & { angle: number }

export function redFlower(
  m: Models,
  lachlan: Actor,
  nerida: Actor,
  progress: number,
  k: number,
) {
  const at = (a: Actor, x: number, z: number) => ({
    x: a.x + Math.cos(a.angle) * x + Math.sin(a.angle) * z,
    z: a.z - Math.sin(a.angle) * x + Math.cos(a.angle) * z,
  })
  const bunch = at(lachlan, 0.33, 0.53)
  const hand = at(nerida, -0.41, 0.46)
  const chest = at(lachlan, -0.17, 0.56)
  const from = progress < 1 ? bunch : hand
  const to = progress < 1 ? hand : chest
  const t = progress < 1 ? progress : progress - 1
  const y =
    1.21 - 0.13 * (1 - Math.abs(progress - 1)) + 0.13 * Math.sin(t * Math.PI)
  m.detailLayer(true)
  m.at(from.x + (to.x - from.x) * t, y, from.z + (to.z - from.z) * t, 0.46)
  const size = 1.45 * k
  m.stretch(size, size, size)
  m.place('tube', 0x439d4a, -0.04, -0.2, 0, 0.043, 0.48, 0.043, 0, 0, -0.21)
  m.place(
    'egg',
    0x84b831,
    0.026,
    -0.247,
    0.014,
    0.092,
    0.24,
    0.065,
    -0.2,
    0,
    -1.02,
  )
  m.rotateX(-0.48)
  for (let i = 0; i < 7; i++) {
    const a = (i * 2 * Math.PI) / 7
    m.place(
      'glow',
      i < 4 ? 0xe5192d : 0xc90f26,
      0.086 * Math.cos(a),
      0.08 * Math.sin(a),
      0,
      0.137,
      0.139,
      0.14,
    )
    m.place(
      'glow',
      0xed4225,
      0.061 * Math.cos(a + 0.45),
      0.06 * Math.sin(a + 0.45),
      0.058,
      0.082,
      0.083,
      0.072,
    )
  }
  m.place('glow', 0xffc432, 0, 0.01, 0.088, 0.105, 0.106, 0.09)
  m.detailLayer(false)
}
