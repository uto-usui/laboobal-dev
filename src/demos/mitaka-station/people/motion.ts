import * as T from 'three'
import dataUrl from './motion.bin?url'
import info from './motion.json'

// 収録した姿勢の表。骨ごとの回転（親基準の四元数）と、最後の 3 つが腰の位置。
// 骨の並びは motion.json の bones に合わせる。
export const joints = info.bones
export const width = joints.length * 4 + 3
export const root = width - 3
export type Pose = Float32Array
export const blank = (): Pose => new Float32Array(width)

export interface Clip {
  name: string
  kind: string
  frames: number
  speed: number
  period: number
  fps: number
  data: Float32Array
  mean: Pose
}

const twin = joints.map((name) => {
  const other = name.endsWith('_l')
    ? name.replace(/_l$/, '_r')
    : name.replace(/_r$/, '_l')
  return joints.indexOf(other)
})

// 左右を入れ替えた表も作っておく。同じ収録から、利き足の違う人を作れる。
function mirrored(clip: Clip): Clip {
  const { data, frames } = clip
  const out = new Float32Array(data.length)
  const shift = clip.kind === 'idle' ? 0 : frames / 2
  for (let f = 0; f < frames; f++) {
    const from = ((f + shift) % frames) * width
    const to = f * width
    for (let j = 0; j < joints.length; j++) {
      const a = from + twin[j] * 4,
        b = to + j * 4
      out[b] = data[a]
      out[b + 1] = -data[a + 1]
      out[b + 2] = -data[a + 2]
      out[b + 3] = data[a + 3]
    }
    out[to + root] = -data[from + root]
    out[to + root + 1] = data[from + root + 1]
    out[to + root + 2] = data[from + root + 2]
  }
  return { ...clip, data: out, mean: average(out, frames) }
}

export function normalize(pose: Pose, from = 0, to = root) {
  for (let i = from; i < to; i += 4) {
    const s =
      1 / Math.hypot(pose[i], pose[i + 1], pose[i + 2], pose[i + 3] || 1e-6)
    pose[i] *= s
    pose[i + 1] *= s
    pose[i + 2] *= s
    pose[i + 3] *= s
  }
}

function average(data: Float32Array, frames: number) {
  const mean = blank()
  for (let i = 0; i < data.length; i++) mean[i % width] += data[i] / frames
  normalize(mean)
  return mean
}

function decode(buffer: ArrayBuffer) {
  const raw = new Int16Array(buffer)
  const clips = new Map<string, Clip>()
  for (const { name, kind, frames, offset, ...rest } of info.clips) {
    const data = new Float32Array(frames * width)
    for (let i = 0; i < data.length; i++)
      data[i] = raw[offset + i] / (i % width < root ? 32767 : 20000)
    const clip = {
      name,
      kind,
      frames,
      speed: 0,
      period: 1,
      fps: 60,
      ...rest,
      data,
      mean: average(data, frames),
    }
    clips.set(name, clip)
  }
  return {
    get(name: string, mirror = false) {
      const key = mirror ? `${name}~` : name
      let clip = clips.get(key)
      if (!clip && mirror && clips.has(name)) {
        clip = mirrored(clips.get(name)!)
        clips.set(key, clip)
      }
      if (!clip) throw new Error(`Missing motion: ${name}`)
      return clip
    },
  }
}

let pending: Promise<ReturnType<typeof decode>> | undefined
export type Library = ReturnType<typeof decode>
export function loadMotion() {
  pending ??= fetch(dataUrl).then(async (response) => {
    if (!response.ok) throw new Error(`Failed to load ${dataUrl}`)
    return decode(await response.arrayBuffer())
  })
  pending.catch(() => {
    pending = undefined
  })
  return pending
}

// at は 0 から 1。一周の終わりは先頭につなぐ。amount を掛けて out に足す。
export function add(
  out: Pose,
  clip: Clip,
  at: number,
  amount: number,
  loop = true,
  from = 0,
  to = width,
) {
  if (amount <= 0) return
  const { data, frames } = clip
  const t = loop
    ? (at - Math.floor(at)) * frames
    : Math.min(Math.max(at, 0), 1) * (frames - 1)
  const i = Math.floor(t),
    f = t - i
  const a = (i % frames) * width,
    b = (loop ? (i + 1) % frames : Math.min(frames - 1, i + 1)) * width
  const u = amount * (1 - f),
    v = amount * f
  for (let k = from; k < to; k++) out[k] += data[a + k] * u + data[b + k] * v
}

const q = new T.Quaternion()
export function apply(pose: Pose, bones: T.Bone[], from = 0) {
  for (let j = from; j < bones.length; j++)
    bones[j].quaternion.copy(q.fromArray(pose, j * 4))
}
export const hips = (pose: Pose, out: T.Vector3) => out.fromArray(pose, root)
