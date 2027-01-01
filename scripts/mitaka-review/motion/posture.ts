// biome-ignore-all lint/suspicious/noExplicitAny: 測るためだけに、型を公開していない所まで読む
import { Vector3 } from 'three'
import {
  forward,
  placed,
} from '../../../src/demos/mitaka-station/next/motion/library'
import { load, run } from './trial'
import { feel } from '../../../src/demos/mitaka-station/next/motion/drive'
// 膝の曲がり（度。伸びて 0）、頭の下向き、頭の横向き、手の前後の位置（体から見た cm）、腰の高さ
export function reader(skeleton: any) {
  const J = placed(skeleton),
    id = (n: string) => skeleton.bones.indexOf(n),
    v = new Vector3()
  return (rot: any, at: number, hips: any) => {
    forward(skeleton, rot, at, hips, J)
    const knee = ['r', 'l'].map((s) => {
      const a = J.position[id(`thigh_${s}`)],
        b = J.position[id(`calf_${s}`)],
        c = J.position[id(`foot_${s}`)]
      return 180 - (a.clone().sub(b).angleTo(c.clone().sub(b)) * 180) / Math.PI
    })
    v.set(0, 0, 1).applyQuaternion(J.rotation[id('head')])
    const down = -Math.asin(v.y) * 57.3,
      side = Math.atan2(v.x, v.z) * 57.3
    const chest = new Vector3(0, 0, 1).applyQuaternion(
      J.rotation[id('spine_03')],
    )
    return {
      knee,
      down,
      side,
      chest: Math.atan2(chest.x, chest.z) * 57.3,
      bow: -Math.asin(chest.y) * 57.3,
      hand: ['r', 'l'].map(
        (s) => (J.position[id(`hand_${s}`)].z - J.position[0].z) * 100,
      ),
      high: ['r', 'l'].map(
        (s) => (J.position[id(`hand_${s}`)].y - J.position[0].y) * 100,
      ),
      hip: hips.y,
    }
  }
}
const f1 = (x: number) => x.toFixed(0).padStart(4),
  avg = (a: number[]) =>
    a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN
if (import.meta.main) {
  const [, , mode, dir, name, speed] = process.argv
  const lib = load(dir),
    read = reader(lib.skeleton)
  if (mode === 'clips')
    for (const c of lib.db.clips.filter((c: any) => !c.mirrored)) {
      const n = c.frames,
        R = Array.from({ length: n }, (_, f) =>
          read(c.rotations, f * lib.skeleton.bones.length * 4, {
            x: c.hips[f * 3],
            y: c.hips[f * 3 + 1],
            z: c.hips[f * 3 + 2],
          }),
        )
      const kn = R.flatMap((r, f) =>
        [0, 1].filter((i) => c.contact[i][f]).map((i) => r.knee[i]),
      )
      let len = 0
      for (let f = 1; f < n; f++)
        len += Math.hypot(c.x[f] - c.x[f - 1], c.z[f] - c.z[f - 1])
      console.log(
        c.id.padEnd(14),
        `${(n / 30).toFixed(1)}s 速さ${((len / n) * 30).toFixed(2)} 回転${f1((c.yaw[n - 1] - c.yaw[0]) * 57.3)} 着いた膝 平均${f1(avg(kn))} 最小${f1(Math.min(...kn))} 手の幅 右${f1(Math.max(...R.map((r) => r.hand[0])) - Math.min(...R.map((r) => r.hand[0])))} 左${f1(Math.max(...R.map((r) => r.hand[1])) - Math.min(...R.map((r) => r.hand[1])))} 頭 下${f1(avg(R.map((r) => r.down)))} 最大${f1(Math.max(...R.map((r) => r.down)))} 横${f1(Math.min(...R.map((r) => r.side)))}〜${f1(Math.max(...R.map((r) => r.side)))} 腰${avg(R.map((r) => r.hip)).toFixed(3)}`,
      )
    }
  else {
    const r = run(
      lib,
      name,
      +speed,
      JSON.parse(process.env.OPT ?? '{}'),
      { ...feel, ...JSON.parse(process.env.FEEL ?? '{}') },
      true,
    )
    const k = +(process.env.EVERY ?? 15)
    for (let n = 0; n < r.frames.length; n += k) {
      const fs = r.frames.slice(n, n + k),
        R = fs.map((f: any) =>
          read(f.rotations, 0, { x: f.hips[0], y: f.hips[1], z: f.hips[2] }),
        )
      const kn = fs.flatMap((f: any, i: number) =>
        [0, 1].filter((j) => f.planted[j]).map((j) => R[i].knee[j]),
      )
      const tags = fs.map((f: any) => `${f.clip}@${f.t.toFixed(1)}`)
      let jumps = 0
      fs.forEach((f: any, i: number) => {
        const p = r.frames[n + i - 1]
        if (p && (p.clip !== f.clip || Math.abs(f.t - p.t) > 0.09)) jumps++
      })
      console.log(
        (n / 60).toFixed(2).padStart(5),
        `膝${f1(avg(kn))} 腰${avg(R.map((x: any) => x.hip)).toFixed(3)} 下げ${(Math.min(...fs.map((f: any) => f.drop)) * 100).toFixed(1)}cm 頭下${f1(Math.max(...R.map((x: any) => x.down)))} 横${f1(avg(R.map((x: any) => x.side)))} 手 ${R[0].hand.map(f1)} 遅れ${f1(Math.hypot(fs[0].root.x - fs[0].p.x, fs[0].root.z - fs[0].p.z) * 100)} 飛${jumps} 歩幅${fs[0].stride.toFixed(2)} 速${fs[0].rate.toFixed(2)} ${tags[0]} ${tags.at(-1)}`,
      )
    }
  }
}
