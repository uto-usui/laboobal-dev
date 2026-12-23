import { lerp } from '../../../shared/math'
import type { Grip, Posture } from './outfit'

interface Look {
  scale: number
  grip?: Grip
  posture?: Posture
  strap?: 'both' | 'r'
}

export interface Manner {
  // 混ぜる収録と、その割合。
  clip?: string
  mix: number
  mirror: boolean
  arms: number
  // 背骨のひねりと、腰の左右への移動を、収録の何倍にするか。
  twist: number
  sway: number
  lean: number
  stride: number
  toe: number
  gauge: number
}

const hero: Manner = {
  mix: 0,
  mirror: false,
  arms: 1.12,
  twist: 1.3,
  sway: 1.25,
  lean: 0,
  stride: 1,
  toe: 0.11,
  gauge: 1,
}

// 体型と荷物から、その人の歩き方を決める。同じ体型の人も seed で分かれる。
export function manner(seed: number, look?: Look): Manner {
  if (!look) return hero
  const dice = (n: number) => {
    const v = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453
    return v - Math.floor(v)
  }
  const base = {
    mirror: dice(1) < 0.5,
    // 荷物を持つ人は、空いた腕も控えめに振る。
    arms: lerp(0.62, 1.12, dice(2)) * (look.grip || look.strap ? 0.82 : 1),
    twist: lerp(0.9, 1.45, dice(9)),
    sway: lerp(0.9, 1.35, dice(10)),
    lean: lerp(-0.02, 0.05, dice(3)) + (look.strap === 'both' ? 0.035 : 0),
    stride: lerp(0.94, 1.05, dice(4)) - (look.grip ? 0.025 : 0),
  }
  if ((look.posture?.spine_03 ?? 0) > 0)
    return {
      ...base,
      clip: 'old',
      mix: lerp(0.45, 0.72, dice(5)),
      arms: base.arms * 0.7,
      stride: base.stride * 0.87,
      toe: 0.2,
      gauge: 1.2,
    }
  if (look.scale > 1.04)
    return {
      ...base,
      clip: 'heavy',
      mix: lerp(0.4, 0.65, dice(5)),
      toe: 0.21,
      gauge: 1.35,
    }
  const small = look.scale < 0.965
  const kinds = small
    ? ['hips', 'proud', 'rushed', undefined]
    : ['loose', 'slouch', 'proud', 'rushed', undefined]
  const clip = kinds[Math.floor(dice(6) * kinds.length)]
  return {
    ...base,
    clip,
    mix: clip === 'hips' ? 0.32 : lerp(0.35, 0.6, dice(5)),
    lean: base.lean + (clip === 'rushed' ? 0.04 : 0),
    stride: base.stride * (clip === 'rushed' ? 0.95 : 1),
    toe: small ? lerp(0.02, 0.1, dice(7)) : lerp(0.07, 0.2, dice(7)),
    gauge: small ? lerp(0.62, 0.85, dice(8)) : lerp(0.85, 1.2, dice(8)),
  }
}
