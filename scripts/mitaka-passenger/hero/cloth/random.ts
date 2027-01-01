// random.mjs が開くページで動く。駅を読み込まずに、種から決まる操作で主人公を歩かせ、
// 骨の行列（1 本につき 3 行 4 列の Float32）と、服に渡した値を返す。
import { Scene } from 'three'
import { move } from '../../../../src/demos/mitaka-station/movement'
import { createHero } from '../../../../src/demos/mitaka-station/next/hero'
import { setup } from '../../../../src/demos/mitaka-station/next/motion/index'
import { loadPassenger } from '../../../../src/demos/mitaka-station/people/passenger'
import { playback } from '../../../mitaka-lab/replay'

// 種から決まる乱数（mulberry32）
function random(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// キーボードと同じ 8 つの向きで、歩く、曲がる、引き返す、止まる、短く押すを混ぜる。
// 判定の記録が種の番号で操作を指しているので、乱数を引く順番を変えない。
function keys(seed: number, seconds: number) {
  const r = random(seed)
  const list: { from: number; until: number; dir: number }[] = []
  let dir = Math.floor(r() * 8)
  const heading = Math.floor(r() * 8)
  let t = 0.3 + r() * 0.8
  while (t < seconds) {
    const kind = r()
    let long = 1.5
    if (kind < 0.2) long = 0.1 + r() * 0.4
    else if (kind < 0.6) long = 0.5 + r()
    else long += r() * 2.5
    list.push({ from: t, until: t + long, dir: (dir * Math.PI) / 4 })
    t += long
    if (r() < 0.35) t += 0.1 + r() * 1.6
    dir = (dir + [0, 1, -1, 2, -2, 3, -3, 4, 4][Math.floor(r() * 9)] + 8) % 8
  }
  return { list, heading: (heading * Math.PI) / 4 }
}

const library = await loadPassenger('hero')

async function record(
  seed: number,
  seconds: number,
  speed: number,
  names: string[],
) {
  const options = await setup()
  const { list, heading } = keys(seed, seconds)
  const origin = { x: -61, y: 0, z: 2.8, time: 40, heading }
  const game = playback(origin, move, options.controller)
  const hero = createHero(
    () => ({ ...library.create(), show() {} }),
    new Scene(),
    options,
  )
  hero.update(origin.x, origin.y, origin.z, heading, 0)
  const bones = names.map((name) => {
    const bone = hero.rig.bones.get(name)
    if (!bone) throw Error(`骨 ${name} がありません`)
    return bone
  })
  const last = Math.round(seconds * 60)
  const rows = new Float32Array(last * bones.length * 12)
  const frames = []
  let at = 0
  for (let i = 1; i <= last; i++) {
    const t = i / 60
    const key = list.find((k) => t > k.from && t <= k.until)
    const pose = hero.advance(
      game.step({
        x: key ? Math.cos(key.dir) * speed : 0,
        z: key ? Math.sin(key.dir) * speed : 0,
      }),
    )
    const c = pose.current
    frames.push([
      c?.id,
      c?.mirrored,
      c?.time,
      c?.rate,
      pose.blend,
      pose.fallback,
    ])
    for (const { matrixWorld } of bones)
      for (let r = 0; r < 3; r++)
        for (let k = 0; k < 4; k++) rows[at++] = matrixWorld.elements[k * 4 + r]
  }
  hero.dispose()
  const bytes = new Uint8Array(rows.buffer)
  let text = ''
  for (let i = 0; i < bytes.length; i += 32768)
    text += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return { frames, list, heading, bones: btoa(text) }
}

Object.assign(window, { record })
