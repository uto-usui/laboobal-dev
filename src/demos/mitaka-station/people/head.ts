import type { Model, Ring } from './model'

const bell = (x: number, w: number) => Math.exp(-((x / w) ** 2))

// 顎を原点とし、眉弓、眼窩、頬骨、鼻翼、唇の起伏を一続きの面に彫る。
export function face(m: Model, hero = false) {
  const skin = hero ? 0xd59d80 : 0xfff5eb
  m.surface('skin', 0.65)
  m.loft(
    skin,
    [
      [-0.129, 0.059, 0.053, -0.019],
      [-0.078, 0.055, 0.051, -0.015],
      [-0.05, 0.047, 0.047, -0.013],
      [-0.023, 0.044, 0.046, -0.01],
      [0.022, 0.045, 0.049, -0.01],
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

// 刈り上げは地肌に描き、その上にかかる長い毛だけに厚みを持たせる。
function strand(a: number, t: number, extra = 0) {
  const side = Math.sin(a),
    front = Math.cos(a)
  const fringe = Math.max(front, 0)
  const part = bell(a + 0.51, 0.172)
  const wave =
    Math.sin(13 * a + 0.7) + 0.62 * Math.sin(27 * a) + 0.4 * Math.sin(43 * a)
  const end =
    0.083 +
    0.051 * side ** 2 +
    0.077 * fringe ** 4 -
    0.023 * fringe * side +
    0.023 * part -
    0.015 * bell(Math.abs(a) - 1.24, 0.18) +
    0.005 * wave -
    extra
  const angle = Math.asin((end - 0.13) / 0.108) * (1 - t) + (Math.PI / 2) * t
  const lift = Math.sin(Math.PI * t)
  // 頭頂から分け目に向かう毛と、額の上で左右へ分かれる毛の流れをつなぐ。
  const sweep =
    a -
    0.63 * fringe * Math.tanh((a + 0.51) * 2.2) * lift +
    0.2 * side * lift +
    0.12 * t +
    0.019 * wave * (1 - t) ** 2
  const r =
    Math.cos(angle) *
    (1 + 0.022 * wave * lift + 0.014 * Math.sin(8 * a + 4 * t) - 0.027 * part)
  const y = 0.13 + 0.108 * Math.sin(angle)
  const width = 0.075 + 0.006 * lift + 0.005 * fringe
  const depth = 0.093 + 0.012 * lift + 0.014 * fringe
  const x = width * r * Math.sin(sweep) - 0.004 * t * t + 0.003 * fringe * lift
  const z =
    depth * r * Math.cos(sweep) - 0.003 - 0.011 * t + 0.005 * fringe * lift
  return {
    x,
    y:
      y +
      lift *
        (0.005 * side -
          0.008 * part -
          0.003 * wave +
          0.003 * Math.sin(5 * a + 1)),
    z,
    shade:
      (0.86 + 0.11 * wave - 0.33 * part) * (0.76 + 0.24 * Math.min(1, t * 5)),
  }
}

export function hair(m: Model, hero = false) {
  const color = hero ? 0x2b221f : 0xffffff
  m.surface('hair', 0.55)
  const steps = hero ? 28 : 12
  const rows: Ring[] = Array.from({ length: steps + 2 }, (_, i) => [i, 1, 1])
  m.loft(color, rows, 1, hero ? 144 : 56, (p, angle, t) => {
    const a = angle - Math.PI
    const u = Math.max(0, (t * (steps + 1) - 1) / steps)
    const lock = strand(a, u)
    const tuck = t === 0 ? 0.88 : 1
    p.x = lock.x * tuck
    p.y = lock.y + (t === 0 ? 0.008 : 0)
    p.z = lock.z * tuck
    p.u = angle / (2 * Math.PI)
    p.v = u
    p.shade = lock.shade * tuck
  })
  // 分け目に近い束ほど高く立ち上げ、額を斜めに横切るように重ねる。
  // 横から見たときの輪郭も束ごとに変わるよう、頭頂の外までふくらませる。
  for (let i = 0; i < 11; i++) {
    const a = -1.17 + 0.218 * i
    const offset = Math.sin(i * 7.159)
    const rows: Ring[] = []
    const steps = hero ? 13 : 7
    for (let j = 0; j <= steps; j++) {
      const t = j / steps
      const curve = Math.sin(Math.PI * t)
      const point = strand(
        a - 0.21 * curve + 0.12 * offset * (1 - t),
        0.045 + 0.89 * t,
        0.01 + 0.012 * offset,
      )
      const width = (0.012 + 0.003 * offset) * curve + 0.0002
      const rise =
        curve * (0.005 + 0.004 * offset + 0.005 * bell(a + 0.51, 0.28))
      rows.push([
        point.y + rise - 0.009 * t ** 5,
        width,
        0.54 * width,
        point.z + rise - 0.003,
        point.x + 0.009 * curve,
      ])
    }
    m.loft(color, rows, 1, hero ? 8 : 5, (p, angle, t) => {
      p.u = 0.5 + (a + 0.115 * Math.sin(angle)) / (2 * Math.PI)
      p.v = t
      p.shade *= 0.93 + 0.1 * offset
    })
  }
  // 額と襟足の毛先の長さをずらし、根元は上の面の下に潜らせる。
  const count = hero ? 78 : 30
  for (let i = 0; i < count; i++) {
    const a = (i / count - 0.5) * Math.PI * 2
    const variation = Math.sin(i * 74.377)
    const width = (hero ? 0.0034 : 0.0055) * (0.94 + 0.31 * variation)
    const lock: Ring[] = []
    const n = hero ? 10 : 5
    for (let j = 0; j <= n; j++) {
      const t = j / n
      const point = strand(
        a + 0.087 * variation * (1 - t) ** 2,
        t * 0.59,
        (Math.abs(a) < 1.34 ? 0.014 : 0.008) + 0.007 * variation,
      )
      const w = width * (0.06 + Math.sin(Math.PI * t) ** 0.78)
      const rise =
        1.005 +
        0.026 * Math.sin(t * 4) -
        0.062 * t * t -
        0.035 * Math.max(-Math.cos(a), 0) * (1 - t)
      lock.push([point.y, w, 0.57 * w, point.z * rise, point.x * rise])
    }
    m.loft(color, lock, 1, hero ? 7 : 5, (p, angle, t) => {
      p.u = (a + Math.PI + 0.04 * Math.sin(angle)) / (2 * Math.PI)
      p.v = t * 0.59
      p.shade *= 0.87 + 0.18 * variation
    })
  }
}

export function longerHair(m: Model) {
  m.surface('longHair', 0.56)
  const rows: Ring[] = Array.from({ length: 12 }, (_, i) => [i, 1, 1])
  m.loft(0xffffff, rows, 1, 48, (p, a, t) => {
    // 耳の前に細い房を残し、後ろは首を囲むように落とす。
    const angle =
      Math.PI - (Math.PI - 1.11 + 0.057 * Math.sin(t * 6)) * Math.cos(a)
    const curl = Math.sin(13 * angle + 3 * t) + 0.42 * Math.sin(21 * angle)
    const back = Math.max(0, -Math.cos(angle))
    const radius =
      0.85 +
      0.117 * Math.sin(a) +
      0.023 * curl +
      0.065 * Math.sin(t * 5.2 + 0.2)
    // 後頭部の丸みに重ね、根元をつむじの下に隠す。
    const y = 0.222 * t - (0.094 + 0.028 * back + 0.006 * curl) * (1 - t)
    const taper = Math.sqrt(1 - (Math.max(0, y - 0.12) / 0.104) ** 2)
    p.x =
      0.094 * radius * Math.sin(angle) * taper -
      0.008 * t ** 4 +
      0.002 * Math.sin(t * 8)
    p.z =
      0.119 * radius * Math.cos(angle) * taper -
      0.013 -
      0.04 * (1 - t) ** 2 * back
    p.y = y
    p.shade *= 0.94 + 0.11 * curl
    p.u = 0.5 + angle / (2 * Math.PI)
    p.v = 0.89 * t - 0.41
  })
}
