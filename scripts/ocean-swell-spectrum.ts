/** node scripts/ocean-swell-spectrum.ts で waves.ts の energy を再計算する。 */
import assert from 'node:assert/strict'
import { waves, waveState } from '../src/demos/ocean-swell/waves.ts'

const g = 9.81
const fetchLength = 10000
const frequencies = waves.map((w) => w.omega)
// 隣り合う角周波数の中点で分割する。両端は半区間だけ外へ延ばす。
const edges = frequencies.map((w, i) =>
  i ? (w + frequencies[i - 1]) / 2 : w - (frequencies[1] - w) / 2,
)
const last = frequencies.length - 1
edges.push(frequencies[last] + (frequencies[last] - frequencies[last - 1]) / 2)

function spectrum(speed: number) {
  if (!speed) return waves.map(() => 0)
  const peak = 22 * Math.cbrt((g * g) / (speed * fetchLength))
  const developed = g / (1.17 * speed)
  // 弱風では十分に発達した波の周期と波高を上限にする。
  const omega = (peak ** 12 + developed ** 12) ** (1 / 12)
  const gamma = 1 + 2.3 / (1 + (developed / peak) ** 12)
  const density = (w: number) => {
    const sigma = w <= omega ? 0.07 : 0.09
    const r = Math.exp(-0.5 * ((w - omega) / (sigma * omega)) ** 2)
    return w ** -5 * Math.exp(-1.25 * (omega / w) ** 4) * gamma ** r
  }
  function integrate(lo: number, hi: number) {
    const steps = Math.ceil((hi - lo) * 500)
    const step = (hi - lo) / steps
    let sum = 0
    for (let i = 0; i < steps; i++) sum += density(lo + (i + 0.5) * step)
    return sum * step
  }
  const bins = waves.map((_, i) => integrate(edges[i], edges[i + 1]))
  const captured = bins.reduce((a, b) => a + b, 0)
  const total = integrate(0, omega * 30)
  const height = 4 * Math.sqrt((1.67e-7 * speed ** 2 * fetchLength) / g)
  const limit = (0.22 * speed ** 2) / g
  const reference = (height ** -12 + limit ** -12) ** (-1 / 12)
  // 風速 4.5 m/s からは従来の波高を目標にする。弱風で帯域外に出る分は主波に戻さない。
  const target = [0, 0.15, 0.44, 0.62, 0.81, 0.99, 1.18, 1.44, 1.71][
    Math.round(speed / 2.25)
  ]
  const variance =
    speed < 4.5
      ? (reference / 4) ** 2 / total
      : (target ** 2 - 0.15 ** 2) / 16 / captured
  return bins.map((bin) => Math.round(1e6 * variance * bin))
}

const rows = Array.from({ length: 9 }, (_, i) => spectrum(i * 2.25))
if (process.argv.includes('--check')) {
  // 描画と音に渡る振幅から各波の分散を逆算し、係数表の更新漏れを検出する。
  rows.forEach((row, i) => {
    const { amplitude, sharpness } = waveState(0, i / 8)
    const actual = amplitude.map((a, j) => {
      const c = sharpness[Math.floor(j / 4)]
      const swell = j < 4 ? (0.15 / 4) ** 2 / 4 : 0
      return Math.round(1e6 * (a * a * (0.5 + (c * c) / 8) - swell)) || 0
    })
    assert.deepEqual(actual, row)
  })
} else {
  console.log(JSON.stringify(rows))
}
