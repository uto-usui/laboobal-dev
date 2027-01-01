import { loadPassenger } from '../../src/demos/mitaka-station/people/passenger'
import { move } from '../../src/demos/mitaka-station/movement'
import { start, playback } from './replay'
import { names, duration, testInput } from './inputs'
import {
  createHero,
  type HeroOptions,
} from '../../src/demos/mitaka-station/next/hero'
import { Scene } from 'three'

export async function measure(
  speed: number,
  setup: () => HeroOptions | Promise<HeroOptions> = () => ({}),
) {
  const lib = await loadPassenger('hero')
  const results = []
  for (const name of names) {
    const options = await setup()
    const platform = name === 'platform'
    // 主人公は体が壁や縁を越えないように歩くので、歩く操作がどれも当たらない所から始める。
    const origin = platform
      ? start
      : { x: -35, y: 0, z: -4.1, heading: 0, time: 0 }
    const game = playback(
      origin,
      platform
        ? move
        : (p, x, z) => {
            p.x += x
            p.z += z
          },
      options.controller,
    )
    const person = createHero(
      () => ({ ...lib.create(), show() {} }),
      new Scene(),
      options,
      name,
    )
    person.update(origin.x, origin.y, origin.z, origin.heading, 0)
    const frames = Array.from({ length: duration(name) }, (_, tick) =>
      person.advance(game.step(testInput(name, tick, speed))),
    )
    results.push([name, { origin, frames, ...person.slip() }])
    person.dispose()
  }
  lib.dispose()
  return Object.fromEntries(results)
}
export async function measureNext(speed: number) {
  const modules = import.meta.glob<{
    setup: () => HeroOptions | Promise<HeroOptions>
  }>('../../src/demos/mitaka-station/next/*/index.ts')
  const module = modules['../../src/demos/mitaka-station/next/motion/index.ts']
  if (!module) throw Error('next/motion/index.ts がありません')
  return measure(speed, (await module()).setup)
}
