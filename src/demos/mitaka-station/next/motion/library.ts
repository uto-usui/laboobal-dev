import { Quaternion, Vector3 } from 'three'

// その場に立ったままの収録。体重の移動と見回しだけのものと、手を使うしぐさ。
export type Stand = 'calm' | 'gesture'

export interface Info {
  fps: number
  bones: string[]
  scale: { rotation: number; hips: number; travel: number; turn: number }
  clips: { id: string; start: number; frames: number; stand?: Stand }[]
}

export interface Clip {
  id: string
  stand?: Stand
  mirrored: boolean
  frames: number
  fps: number
  // 骨ごとの回転（親基準の四元数）と腰の位置。
  rotations: Float32Array
  hips: Float32Array
  // 先頭を原点とした根の位置と向き。
  x: Float32Array
  z: Float32Array
  yaw: Float32Array
  // 右足、左足の順。
  contact: [Uint8Array, Uint8Array]
}

const width = (bones: number) => bones * 3 + 7

export function twins(bones: string[]) {
  return bones.map((name) => {
    const other = name.endsWith('_l')
      ? name.replace(/_l$/, '_r')
      : name.replace(/_r$/, '_l')
    return bones.indexOf(other)
  })
}

export function decode(buffer: ArrayBuffer, info: Info): Clip[] {
  const raw = new Int16Array(buffer)
  const { bones, scale, fps } = info
  const twin = twins(bones)
  const stride = width(bones.length)
  return info.clips.flatMap(({ id, start, frames, stand }) =>
    [false, true].map((mirrored) => {
      const clip: Clip = {
        id,
        stand,
        mirrored,
        frames,
        fps,
        rotations: new Float32Array(frames * bones.length * 4),
        hips: new Float32Array(frames * 3),
        x: new Float32Array(frames),
        z: new Float32Array(frames),
        yaw: new Float32Array(frames),
        contact: [new Uint8Array(frames), new Uint8Array(frames)],
      }
      const sign = mirrored ? -1 : 1
      let x = 0,
        z = 0,
        yaw = 0
      for (let f = 0; f < frames; f++) {
        const at = (start + f) * stride
        for (let j = 0; j < bones.length; j++) {
          const from = at + (mirrored ? twin[j] : j) * 3
          const to = (f * bones.length + j) * 4
          const a = raw[from] / scale.rotation,
            b = (raw[from + 1] / scale.rotation) * sign,
            c = (raw[from + 2] / scale.rotation) * sign
          clip.rotations[to] = a
          clip.rotations[to + 1] = b
          clip.rotations[to + 2] = c
          clip.rotations[to + 3] = Math.sqrt(
            Math.max(0, 1 - a * a - b * b - c * c),
          )
        }
        const rest = at + bones.length * 3
        clip.hips[f * 3] = (raw[rest] / scale.hips) * sign
        clip.hips[f * 3 + 1] = raw[rest + 1] / scale.hips
        clip.hips[f * 3 + 2] = raw[rest + 2] / scale.hips
        clip.x[f] = x
        clip.z[f] = z
        clip.yaw[f] = yaw
        const dx = (raw[rest + 3] / scale.travel) * sign,
          dz = raw[rest + 4] / scale.travel
        x += dx * Math.cos(yaw) + dz * Math.sin(yaw)
        z += dz * Math.cos(yaw) - dx * Math.sin(yaw)
        yaw += (raw[rest + 5] / scale.turn) * sign
        const on = raw[rest + 6]
        clip.contact[mirrored ? 1 : 0][f] = on & 1
        clip.contact[mirrored ? 0 : 1][f] = on >> 1
      }
      return clip
    }),
  )
}

// 主人公の骨の長さと親子。姿勢から関節の位置を求めるのに使う。
export interface Skeleton {
  bones: string[]
  parent: number[]
  rest: Vector3[]
}

export interface Placed {
  position: Vector3[]
  rotation: Quaternion[]
}

export const placed = (skeleton: Skeleton): Placed => ({
  position: skeleton.bones.map(() => new Vector3()),
  rotation: skeleton.bones.map(() => new Quaternion()),
})

const local = new Quaternion()
// 根を原点とした、すべての骨の位置と向き。親は必ず子より前に並んでいる。
export function forward(
  skeleton: Skeleton,
  rotations: ArrayLike<number>,
  at: number,
  hips: { x: number; y: number; z: number },
  out: Placed,
) {
  const { parent, rest } = skeleton
  for (let j = 0; j < parent.length; j++) {
    local.set(
      rotations[at + j * 4],
      rotations[at + j * 4 + 1],
      rotations[at + j * 4 + 2],
      rotations[at + j * 4 + 3],
    )
    const p = parent[j]
    if (p < 0) {
      out.position[j].set(hips.x, hips.y, hips.z)
      out.rotation[j].copy(local)
    } else {
      out.position[j]
        .copy(rest[j])
        .applyQuaternion(out.rotation[p])
        .add(out.position[p])
      out.rotation[j].multiplyQuaternions(out.rotation[p], local)
    }
  }
  return out
}
