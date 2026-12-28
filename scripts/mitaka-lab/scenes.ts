import trainBefore from './assets/light/old/S1.jpg?url'
import trainAfter from './assets/light/new/S1.jpg?url'
import tracksBefore from './assets/light/old/L3.jpg?url'
import tracksAfter from './assets/light/new/L3.jpg?url'
import backBefore from './assets/light/old/E1.jpg?url'
import backAfter from './assets/light/new/E1.jpg?url'

export const versions = ['今のデモ', '新しいホーム']
export const preview = { motion: 'new', cloth: 'old', hair: 'old', skin: 'old' }

type Step = { id: string; title: string; focus: string }
type Picture = { label: string; src: string }
type Movie = Picture & { silhouette?: string }
export type Still = Step & { kind: 'still'; pictures: Picture[] }
export type Clip = Step & { kind: 'clip'; pictures: Movie[] }
export type Scene =
  | Still
  | Clip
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
      label: versions[i],
      src: film(`${id}-${side}`),
      silhouette: film(`${id}-outline-${side}`),
    })),
  }
}
const motion: Clip[] = [
  movement(
    'face',
    '立ち止まって電車を見る',
    '立ち止まったあと、顔が電車のほうへ向くかを見てください。',
  ),
  movement(
    'turn',
    '歩いて引き返す',
    '引き返すとき、足を踏み替えながら体が回っているかを見てください。',
  ),
]
const speed: Scene[] = [
  {
    id: 'speed',
    kind: 'speed',
    title: '歩く速さ',
    focus:
      '速めに歩くと、折り返したあとに体が少し低くなり、体の動きが操作より遅れます。両方の速さで歩いて、どちらがよいか選んでください。',
  },
]
const references: (Still | Clip)[] = []
const issues: Scene[] = [
  {
    id: 'runback',
    kind: 'clip',
    title: '走って引き返す',
    focus: '走って引き返す途中で、体がまっすぐ起きるところを見てください。',
    pictures: [
      {
        label: versions[1],
        src: film('runback-after'),
        silhouette: film('runback-outline-after'),
      },
    ],
  },
  {
    id: 'response',
    kind: 'response',
    title: '動き出し',
    focus:
      '立ち止まってから、反対へ歩いてみてください。動き出しが遅いと感じますか。',
  },
  {
    id: 'half',
    kind: 'clip',
    title: '階段で引き返す',
    focus:
      '階段の途中で止まって向き直るとき、足が段の上を滑るところを見てください。',
    pictures: [{ label: versions[1], src: film('half-after') }],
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
        focus: '光と人の動きを変えました。上着、髪、肌は今のデモと同じです。',
      },
    ],
  },
  { title: '動きを見比べる', question: '駅を歩く人に見えるか', scenes: motion },
  { title: '歩く速さ', question: 'どちらの速さが自然か', scenes: speed },
  { title: '見本と見比べる', question: '', scenes: references },
  {
    title: '気になるところ',
    question: 'このままにするか、直すか',
    scenes: issues,
  },
  {
    title: '歩きながら引き返す',
    question: '',
    scenes: [
      {
        id: 'reverse',
        kind: 'response',
        title: '歩きながら引き返す',
        focus:
          '歩いている途中で引き返してみてください。逆へ進み始めるまでの間を長く感じますか。',
      },
    ],
  },
  {
    title: '光を見比べる',
    question: '夕方のホーム',
    scenes: lighting,
    extra: true,
  },
]
export const chapters = all.filter((chapter) => chapter.scenes.length)
