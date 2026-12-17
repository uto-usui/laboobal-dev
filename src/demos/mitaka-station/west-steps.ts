import type { Box } from './boxes'
import { surface } from './finishes'
import { footPost, height, run, type Ramp } from './layout'
import type { Prints } from './west-print'

const plaster = surface(0xe8e7df, 'stucco')
const steel = surface(0xc1bbaf, 'metal')
const yellow = surface(0xe5c34e, 'safety')
const white = surface(0xfffaef, 'opal')

export function westLanding({ top, z }: Ramp, box: Box, prints: Prints) {
  // 囲い越しに見える物販の棚と案内台。遠景なので商品は色面で表す。
  box(-27.47, 7.54, 18.57, 0.58, 3.07, 7.46, 0x433934)
  box(-27.11, 9.4, 18.57, 0.84, 0.62, 7.5, surface(0xf3e5cc, 'wood'))
  box(-26.685, 9.073, 18.57, 0.06, 0.045, 7.5, white)
  for (let j = 0; j < 4; j++) {
    box(-27.135, 6.48 + j * 0.56, 18.6, 0.101, 0.04, 7.38, steel)
    const goods = [0xc7dced, 0xc59862, 0xf4e8c7, 0x83554c]
    for (let k = 0; k < 26; k++)
      box(
        -27.14,
        6.69 + j * 0.56,
        15.1 + k * 0.274,
        0.132,
        0.32,
        0.255,
        goods[(j + k * 7) % 4],
      )
  }
  box(-26.89, 7.38, 16.03, 0.38, 2.76, 1.36, 0x37363a)
  box(-26.68, 8.74, 16.03, 0.056, 0.358, 1.4, 0x263a58)
  for (let j = 0; j < 3; j++)
    box(
      -26.67,
      7.7 - j * 0.38,
      16.03,
      0.124,
      0.33,
      1.08,
      j === 0 ? 0x668a96 : 0xdcd5c6,
    )
  // 上りエスカレーターの背面に見える掲示枠。
  box(-22.91, 1.408, z, 0.054, 1.93, 1.1, steel)
  prints.face(-22.879, z, 1)(
    'stair3',
    0,
    1.408 - height,
    0,
    0.996,
    1.825,
    1,
    0,
    0,
    Math.PI / 2,
  )
  // ホームのゴム床と誘導線。奥の既設エスカレーターまでの空きは3m。
  box(top - run - 1.51, 0.005, z, 2.99, 0.01, 6.8, surface(0x444344, 'rubber'))
  box(top - run - 0.242, 0.017, z, 0.391, 0.015, 3.68, yellow)
  box(top - run - 1.34, 0.014, z, 0.316, 0.008, 7.64, yellow)
  for (const k of [-1, 1]) {
    box(top - run - 1.55, 0.013, z + 1.77 * k, 2.85, 0.006, 0.058, yellow)
    for (let i = 0; i < 5; i++)
      box(
        top - run - 0.63 - i * 0.46,
        0.014,
        z + 1.62 * k,
        0.042,
        0.008,
        0.286,
        yellow,
      )
  }
  box(footPost.x, 2.79, footPost.z, 0.388, 5.57, 0.388, plaster)
  for (let j = 0; j < 5; j++) {
    const y = 0.75 + j * 0.19
    box(footPost.x, y, footPost.z, 0.405, 0.19, 0.405, 0xf0ede3)
    for (const k of [-1, 1]) {
      box(
        footPost.x + k * 0.205,
        y,
        footPost.z,
        0.008,
        0.078,
        0.429,
        0xbc2736,
        0,
        0.29,
      )
      box(
        footPost.x,
        y,
        footPost.z + k * 0.205,
        0.429,
        0.078,
        0.008,
        0xbc2736,
        -0.29,
      )
    }
  }
}
