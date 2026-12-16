import type { Box } from './boxes'

// 線路の先に残る市街地。低い屋根、その奥の集合住宅、さらに奥の稜線に奥行きを分ける。
export function skyline(box: Box) {
  let seed = 7621
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const fronts = [0x8e8381, 0x736763, 0x939598, 0x978574, 0x7e8485, 0x626576]
  const window = () => (random() < 0.11 ? 0xffc376 : 0x45485a)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 21; i++) {
      const x = s * (177 + random() * 24)
      const z = (i < 10 ? -1 : 1) * (35 + Math.abs(i - 10) * 7.9)
      const w = 6 + random() * 8
      const h = 3 + random() ** 2 * 9
      const wall = fronts[Math.floor(random() * fronts.length)]
      box(x, h / 2 - 1, z, 10, h, w, wall)
      box(x, h - 1, z, 10.35, 0.27, w + 0.42, 0x383541)
      box(x + s * 2, h - 0.45, z - 0.23 * w, 2.2, 1.17, 2.95, 0x605655)
      if (i % 3 === 0) box(x, h + 1, z, 0.12, 4.6, 0.12, 0x373744)
      for (let y = 1; y < h - 2; y += 2.68) {
        box(x - 5.12 * s, y - 0.66, z, 0.47, 0.15, w, 0x514d50)
        for (let q = -w / 2 + 0.96; q < w / 2 - 0.55; q += 1.91)
          box(x - 5.05 * s, y, z + q, 0.11, 1.18, 1.23, window())
      }
    }
    for (let i = 0; i < 17; i++) {
      const x = s * (215 + random() * 25)
      const h = 6 + random() ** 2 * 32
      const z = (i < 8 ? -1 : 1) * (41 + Math.abs(i - 8) * 13.6)
      const w = 9 + random() * 13
      box(x, h / 2 - 1, z, 14, h, w, fronts[i % 6])
      box(x + 1, h - 0.1, z + 0.8, 6, 2.5, w * 0.43, 0x524e59)
      for (let y = 2; y < h - 2; y += 2.9) {
        box(x - s * 7.1, y, z, 0.31, 0.88, w - 0.86, 0x4c4c5c)
        if (random() < 0.63)
          box(
            x - s * 7.3,
            y,
            z + (random() - 0.5) * (w - 3),
            0.1,
            0.76,
            1.53,
            0xffc376,
          )
      }
    }
    for (let x = -146; x < 155; x += 10) {
      const z = 30 * s
      const h = 1.4 + random() * 0.78
      box(x, h / 2 - 1, z, 10, h, 0.29, 0x565359)
      box(x, h - 0.91, z, 10, 0.16, 0.34, 0x8f8c7f)
      box(x, h - 0.36, z, 0.085, 1.02, 0.075, 0x31313d)
      for (const y of [0, 0.22, 0.75, 1.03])
        box(x, h + y - 0.96, z, 10, 0.042, 0.064, 0x4f5151)
    }
    for (const x of [143, 164, 185, 208, 231, 254, 277]) {
      for (const dir of [-1, 1]) {
        box(x * s, 2.63, dir * 21, 0.71, 7.45, 0.65, 0x534e53)
        box(x * s, 2.63, dir * 21, 0.79, 7.45, 0.27, 0x80776f)
      }
      box(x * s, 6.28, 0, 0.38, 0.35, 58, 0x504950)
      box(x * s, 7.63, 0, 0.38, 0.32, 58, 0x554f59)
      for (let i = -16; i <= 16; i++)
        box(
          x * s,
          6.96,
          i * 1.74,
          0.105,
          2.2,
          0.11,
          0x504950,
          0,
          i % 2 ? 0.91 : -0.91,
        )
    }
  }
  box(0, -1.6, 0, 831, 0.15, 500, 0x645d56)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 32; i++) {
      const x = side * (155 + i * 5)
      const s = i % 2 ? 1 : -1
      const h = 3 + random() * 8
      box(x, h / 2 - 1, s * 33, 8, h, 5, fronts[i % 6])
      box(x, h - 1, s * 33, 8.15, 0.18, 5.37, 0x433f40)
      for (const k of [-1, 1])
        box(x + k * 1.5, h - 2.5, s * 30.46, 1.92, 0.82, 0.24, window())
    }
    // 道路橋の下と線路の間に、遠くの防音壁と架線が続く。
    box(194 * side, 7.85, 0, 8, 1.35, 85, 0x555354)
    box(194 * side, 9.05, 0, 8, 0.88, 85, 0x767776)
    for (const z of [-30, -9.5, 9.5, 30])
      box(194 * side, 3.33, z, 6, 8.4, 1.12, 0x454346)
    for (let z = -36; z <= 36; z += 6) {
      box(189.88 * side, 9.02, z, 0.25, 1.29, 0.14, 0x30353c)
      box(190.06 * side, 8.97, z, 0.39, 0.061, 6, 0x202126)
    }
    for (const s of [-1, 1]) {
      box(side * 235, 0, s * 29, 158, 2.36, 0.2, 0x494c51)
      box(side * 235, 1.22, s * 29, 158, 0.125, 0.31, 0x8d9395)
      for (let j = 0; j < 30; j++)
        box(side * (157 + j * 5.3), 0.45, s * 28.81, 0.24, 3, 0.22, 0x454449)
    }
  }
}
