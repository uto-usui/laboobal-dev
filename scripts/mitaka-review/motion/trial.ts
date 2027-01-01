// biome-ignore-all lint/suspicious/noExplicitAny: 測るためだけに、型を公開していない所まで読む
import { readFileSync } from 'node:fs'
import { Object3D, Quaternion, Vector3 } from 'three'
import {
  decode,
  forward,
  placed,
  type Skeleton,
} from '../../../src/demos/mitaka-station/next/motion/library'
import {
  database,
  taste,
} from '../../../src/demos/mitaka-station/next/motion/search'
import {
  body,
  type Options,
} from '../../../src/demos/mitaka-station/next/motion/body'
import {
  drive,
  feel,
} from '../../../src/demos/mitaka-station/next/motion/drive'
import { footMeter, shoe } from '../../mitaka-lab/feet'
export function load(dir = 'src/demos/mitaka-station/next/motion') {
  const info = JSON.parse(readFileSync(`${dir}/matching.json`, 'utf8'))
  const raw = readFileSync(`${dir}/matching.bin`)
  const g = readFileSync('src/demos/mitaka-station/people/hero.glb')
  const glb = JSON.parse(g.subarray(20, 20 + g.readUInt32LE(12)).toString())
  const par: Record<number, number> = {}
  glb.nodes.forEach((n: any, i: number) =>
    (n.children ?? []).forEach((c: number) => {
      par[c] = i
    }),
  )
  const at = info.bones.map((b: string) =>
    glb.nodes.findIndex((n: any) => n.name === b),
  )
  const skeleton: Skeleton = {
    bones: info.bones,
    parent: at.map((i: number) => at.indexOf(par[i])),
    rest: at.map(
      (i: number) => new Vector3(...(glb.nodes[i].translation ?? [0, 0, 0])),
    ),
  }
  const t = performance.now()
  const clips = decode(
    raw.buffer.slice(
      raw.byteOffset,
      raw.byteOffset + raw.byteLength,
    ) as ArrayBuffer,
    info,
  )
  const db = database(clips, skeleton, {
    ...taste,
    ...JSON.parse(process.env.LIKE ?? '{}'),
  })
  return { skeleton, db, built: performance.now() - t }
}
type Key = [number, number, number?]
export const tests: Record<string, [number, Key[]]> = {
  walk: [6, [[0.6, 1]]],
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
  M1: [
    4,
    [
      [0.5, 1],
      [2.3, 0],
    ],
  ],
  M2: [
    5,
    [
      [0.3, 1],
      [2.3, -1],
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
  'z0.7': [
    5.4,
    [
      [0, 1],
      ...[0, 1, 2, 3, 4, 5].map((i): Key => [1.2 + i * 0.7, i % 2 ? 1 : -1]),
    ],
  ],
  G3: [
    11,
    [
      [0, 1],
      [5.7, 0],
      [8.5, -1],
    ],
  ],
  idle: [30, []],
}
// 収録を選ぶときに使っていない操作。乱数で、向き（8 方向と停止）と間隔を決める
export function random(seed: number, seconds = 12): [number, Key[]] {
  let a = seed * 7919 + 13
  const r = () => (a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
  const keys: Key[] = [[0, 0]]
  let t = 0.2 + r()
  while (t < seconds - 0.5) {
    const d = Math.floor(r() * 10)
    const w = (d * Math.PI) / 4
    keys.push(
      d > 7 ? [t, 0] : [t, +Math.cos(w).toFixed(3), +Math.sin(w).toFixed(3)],
    )
    t += 0.25 + r() ** 2 * 2.5
  }
  return [seconds, keys]
}
export function run(
  lib: ReturnType<typeof load>,
  name: string,
  speed: number,
  options: Partial<Options> = {},
  f = feel,
  record = false,
) {
  const { skeleton, db } = lib
  const [seconds, keys] =
    name[0] === '?'
      ? random(+name.slice(1))
      : name === 'G3'
        ? [
            10,
            [
              [0, 1],
              [8 / speed, 0],
              [8.5, -1],
            ] as Key[],
          ]
        : tests[name]
  const dt = 1 / 60
  const d = drive(0, f),
    b = body(db, skeleton, d, options)
  const p = { x: 0, y: 0, z: 0 }
  const meter = footMeter(),
    objs = [new Object3D(), new Object3D()],
    J = placed(skeleton),
    H = new Quaternion(),
    S = new Vector3(1, 1, 1),
    up = new Vector3(0, 1, 0)
  const fi = ['foot_r', 'foot_l'].map((n) => skeleton.bones.indexOf(n)),
    ti = ['thigh_r', 'thigh_l'].map((n) => skeleton.bones.indexOf(n))
  const thr = [0.005, 0.015, 0.03],
    skate = thr.map(() => [[] as number[], [] as number[]]),
    run = thr.map(() => [0, 0])
  let prev: any
  let off = 0,
    tilt = 0,
    creep = 0,
    creeps = 0,
    back = 0,
    sunk = 0,
    lag = 0,
    float = 0,
    stretch = 0,
    lowest = 9,
    switches = 0,
    searchMs = 0,
    was = '',
    costs = 0,
    jolt = 0,
    dash = 0
  const used: Record<string, number> = {},
    frames: any[] = [],
    yaws: number[][] = []
  let P0: Vector3[] | undefined, V0: Vector3[] | undefined
  for (let n = 0; n < seconds * 60; n++) {
    const [, z, x = 0] = keys.findLast(([t]) => Math.round(t * 60) <= n) ?? [
      0, 0,
    ]
    const target = { x: -x * speed, z: z * speed }
    d.steer(target.x, target.z, dt, false)
    p.x += d.x * dt
    p.z += d.z * dt
    const t = performance.now()
    b.select({ ...p, target, vx: d.x, vz: d.z }, dt)
    b.mix(dt)
    b.pin(dt)
    searchMs = Math.max(searchMs, performance.now() - t)
    const i = b.info
    const tag = `${i.id}${i.mirrored ? '~' : ''}`
    if (tag !== was) switches++
    was = tag
    used[tag] = (used[tag] ?? 0) + 1
    costs += i.cost
    forward(skeleton, b.rotations, 0, b.hips, J)
    H.setFromAxisAngle(up, b.root.yaw)
    const W = J.position.map((v) =>
      v
        .clone()
        .applyQuaternion(H)
        .add(new Vector3(b.root.x, b.root.y, b.root.z)),
    )
    objs.forEach((o, k) => {
      o.matrixWorld.compose(W[fi[k]], H.clone().multiply(J.rotation[fi[k]]), S)
    })
    if (name !== 'walk' || n >= seconds * 60 * 0.35)
      meter.read(n + 1, objs, b.feet)
    const pts = objs.map((o) =>
      [shoe.heel, shoe.ball].map((q) =>
        new Vector3(0, -shoe.ankle, q).applyMatrix4(o.matrixWorld),
      ),
    )
    if (prev && n > 20)
      thr.forEach((h, a) =>
        pts.forEach((q, k) => {
          const m = q.map((v, c) =>
            v.y < h
              ? Math.hypot(v.x - prev[k][c].x, v.z - prev[k][c].z)
              : Infinity,
          )
          const s = Math.min(...m)
          if (s < Infinity) run[a][k] += s * 1000
          else if (run[a][k]) {
            skate[a][k].push(run[a][k])
            run[a][k] = 0
          }
        }),
      )
    if (prev && n > 20)
      pts.forEach((q, k) => {
        dash = Math.max(
          dash,
          Math.hypot(q[0].x - prev[k][0].x, q[0].z - prev[k][0].z) / dt,
        )
      })
    if (prev && n > 20)
      pts.forEach((q, k) => {
        if ([...q, ...prev[k]].every((v: Vector3) => v.y < 0.005)) {
          const m =
            1000 *
            Math.min(
              ...q.map((v, c) =>
                Math.hypot(v.x - prev[k][c].x, v.z - prev[k][c].z),
              ),
            )
          creep = Math.max(creep, m)
          if (m > 5) creeps++
        }
      })
    b.feet.forEach((q, k) => {
      if (q.planted) {
        off = Math.max(off, 1000 * W[fi[k]].distanceTo(q.position))
        tilt = Math.max(tilt, Math.abs(q.pitch) * 57.3)
      }
    })
    prev = pts
    if (n > 20) for (const q of pts.flat()) sunk = Math.min(sunk, q.y * 1000)
    if (P0 && V0 && n > 20)
      W.forEach((v, k) => {
        jolt = Math.max(
          jolt,
          v.clone().sub(P0![k]).divideScalar(dt).distanceTo(V0![k]) / dt,
        )
      })
    V0 = P0
      ? W.map((v, k) => v.clone().sub(P0![k]).divideScalar(dt))
      : undefined
    P0 = W
    lag = Math.max(lag, Math.hypot(b.root.x - p.x, b.root.z - p.z))
    if (!b.feet[0].planted && !b.feet[1].planted) float++
    ti.forEach((q, k) => {
      const c = skeleton.bones.indexOf(['calf_r', 'calf_l'][k])
      const a = W[fi[k]].clone().sub(W[q]),
        u = W[c].clone().sub(W[q])
      u.addScaledVector(a, -u.dot(a) / a.lengthSq())
      const fw = new Vector3(0, 0, 1)
        .applyQuaternion(J.rotation[0])
        .applyQuaternion(H)
      if (n > 20 && u.length() > 0.03 && u.dot(fw) < 0) back++
    })
    ti.forEach((q, k) => {
      if (n > 20) stretch = Math.max(stretch, W[q].distanceTo(W[fi[k]]))
    })
    if (n > 20) lowest = Math.min(lowest, W[0].y)
    const pelvis = new Vector3(0, 0, 1)
        .applyQuaternion(J.rotation[0])
        .applyQuaternion(H),
      chest = new Vector3(0, 0, 1)
        .applyQuaternion(J.rotation[skeleton.bones.indexOf('spine_03')])
        .applyQuaternion(H)
    yaws.push([
      n / 60,
      d.heading,
      b.root.yaw,
      Math.atan2(pelvis.x, pelvis.z),
      Math.atan2(chest.x, chest.z),
      p.z,
      W[0].z,
    ])
    if (record)
      frames.push({
        clip: tag,
        t: i.time,
        cost: i.cost,
        drop: i.drop,
        rate: i.rate,
        stride: i.stride,
        key: [target.x, target.z],
        p: { ...p },
        root: { ...b.root },
        planted: b.feet.map((q) => q.planted),
        why: b.feet.map(
          (q) =>
            `支点${q.end > 0 ? '前' : '踵'} 傾き${(q.pitch * 57.3).toFixed(0)} 目標との差${Math.hypot(W[fi[b.feet.indexOf(q)]].x - q.position.x, W[fi[b.feet.indexOf(q)]].y - q.position.y, W[fi[b.feet.indexOf(q)]].z - q.position.z).toFixed(3)}`,
        ),
        W: W.map((v) => [v.x, v.y, v.z].map((u) => +u.toFixed(4))),
        balls: pts.flat().map((v) => [v.x, v.y, v.z].map((u) => +u.toFixed(4))),
        rotations: Array.from(b.rotations, (v) => +v.toFixed(5)),
        hips: b.hips.toArray(),
      })
  }
  thr.forEach((_, a) => run[a].forEach((v, k) => v && skate[a][k].push(v)))
  const r = meter.result()
  const sk = skate.map((s) => Math.max(0, ...s.flat()))
  return {
    off,
    tilt,
    creep,
    creeps,
    back,
    dash,
    sunk,
    mean: r.meanMm ?? NaN,
    max: r.maxMm ?? NaN,
    steps: r.steps.length,
    skate: sk,
    lag: lag * 100,
    float: float / 60,
    forced: b.feet[0].forced + b.feet[1].forced,
    stretch: stretch / 0.8272,
    lowest,
    switches: switches / seconds,
    cost: costs / (seconds * 60),
    jolt,
    ms: searchMs,
    used,
    frames,
    yaws,
    bad: r.steps.filter((s) => s.mm > 20),
  }
}
export function show(name: string, r: ReturnType<typeof run>) {
  console.log(
    name.padEnd(10),
    `ずれ平均 ${r.mean.toFixed(1)} 最大 ${r.max.toFixed(1)}mm/${r.steps}歩`,
    `低い足 ${r.skate.map((v) => v.toFixed(0)).join('/')}mm`,
    `足の最高 ${r.dash.toFixed(1)}m/s`,
    `遅れ ${r.lag.toFixed(0)}cm`,
    `浮 ${r.float.toFixed(2)}s`,
    `踏直 ${r.forced}`,
    `脚 ${r.stretch.toFixed(3)}`,
    `支点差 ${r.off.toFixed(0)}mm`,
    `接地傾き ${r.tilt.toFixed(0)}度`,
    `床5mm内の1コマ ${r.creep.toFixed(0)}mm(5mm超${r.creeps})`,
    `膝逆 ${r.back}`,
    `腰 ${r.lowest.toFixed(3)}`,
    `切替 ${r.switches.toFixed(1)}/s`,
    `近さ ${r.cost.toFixed(2)}`,
    `加速 ${r.jolt.toFixed(0)}`,
    `最大 ${r.ms.toFixed(1)}ms`,
    Object.entries(r.used)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([k, v]) => `${k}:${v}`)
      .join(' '),
  )
}
if (import.meta.main) {
  const lib = load(process.argv[3])
  console.log('表の作成', lib.built.toFixed(0), 'ms')
  for (const v of (process.argv[2] ?? '1.4,1.7').split(',').map(Number)) {
    console.log('---', v)
    for (const k of Object.keys(tests))
      show(
        k,
        run(lib, k, v, JSON.parse(process.env.OPT ?? '{}'), {
          ...feel,
          ...JSON.parse(process.env.FEEL ?? '{}'),
        }),
      )
  }
}
