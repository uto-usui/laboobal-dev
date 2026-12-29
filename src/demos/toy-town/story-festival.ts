import type { Models, Cast } from './models'
import type { Point } from './lanes'
import type { View } from './street'

export const evening = 18.3
const duration = 4
const halfWidth = 2.46
const offset = -0.13

export const posts = (site: Point) =>
  [-1, 1].map((side) => ({
    x: site.x + side * halfWidth,
    z: site.z + offset,
    r: 0.29,
  }))

function smooth(t: number) {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}

export class Festival {
  private from?: number
  private elapsed = 0
  private arch?: Cast
  private quiet?: boolean

  get preparing() {
    return this.from !== undefined && this.elapsed < duration
  }
  get visible() {
    return this.from !== undefined
  }

  time(next: string | undefined, hour: number, dt: number) {
    if (next !== 'welcome') return
    // 深夜からは日付をまたいで夕方へ戻す。間に昼の光を挟まない。
    this.from ??= hour < 4.4 ? hour + 24 : hour
    this.elapsed = Math.min(duration, this.elapsed + dt)
    if (!this.preparing) return evening
    // 月から日差しに切り替わる時間帯に余裕を持たせ、影が急に回らないようにする。
    const night = Math.min(1.5, Math.max(0, this.from - 20.4) * 0.5)
    if (this.elapsed < night)
      return (
        (this.from + (20.4 - this.from) * smooth(this.elapsed / night)) % 24
      )
    const from = Math.min(this.from, 20.4)
    return (
      from +
      (evening - from) * smooth((this.elapsed - night) / (duration - night))
    )
  }

  draw(m: Models, view: View, x: number, z: number, reduced: boolean) {
    if (!this.elapsed || !view.sees(x, z, 5, 6, 3)) return
    // 途中で設定が変わっても、組み上がったアーチを巻き戻さない。
    this.quiet ??= reduced
    const t = Math.min(1, this.elapsed / (this.quiet ? 0.55 : 2.6))
    if (t < 1) {
      m.at(x, 0, z + offset)
      garland(m, t, this.quiet)
    } else {
      this.arch ??= m.cast(() => {
        m.at(0, 0, offset)
        garland(m, 1, false)
      })
      m.stamp(this.arch, x, z)
    }
  }
}

const greens = [0x336548, 0x51874a, 0x758f35, 0x49774b]
const petals = [0xe73724, 0xff8622, 0xd12828, 0xf65826, 0xffb12a]

function bloom(
  { place }: Models,
  x: number,
  y: number,
  z: number,
  r: number,
  i: number,
) {
  const color = petals[i % petals.length]
  place('puff', color, x, y, z, r * 1.6, r * 1.42, r * 1.26)
  for (let j = 0; j < 7; j++) {
    const a = i + (j * Math.PI * 2) / 7
    place(
      'puff',
      j % 3 === 0 ? 0xff6335 : color,
      x + Math.cos(a) * r * 0.64,
      y + Math.sin(a) * r * 0.59,
      z + r * 0.34,
      r * 0.82,
      r * 0.76,
      r * 0.76,
    )
  }
  place(
    'egg',
    0xffce39,
    x,
    y + r * 0.23,
    z + r * 0.77,
    r * 0.87,
    r * 0.82,
    r * 0.48,
    -0.46,
  )
}

function garland(m: Models, t: number, reduced: boolean) {
  const { place } = m
  const k = smooth(t)
  const at = (a: number) => ({
    x: halfWidth * Math.cos(a),
    y: 2.14 + 2.05 * Math.sin(a),
  })
  for (const s of [-1, 1]) {
    const x = s * halfWidth
    const h = reduced ? k : smooth(t * 2.7)
    const b = reduced ? k : smooth(t * 4)
    m.contact(x, 0, 0.87 * b, 0.68 * b)
    place('cone', 0x567c7b, x, 0.285 * b, 0, 0.63 * b, 0.56 * b, 0.63 * b)
    place('tube', 0xb3b9a6, x, 0.56 * b, 0, 0.63 * b, 0.07 * b, 0.63 * b)
    place('tube', 0x483e34, x, 0.599 * b, 0, 0.54 * b, 0.02 * b, 0.54 * b)
    place('tube', 0xb17a3c, x, 1.14 * h, 0, 0.119 * h, 2.28 * h, 0.119 * h)
    place(
      'tube',
      0xeac277,
      x + s * 0.075 * h,
      1.16 * h,
      0,
      0.067 * h,
      2.32 * h,
      0.067 * h,
      0,
      0,
      s * 0.04,
    )
    for (const y of [0.81, 1.88, 2.15]) {
      for (const n of [-1, 0, 1])
        place(
          'tube',
          0xffda93,
          x,
          (y + n * 0.035) * h,
          0,
          0.19 * h,
          0.032 * h,
          0.19 * h,
          0,
          0,
          n * 0.1,
        )
    }
    for (let i = 0; i < 5; i++) {
      const a = i * 1.87 + s,
        u = Math.cos(a)
      place(
        'leaf',
        greens[i % 4],
        x + 0.18 * u * b,
        (0.64 + i * 0.047) * b,
        0.15 * Math.sin(a) * b,
        0.19 * b,
        0.52 * b,
        0.16 * b,
        0,
        0,
        -u * 0.85,
      )
    }
    for (let i = 0; i < 3; i++)
      bloom(
        m,
        x + (i - 1) * 0.19 * b,
        (0.87 + i * 0.097) * b,
        0.15 * b,
        0.14 * b,
        i + (s + 1),
      )
  }
  const count = 30
  for (let i = 0; i < count; i++) {
    const a = at((i * Math.PI) / count),
      b = at(((i + 1) * Math.PI) / count)
    const dx = b.x - a.x,
      dy = b.y - a.y
    const scale = reduced
      ? k
      : smooth((t - 0.25 - Math.min(i, count - 1 - i) / count) * 4)
    if (!scale) continue
    place(
      'tube',
      0x88602d,
      (a.x + b.x) / 2,
      (a.y + b.y) / 2,
      0,
      0.105 * scale,
      (Math.hypot(dx, dy) + 0.022) * scale,
      0.105 * scale,
      0,
      0,
      Math.atan2(-dx, dy),
    )
    const theta = ((i + 0.5) * Math.PI) / count
    const { x, y } = at(theta)
    for (const j of [-1, 1]) {
      const dir = i * 1.73 + j
      place(
        'leaf',
        greens[(i + j + 1) % 4],
        x + j * Math.cos(theta) * 0.095,
        y + j * Math.sin(theta) * 0.095,
        0.064,
        0.18 * scale,
        (0.37 + Math.cos(dir) * 0.07) * scale,
        0.12 * scale,
        0.42,
        0,
        theta + j * 0.88,
      )
    }
    const f = reduced
      ? k
      : smooth((t - 0.36 - Math.min(i, count - 1 - i) / count) * 6)
    if (f && i % 4 !== 2)
      bloom(
        m,
        x + 0.06 * Math.cos(i * 1.9),
        y + 0.047 * Math.sin(i * 2.2),
        0.17,
        (0.157 + Math.sin(i * 1.7) * 0.04) * f,
        i,
      )
  }
}
