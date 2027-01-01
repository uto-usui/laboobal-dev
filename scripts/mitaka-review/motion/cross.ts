// biome-ignore-all lint/suspicious/noExplicitAny: 測るためだけに、型を公開していない所まで読む
import { type Quaternion, Scene, Vector3 } from 'three'
import { loadPassenger } from '../../../src/demos/mitaka-station/people/passenger'
import { move } from '../../../src/demos/mitaka-station/movement'
import {
  ramps,
  rampSpan,
  height,
} from '../../../src/demos/mitaka-station/layout'
import { playback } from '../../mitaka-lab/replay'
import { createHero } from '../../../src/demos/mitaka-station/next/hero'
import { setup } from '../../../src/demos/mitaka-station/next/motion/index'
const W = window as any
import { limits } from '../../../src/demos/mitaka-station/next/motion/plant'
const lib = await loadPassenger('hero')
const E = -Math.PI / 2
const flat = { x: -52, y: 0, z: 2, heading: Math.PI / 2, time: 98 }
const stair = ramps.find((r) => !r.belt && r.sign === 1 && r.z === 0)!,
  belt = ramps.find((r) => r.belt && r.z === 0)!
const foot = (r: any) => r.top + r.sign * rampSpan(r)
type S = {
  origin: any
  keys: number[][]
  seconds: number
  waiting?: any[]
  free?: boolean
}
// keys: 時刻, x, z, 走るか
export const tests: Record<string, S> = {
  walkrun: {
    free: true,
    origin: flat,
    seconds: 7,
    keys: [
      [0.3, 1, 0],
      [1.8, 1, 0, 1],
      [3.8, 1, 0],
      [5.6, 0, 0],
    ],
  },
  runstop: {
    free: true,
    origin: flat,
    seconds: 5,
    keys: [
      [0.4, 1, 0, 1],
      [2, 0, 0],
      [3.8, 1, 0],
    ],
  },
  tap: {
    free: true,
    origin: flat,
    seconds: 6,
    keys: [
      [0.3, 1, 0],
      [1.5, 1, 0, 1],
      [1.65, 1, 0],
      [3.4, 1, 0, 1],
      [3.8, 1, 0],
    ],
  },
  runline: {
    free: true,
    origin: flat,
    seconds: 6,
    keys: [
      [0.4, 1, 0, 1],
      [5.5, 0, 0],
    ],
  },
  runback: {
    free: true,
    origin: flat,
    seconds: 6,
    keys: [
      [0.4, 1, 0, 1],
      [1.8, -1, 0, 1],
      [3.8, 0, 0],
    ],
  },
  runwalkback: {
    free: true,
    origin: flat,
    seconds: 6,
    keys: [
      [0.4, 1, 0, 1],
      [1.8, -1, 0],
      [4.4, 0, 0],
    ],
  },
  backrun: {
    free: true,
    origin: flat,
    seconds: 6,
    keys: [
      [0.4, 1, 0],
      [1.9, -1, 0],
      [2.1, -1, 0, 1],
      [4, 0, 0],
    ],
  },
  // 歩きの動画（film.ts）と同じ操作。+z へ歩き始める
  ...Object.fromEntries(
    Object.entries({
      idle: [30, []],
      M1: [
        4,
        [
          [0.5, 0, 1],
          [2.3, 0, 0],
        ],
      ],
      M2: [
        5,
        [
          [0.3, 0, 1],
          [2.3, 0, -1],
        ],
      ],
      turn90: [
        4,
        [
          [0, 0, 1],
          [1.6, -1, 0],
          [3.2, 0, 1],
        ],
      ],
      turn180: [
        4,
        [
          [0, 0, 1],
          [1.6, 0, -1],
          [3.4, 0, 1],
        ],
      ],
      zig: [
        4,
        [
          [0, 0, 1],
          [1.2, 0, -1],
          [1.6, 0, 1],
          [2, 0, -1],
          [2.9, 0, 1],
        ],
      ],
      'G3-1.4': [
        11,
        [
          [0, 0, 1],
          [8 / 1.4, 0, 0],
          [8.5, 0, -1],
        ],
      ],
      'G3-1.7': [
        11,
        [
          [0, 0, 1],
          [8 / 1.7, 0, 0],
          [8.5, 0, -1],
        ],
      ],
    } as Record<string, [number, number[][]]>).map(([k, [seconds, keys]]) => [
      k,
      { free: true, origin: { ...flat, heading: 0 }, seconds, keys },
    ]),
  ),
  // 計画の見本と同じ場面。3 番線側を西へ歩いて止まり、電車を見送って東へ振り返る。
  rest: {
    free: true,
    origin: { ...flat, heading: 0 },
    seconds: 39,
    keys: [
      [0.3, 0, 1],
      [3.3, 0, 0],
    ],
  },
  'P3-1.4': {
    origin: { ...flat, z: 3.6, heading: E },
    seconds: 10,
    keys: [
      [0, -1, 0],
      [8 / 1.4, 0, 0],
      [8.5, 1, 0],
    ],
  },
  'P3-1.7': {
    origin: { ...flat, z: 3.6, heading: E },
    seconds: 10,
    keys: [
      [0, -1, 0],
      [8 / 1.7, 0, 0],
      [8.5, 1, 0],
    ],
  },
  up: {
    origin: { ...flat, x: foot(stair) + 2.2, z: 1, heading: E },
    seconds: 16,
    keys: [
      [0.3, -1, 0],
      [13.4, 0, 0],
    ],
  },
  down: {
    origin: { ...flat, x: stair.top - 2.2, y: height, z: 1 },
    seconds: 16,
    keys: [
      [0.3, 1, 0],
      [13.4, 0, 0],
    ],
  },
  half: {
    origin: { ...flat, x: foot(stair) + 1.6, z: 1, heading: E },
    seconds: 10,
    keys: [
      [0.3, -1, 0],
      [3.4, 0, 0],
      [4.6, 1, 0],
      [9, 0, 0],
    ],
  },
  belt: {
    origin: { ...flat, x: foot(belt) + 2, z: 0, heading: E },
    seconds: 26,
    keys: [
      [0.3, -1, 0],
      [24, 0, 0],
    ],
  },
  edge: {
    origin: { ...flat, z: 3.4, heading: 0 },
    seconds: 7,
    keys: [
      [0.3, 0, 1],
      [3.5, 0, 0],
      [4.5, 0, -1],
    ],
  },
  slide: {
    origin: { ...flat, z: 3.8, heading: 0 },
    seconds: 7,
    keys: [
      [0.3, 0.7, 0.7],
      [4, 0.7, -0.7],
      [5.5, 0, 0],
    ],
  },
  person: {
    origin: flat,
    seconds: 6,
    waiting: [{ x: -49.5, y: 0, z: 2.0 }],
    keys: [
      [0.3, 1, 0],
      [4, -1, 0],
    ],
  },
  brush: {
    origin: flat,
    seconds: 6,
    waiting: [{ x: -49.5, y: 0, z: 2.25 }],
    keys: [
      [0.3, 1, 0],
      [4.8, 0, 0],
    ],
  },
}
const watch = [
  'pelvis',
  'spine_03',
  'head',
  'hand_r',
  'hand_l',
  'calf_r',
  'calf_l',
  'foot_r',
  'foot_l',
]
const turns = [
  'pelvis',
  'spine_03',
  'head',
  'upperarm_r',
  'upperarm_l',
  'lowerarm_r',
  'lowerarm_l',
  'thigh_r',
  'thigh_l',
  'calf_r',
  'calf_l',
  'foot_r',
  'foot_l',
]
// 走りを混ぜた乱数の操作。同じ番号なら同じ操作になる。
export const mixed = (seed: number): S => {
  let a = (seed * 2654435761) >>> 0
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let q = Math.imul(a ^ (a >>> 15), 1 | a)
    q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q
    return ((q ^ (q >>> 14)) >>> 0) / 4294967296
  }
  const keys: number[][] = [[0.3, 1, 0, +(r() < 0.5)]]
  let at = 0.3
  while (at < 9) {
    at += 0.12 + r() * r() * 2.2
    const k = Math.floor(r() * 9),
      d = (k * Math.PI) / 4
    keys.push(
      k === 8 ? [at, 0, 0] : [at, Math.cos(d), Math.sin(d), +(r() < 0.55)],
    )
  }
  return { free: true, origin: flat, seconds: 10, keys }
}
W.cross = async (name: string, speed: number, mode: string, late = 0) => {
  if (name[0] === '?') tests[name] ??= mixed(+name.slice(1))
  const t = {
      ...tests[name],
      origin: {
        ...tests[name].origin,
        x: tests[name].origin.x + (W.shift ?? 0),
      },
      keys: tests[name].keys.map((k, i) =>
        i ? [k[0] + late, ...k.slice(1)] : k,
      ),
    },
    options: any = mode === 'old' ? {} : await setup(),
    waiting = t.waiting ?? []
  const game = playback(
    t.origin,
    t.free
      ? (p: any, x: number, z: number) => {
          p.x += x
          p.z += z
        }
      : move,
    options.controller,
    waiting,
  )
  const hero: any = createHero(
    (() => ({ ...lib.create(), show() {} })) as any,
    new Scene(),
    options,
    name,
  )
  hero.update(t.origin.x, t.origin.y, t.origin.z, t.origin.heading, 0)
  const bone = (n: string) => hero.root.getObjectByName(n),
    pts: Vector3[][] = [],
    rot: Quaternion[][] = [],
    switches: string[] = []
  // 1 コマごとの速さの変化（m/s）と、骨の回る速さの変化（rad/s）
  const kick = { v: 0, at: 0, bone: '' },
    spin = { v: 0, at: 0, bone: '' },
    near = { v: 0, at: 0, bone: '' },
    nears = { v: 0, at: 0, bone: '' }
  let over = -9,
    was: any,
    last = -1,
    lead = 0,
    gap = 0,
    lowest = 9,
    ms = 0,
    vr: any
  if (W.limits) Object.assign(limits, W.limits)
  const low: any = { drag: [], air: 0, airs: 0, hips: [], feet: [], knee: [] }
  let prev: any = null,
    air = 0
  const N = Math.round(t.seconds * 60),
    log: any[] = []
  for (let n = 1; n <= N; n++) {
    const [, x, z, run = 0] = t.keys.findLast(
      ([s]) => Math.round(s * 60) < n,
    ) ?? [0, 0, 0]
    const pace = run ? 4.6 : speed,
      f = game.step({ x: x * pace, z: z * pace })
    const c = performance.now()
    const pose = hero.advance(f)
    if (n > 10) ms = Math.max(ms, performance.now() - c)
    if (was !== undefined && pose.fallback !== was) {
      switches.push((n / 60).toFixed(2) + (pose.fallback ? '今へ' : '収録へ'))
      last = n
    }
    was = pose.fallback
    pts.push(watch.map((k) => bone(k).getWorldPosition(new Vector3())))
    rot.push(turns.map((k) => bone(k).quaternion.clone()))
    gap = Math.max(
      gap,
      Math.hypot(hero.root.position.x - f.x, hero.root.position.z - f.z),
    )
    lowest = Math.min(
      lowest,
      bone('pelvis').getWorldPosition(new Vector3()).y - f.y,
    )
    const want = Math.hypot(f.target.x, f.target.z)
    if (want && f.travel < 0.004)
      lead = Math.max(
        lead,
        ((hero.root.position.x - f.x) * f.target.x +
          (hero.root.position.z - f.z) * f.target.z) /
          want,
      )
    const speeds =
      n > 1
        ? turns.map((_, i) => {
            const q = rot[n - 1][i]
              .clone()
              .multiply(rot[n - 2][i].clone().invert())
            if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w)
            return new Vector3(q.x, q.y, q.z).multiplyScalar(120)
          })
        : null
    if (n > 3) {
      watch.forEach((k, i) => {
        const a = pts[n - 1][i],
          b = pts[n - 2][i],
          d = pts[n - 3][i],
          v = a.clone().add(d).addScaledVector(b, -2).length() * 60
        if (v > kick.v) Object.assign(kick, { v, at: n / 60, bone: k })
        if (last > 0 && n - last < 45 && v > near.v)
          Object.assign(near, { v, at: n / 60, bone: k })
      })
      if (vr && speeds)
        speeds.forEach((s, i) => {
          const v = s.distanceTo(vr[i])
          if (v > spin.v) Object.assign(spin, { v, at: n / 60, bone: turns[i] })
          if (last > 0 && n - last < 45 && v > nears.v)
            Object.assign(nears, { v, at: n / 60, bone: turns[i] })
        })
    }
    vr = speeds
    if (name === 'edge' || name === 'slide')
      for (const i of [0, 1]) {
        const tip = new Vector3(0, -0.078, 0.2).applyMatrix4(
          hero.feet[i].matrixWorld,
        )
        over = Math.max(over, tip.z - 5.5)
      }
    {
      const q = [0, 1].map((i) => {
        const m = hero.feet[i].matrixWorld
        const e = [[-0.064], [0.12]].map(([z]) =>
          new Vector3(0, -0.078, z).applyMatrix4(m),
        )
        return e
      })
      const gy = (e: Vector3[]) => Math.min(e[0].y, e[1].y) - f.y
      if (n / 60 > 0.4) {
        q.forEach((e, i) => {
          if (prev && gy(e) < 0.005 && gy(prev[i]) < 0.005)
            low.drag.push([
              Math.min(
                Math.hypot(e[0].x - prev[i][0].x, e[0].z - prev[i][0].z),
                Math.hypot(e[1].x - prev[i][1].x, e[1].z - prev[i][1].z),
              ) * 1000,
              n,
            ])
        })
        air = q.every((e) => gy(e) > 0.012) ? air + 1 : 0
        if (air / 60 > low.air) {
          low.air = air / 60
          low.airAt = n / 60
        }
        if (air) low.airs += 1 / 60
        low.hips.push(bone('pelvis').getWorldPosition(new Vector3()).y - f.y)
        low.feet.push(
          Math.max(
            ...[0, 1].map(
              (i) => hero.feet[i].getWorldPosition(new Vector3()).y - f.y,
            ),
          ),
        )
        low.knee.push(
          Math.max(
            ...['r', 'l'].map(
              (s) =>
                2 *
                Math.acos(
                  Math.min(1, Math.abs(bone(`calf_${s}`).quaternion.w)),
                ) *
                57.3,
            ),
          ),
        )
      }
      prev = q
    }
    if (W.span && n / 60 >= W.span[0] && n / 60 <= W.span[1])
      log.push(
        [
          (n / 60).toFixed(2),
          pose.fallback ? '今' : '収',
          'v',
          f.vx.toFixed(1),
          '体',
          `${hero.root.position.x.toFixed(3)}/${f.x.toFixed(3)}`,
          `${hero.root.rotation.y.toFixed(2)}/${f.heading.toFixed(2)}`,
          '位相',
          hero.state.phase.toFixed(2),
          ...hero.state.legs.flatMap((l: any, i: number) => {
            const a = pts[n - 1][7 + i]
            return [
              '|',
              l.planted ? '着' : '浮',
              l.swing.toFixed(2),
              `r${l.rate.toFixed(1)}`,
              l.settling ? '急' : '',
              (l.worldX - f.x).toFixed(2) +
                ',' +
                (l.worldZ - f.z).toFixed(2) +
                ',' +
                l.y.toFixed(2),
              '出',
              (a.x - f.x).toFixed(2) +
                ',' +
                (a.z - f.z).toFixed(2) +
                ',' +
                a.y.toFixed(2),
            ]
          }),
        ].join(' '),
      )
  }
  const s = hero.slip()
  hero.dispose?.()
  const from = Math.round((t.keys[1][0] - 0.4) * 60),
    back = (a: number[]) => a.slice(from, from + 90)
  const drags = low.drag.map((d: any) => d[0])
  const near5 = {
    most: Math.max(0, ...drags),
    sum: drags.reduce((a: number, b: number) => a + b, 0),
    over22: drags.filter((d: number) => d > 22).length,
  }
  return {
    near5,
    air: low.air,
    airAt: low.airAt,
    airs: low.airs,
    hipTurn: Math.min(...back(low.hips)),
    hipRun: Math.min(...low.hips.slice(Math.max(0, from - 30), from)),
    footTurn: Math.max(...back(low.feet)),
    footRun: Math.max(...low.feet.slice(Math.max(0, from - 40), from)),
    over,
    log,
    small: s.steps
      .filter((q: any) => q.mm > 4)
      .map(
        (q: any) =>
          `${(q.start / 60).toFixed(2)}-${(q.end / 60).toFixed(2)} ${q.foot ? '左' : '右'}${q.mm.toFixed(0)}`,
      ),
    kick,
    spin,
    near,
    nears,
    switches,
    gap,
    lead,
    lowest,
    ms,
    mean: s.meanMm,
    max: s.maxMm,
    worst: s.steps
      .filter((q: any) => q.mm > 20)
      .map(
        (q: any) =>
          `${(q.start / 60).toFixed(2)}-${(q.end / 60).toFixed(2)} ${q.foot ? '左' : '右'}${q.mm.toFixed(0)}`,
      ),
  }
}
W.names = Object.keys(tests)
W.ready = true
