// 3階の店舗。階段を囲む部分と東壁の面取りは、通路まで塞がないように分ける。
function rect(west: number, east: number, north: number, south: number) {
  return {
    x: (west + east) / 2,
    z: (north + south) / 2,
    w: east - west,
    d: south - north,
  }
}

export const bakery = rect(7.15, 12.95, -16.84, -12.2)
export const market = [
  rect(12.95, 20.4, -16.84, -12.2),
  rect(19.16, 20.4, -21.16, -16.84),
  rect(7.15, 20.4, -24.76, -21.16),
]
// 4・3番線の階段の南北の縁は z=±2。北の縁とキンパのケースの間にも通路を取る。
export const kiosk = rect(16.1, 20.4, -8.4, -3.5)
export const deli = rect(7.15, 20.6, 6, 11.4)
export const eastShops = [-10.25, 5.3]
export const storeBlocks = [
  bakery,
  ...market,
  kiosk,
  deli,
  ...eastShops.flatMap((z) => [
    rect(23.15, 23.49, z - 2.29, z + 2.29),
    rect(23.49, 23.83, z - 2.63, z + 2.63),
    rect(23.83, 25.8, z - 2.8, z + 2.8),
  ]),
]
