// 産総研「AIST人体寸法データベース 1997-98」の最大身長、肩峰幅、胸囲。
// 青年男性・青年女性・高齢男性・高齢女性の順に平均と標準偏差（mm）。
// https://www.airc.aist.go.jp/dhrt/97-98_Statistics.pdf
const measurements = [
  [1712.5, 53.4, 396.6, 15.4, 841.5, 44.1],
  [1592, 53.7, 360.8, 16.9, 829.9, 62],
  [1615.1, 59.5, 378.6, 16.5, 910.9, 51.2],
  [1498.7, 53.3, 348.2, 13, 923, 73.6],
]

export function proportions(i: number) {
  // 顔の選び方は cloth.ts と共通。女性は髪色が灰色の人を高齢群に含める。
  const female = i % 4 === 1 || i % 6 === 0
  const older =
    i >= 0 &&
    (female ? i % 5 === 4 : (Math.floor(i / 2) + Math.floor(i / 11)) % 2 === 1)
  const [height, dh, breadth, db, chest, dc] =
    measurements[Number(female) + 2 * Number(older)]
  // 4 個の一様乱数の和で平均 0、標準偏差 1 に近づけ、極端な値だけを抑える。
  let seed = Math.imul(i + 2, 0x9e3779b1)
  function deviation() {
    let sum = -2
    for (let j = 0; j < 4; j++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      sum += seed / 4294967296
    }
    return Math.max(-2, Math.min(2, sum * Math.sqrt(3)))
  }
  const tall = i < 0 ? 0 : deviation()
  const build = i < 0 ? 0 : deviation()
  const span =
    breadth + db * (i < 0 ? 0 : 0.45 * tall + 0.35 * build + 0.82 * deviation())
  const girth = chest + dc * build
  const neck =
    i < 0
      ? 0.013
      : 0.019 +
        0.007 * deviation() +
        0.004 * tall -
        0.004 * build -
        (older ? 0.005 : 0)
  // 腰から顎までの長さが主人公と乗客で違う。首を伸ばした分も基準身長に含める。
  const scale = (height + dh * tall) / ((i < 0 ? 1692 : 1660) + neck * 1000)
  // 胸囲の差は主に前後に、肩峰幅の差は左右に配分する。袖の中心を肩峰より内側に置く。
  const width =
    (0.84 * span) / 397 + (0.16 * girth) / 842 - (female ? 0.043 : 0)
  const depth = 1 + (girth - 842) / 730 - 0.4 * (width - 1)
  const shoulder = (span / 2000 - (female ? 0.037 : 0.029)) / width
  return { scale, width, depth, shoulder, neck }
}
