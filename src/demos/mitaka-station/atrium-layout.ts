// Blender と駅の側で支点や踏段の位置を共有する。ホームの高さを 0 m とする。
import { beltPath } from './belt'
import layout from './atrium-layout.json' with { type: 'json' }
export const { crossBeam, galleryEdge, lantern, entrance, ceiling } = layout
export const upperBelt = beltPath(entrance.rise, entrance.flat)
