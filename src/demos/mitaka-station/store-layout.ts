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
// 奥の白い壁が昇降路の西側に見える幅を、写真の目地から見積もる。
export const marketEdge = 19.58
export const market = [
  rect(12.95, marketEdge, -16.84, -12.2),
  rect(19.16, marketEdge, -21.16, -16.84),
  rect(7.15, marketEdge, -24.76, -21.16),
]
// 小島は4階行きの裏で折れ、南面が3・4番線の階段の先まで回り込む。
export const kiosk = rect(16.1, 20.4, -8.4, -2.16)
export const rollsShop = rect(13.15, 20.4, -2.16, 2)
// 広場側の売場は、1・2番線の階段脇まで続く。北面の各店の作業台は奥行き約5m。
export const deli = rect(7.15, 20.6, 6, 16.84)
// 米八の平台は売場から離れ、客が通る側まで張り出す。
export const mealTable = rect(12.68, 14.32, 4.98, 5.43)
export const packTable = rect(15.59, 17.09, 5.18, 5.63)
// 柱と床の切り替わりを基準に、店ごとに異なるカウンターまでの距離を見積もる。
export const southShops = [
  { kind: 'salad', west: 7.15, east: 11.054, front: 6 },
  { kind: 'bento', west: 11.054, east: 14.53, front: 6.77 },
  { kind: 'chicken', west: 14.53, east: 17.692, front: 7.16 },
  { kind: 'sushi', west: 17.692, east: 20.6, front: 6.25 },
] as const
export const posts = [
  rect(14.61, 14.82, 5.38, 5.62),
  rect(17.57, 17.72, 5.51, 5.69),
]
export const eastShops = [-10.25, 5.3]
// 3・4番線の囲いと同じ写真に写る角から、シュー店より東へ約1.2 m下げる。
export const riceCounterX = 24.35
export const riceFixtures = [
  rect(riceCounterX - 0.464, riceCounterX - 0.074, 4.834, 5.201),
  rect(riceCounterX - 0.281, riceCounterX, 6.575, 7.086),
]
// 広場の惣菜店の前は上階を支える独立柱。柱の手前は回り込める。
export const plazaPosts = [6.17, 11.21, 16.71].map((z) =>
  rect(6.2, 6.54, z - 0.14, z + 0.14),
)
export const stairWall = rect(6.99, 18.93, 21.02, 21.12)
export const stairFrames = [7.55, 9.32, 11.22]
export const storeBlocks = [
  ...plazaPosts,
  stairWall,
  bakery,
  ...market,
  kiosk,
  rollsShop,
  ...southShops.map((s) => rect(s.west, s.east, s.front, 16.84)),
  ...posts,
  ...eastShops.flatMap((z, i) => {
    const x = i === 0 ? 23.15 : riceCounterX
    return [
      rect(x, x + 0.34, z - 2.29, z + 2.29),
      rect(x + 0.34, x + 0.68, z - 2.63, z + 2.63),
      rect(x + 0.68, 25.8, z - 2.8, z + 2.8),
    ]
  }),
]
