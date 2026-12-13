import type { Model, Ring } from './model'

const bell = (x: number, w: number) => Math.exp(-((x / w) ** 2))

// 顎を原点とし、眉弓、眼窩、頬骨、鼻翼、唇の起伏を一続きの面に彫る。
export function face(m: Model, hero = false) {
  const skin = hero ? 0xd59d80 : 0xfff5eb
  m.surface('skin', 0.65)
  m.loft(
    skin,
    [
      [-0.117, 0.06, 0.053, -0.019],
      [-0.05, 0.052, 0.052, -0.015],
      [0.022, 0.05, 0.053, -0.01],
      [0.09, 0.053, 0.056, -0.012],
    ],
    1,
    12,
    (p) => {
      p.shade *= 0.65 - 0.18 * Math.cos(p.y * 18)
    },
  )
  m.surface('face', 0.61)
  const profile: Ring[] = [
    [0, 0.018, 0.022, 0.064],
    [0.005, 0.032, 0.034, 0.055],
    [0.014, 0.044, 0.049, 0.043],
    [0.026, 0.054, 0.061, 0.03],
    [0.04, 0.062, 0.072, 0.021],
    [0.063, 0.067, 0.083, 0.011],
    [0.088, 0.073, 0.092, 0.005],
    [0.108, 0.073, 0.092, 0.004],
    [0.126, 0.072, 0.094, 0.005],
    [0.158, 0.071, 0.094, 0.002],
    [0.183, 0.067, 0.085, -0.002],
    [0.206, 0.055, 0.068, -0.006],
    [0.221, 0.034, 0.043, -0.009],
    [0.226, 0.008, 0.01, -0.01],
  ]
  const rows: Ring[] = []
  for (let i = 1; i < profile.length; i++) {
    const a = profile[i - 1],
      b = profile[i]
    const n = Math.ceil((b[0] - a[0]) / (hero ? 0.0022 : 0.009))
    for (let j = 0; j < n; j++) {
      const mix = (k: number) =>
        (a[k] ?? 0) * (1 - j / n) + ((b[k] ?? 0) * j) / n
      rows.push([mix(0), mix(1), mix(2), mix(3)])
    }
  }
  rows.push(profile[profile.length - 1])
  m.loft(skin, rows, 0.94, hero ? 112 : 32, (p, a) => {
    const x = Math.abs(p.x),
      y = p.y
    if (Math.cos(a) > 0) {
      const eye = bell(x - 0.031, 0.017)
      p.z +=
        0.006 * bell(x - 0.041, 0.019) * bell(y - 0.085, 0.016) +
        eye *
          (0.003 * bell(y - 0.125, 0.008) -
            0.007 * bell(y - 0.108, 0.011) +
            0.003 * bell(y - 0.108, 0.004)) +
        0.016 * bell(x, 0.009) * bell(y - 0.087, 0.029) +
        0.019 * bell(x, 0.011) * bell(y - 0.074, 0.009) +
        0.011 * bell(x - 0.011, 0.006) * bell(y - 0.069, 0.006) +
        0.007 * bell(x, 0.027) * bell(y - 0.045, 0.019) +
        0.003 *
          bell(x, 0.019) *
          (bell(y - 0.039, 0.004) + bell(y - 0.046, 0.003))
      p.shade *=
        1 -
        0.17 * eye * bell(y - 0.111, 0.009) -
        0.13 * bell(y - 0.064, 0.004) * bell(x, 0.017)
    }
    // 正面の投影と耳の間をぼかし、首と同じ地色へ戻す。
    if (p.y > 0.168) p.shade *= Math.max(0.046, 1 - (p.y - 0.168) * 81)
    p.u = p.x
    p.v = Math.max(0, Math.min(1, (Math.cos(a) - 0.22) * 2.6))
  })
  m.surface('skin', 0.68)
  for (const s of [-1, 1]) {
    m.oval(
      skin,
      0.073 * s,
      0.084,
      0.001,
      0.012,
      0.028,
      0.017,
      1,
      hero ? 16 : 8,
      6,
      (p) => {
        p.z -= 0.26 * (p.y - 0.084)
      },
    )
    m.oval(
      hero ? 0x9d614e : 0xb99789,
      0.082 * s,
      0.085,
      0.003,
      0.004,
      0.017,
      0.01,
      1,
      8,
      4,
    )
    if (hero) {
      m.oval(skin, 0.085 * s, 0.079, 0.008, 0.003, 0.01, 0.005)
      m.oval(0x512821, s * 0.009, 0.067, 0.106, 0.0026, 0.0013, 0.003)
    }
  }
  if (!hero) {
    m.surface('glasses', 0.38, 0)
    const frame = 0x352f2b
    m.oval(frame, 0, 0.112, 0.112, 0.011, 0.0014, 0.002, 0.6, 8, 4)
    for (const s of [-1, 1]) {
      for (const y of [0.097, 0.122])
        m.oval(
          frame,
          0.034 * s,
          y,
          0.106,
          0.027,
          0.0013,
          0.002,
          0.56,
          8,
          4,
          (p) => {
            p.z -= (Math.abs(p.x) - 0.034) * 0.18
          },
        )
      for (const x of [0.008, 0.06])
        m.oval(
          frame,
          x * s,
          0.109,
          0.106 - (x - 0.034) * 0.18,
          0.0015,
          0.013,
          0.002,
          0.57,
          6,
          4,
        )
      m.oval(
        frame,
        0.067 * s,
        0.118,
        0.049,
        0.002,
        0.002,
        0.055,
        0.55,
        8,
        4,
        (p) => {
          p.x -= 0.14 * (p.z - 0.049) * s
        },
      )
    }
  }
}

// 毛先で額角と襟足をつなぐ。太い束は輪郭に、細い毛は束に沿った反射に使う。
export function hair(m: Model, hero = false) {
  m.surface('hair', 0.66)
  // 表面の束が分かれても地肌が筋状に出ないように、短い毛の層を内側に敷く。
  m.loft(
    hero ? 0x201a19 : 0xd3cfcd,
    [
      [0.061, 0.074, 0.089, 0.002],
      [0.092, 0.077, 0.099, 0.002],
      [0.13, 0.076, 0.103, 0.002],
      [0.155, 0.075, 0.099, 0.002],
      [0.18, 0.072, 0.094, -0.001],
      [0.2, 0.063, 0.079, -0.004],
      [0.22, 0.042, 0.055, -0.006],
      [0.23, 0.016, 0.021, -0.009],
    ],
    0.94,
    hero ? 64 : 32,
    (p, a, t) => {
      p.y += Math.max(0, Math.cos(a)) ** 1.65 * 0.097 * Math.max(0, 1 - t * 1.6)
      if (p.z > 0) p.z *= 0.937
      p.x *= 0.98
      p.u = a
      p.v = t
      p.shade *= 0.68
    },
  )
  const steps = hero ? 34 : 14
  const rings: Ring[] = Array.from({ length: steps + 1 }, (_, i) => [i, 1, 1])
  m.loft(hero ? 0x2b211e : 0xffffff, rings, 1, hero ? 192 : 40, (p, a, t) => {
    const front = Math.max(0, Math.cos(a))
    const side = Math.sin(a)
    const noise =
      Math.sin(17 * a + 0.8) + 0.5 * Math.sin(31 * a) + 0.4 * Math.sin(59 * a)
    const part = Math.exp(-((side + 0.38) ** 2) * 19) * front
    const end =
      0.033 +
      0.066 * side ** 2 +
      0.112 * front ** 2.5 +
      0.018 * part +
      0.003 * noise -
      0.017 * side * front +
      0.004 * Math.sin(4 * a)
    const progress = Math.max(0, (t * steps - 1) / (steps - 1))
    const y = end + (0.236 - end) * Math.sin((progress * Math.PI) / 2)
    const r = Math.sqrt(
      Math.max(0.0001, 1 - ((Math.max(y, 0.133) - 0.133) / 0.103) ** 2),
    )
    const sweep =
      a + 0.41 * Math.sin(progress * Math.PI) + 0.12 * progress + 0.013 * noise
    const volume =
      (t === 0 ? 0.75 : 1) +
      0.013 * noise +
      0.01 * Math.sin(26 * a + progress * 4)
    p.x = r * Math.sin(sweep) * 0.084 * volume - 0.009 * progress ** 3
    p.y = y - (0.006 * part - 0.002 * noise) * r
    p.z =
      r * Math.cos(sweep) * 0.118 * volume -
      0.005 -
      0.003 * (1 - front) * (1 - progress) +
      0.032 * (1 - front) * (1 - progress) ** 3
    p.shade =
      (0.89 + 0.14 * noise - 0.4 * part) * (0.55 + 0.45 * Math.min(t * 5, 1))
    p.u = a
    p.v = progress
  })
  if (!hero) return
  // 額とこめかみでは束を離れた細い毛先も見える。
  for (let i = 0; i < 120; i++) {
    const a = (i / 119 - 0.5) * 2.7,
      side = Math.sin(a),
      front = Math.cos(a)
    const rand = Math.sin(i * 74.377)
    const end =
      0.091 +
      0.043 * front ** 2 +
      0.014 * bell(side + 0.38, 0.33) +
      0.011 * rand -
      0.01 * side * front
    const lock: Ring[] = []
    for (let j = 0; j <= 10; j++) {
      const t = j / 10,
        y = end + (0.217 - end) * t
      const angle = a + 0.39 * t + 0.026 * rand * Math.sin(t * 4)
      const r = Math.sqrt(1 - ((Math.max(y, 0.136) - 0.136) / 0.105) ** 2)
      const width = 0.00009 + (0.00088 + 0.00041 * rand) * Math.min(1, t * 3)
      lock.push([
        y,
        width,
        width,
        0.12 * r * Math.cos(angle) - 0.001 - 0.012 * t,
        0.086 * r * Math.sin(angle),
      ])
    }
    m.surface('plain', 0.74)
    m.loft(i % 3 ? 0x241c1c : 0x382724, lock, 1, 5)
  }
}

export function longerHair(m: Model) {
  m.surface('longHair', 0.48)
  m.loft(
    0xffffff,
    [
      [-0.131, 0.091, 0.026, -0.129],
      [-0.115, 0.098, 0.043, -0.126],
      [-0.075, 0.103, 0.055, -0.106],
      [-0.011, 0.099, 0.071, -0.077],
      [0.046, 0.093, 0.082, -0.052],
      [0.093, 0.089, 0.084, -0.042],
      [0.146, 0.081, 0.083, -0.036],
      [0.175, 0.067, 0.065, -0.029],
    ],
    0.88,
    30,
    (p, a, t) => {
      const curl = Math.sin(a * 13 + 3 * t)
      p.y += 0.016 * curl * (1 - t)
      p.x += 0.004 * curl + 0.007 * Math.sin(t * 7)
      p.z += 0.003 * curl
      p.shade *= 0.83 + 0.18 * curl
      p.u = a
    },
  )
}
