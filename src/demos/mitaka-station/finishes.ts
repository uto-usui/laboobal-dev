// 数値だけを渡す小物はつや消し塗装。色を共用しても仕上げは部材ごとに選ぶ。
// インスタンス属性は金属度、粗さ、表面の模様の順。
export const finishes = {
  paint: [0, 0.73, 0],
  stone: [0, 0.5, 1],
  paving: [0, 0.73, 1],
  panel: [0, 0.65, 2],
  glass: [0, 0.28, 3],
  wood: [0, 0.62, 4],
  concrete: [0, 0.94, 5],
  enamel: [0, 0.6, 6],
  jacket: [0, 0.87, 7],
  zinc: [0.42, 0.56, 8],
  slats: [0, 0.67, 9],
  truss: [0, 0.52, 10],
  soffit: [0, 0.49, 11],
  granite: [0, 0.66, 12],
  cladding: [0, 0.62, 13],
  fascia: [0, 0.54, 14],
  stucco: [0, 0.87, 15],
  stepStone: [0, 0.72, 16],
  safety: [0, 0.74, 17],
  rubber: [0, 0.88, 19],
  opal: [0, 0.52, 18],
  metal: [0.81, 0.31, 0],
  handrail: [0.875, 0.31, 0],
  cap: [0.96, 0.31, 0],
} as const
export type Finish = keyof typeof finishes
export const surface = (color: number, finish: Finish) => ({
  color,
  finish,
})
export type Coating = number | ReturnType<typeof surface>
export const handrailSteel = surface(0xb4afa2, 'handrail')
