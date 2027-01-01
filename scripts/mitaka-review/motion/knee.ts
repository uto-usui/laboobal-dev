// biome-ignore-all lint/suspicious/noExplicitAny: 測るためだけに、型を公開していない所まで読む
import { load, run, tests } from './trial'
import { reader } from './posture'
import { feel } from '../../../src/demos/mitaka-station/next/motion/drive'
// 折り返しの膝を 2 つの測り方で出す。使い方: node knee.ts データ 速さ [操作]
// 計画: 逆へ進み始めてから 1 秒の平均 − キーの前 1 秒の平均。AD: キーの 1.0〜2.7 秒後の平均 − キーの前 1 秒の平均
const [, , dir, v, only] = process.argv,
  lib = load(dir),
  read = reader(lib.skeleton),
  avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length
const O = JSON.parse(process.env.OPT ?? '{}'),
  F = { ...feel, ...JSON.parse(process.env.FEEL ?? '{}') },
  n4 = lib.skeleton.bones.length * 4
for (const [name, key, len] of [
  ['M2', 2.3, 5.2],
  ['turn90', 1.6, 4.4],
  ['turn180', 1.6, 4.4],
] as const) {
  if (only && only !== name) continue
  const rows = Array.from({ length: 16 }, (_, i) => {
    const s = i * 0.07,
      k = key + s
    const ks: any[] =
      name === 'M2'
        ? [
            [0.3, 1],
            [k, -1],
          ]
        : name === 'turn90'
          ? [
              [0, 1],
              [k, 0, 1],
            ]
          : [
              [0, 1],
              [k, -1],
            ]
    tests.now = [len + s, ks]
    const r = run(lib, 'now', +v, O, F, true),
      all = r.frames.map((q: any) => {
        const c = lib.db.clips.find(
            (c: any) =>
              c.id === q.clip.replace('~', '') &&
              c.mirrored === q.clip.endsWith('~'),
          )!,
          f = Math.min(c.frames - 1, Math.round(q.t * c.fps))
        return {
          ...read(q.rotations, 0, { x: q.hips[0], y: q.hips[1], z: q.hips[2] }),
          raw: read(c.rotations, f * n4, {
            x: c.hips[f * 3],
            y: c.hips[f * 3 + 1],
            z: c.hips[f * 3 + 2],
          }).knee,
          planted: q.planted,
          drop: q.drop * 100,
          stride: q.stride,
          clip: q.clip,
          root: q.root,
        }
      })
    const back =
      all.findIndex(
        (q: any, j: number) =>
          j > k * 60 &&
          (name === 'turn90'
            ? Math.abs(q.root.x - all[j - 1].root.x) * 60 > 0.3
            : (q.root.z - all[j - 1].root.z) * 60 < -0.05),
      ) / 60
    const part = (a: number, b: number) =>
        all.slice(Math.round(a * 60), Math.round(b * 60)),
      kn = (p: any[], w = 'knee') =>
        avg(
          p.flatMap((q) =>
            [0, 1].filter((i) => q.planted[i]).map((i) => q[w][i]),
          ),
        )
    const b0 = part(k - 1, k),
      a1 = part(back, back + 1),
      a2 = part(k + 1, k + 2.7)
    const top = (p: any[]) => {
      const u: any = {}
      p.forEach((q) => {
        u[q.clip] = (u[q.clip] ?? 0) + 1
      })
      return Object.entries(u)
        .sort((x: any, y: any) => y[1] - x[1])
        .slice(0, 4)
        .map(([c, n]) => `${c}:${n}`)
        .join(' ')
    }
    return {
      d1: kn(a1) - kn(b0),
      d2: kn(a2) - kn(b0),
      before: kn(b0),
      raw0: kn(b0, 'raw'),
      raw1: kn(a1, 'raw'),
      raw2: kn(a2, 'raw'),
      drop1: avg(a1.map((q: any) => q.drop)),
      drop2: avg(a2.map((q: any) => q.drop)),
      stride: avg(a2.map((q: any) => q.stride)),
      at: back - k,
      top: top([...a1, ...a2]),
    }
  })
  const m = (w: string) => avg(rows.map((r: any) => r[w])),
    f = (x: number) => x.toFixed(1).padStart(5)
  console.log(
    `${v} ${name} 前${f(m('before'))}(収録${f(m('raw0'))}) | 計画の測り方 平均${f(m('d1'))} 最悪${f(Math.max(...rows.map((r) => r.d1)))} | AD の区間 平均${f(m('d2'))} 最悪${f(Math.max(...rows.map((r) => r.d2)))} | 逆へ${m('at').toFixed(2)}s`,
  )
  if (process.env.EACH)
    rows.forEach((r) =>
      console.log(
        `    ${f(r.d1)} ${f(r.d2)} 収録の膝${f(r.raw1)}${f(r.raw2)} 腰の上下 ${r.drop1.toFixed(1)} ${r.drop2.toFixed(1)} 歩幅${r.stride.toFixed(2)} ${r.top}`,
      ),
    )
}
