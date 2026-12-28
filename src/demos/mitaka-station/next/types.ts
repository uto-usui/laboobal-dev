import type { Ramp } from '../layout'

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
