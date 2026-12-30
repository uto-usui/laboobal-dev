import { clamp } from '../../../shared/math'
import { height } from '../layout'
import { service } from '../traffic'

// service().speed は最高速度に対する割合なので、m/s に直すときに掛ける。
const topSpeed = 16.32
const halfBody = 1.45
const halfTrain = (track: number) => (track < 3 ? 100 : 120)
// 車体からこの距離までに風を弱めて消す。
const fade = [6, 9] as const

function smooth(a: number, b: number, v: number) {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

export interface Passing {
  track: number
  // 電車の速度。+x が東。
  velocity: number
  // 先頭が何 m 先へ進んだか。先頭が来る前は負。
  nose: number
  // 最後尾が何 m 先へ進んだか。最後尾が来る前は負。
  tail: number
  // 車体の側面までの距離。
  gap: number
  // 車体から見た向き。1 が南。
  side: number
}

export function passing(track: number, time: number, x: number, z: number) {
  const train = service(track, time)
  // 折り返す 1・2 番線は、traffic.ts のライトと同じく停車の半ばで向きが変わる。
  const leaving = train.phase > -train.dwell * 0.5 ? 1 : -1
  const dir = track < 3 ? leaving : track === 3 || track === 4 ? -1 : 1
  const half = halfTrain(track)
  const along = (train.x - x) * dir
  const offset = z - train.z
  return {
    track,
    velocity: dir * train.speed * topSpeed,
    nose: along + half,
    tail: along - half,
    gap: Math.max(0.2, Math.abs(offset) - halfBody),
    side: Math.sign(offset) || 1,
  } satisfies Passing
}

// 車体に引きずられる空気の速さを、電車の速さに対する割合で返す。
// 側面では先頭から離れるほど厚くなる境界層とし、速さは 1/7 乗則で決める。
// 厚みの伸び方、最後尾のうしろの強さと弱まり方は、実測に合わせたものではなく見積もり。
function drag({ nose, tail, gap }: Passing) {
  const length = nose - tail
  const layer = 0.5 + 0.0135 * clamp(nose, 0, length)
  const beside =
    smooth(-1, 6, nose) *
    Math.max(0, 1 - (gap / layer) ** (1 / 7)) *
    (1 - smooth(0, 12, tail))
  const behind = Math.max(0, tail)
  const spread = layer * (1 + behind / 40)
  const wake =
    0.28 *
    smooth(-5, 9, tail) *
    Math.exp(-((gap / spread) ** 2)) *
    (1 + behind / 25) ** -0.7 *
    // 時刻表が一周すると電車の位置が飛ぶ。その前に風を消しておく。
    (1 - smooth(120, 360, behind))
  return Math.max(beside, wake)
}

// 時刻と場所だけで決め、服と髪が同じ揺らぎを受けるようにする。
function gust(time: number, x: number, seed: number) {
  const wave = (hz: number, meters: number, shift: number) =>
    Math.sin(2 * Math.PI * (hz * time - x / meters) + shift + seed)
  return (
    0.5 * wave(0.83, 13, 0) +
    0.32 * wave(2.1, 5.3, 1.7) +
    0.18 * wave(4.7, 2.3, 4.1)
  )
}

/** その場所で電車から受ける風（m/s）。+x が東、+z が南。歩く速度は含まない。 */
export function trainWind(time: number, x: number, y: number, z: number) {
  const wind = { x: 0, z: 0 }
  const level = 1 - smooth(height * 0.35, height * 0.75, y)
  if (level === 0) return wind
  for (let track = 1; track <= 6; track++) {
    const train = passing(track, time, x, z)
    if (!train.velocity || train.gap >= fade[1]) continue
    const along = drag(train)
    const speed = Math.abs(train.velocity)
    const reached = level * (1 - smooth(...fade, train.gap))
    const near = 1 / (1 + train.gap)
    // 先頭は空気を横へ押し出し、最後尾のうしろへは空気が流れ込む。
    const push =
      near *
      (0.16 * Math.exp(-((train.nose / 3.5) ** 2)) -
        0.22 * Math.exp(-(((train.tail - 3) / 6) ** 2)))
    wind.x +=
      reached * train.velocity * along * (1 + 0.42 * gust(time, x, track))
    wind.z +=
      reached *
      speed *
      (train.side * push + 0.38 * along * gust(time, x, track + 2.4))
  }
  return wind
}
