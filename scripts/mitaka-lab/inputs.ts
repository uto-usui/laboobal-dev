import { sample } from './replay'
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

export function testInput(name: string, tick: number, speed: number) {
  if (name === 'platform') return sample(tick, speed)
  const [, z, right = 0] = tests[name][1].findLast(
    ([t]) => Math.round(t * 60) <= tick,
  ) ?? [0, 0]
  const pace = name.startsWith('run') ? 4.6 : speed
  return { x: -right * pace, z: z * pace }
}
export function duration(name: string) {
  return tests[name] ? Math.round(tests[name][0] * 60) : 600
}
export function measureAfter(name: string) {
  return name === 'walk' || name === 'run'
    ? Math.floor(duration(name) * 0.35)
    : 0
}
export const names = [...Object.keys(tests), 'platform']
