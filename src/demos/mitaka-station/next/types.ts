import type { Ramp } from '../layout'
import type { Obstacle } from '../movement'

export interface Frame {
  tick: number
  time: number
  target: { x: number; z: number }
  x: number
  y: number
  z: number
  vx: number
  vz: number
  heading: number
  ramp: Ramp | null
  travel: number
  // 主人公がよける、待っている人。
  waiting?: Obstacle[]
}

export interface Clip {
  id: string
  time: number
  rate: number
  mirrored: boolean
}

export interface MotionFrame extends Frame {
  current: Clip | null
  previous: Clip | null
  blend: number
  fallback: boolean
}
