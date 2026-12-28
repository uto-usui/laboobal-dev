import trainBefore from './assets/light/old/S1.jpg?url'
import trainAfter from './assets/light/new/S1.jpg?url'
import tracksBefore from './assets/light/old/L3.jpg?url'
import tracksAfter from './assets/light/new/L3.jpg?url'
import backBefore from './assets/light/old/E1.jpg?url'
import backAfter from './assets/light/new/E1.jpg?url'

export const versions = ['今のデモ', '新しいホーム']
export const motions = ['今の動き', '新しい動き']
export const preview = { motion: 'new', cloth: 'old', hair: 'old', skin: 'old' }

type Step = { id: string; title: string; focus: string }
type Picture = { label: string; src: string }
type Movie = Picture & { silhouette?: string }
export type Still = Step & { kind: 'still'; pictures: Picture[] }
export type Clip = Step & { kind: 'clip'; pictures: Movie[] }
export type Scene =
  | Still
  | Clip
  | (Step & { kind: 'notes' })
  | (Step & { kind: 'walk' | 'speed' | 'response' })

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
function movement(id: string, title: string, focus: string): Clip {
  return {
    id,
    title,
    kind: 'clip',
    focus,
    pictures: ['before', 'after'].map((side, i) => ({
      label: motions[i],
      src: film(`${id}-${side}`),
      silhouette: film(`${id}-outline-${side}`),
    })),
  }
}
const motion: Clip[] = [
  movement(
    'face',
    '立ち止まって電車を見る',
    '立ち止まったあとの顔の向きに注目してください。',
  ),
  movement(
    'turn',
    '歩いて引き返す',
    '引き返すときの足の踏み替えと、体の回り方に注目してください。',
  ),
]
const speed: Scene[] = [
  {
    id: 'speed',
    kind: 'speed',
    title: '歩く速さ',
    focus:
      '両方の速さで歩いて、どちらがよいかチャットで教えてください。「速めに歩く」は今のデモと同じ速さです。操作より体の動きが遅れ、引き返したあとに膝が少し曲がったままになります。速めがよければ、この動きを直すかどうかも教えてください。',
  },
]
const references: (Still | Clip)[] = []
const issues: Scene[] = [
  {
    id: 'runback',
    kind: 'clip',
    title: '走って引き返す',
    focus:
      '2.0〜2.6 秒あたりで、一度立ち止まったように体が起きます。気になりますか。',
    pictures: [
      {
        label: motions[1],
        src: film('runback-after'),
        silhouette: film('runback-outline-after'),
      },
    ],
  },
  {
    id: 'response',
    kind: 'response',
    title: '止まってからの一歩',
    focus:
      '↑ で歩き、指を離して止まってから ↓ を押してください。最初の一歩が遅いと感じますか。',
  },
  {
    id: 'half',
    kind: 'clip',
    title: '階段で引き返す',
    focus:
      '階段の途中で向き直る瞬間（1.6 秒あたり）に、足が段の上を滑ります。短いので、スローで見てください。気にならなければ、このままにします。',
    pictures: [{ label: motions[1], src: film('half-after') }],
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
          'まずは自由に歩いてみてください。光と人の動きを変えました。上着、髪、肌は今のデモと同じです。',
      },
    ],
  },
  { title: '動きを見比べる', question: '駅を歩く人に見えるか', scenes: motion },
  { title: '歩く速さ', question: 'どちらの速さが自然か', scenes: speed },
  { title: '見本と見比べる', question: '', scenes: references },
  {
    title: '直すか決める',
    question: 'このままにするか、直すか',
    scenes: issues,
  },
  {
    title: '操作の手ごたえ',
    question: '',
    scenes: [
      {
        id: 'reverse',
        kind: 'response',
        title: '操作の手ごたえ',
        focus:
          '↑ で歩いている途中で、止まらずに ↓ に切り替えてください。逆へ進み始めるまでの間を長く感じますか。',
      },
    ],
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
