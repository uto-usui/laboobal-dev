import {
  along,
  ramps,
  run,
  stairCount,
  stairDistance,
  stairIndex,
  stairLevel,
} from '../../layout'

const stairs = ramps.filter((r) => !r.belt)
// 体と同じ階にある段だけを見る（m）。階段の真下のホームを、上の段と取り違えない。
const reach = 0.6

// 足の下の床の高さ。階段の上では踏面、ほかでは体のいる床の高さ floor。
export function ground(x: number, z: number, floor: number) {
  for (const r of stairs) {
    const s = along(r, x)
    if (s <= 0 || s >= run || Math.abs(z - r.z) > r.width / 2) continue
    const index = stairIndex(r, s)
    const y =
      index >= stairCount(r)
        ? 0
        : stairLevel(r, stairDistance(r, Math.floor(index) + 0.5))
    if (Math.abs(y - floor) < reach) return y
  }
  return floor
}
