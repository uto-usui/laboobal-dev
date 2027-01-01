import * as T from 'three'
import type { BeltPath } from './belt'

// 列車は形が変わらないので、進んだ分だけ戻した所に前のコマの同じ場所がある。
export const trains = Array.from({ length: 6 }, () => ({
  x: 0,
  z: 0,
  half: 0,
}))

// エスカレーターの段も、進んだ分だけ戻す。段の黄色い線は 1 画素ほどで、
// 戻さずに平均すると消えてしまう。
export const belts: {
  x: number
  y: number
  z: number
  sign: number
  path: BeltPath
  travel: number
}[] = []

// 人は手足や髪がばらばらに動き、前のコマの場所を求められない。描いた画素の不透明度を
// 0 にして見分け、前のコマを重ねない。色の混ぜ方は元のまま変えない。
export function skipHistory(material: T.Material, mixed: boolean) {
  material.blending = T.CustomBlending
  material.blendSrc = mixed ? T.SrcAlphaFactor : T.OneFactor
  material.blendDst = mixed ? T.OneMinusSrcAlphaFactor : T.ZeroFactor
  material.blendSrcAlpha = T.ZeroFactor
  material.blendDstAlpha = T.ZeroFactor
}
