import {
  along,
  halfWidth,
  height,
  nearestIsland,
  ramps,
  run,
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
    const y = stairLevel(r, stairDistance(r, Math.floor(index) + 0.5))
    if (Math.abs(y - floor) < reach) return y
  }
  return floor
}

// 階段の端の近くの床にいるとき、端までの距離（m）と、床から見た階段の x の向き。
const near = 0.6
function edge(x: number, y: number, z: number) {
  for (const r of stairs) {
    if (Math.abs(z - r.z) > r.width / 2) continue
    const s = along(r, x)
    if (Math.abs(y) < 0.01 && Math.abs(s - run) < near)
      return { gap: s - run, side: -r.sign }
    if (Math.abs(y - height) < 0.01 && Math.abs(s) < near)
      return { gap: -s, side: r.sign }
  }
}

// 足首から靴のつま先、踵、横の縁までと、並べた両足の間隔（m）。
const shape = {
  toe: 0.19,
  heel: 0.09,
  half: 0.045,
  apart: 0.17,
}
// 足首を x に置いた靴を、段に掛からない所まで戻す量（x）。side（左足が 1、右足が -1）を
// 渡すと、もう片方の足を階段の側に並べる幅も空ける。
export function shun(x: number, y: number, z: number, yaw: number, side = 0) {
  const e = edge(x, y, z)
  if (!e) return 0
  const facing = e.side * Math.sin(yaw),
    across = Math.cos(yaw)
  const out =
    Math.max(facing * shape.toe, -facing * shape.heel) +
    shape.half * Math.abs(across) +
    shape.apart * Math.max(0, -side * e.side * across)
  return -e.side * Math.max(0, out - e.gap)
}

// 体の中心を、階段の端からこれだけ離しておく（m）。
const margin = 0.12
export function back(x: number, y: number, z: number) {
  const e = edge(x, y, z)
  return e ? -e.side * Math.max(0, margin - e.gap) : 0
}

// 足首を z に置いた足を、ホームの縁の内側へ戻す量（z）。着いたあと踵が上がると足首が前へ
// 動くので、縁から lip だけ手前で止める（m）。
const lip = 0.03
export function brink(z: number, y: number) {
  if (y > 0.01) return 0
  const off = z - nearestIsland(z)
  return -Math.sign(off) * Math.max(0, Math.abs(off) - halfWidth + lip)
}
