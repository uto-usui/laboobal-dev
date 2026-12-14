// s は上のくし板から下へ測った経路長。水平距離と混ぜない。
export const beltSpeed = 0.5
export const pitch = 0.4
export const treadWidth = 1
export const railSpacing = 1.44
export const caseWidth = 1.7
const angle = Math.PI / 6
const cos = Math.cos(angle)
const sin = Math.sin(angle)
const radius = 1.25
const arc = angle * radius
const drop = radius * (1 - cos)
const reach = radius * sin

export function beltPath(rise: number, flat = 1) {
  const grade = (rise - 2 * drop) / sin
  const length = 2 * (flat + arc) + grade
  const span = 2 * (flat + reach) + grade * cos
  function floor(s: number) {
    const bottom = s > length / 2
    const d = bottom ? length - s : s
    const curve = Math.min(arc, Math.max(0, d - flat)) / radius
    const straight = Math.max(0, d - flat - arc)
    const x = Math.min(flat, d) + radius * Math.sin(curve) + straight * cos
    const y = radius * (1 - Math.cos(curve)) + straight * sin
    return { x: bottom ? span - x : x, y: bottom ? y : rise - y, angle: -curve }
  }
  function distance(x: number) {
    const bottom = x > span / 2
    const d = bottom ? span - x : x
    const s =
      d < flat
        ? d
        : d < flat + reach
          ? flat + radius * Math.asin((d - flat) / radius)
          : flat + arc + (d - flat - reach) / cos
    return bottom ? length - s : s
  }
  // 上下端の半円をくし板の奥に隠す。裏を含む全長が踏段ピッチの整数倍になるよう奥行きを取る。
  const bend = 0.345
  const count = Math.ceil((2 * (length + 0.8) + 2 * Math.PI * bend) / pitch)
  const loop = count * pitch
  const leg = loop / 2 - Math.PI * bend
  const inset = (leg - length) / 2
  function chain(s: number) {
    let d = (((s + inset) % loop) + loop) % loop
    const back = d >= loop / 2
    if (back) d -= loop / 2
    if (d <= leg) {
      const p = floor(back ? length + inset - d : d - inset)
      return {
        x: p.x,
        y: p.y - (back ? 2 * bend : 0),
        angle: back ? -Math.PI : 0,
      }
    }
    const t = (d - leg) / bend
    return {
      x: back ? -inset - bend * Math.sin(t) : span + inset + bend * Math.sin(t),
      y: back ? rise - bend * (1 + Math.cos(t)) : bend * (Math.cos(t) - 1),
      angle: -(t + (back ? Math.PI : 0)),
    }
  }
  return { rise, flat, length, span, loop, count, floor, distance, chain }
}
export type BeltPath = ReturnType<typeof beltPath>
