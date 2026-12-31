import trainBefore from './assets/light/old/S1.jpg?url'
import trainAfter from './assets/light/new/S1.jpg?url'
import tracksBefore from './assets/light/old/L3.jpg?url'
import tracksAfter from './assets/light/new/L3.jpg?url'
import backBefore from './assets/light/old/E1.jpg?url'
import backAfter from './assets/light/new/E1.jpg?url'

export const versions = ['今のデモ', '新しいホーム']
export const preview = { motion: 'new', cloth: 'new', hair: 'new', skin: 'new' }

type Step = { id: string; title: string; focus: string }
type Picture = { label: string; src: string }
type Movie = Picture & { silhouette?: string }
export type Still = Step & { kind: 'still'; pictures: Picture[] }
export type Clip = Step & { kind: 'clip'; pictures: Movie[] }
export type Scene =
  | Still
  | Clip
  | (Step & { kind: 'notes' })
  | (Step & { kind: 'walk' | 'speed' })

function light(
  id: string,
  title: string,
  focus: string,
  before: string,
  after: string,
): Still {
  return {
    id,
    title,
    focus,
    kind: 'still',
    pictures: [
      { label: versions[0], src: before },
      { label: versions[1], src: after },
    ],
  }
}

const lighting = [
  light(
    'train',
    '電車が停まるホーム',
    '床に伸びる日なたと、屋根の下の暗さの差を見てください。',
    trainBefore,
    trainAfter,
  ),
  light(
    'across',
    '向かいのホーム',
    '手前のホームの暗さと、線路の向こうのホームに当たる西日を見てください。',
    tracksBefore,
    tracksAfter,
  ),
  light(
    'sun',
    '日なたに立つ人',
    '中央の人が立っている日なたと、その左側の日陰との境目を見てください。',
    backBefore,
    backAfter,
  ),
]
const sources = import.meta.glob<string>('./assets/motion/*.mp4', {
  query: '?url',
  eager: true,
  import: 'default',
})
function film(name: string) {
  const url = sources[`./assets/motion/${name}.mp4`]
  if (!url) throw Error(`動画が見つかりません: ${name}`)
  return url
}
export const speed: Scene = {
  id: 'speed',
  kind: 'speed',
  title: '歩く速さ',
  focus:
    '新しいホームでは「ゆっくり歩く」に決めました。今のデモと同じ速さも「速めに歩く」で試せます。速めに歩くと、体の動きが操作より遅れ、引き返したあとに膝が少し曲がったままになります。',
}
const references: (Still | Clip)[] = []
const runback = {
  label: '前回の動画',
  src: film('runback-after'),
  silhouette: film('runback-outline-after'),
}
const issues: Scene[] = [
  {
    id: 'runback',
    kind: 'clip',
    title: '走って引き返す',
    focus:
      '引き返す途中で体が一度まっすぐ起きます。直すには動きを追加で収録するか、足運びを変える必要があるので、このままにする案です。',
    pictures: [runback],
  },
  {
    id: 'half',
    kind: 'clip',
    title: '階段で引き返す',
    focus:
      '向き直るときに足が段の上を滑ります。階段の光を調整するときに一緒に直す案です。',
    pictures: [{ label: '前回の動画', src: film('half-after') }],
  },
  {
    id: 'arms',
    kind: 'clip',
    title: '走って止まるときの腕',
    focus:
      '動画の最後に、曲げていた腕が急に下がります。今のデモと同じ速さなので、このままにする案です。',
    pictures: [runback],
  },
  {
    ...lighting[0],
    id: 'sky',
    title: '西の空の色',
    focus:
      '西の空が今のデモより薄い色に見えます。空の色はこのままにする案です。',
  },
]

const all: {
  title: string
  question: string
  scenes: Scene[]
  extra?: boolean
}[] = [
  {
    title: 'ホームを歩く',
    question: '',
    scenes: [
      {
        id: 'walk',
        kind: 'walk',
        title: 'ホームを歩く',
        focus:
          '服、髪、肌も新しくなりました。自由に歩いて、カメラを回して前からも見てください。動きは十分に滑らかですか。ほかに気になるところはありますか。',
      },
    ],
  },
  { title: '見本と見比べる', question: '', scenes: references },
  {
    title: '直すか決める',
    question: '案と違うところだけ教えてください',
    scenes: issues,
  },
  {
    title: '直せていない点',
    question: '',
    scenes: [
      { id: 'notes', kind: 'notes', title: '直せていない点', focus: '' },
    ],
  },
  {
    title: '光の比較（任意）',
    question: '夕方のホーム（参考）',
    scenes: lighting,
    extra: true,
  },
]
export const chapters = all.filter((chapter) => chapter.scenes.length)
