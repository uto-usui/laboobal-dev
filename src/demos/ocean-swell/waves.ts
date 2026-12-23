// 波数（rad/m）、奥行き方向からの角度（度）、初期位相（rad）。
// 位相の時間項は正なので波は手前へ進む。長波4本はうなりが揃わないように間隔をずらす。
export const waves = [
  [0.255, 18, 0.17],
  [0.309, -11, 1.33],
  [0.36, 6, 1.38],
  [0.392, -21, 0.37],
  [0.507, 14, 2.21],
  [0.619, -28, 1.19],
  [0.793, 35, 0.25],
  [1.037, -9, -2.21],
  [1.416, 48, -2.47],
  [1.921, -41, 1.02],
  [2.716, 23, 2.34],
  [3.82, -59, 0.24],
].map(([k, degrees, phase]) => {
  const angle = (degrees * Math.PI) / 180
  return {
    k,
    x: k * Math.sin(angle),
    z: k * Math.cos(angle),
    omega: Math.sqrt(9.81 * k),
    phase,
  }
})

// scripts/ocean-swell-spectrum.ts で積分した風浪の分散（mm²）。風速 0〜18 m/s、2.25 m/s 刻み。
const energy: number[][] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 2, 16, 72, 207, 184, 111, 64],
  [0, 4, 15, 90, 402, 1140, 3774, 2436, 1233, 841, 506, 253],
  [30, 158, 287, 882, 3087, 7284, 4509, 2529, 1770, 1123, 644, 315],
  [345, 948, 1245, 3812, 12295, 8266, 4445, 3412, 2279, 1393, 783, 378],
  [1392, 2826, 3831, 12773, 16671, 7177, 5421, 4156, 2679, 1604, 891, 428],
  [3641, 7277, 11170, 22272, 15181, 8009, 6660, 4945, 3118, 1843, 1017, 487],
  [8724, 19877, 23612, 26243, 15972, 10583, 8739, 6334, 3934, 2306, 1266, 604],
  [
    19728, 43059, 31162, 26170, 18808, 13638, 11024, 7855, 4826, 2811, 1538,
    733,
  ],
]

/** 描画と音で同じ補間後の sea と経過秒を渡す。風で位相が飛ばないよう周波数は固定する。 */
export function waveState(time: number, sea: number) {
  const wind = Math.min(1, Math.max(0, sea))
  const speed = 18 * wind
  const row = speed / 2.25
  const index = Math.min(Math.floor(row), energy.length - 2)
  const fraction = row - index
  const phase = waves.map((w) => (time * w.omega + w.phase) % (2 * Math.PI))
  // 短い波まで同じ強さで尖らせない。分散には二次調波の分も含める。
  const sharpness = [0.05 + 0.38 * wind, 0.05 + 0.32 * wind, 0.03 + 0.13 * wind]
  const amplitude = waves.map((_, i) => {
    const c = sharpness[Math.floor(i / 4)]
    const variance =
      energy[index][i] * (1 - fraction) + energy[index + 1][i] * fraction
    // 無風でも残るうねりの有義波高は 15 cm。長波4本に分ける。
    const swell = i < 4 ? (0.15 / 4) ** 2 / 4 : 0
    return Math.sqrt((swell + variance * 1e-6) / (0.5 + (c * c) / 8))
  })
  return { speed, phase, amplitude, sharpness }
}

/** カメラ近くの固定点。時刻は秒、海の荒れ方は補間後の 0〜1、座標と水位・包絡は m。 */
export function sampleWaves(time: number, sea: number, x = 0, z = 3) {
  const { amplitude, phase, sharpness } = waveState(time, sea)
  let height = 0
  const bands = sharpness.map((c, band) => {
    let sin = 0
    let cos = 0
    let power = 0
    let weightedK = 0
    for (let i = band * 4; i < band * 4 + 4; i++) {
      const wave = waves[i]
      const a = amplitude[i]
      const q = wave.x * x + wave.z * z + phase[i]
      const s = Math.sin(q)
      sin += a * s
      cos += a * Math.cos(q)
      height += a * (s + c * (s * s - 0.5))
      power += a * a
      weightedK += wave.k * a * a
    }
    return {
      height: sin,
      envelope: Math.hypot(sin, cos),
      k: power ? weightedK / power : 0,
    }
  })
  // 全体の水位には峰を尖らせる項を含める。各帯域の水位と包絡は基本波だけでそろえる。
  return { height, bands }
}
