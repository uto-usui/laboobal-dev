import type * as T from 'three'

// ホームからは、改札階の床と階段の壁に遮られて、カフェの窓が見えない。
// 東の端、線路の上、南側のホームの階段からは、駅舎の外側や吹き抜けを通して見える。
export const cafeHidden = ({ x, y, z }: T.Vector3) =>
  y < 5.5 && x < 50 && (z < 4.5 || (z > 17 && y < 2.5))
