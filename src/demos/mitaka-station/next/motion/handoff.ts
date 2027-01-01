import type { gait } from '../../gait'
import { shoe, type Foot } from './feet'

type Gait = ReturnType<typeof gait>

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

// 画面に出している足を、今の足運び（gait.ts）の状態に書き込む。次の stride() は
// この足の続きから始まる。位相は、床の足が体のどれだけ前か後ろにあるかから決める。
// 足運びの高さは床から測るので、床の高さ floor を引いて渡す。
export function handoff(state: Gait, feet: Foot[], floor: number) {
  const { x, z, heading } = state
  const sin = Math.sin(heading),
    cos = Math.cos(heading)
  const pace = state.speed
  const contact =
    clamp(0.6 - (pace - 1.1) * 0.08, 0.545, 0.62) * (1 - state.run) +
    clamp(0.37 - (pace - 2.3) * 0.035, 0.29, 0.38) * state.run
  const front = feet.map(
    (f) => (f.position.z - z) * cos + (f.position.x - x) * sin,
  )
  const both = feet[0].planted && feet[1].planted
  const stance = both
    ? front[0] > front[1]
      ? 0
      : 1
    : feet[0].planted ||
        (!feet[1].planted && feet[0].position.y < feet[1].position.y)
      ? 0
      : 1
  const step = Math.max(0.2, state.stepLength)
  const a = clamp(
    (contact - (front[stance] + 0.1) / step) / 2,
    both ? 0 : Math.max(0, contact - 0.48),
    both ? Math.max(0, contact - 0.505) : Math.min(0.45, contact - 0.01),
  )
  const phase = (a + (stance === 0 ? 0.5 : 0)) % 1
  if (state.walking) {
    state.skipped += state.phase - phase
    state.phase = phase
  }
  state.hurry = false
  state.legs.forEach((leg, i) => {
    const f = feet[i]
    const planted = f.planted || (i === stance && !both)
    const px = f.position.x - x,
      pz = f.position.z - z
    leg.cycle = i === stance ? a : (a + 0.5) % 1
    leg.settling = false
    leg.offset.fill(0)
    leg.landed = 0
    leg.worldX = f.position.x
    leg.worldZ = f.position.z
    leg.x = px * cos - pz * sin
    leg.z = front[i]
    leg.y = leg.lastY = f.position.y - floor
    leg.pitch = leg.lastPitch = f.pitch
    leg.facing = f.yaw
    leg.planted = planted
    leg.changed = !planted
    if (planted) {
      // anchor は、靴底が平らなときの足首の位置。
      const pivot = f.pitch < 0 ? shoe.heel : shoe.ball
      const forward =
        shoe.ankle * Math.sin(f.pitch) + pivot * (1 - Math.cos(f.pitch))
      leg.anchorX = f.position.x - forward * Math.sin(f.yaw)
      leg.anchorZ = f.position.z - forward * Math.cos(f.yaw)
      leg.swing = -1
      leg.rate = 0
      return
    }
    leg.begin = contact
    leg.swing = state.walking
      ? clamp((leg.cycle - contact) / (1 - contact), 0.02, 0.95)
      : 0.5
    leg.rate = state.walking ? 0 : 1 / 0.3
    leg.fromX = f.position.x
    leg.fromZ = f.position.z
    leg.fromY = f.position.y - floor
    leg.fromPitch = f.pitch
    leg.fromYaw = f.yaw
  })
}

// 左右反転して使っていた足運びを、反転しないで同じ姿勢の続きになるように書き換える。
export function unflip(state: Gait) {
  const { x, z, heading } = state
  const sin = Math.sin(heading),
    cos = Math.cos(heading)
  const [right, left] = state.legs.map((leg) => ({
    ...leg,
    offset: [...leg.offset],
  }))
  state.legs.forEach((leg, i) => {
    Object.assign(leg, i ? right : left, { side: leg.side })
    leg.x = -leg.x
    leg.hipX = -leg.hipX
    leg.toX = -leg.toX
    leg.yaw = -leg.yaw
    leg.roll = -leg.roll
    leg.offset[0] = -leg.offset[0]
    leg.facing = 2 * heading - leg.facing
    leg.fromYaw = 2 * heading - leg.fromYaw
    const across = (px: number, pz: number) => {
      const side = (px - x) * cos - (pz - z) * sin
      return [px - 2 * side * cos, pz + 2 * side * sin]
    }
    ;[leg.worldX, leg.worldZ] = across(leg.worldX, leg.worldZ)
    ;[leg.anchorX, leg.anchorZ] = across(leg.anchorX, leg.anchorZ)
    ;[leg.fromX, leg.fromZ] = across(leg.fromX, leg.fromZ)
    ;[leg.restX, leg.restZ] = across(leg.restX, leg.restZ)
  })
  state.skipped -= 0.5
  state.phase = (state.phase + 0.5) % 1
}

// 片足が着いて位相が飛ぶと、離れたばかりのもう片足が 1 コマで何割も進む。
// 飛んだ分だけ振り出しの始まりをずらし、今の途中から続ける。
export function resume(state: Gait, dt: number) {
  // gait.ts は右、左の順に進める。右足が着くコマは、左足を位相ではなく時間で進める。
  const [right, left] = state.legs
  if (right.settling && right.swing + 8 * dt >= 1 && left.swing >= 0)
    left.rate ||= 1 / 0.4
  for (const leg of state.legs) {
    if (leg.swing < 0 || leg.rate || leg.settling) continue
    const a = (state.phase + (leg.side < 0 ? 0.5 : 0)) % 1
    const next = (a - leg.begin) / (1 - leg.begin)
    if (next < leg.swing + 0.1 || leg.swing > 0.9) continue
    leg.begin = (a - leg.swing) / (1 - leg.swing)
  }
}
