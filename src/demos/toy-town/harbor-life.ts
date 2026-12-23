import type { Block, House } from './district'
import type { Models } from './models'
import { chimney, stack } from './shops'
import { size } from './lanes'

const mod = (n: number, d: number) => ((n % d) + d) % d

/** 岸につないだ舟。波で上下し、舳先を少し振る。 */
export function drawMoorings(
  m: Models,
  b: Block,
  time: number,
  seen: (p: { x: number; z: number }, margin: number) => boolean,
) {
  for (const d of b.ground.details) {
    if (d.kind !== 'mooring' || !seen(d.p, 3)) continue
    const rock = Math.sin(time * 1.3 + d.p.z)
    const a = d.a + Math.PI / 2 + 0.05 * Math.sin(time * 0.6 + d.w)
    const x = b.x + d.p.x,
      z = b.z + d.p.z
    m.at(x, -2.3 + 0.05 * rock, z, a)
    hull(m, [0xe06a4d, 0x3f8f92, 0xf0b64c][d.w % 3], rock * 0.03)
  }
}

function hull({ place }: Models, c: number, roll: number) {
  place('egg', c, 0, 0.22, 0, 1.52, 0.86, 3.5, 0, 0, roll)
  place('egg', 0xffefd2, 0, 0.42, 0, 1.44, 0.62, 3.34, 0, 0, roll)
  place('egg', 0xa96c47, 0, 0.55, 0, 1.2, 0.5, 3, 0, 0, roll)
  for (const t of [-0.7, 0.45])
    place('plank', 0xe9b176, 0, 0.8, t, 1.2, 0.09, 0.27, 0, 0, roll)
  place('tube', 0xd8a166, 0.2, 0.92, 0, 0.08, 2.5, 0.08, 1.5, 0.16)
  place('ring', 0xf6e3bd, -0.2, 0.86, 1.02, 0.5, 0.5, 0.4, Math.PI / 2)
}

/** 煙突の煙。風下へ流れながらふくらみ、消える前に縮む。 */
export function drawSmoke(m: Models, b: Block, home: House, time: number) {
  if (!chimney(home) || home.n % 2) return
  const u = -home.width * 0.58,
    v = -0.79
  const x =
      b.x + home.p.x + u * Math.cos(home.angle) + v * Math.sin(home.angle),
    z = b.z + home.p.z - u * Math.sin(home.angle) + v * Math.cos(home.angle)
  m.at(x, home.height + stack(home) + 0.05, z)
  for (let k = 0; k < 4; k++) {
    const t = mod(time * 0.24 + k / 4 + home.n * 0.13, 1)
    const s = 0.62 * Math.sin(Math.PI * Math.min(1, t * 1.05)) ** 0.7
    m.place(
      'puff',
      0xf4e9e4,
      t * t * 1.7 + 0.1 * Math.sin(k * 3 + time),
      t * 1.9,
      t * t * 0.8,
      s,
      s * 0.9,
      s,
      k,
      t * 2,
    )
  }
}

/** 風に乗って街の上を渡るカモメ。街の座標で飛ぶので、原点をずらしても途切れない。 */
export function drawGulls(
  m: Models,
  origin: { x: number; y: number },
  p: { x: number; y: number },
  time: number,
) {
  const wx = origin.x * size,
    wz = origin.y * size
  for (let k = 0; k < 4; k++) {
    const span = 74
    const drift = time * (2.3 + k * 0.16)
    const x =
        mod(
          drift * 0.94 + k * 2.1 + 3 * Math.sin(time * 0.21 + k) - wx - p.x,
          span,
        ) -
        span / 2 +
        p.x,
      z =
        mod(
          drift * 0.36 +
            (k % 2) * 1.8 +
            k +
            2 * Math.cos(time * 0.17 + k) -
            wz -
            p.y,
          span,
        ) -
        span / 2 +
        p.y
    if (Math.abs(x - p.x) > 24 || Math.abs(z - p.y) > 26) continue
    const beat = Math.sin(time * 6.4 + k * 2)
    // 羽ばたいては滑る。
    const flap =
      beat * Math.max(0.12, Math.min(1, 1.6 * Math.sin(time * 0.7 + k * 1.9)))
    m.at(
      x,
      7.4 + 0.6 * Math.sin(time * 0.5 + k),
      z,
      1.2 + 0.2 * Math.sin(time * 0.2 + k),
    )
    m.place('egg', 0xfffaf0, 0, 0, 0, 0.34, 0.3, 0.92)
    m.place('egg', 0xfffaf0, 0, 0.09, 0.42, 0.27, 0.26, 0.32)
    m.place('point', 0xf5a63a, 0, 0.07, 0.62, 0.1, 0.22, 0.1, Math.PI / 2)
    for (const s of [-1, 1]) {
      const a = flap * 0.62
      m.place(
        'egg',
        0xf0f3f3,
        s * 0.42,
        0.09 + 0.3 * a,
        0,
        0.88,
        0.08,
        0.4,
        0,
        -s * 0.1,
        s * a,
      )
      m.place(
        'egg',
        0x9fb0bb,
        s * 1,
        0.09 + 0.78 * a,
        -0.12,
        0.66,
        0.07,
        0.27,
        0,
        s * 0.42,
        s * a * 0.5,
      )
    }
  }
}
