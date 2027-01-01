// biome-ignore-all lint/suspicious/noExplicitAny: 測るためだけに、型を公開していない所まで読む
import { Scene, Vector3, Quaternion } from 'three'
import { loadPassenger } from '../../../src/demos/mitaka-station/people/passenger'
import { move } from '../../../src/demos/mitaka-station/movement'
import { playback } from '../../mitaka-lab/replay'
import { createHero } from '../../../src/demos/mitaka-station/next/hero'
import { setup } from '../../../src/demos/mitaka-station/next/motion/index'
import { tests } from './cross'
// 実際の createHero を通して、1 コマごとの頭と足と手を返す
const e0 = (p: Vector3) => Math.atan2(p.x, p.z),
  W = window as any,
  lib = await loadPassenger('hero')
W.real = async (
  name: string,
  speed: number,
  mode: string,
  late = 0,
  seconds?: number,
  shift = 0,
) => {
  const t = tests[name],
    keys = t.keys.map((k, i) =>
      i || name === 'idle' ? [k[0] + late, ...k.slice(1)] : k,
    ),
    options: any = mode === 'old' ? {} : await setup()
  const game = playback(
    { ...t.origin, x: t.origin.x + shift },
    t.free
      ? (p: any, x: number, z: number) => {
          p.x += x
          p.z += z
        }
      : move,
    options.controller,
    [],
  )
  const hero: any = createHero(
    (() => ({ ...lib.create(), show() {} })) as any,
    new Scene(),
    options,
    name,
  )
  hero.update(t.origin.x, t.origin.y, t.origin.z, t.origin.heading, 0)
  hero.rig.gaze = new Vector3()
  const bone = (n: string) => hero.root.getObjectByName(n),
    at = (n: string) => bone(n).getWorldPosition(new Vector3()),
    out: any[] = [],
    inv = new Quaternion(),
    d = 57.2958
  for (let n = 1; n <= (seconds ?? t.seconds) * 60; n++) {
    const [, x, z, run = 0] = keys.findLast(
        ([s]) => Math.round(s * 60) < n,
      ) ?? [0, 0, 0],
      pace = run ? 4.6 : speed,
      f = game.step({ x: x * pace, z: z * pace })
    hero.rig.gaze.set(0, 0, 0)
    const pose = hero.advance(f)
    inv.copy(hero.root.quaternion).invert()
    const turn = (k: string) =>
        bone(k).getWorldQuaternion(new Quaternion()).premultiply(inv),
      v = new Vector3(0, 0, 1).applyQuaternion(turn('head')),
      r = new Vector3(1, 0, 0).applyQuaternion(turn('head')),
      c = new Vector3(0, 0, 1).applyQuaternion(turn('spine_03')),
      p = new Vector3(0, 0, 1).applyQuaternion(turn('pelvis'))
    const o = hero.root.position,
      loc = (k: string) => at(k).sub(o).applyQuaternion(inv),
      a = loc('foot_r'),
      b = loc('foot_l'),
      hr = loc('hand_r'),
      hl = loc('hand_l'),
      e = Math.atan2(p.x, p.z),
      dx = b.x - a.x,
      dz = b.z - a.z
    const knee = ['r', 'l'].map((s) => {
      const [A, B, C] = ['thigh_', 'calf_', 'foot_'].map((k) => at(k + s))
      return 180 - A.sub(B).angleTo(C.sub(B)) * d
    })
    out.push({
      t: n / 60,
      clip: pose.current
        ? pose.current.id + (pose.current.mirrored ? '~' : '')
        : '今',
      up: Math.asin(v.y) * d,
      tilt: Math.asin(r.y) * d,
      side: Math.atan2(v.x, v.z) * d,
      chest: Math.atan2(c.x, c.z) * d,
      pelvis: e0(p) * d,
      eye: Math.asin(Math.max(-1, Math.min(1, hero.rig.gaze.x / 0.011))) * d,
      root: hero.root.rotation.y * d,
      bow: -Math.asin(c.y) * d,
      wide: (dx * Math.cos(e) - dz * Math.sin(e)) * 100,
      fore: (dz * Math.cos(e) + dx * Math.sin(e)) * 100,
      hand: [hr.y, hl.y].map((y) => y * 100),
      reach: [hr.z, hl.z].map((y) => y * 100),
      hip: loc('pelvis').y,
      knee,
      on: [...hero.rig.contact],
      flip: hero.rig.flipped,
      y: o.y,
      foot: [a.y, b.y],
    })
  }
  const s = hero.slip()
  hero.dispose?.()
  return { rows: out, max: s.maxMm, mean: s.meanMm }
}
W.ok = true
// 最後のキーを押した場合と押さない場合を比べ、差が現れるまでの時間（ms）を返す
W.react = async (
  name: string,
  speed: number,
  mode: string,
  late: number,
  turn: number,
) => {
  const t = tests[name],
    at = t.keys.at(-1)![0] + late,
    runs: any[] = []
  for (const press of [true, false]) {
    const options: any = mode === 'old' ? {} : await setup()
    const keys = [
      ...t.keys.slice(0, -1),
      ...(press
        ? [
            [
              at,
              ...t.keys
                .at(-1)!
                .slice(1)
                .map((v, i) => (i < 2 ? v * turn : v)),
            ],
          ]
        : []),
    ]
    const game = playback(
      t.origin,
      t.free
        ? (p: any, x: number, z: number) => {
            p.x += x
            p.z += z
          }
        : move,
      options.controller,
      [],
    )
    const hero: any = createHero(
      (() => ({ ...lib.create(), show() {} })) as any,
      new Scene(),
      options,
      name,
    )
    hero.update(t.origin.x, t.origin.y, t.origin.z, t.origin.heading, 0)
    const out: any[] = [],
      parts = [
        'head',
        'hand_r',
        'hand_l',
        'foot_r',
        'foot_l',
        'calf_r',
        'calf_l',
        'pelvis',
      ].map((k) => hero.root.getObjectByName(k))
    for (let n = 1; n <= (at + 1.2) * 60; n++) {
      const [, x, z] = keys.findLast(([s]) => Math.round(s * 60) < n) ?? [
          0, 0, 0,
        ],
        f = game.step({ x: x * speed, z: z * speed })
      hero.advance(f)
      out.push({
        p: new Vector3(f.x, 0, f.z),
        b: parts.map((o: any) => o.getWorldPosition(new Vector3())),
        yaw: f.heading,
      })
    }
    runs.push(out)
    hero.dispose?.()
  }
  const from = Math.round(at * 60),
    first = (g: (a: any, b: any) => boolean) => {
      for (let n = from; n < runs[0].length; n++)
        if (g(runs[0][n], runs[1][n])) return ((n - from + 1) * 1000) / 60
      return NaN
    }
  const body = (mm: number) =>
    first((a, b) =>
      a.b.some((q: Vector3, i: number) => q.distanceTo(b.b[i]) > mm / 1000),
    )
  return {
    pos: first((a, b) => a.p.distanceTo(b.p) > 0.0005),
    one: body(10),
    three: body(30),
    ten: first((a, b) => a.p.distanceTo(b.p) > 0.1),
  }
}
