import type { Models } from './models'
import type { Listening } from './story-view'
import type { bicycle } from './storefront'

const newcomer = '越してきた人'
const attendant = '駐輪場のおじさん'
const printer = '印刷屋さん'
const cleaner = 'クリーニング屋さん'
const ink = 0x29364a,
  white = 0xfff4dc,
  blue = 0x2364ba

export function group({ x, z, scene }: Listening, page = 0) {
  const trio = scene.cast.length === 3
  const atGate = scene.id === 'festival' && page < 3
  const positions = trio
    ? [[-0.31, -0.52], [1.28, -0.09], atGate ? [-2.05, -0.78] : [-1.02, 0.61]]
    : [
        [-0.88, 0.38],
        [0.88, -0.38],
      ]
  return scene.cast.map((who, i) => {
    const [dx, dz] = positions[i]
    const angle =
      atGate && i < 2
        ? Math.atan2(positions[1 - i][0] - dx, positions[1 - i][1] - dz)
        : Math.atan2(-dx, -dz)
    return {
      who,
      x: x + dx,
      z: z + dz,
      angle,
      height: who === newcomer ? 2.5 : 2.37,
      page,
    }
  })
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

function bouquet({ place }: Models) {
  for (let i = -1; i <= 1; i++) {
    const x = 0.31 + i * 0.13,
      y = 1.14 - Math.abs(i) * 0.08
    place(
      'tube',
      0x37864c,
      0.31 + i * 0.065,
      y - 0.24,
      0.37,
      0.036,
      0.49,
      0.036,
      0,
      0,
      -i * 0.31,
    )
    place('egg', i === 1 ? 0xff9528 : 0xe92b37, x, y, 0.37, 0.22, 0.18, 0.21)
    place('egg', 0xffcb32, x, y + 0.065, 0.42, 0.092, 0.08, 0.09)
  }
}

function person(
  m: Models,
  who: string,
  festival: boolean,
  page: number,
  welcome: boolean,
) {
  const { place } = m
  const moving = who === newcomer
  const guard = who === attendant
  const press = who === printer
  const skin = guard ? 0xe69c63 : 0xffc390
  const shirt = moving ? white : guard ? 0x5c88a1 : press ? 0xf4a323 : 0x36b6b3
  const hair = moving
    ? 0x322934
    : guard
      ? 0x908782
      : press
        ? 0x873928
        : 0x554453
  m.stretch(guard ? 1.1 : 1, moving ? 1.08 : press ? 0.94 : 1, 1)
  for (const s of [-1, 1]) {
    place('tube', moving ? 0x335690 : ink, s * 0.15, 0.36, 0, 0.21, 0.64, 0.21)
    place(
      'egg',
      moving ? white : 0x583b37,
      s * 0.15,
      0.12,
      0.06,
      0.28,
      0.23,
      0.4,
    )
    const hip = press && s === -1
    place(
      'egg',
      shirt,
      s * 0.36,
      1.04,
      0,
      0.245,
      0.32,
      0.26,
      0,
      0,
      s * (hip ? 0.9 : 0.38),
    )
    place(
      'egg',
      skin,
      s * 0.41,
      0.85,
      0.105,
      0.21,
      0.37,
      0.225,
      -0.52,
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
    if (festival) bouquet(m)
    if (welcome && page >= 4) {
      place('tube', 0x4a9746, 0, 0.93, 0.36, 0.032, 0.32, 0.032, 0, 0, -0.3)
      place('egg', 0xe6273a, 0.044, 1.09, 0.35, 0.2, 0.18, 0.17)
    }
  } else if (!guard) {
    place('bevel', press ? 0x493c69 : white, 0, 0.88, 0.28, 0.56, 0.65, 0.14)
    place('box', press ? 0xffb234 : 0x208d90, 0, 0.88, 0.36, 0.34, 0.14, 0.035)
  }
  place('egg', hair, 0, 1.53, -0.08, 0.99, 0.94, 0.96)
  place('egg', skin, 0, 1.48, 0.092, 0.9, 0.79, 0.87)
  for (const s of [-1, 1]) {
    place('egg', 0x312435, 0.13 * s, 1.5, 0.49, 0.07, 0.17, 0.054)
    place('egg', skin, 0.438 * s, 1.48, 0.05, 0.12, 0.18, 0.15)
    if (guard || who === cleaner)
      place('spoke', ink, 0.147 * s, 1.51, 0.513, 0.266, 0.244, 0.4)
  }
  if (welcome && (!moving || page < 3)) {
    place('bevel', 0x2d914a, -0.37, 0.85, 0.29, 0.34, 0.07, 0.11)
    place('gable', 0xff4c3f, -0.37, 0.974, 0.29, 0.34, 0.2, 0.11)
    for (const x of [-0.43, -0.33])
      place('egg', ink, x, 0.953, 0.35, 0.03, 0.043, 0.02)
  }
  if (guard) {
    place('egg', ink, 0, 1.93, 0, 1.08, 0.48, 1.04)
    place('tube', ink, 0, 1.83, 0.36, 0.89, 0.084, 0.62)
    place('box', 0xffc14a, 0, 1.96, 0.513, 0.2, 0.084, 0.043)
    place('egg', hair, 0, 1.315, 0.47, 0.335, 0.125, 0.103)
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

export function drawGroup(
  m: Models,
  stage: Listening,
  cast: ReturnType<typeof group>,
  bike: typeof bicycle,
  waiting = false,
) {
  m.detailLayer(true)
  const festival = cast.length === 3
  for (const a of cast) {
    m.at(a.x, 0, a.z, a.angle)
    m.contact(0, 0, 1, 0.8)
    person(m, a.who, festival, a.page, stage.scene.id === 'welcome')
  }
  if (waiting) {
    m.detailLayer(false)
    return
  }
  if (
    stage.scene.id === 'payment' ||
    stage.scene.id === 'photo' ||
    stage.scene.id === 'seventeen'
  ) {
    m.at(stage.x, 0, stage.z, 0.41)
    for (const side of [-1, 1]) {
      m.place(
        'egg',
        side > 0 && stage.scene.id === 'photo' ? 0xe69c63 : 0xffc390,
        side * 0.57,
        0.99,
        0.11,
        0.57,
        0.19,
        0.2,
        0,
        0,
        -side * 0.22,
      )
    }
    const ticket = stage.scene.id === 'payment'
    m.place('bevel', white, 0, 1.02, 0, 0.79, 0.44, 0.048, -0.57)
    if (ticket) {
      m.place('box', 0x69b7d6, 0, 1.02, 0.024, 0.71, 0.34, 0.025, -0.57)
      m.place('box', white, 0, 1.04, 0.044, 0.67, 0.3, 0.02, -0.57)
      bird(m, 1.05, 0.09, 1.36)
    } else {
      m.place('box', 0x957760, 0, 1.04, 0.03, 0.69, 0.33, 0.018, -0.57)
      for (let i = -2; i <= 2; i++) {
        m.place('egg', 0xffce91, i * 0.108, 1.09, 0.065, 0.073, 0.094, 0.075)
        m.place(
          'egg',
          i % 2 ? 0x744439 : 0x544649,
          i * 0.108,
          1,
          0.1,
          0.11,
          0.116,
          0.06,
        )
      }
    }
  }
  if (festival) {
    m.at(stage.x + 2.11, 0, stage.z + 0.59, 0.67)
    m.stretch(0.86, 0.86, 0.86)
    bike(m, 0, 0, 0xbf472c)
  }
  m.detailLayer(false)
}
