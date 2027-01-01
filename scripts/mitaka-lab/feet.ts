import { Vector3, type Object3D } from 'three'

export const shoe = { ankle: 0.078, heel: -0.064, ball: 0.12 }

export function footMeter() {
  const steps: { foot: number; start: number; end: number; mm: number }[] = []
  const tracks = [0, 1].map(() => ({
    heel: new Vector3(),
    ball: new Vector3(),
    last: -Infinity,
  }))
  function read(
    tick: number,
    feet: Object3D[],
    legs: readonly (boolean | { planted: boolean })[],
  ) {
    feet.forEach((foot, i) => {
      const leg = legs[i]
      if (!(typeof leg === 'boolean' ? leg : leg.planted)) return
      const track = tracks[i]
      const point = (z: number) =>
        new Vector3(0, -shoe.ankle, z).applyMatrix4(foot.matrixWorld)
      const heel = point(shoe.heel),
        ball = point(shoe.ball)
      if (track.last === tick - 1) {
        const distance = (a: Vector3, b: Vector3) =>
          Math.hypot(a.x - b.x, a.z - b.z)
        const mm =
          1000 *
          Math.min(distance(track.heel, heel), distance(track.ball, ball))
        const current = steps.findLast(
          (s) => s.foot === i && s.end === track.last,
        )
        if (current) {
          current.mm += mm
          current.end = tick
        } else steps.push({ foot: i, start: track.last, end: tick, mm })
      }
      track.last = tick
      track.heel = heel
      track.ball = ball
    })
  }
  function result() {
    const values = steps.map((s) => s.mm)
    return {
      steps,
      valid: steps.length > 0,
      contacts: steps.length,
      contactSeconds: steps.reduce((sum, s) => sum + (s.end - s.start) / 60, 0),
      meanMm: values.length
        ? values.reduce((a, b) => a + b, 0) / values.length
        : null,
      maxMm: values.length ? Math.max(...values) : null,
    }
  }
  return { read, result }
}
