import type { Models } from './models'

export function perch(x: number, z: number, angle: number, coat: number) {
  // 縦の塀でも顔が見える側に向き、端からしっぽを垂らす。
  if (angle < -Math.PI / 3) angle += Math.PI
  return {
    x: x + 0.96 * Math.cos(angle),
    z: z - 0.96 * Math.sin(angle),
    angle,
    coat,
    ear: 0,
    rest: 0,
  }
}
type Cat = ReturnType<typeof perch>

export function approach(
  cat: Cat,
  distance: number,
  stopped: boolean,
  dt: number,
) {
  if (distance > 4 && (cat.rest < 0.4 || cat.rest >= 2.8)) {
    cat.ear = cat.rest = 0
    return false
  }
  if (!cat.ear && distance > 3.15) return false
  // 一度伸び始めたら、歩き出しても途中で寝姿に戻さない。
  const before = cat.rest,
    listening = cat.ear < 0.7
  cat.ear = Math.min(0.7, cat.ear + dt)
  if (cat.rest >= 0.4 || (distance < 2.65 && stopped))
    cat.rest = Math.min(2.8, cat.rest + dt)
  else cat.rest = 0
  return listening || cat.rest !== before
}

export function drawCat(
  m: Models,
  c: Cat,
  x: number,
  z: number,
  reduced: boolean,
) {
  const { place } = m
  m.at(x + c.x, 0.92, z + c.z, c.angle)
  const fur = [0xe98635, 0x676077, 0xc68b63][c.coat]
  const stripe = [0xb84b23, 0x383544, 0x794638][c.coat]
  const cream = 0xfff2d6
  const twitch = reduced ? 0 : Math.sin((c.ear * Math.PI) / 0.7) ** 2
  const stretch = reduced
    ? 0
    : Math.sin((Math.max(0, c.rest - 0.4) * Math.PI) / 2.4) ** 2
  const head = -0.24 - 0.19 * stretch
  const h = 0.42 - 0.06 * stretch + 0.04 * twitch
  m.contact(0, 0, 1.22, 0.34)
  place(
    'egg',
    fur,
    0.18,
    0.32 + 0.12 * stretch,
    0,
    1.08 + 0.16 * stretch,
    0.67 + 0.22 * stretch,
    0.67,
    0,
    0,
    0.42 * stretch,
  )
  for (const side of [-1, 1]) {
    place(
      'egg',
      cream,
      head - 0.17 - 0.18 * stretch,
      0.1,
      0.09 + side * 0.125,
      0.34 + 0.4 * stretch,
      0.2,
      0.21,
    )
  }
  // 輪じまの先を少し巻き上げる。
  for (let i = 0; i <= 10; i++) {
    const t = i / 10
    place(
      'egg',
      i > 8 ? cream : i % 4 < 2 ? fur : stripe,
      0.48 + 0.43 * t + 0.1 * Math.sin(6 * t),
      0.26 - 0.58 * t + 0.12 * Math.sin(6 * t) + 0.16 * t * stretch,
      0.12 + 0.28 * Math.sin(t * 2.3),
      0.19,
      0.2,
      0.19,
    )
  }
  place('egg', fur, head, h, 0.08, 0.86, 0.73, 0.72)
  for (const side of [-1, 1]) {
    const tilt = -side * (0.32 + (side > 0 ? 0.87 * twitch : 0))
    const u = head + 0.265 * side
    place('point', fur, u, h + 0.34, 0.055, 0.37, 0.46, 0.32, 0, 0, tilt)
    place('point', 0xffaf92, u, h + 0.36, 0.143, 0.215, 0.27, 0.17, 0, 0, tilt)
    place('egg', cream, head + 0.087 * side, h - 0.025, 0.385, 0.27, 0.22, 0.17)
    place(
      'egg',
      0x362335,
      head + 0.18 * side,
      h + 0.12,
      0.386,
      0.131,
      0.039 + 0.067 * twitch,
      0.046,
      -0.22,
      0.35 * side,
      side * 0.13,
    )
    place(
      'egg',
      stripe,
      head + 0.084 * side,
      h + 0.29,
      0.275,
      0.058,
      0.045,
      0.14,
      0.86,
    )
  }
  place('egg', 0x683334, head, h + 0.031, 0.468, 0.104, 0.074, 0.062)
}
