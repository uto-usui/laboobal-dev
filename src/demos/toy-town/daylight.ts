import * as T from 'three'
import { scene as look } from './look'

type Key = [
  hour: number,
  sun: number,
  power: number,
  sky: number,
  fill: number,
  bounce: number,
  azimuth: number,
  height: number,
  night: number,
]
// 時刻ごとの光。日と月が入れ替わる前後は光を弱め、影の向きが変わるところを見せない。
const keys: Key[] = [
  [0, 0x8fb0ff, 0.62, 0x31479c, 0.62, 0x3a3560, -0.75, 1.0, 1],
  [4.4, 0x8fa6ff, 0.5, 0x4557a8, 0.66, 0x4a3f66, -0.6, 0.95, 1],
  [5.4, 0xffa58c, 0.16, 0x7f86cc, 0.76, 0x7a5a78, -1.0, 0.5, 0.55],
  [6.6, 0xffc9a0, 1.2, 0xa9b4d6, 0.7, 0xb09a86, -1.2, 0.46, 0],
  [9, 0xfff3dc, 1.4, 0xa2bff0, 0.68, 0xb4b0a4, -1.12, 0.85, 0],
  [13, 0xfff8e8, 1.42, 0xa6c4f2, 0.68, 0xbab6a8, -0.98, 1.02, 0],
  [16, 0xffedc8, 1.46, 0x94b2f0, 0.66, 0xb6a69a, -1.08, 0.72, 0],
  [17.6, 0xffcf8c, 1.48, 0x8c9ee6, 0.62, 0xb4928a, -1.18, 0.5, 0.04],
  [18.6, 0xffa27a, 0.95, 0x8c88d6, 0.68, 0xa06a86, -1.26, 0.4, 0.55],
  [19.4, 0xd86a86, 0.16, 0x5459b4, 0.64, 0x6a4678, -1.1, 0.5, 0.92],
  [20.4, 0x86a4ff, 0.5, 0x3b4ea6, 0.64, 0x453c6a, -0.75, 0.98, 1],
  [24, 0x8fb0ff, 0.62, 0x31479c, 0.62, 0x3a3560, -0.75, 1.0, 1],
]
const a = new T.Color(),
  b = new T.Color()
const blend = (to: T.Color, from: number, next: number, t: number) =>
  to.copy(a.setHex(from)).lerp(b.setHex(next), t)

/** 時刻の光を街全体に渡し、日の向きを返す。 */
export function daylight(hour: number) {
  const n = keys.findIndex((k) => k[0] > hour)
  const from = keys[n - 1],
    to = keys[n]
  const t = (hour - from[0]) / (to[0] - from[0])
  const mix = (i: number) => from[i] + (to[i] - from[i]) * t
  blend(look.uSunColor.value, from[1], to[1], t).multiplyScalar(mix(2))
  blend(look.uSky.value, from[3], to[3], t).multiplyScalar(mix(4))
  blend(look.uBounce.value, from[5], to[5], t).multiplyScalar(mix(4))
  look.uNight.value = mix(8)
  look.uClouds.value = 1 - mix(8)
  const height = mix(7),
    azimuth = mix(6)
  return look.uSun.value.set(
    Math.sin(azimuth) * Math.cos(height),
    Math.sin(height),
    Math.cos(azimuth) * Math.cos(height),
  )
}

/** 歩いた距離だけ日が進む。夜は少し早く明ける。 */
export const later = (hour: number, distance: number) =>
  (hour + (distance / 80) * (hour > 20 || hour < 5 ? 1.6 : 1)) % 24

/** 部屋の中。昼は窓からの日、夜は灯りの色で照らす。 */
export function lamplight(hour: number) {
  const sun = daylight(hour)
  const night = look.uNight.value
  look.uSunColor.value
    .setHex(night > 0.5 ? 0x9db4ff : 0xffdcae)
    .multiplyScalar(Math.abs(night - 0.5) * 1.6 + 0.5)
  look.uSky.value.setHex(0xb6b2e2).multiplyScalar(0.72 - night * 0.2)
  look.uBounce.value.setHex(0xe0a070).multiplyScalar(0.72 - night * 0.1)
  look.uClouds.value = 0
  // 昼でも奥は少し暗いので、点けたランプの明かりが分かる。
  look.uNight.value = Math.max(0.42, night)
  return sun.set(-0.62, 0.62, 0.3).normalize()
}

/** 部屋の窓から見える空。夜は藍色に沈む。 */
export const outsideGlass = () =>
  a
    .setHex(0xb4dfe4)
    .lerp(b.setHex(0x25356e), look.uNight.value * 0.9)
    .getHex()
