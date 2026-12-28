import { loadPassenger } from '../../src/demos/mitaka-station/people/passenger'
import { move } from '../../src/demos/mitaka-station/movement'
import { dt, start, sample, playback } from './replay'
import { footMeter } from './feet'

type Key = [seconds: number, z: number, x?: number]
type Test = [seconds: number, keys: Key[]]
const tests: Record<string, Test> = {
  walk: [6, [[0.6, 1]]],
  run: [5, [[0.4, 1]]],
  startstop: [
    6,
    [
      [0.7, 1],
      [2.9, 0],
      [4.4, 1],
      [5.2, 0],
    ],
  ],
  turn90: [
    4,
    [
      [0, 1],
      [1.6, 0, 1],
      [3.2, 1],
    ],
  ],
  turn180: [
    4,
    [
      [0, 1],
      [1.6, -1],
      [3.4, 1],
    ],
  ],
  zig: [
    4,
    [
      [0, 1],
      [1.2, -1],
      [1.6, 1],
      [2, -1],
      [2.9, 1],
    ],
  ],
  zag: [
    4,
    [
      [0, 1],
      [1.2, 0, 1],
      [1.6, 0, -1],
      [2, 0, 1],
      [2.4, -1],
      [2.8, 1],
    ],
  ],
  run180: [
    3,
    [
      [0, 1],
      [1.4, -1],
    ],
  ],
  idle: [10, []],
}
for (const period of [0.4, 0.7]) {
  for (const axis of ['z', 'x']) {
    const keys: Key[] = [[0, 1]]
    for (let i = 0; i < 6; i++) {
      const t = 1.2 + i * period,
        d = i % 2 ? 1 : -1
      keys.push(axis === 'z' ? [t, d] : [t, 0, -d])
    }
    tests[axis + period] = [1.2 + 6 * period, keys]
  }
}
export async function measure(speed: number) {
  const lib = await loadPassenger('hero')
  const results = Object.entries({ ...tests, platform: [10, []] as Test }).map(
    ([name, [seconds, keys]]) => {
      const platform = name === 'platform'
      const origin = platform
        ? start
        : { x: 0, y: 0, z: 0, heading: 0, time: 0 }
      const game = playback(
        origin,
        platform
          ? move
          : (p, x, z) => {
              p.x += x
              p.z += z
            },
      )
      const person = lib.create()
      person.update(origin.x, origin.y, origin.z, origin.heading, 0)
      const meter = footMeter()
      const frames = Array.from(
        { length: Math.round(seconds * 60) },
        (_, tick) => {
          const [, z, x = 0] = keys.findLast(
            ([t]) => Math.round(t * 60) <= tick,
          ) ?? [0, 0]
          const pace = name.startsWith('run') ? 4.6 : speed
          const f = game.step(
            platform ? sample(tick, speed) : { x: -x * pace, z: z * pace },
          )
          person.update(
            f.x,
            f.y,
            f.z,
            f.heading,
            dt,
            f.ramp ?? undefined,
            f.travel,
          )
          if (
            !['walk', 'run'].includes(name) ||
            tick >= Math.floor(seconds * 60 * 0.35)
          )
            meter.read(f.tick, person.feet, person.state.legs)
          return f
        },
      )
      person.dispose()
      return [name, { origin, frames, ...meter.result() }]
    },
  )
  lib.dispose()
  return Object.fromEntries(results)
}
