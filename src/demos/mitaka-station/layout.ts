// 東が +x、南が +z。1階のホームを高さ0とする。単位は m。
export const height = 6
export const hall = { west: -28, east: 22, south: 25 }
export const islands = [-19, 0, 19]
export const halfWidth = 5.5
export const halfLength = 100
export const run = 12
export const radius = 0.32

export interface Ramp {
  top: number
  sign: number
  z: number
  width: number
  // 1 は下り、-1 は上り。階段は 0。
  belt: number
}
export const ramps: Ramp[] = []
for (const z of islands) {
  ramps.push(
    { top: -6, sign: -1, z, width: 4, belt: 0 },
    { top: 4, sign: 1, z, width: 4, belt: 0 },
    { top: hall.east, sign: 1, z: z - 1, width: 2, belt: 1 },
    { top: hall.east, sign: 1, z: z + 1, width: 2, belt: -1 },
  )
}
ramps.push({ top: -21, sign: -1, z: 19, width: 2, belt: -1 })

export const along = (r: Ramp, x: number) => (x - r.top) * r.sign
export const elevation = (s: number) => height * (1 - s / run)
export const nearestIsland = (z: number) => islands[Math.round(z / 19) + 1]

export interface Block {
  x: number
  z: number
  w: number
  d: number
  bottom: number
  h: number
  kind: 'shop' | 'lift' | 'wall' | 'column' | 'gate'
}
export const blocks: Block[] = []
function block(
  kind: Block['kind'],
  x: number,
  z: number,
  w: number,
  d: number,
  bottom = height,
  h = 4.5,
) {
  blocks.push({ kind, x, z, w, d, bottom, h })
}

block('gate', -28, 0, 1.8, 14, height, 1)
block('gate', 0, 25, 3.6, 1.8, height, 1)
for (const side of [-1, 1]) {
  block('wall', -28, 16 * side, 0.4, 18)
  block('wall', 13.4, 25 * side, 23.2, 0.4)
  block('wall', -14.9, 25 * side, 26.2, 0.4)
  block('wall', 22, 9.5 * side, 0.4, 15)
  block('wall', 22, 23 * side, 0.4, 4)
  block('shop', 10, 10 * side, 11, 10)
  block('column', -11, 9.5 * side, 0.8, 0.8)
}
block('wall', 0, -25, 4, 0.4)
block('shop', -24, -22, 8, 6)
for (const z of islands) {
  block('lift', 19, z, 2, 2.6, 0, height + 3.2)
  for (let x = -96; x <= 96; x += 8) {
    if (x < -34 || x > 34) block('column', x, z, 0.45, 0.55, 0, 4.4)
  }
}

export function inside(b: Block, x: number, z: number, pad: number) {
  return Math.abs(b.x - x) < b.w / 2 + pad && Math.abs(b.z - z) < b.d / 2 + pad
}
