import * as T from 'three'
import { dt } from '../../../../../scripts/mitaka-lab/replay'
import { trainWind } from '../wind'
import type { Rig } from '../hero'
import type { MotionFrame } from '../types'
import type { Sway } from './shader'

// 毛先が動く距離（m）の目安。風は速さの 2 乗、揺れ返しは頭の加速度に掛ける。
const drag = 0.00032
const inertia = 0.00042
const limit = 0.013
// 前髪の位置。頭の骨から離れているので、その場で振り返る動きも加速度に出る。
const fringe = new T.Vector3(0, 0.12, 0.07)

// 少し行き過ぎてから戻るばね。更新は毎秒 60 回に固定されている。
function wobble(hz: number, damping: number) {
  const speed = new T.Vector3(),
    value = new T.Vector3(),
    force = new T.Vector3()
  const rate = hz * 2 * Math.PI
  return {
    value,
    follow(target: T.Vector3) {
      const step = dt / 2
      for (let i = 0; i < 2; i++) {
        force
          .subVectors(target, value)
          .multiplyScalar(rate * rate)
          .addScaledVector(speed, -2 * damping * rate)
        speed.addScaledVector(force, step)
        value.addScaledVector(speed, step)
      }
    },
    reset() {
      speed.setScalar(0)
      value.setScalar(0)
    },
  }
}

export function hairSway() {
  const uniforms: Sway = {
    hairSlow: { value: new T.Vector3() },
    hairQuick: { value: new T.Vector3() },
    hairGust: { value: new T.Vector3() },
    hairClock: { value: 0 },
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const slow = wobble(3.1, 0.38),
    quick = wobble(5.6, 0.46)
  const shape = () => ({
    slow: new T.Vector3(),
    quick: new T.Vector3(),
    gust: new T.Vector3(),
    clock: 0,
  })
  let before = shape(),
    now = shape()
  const at = new T.Vector3(),
    last = new T.Vector3(),
    velocity = new T.Vector3(),
    lastVelocity = new T.Vector3()
  const wind = new T.Vector3(),
    target = new T.Vector3(),
    rotation = new T.Quaternion()
  let ready = 0
  function update(frame: MotionFrame, rig: Rig) {
    const head = rig.bones.get('head')!
    at.copy(fringe).applyMatrix4(head.matrixWorld)
    // 位置が飛んだときは、骨と同じく前の形を捨てる。
    if (at.distanceTo(last) > 12 * dt) ready = 0
    velocity.subVectors(at, last).divideScalar(dt)
    ;[before, now] = [now, before]
    now.clock = before.clock + dt
    if (reduced.matches || ready < 2) {
      slow.reset()
      quick.reset()
      now.gust.setScalar(0)
      if (!ready) before.clock = now.clock
    } else {
      rotation.setFromRotationMatrix(head.matrixWorld).invert()
      const blown = trainWind(frame.time, at.x, frame.y, at.z)
      wind.set(blown.x, 0, blown.z).sub(velocity)
      const strength = wind.length()
      target.copy(wind).multiplyScalar(drag * strength)
      lastVelocity.sub(velocity).divideScalar(dt).clampLength(0, 22)
      target.addScaledVector(lastVelocity, inertia).applyQuaternion(rotation)
      target.divideScalar(1 + target.length() / limit)
      slow.follow(target)
      quick.follow(target)
      // 風が強いほど、毛先が細かくばらつく。
      now.gust
        .copy(wind)
        .applyQuaternion(rotation)
        .multiplyScalar(0.09 * drag * strength)
        .clampLength(0, 0.0022)
    }
    now.slow.copy(slow.value)
    now.quick.copy(quick.value)
    if (!ready) {
      before.slow.copy(now.slow)
      before.quick.copy(now.quick)
      before.gust.copy(now.gust)
    }
    last.copy(at)
    lastVelocity.copy(velocity)
    ready++
  }
  function view(t: number) {
    uniforms.hairSlow.value.lerpVectors(before.slow, now.slow, t)
    uniforms.hairQuick.value.lerpVectors(before.quick, now.quick, t)
    uniforms.hairGust.value.lerpVectors(before.gust, now.gust, t)
    uniforms.hairClock.value = before.clock + (now.clock - before.clock) * t
  }
  return { uniforms, update, view }
}
