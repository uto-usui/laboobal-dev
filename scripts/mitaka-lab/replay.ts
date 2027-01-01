import { controller } from '../../src/demos/mitaka-station/control'
import type { Walker, Obstacle } from '../../src/demos/mitaka-station/movement'
import type { Frame } from '../../src/demos/mitaka-station/next/types'
import { board, carry, type Ride } from '../../src/demos/mitaka-station/rider'

export const dt = 1 / 60
export const start = { x: -52, y: 0, z: 3.6, heading: -Math.PI / 2, time: 98 }

export function sample(tick: number, speed: number) {
  const walk = Math.round((8 / speed) * 60)
  return { x: tick < walk ? -speed : tick >= 510 ? speed : 0, z: 0 }
}

type Origin = Walker & { heading: number; time: number }

export function playback(
  origin: Origin,
  move: (p: Walker, dx: number, dz: number, waiting: Obstacle[]) => void,
  control = controller,
  waiting: Obstacle[] = [],
  reducedMotion: () => boolean = () => false,
) {
  const p: Walker = { x: origin.x, y: origin.y, z: origin.z, ramp: origin.ramp }
  const drive = control(origin.heading)
  let riding: Ride | undefined
  let tick = 0
  function step(target: Frame['target']): Frame {
    const reduced = reducedMotion()
    const time = origin.time + ++tick * dt
    const { x, z } = p
    let travel = 0
    if (p.ramp?.belt) {
      const ride = (riding ??= board(p.ramp, time, p))
      const { done, walking } = carry(p, ride, time)
      drive.face(-ride.r.sign, 0, dt, reduced)
      if (walking) travel = Math.abs(p.x - x)
      if (done) riding = undefined
    } else {
      drive.steer(target.x, target.z, dt, reduced)
      if (Math.hypot(drive.x, drive.z) > 0.001)
        move(p, drive.x * dt, drive.z * dt, waiting)
      travel = Math.hypot(p.x - x, p.z - z)
      if (travel > 0.0001) drive.face(p.x - x, p.z - z, dt, reduced)
      if (p.ramp?.belt) {
        drive.stop()
        riding = board(p.ramp, time, p)
      }
    }
    return {
      tick,
      time,
      target,
      x: p.x,
      y: p.y,
      z: p.z,
      vx: (p.x - x) / dt,
      vz: (p.z - z) / dt,
      heading: drive.heading,
      ramp: p.ramp ?? null,
      travel,
      waiting,
    }
  }
  return { p, step, stop: drive.stop }
}
