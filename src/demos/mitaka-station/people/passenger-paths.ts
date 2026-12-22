import { passengers, walk } from '../passengers'
import { period, service } from '../traffic'

// 乗降する二組の列車が一巡する間、1 秒おきの位置を調べる。
// 実際に歩く乗客とは別の配列を使い、読み込み時の一度だけ計算する。
export function passengerPaths(count?: number) {
  const people = passengers().slice(0, count)
  const places = people.map(({ sheet }) => ({
    sheet,
    path: new Float32Array(3 * period * 2),
  }))
  for (let time = 0; time < period * 2; time++) {
    const trains = Array.from({ length: 6 }, (_, n) => service(n + 1, time))
    people.forEach((p, n) => {
      walk(p, time ? 1 : 0, trains, time)
      const path = places[n].path
      path[time * 3] = p.x
      path[time * 3 + 1] = p.y
      path[time * 3 + 2] = p.z
    })
  }
  return places
}
