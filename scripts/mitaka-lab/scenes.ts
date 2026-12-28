import trainBefore from './assets/light/old/S1.jpg?url'
import trainAfter from './assets/light/new/S1.jpg?url'
import tracksBefore from './assets/light/old/L3.jpg?url'
import tracksAfter from './assets/light/new/L3.jpg?url'
import backBefore from './assets/light/old/E1.jpg?url'
import backAfter from './assets/light/new/E1.jpg?url'

export const versions = ['今のデモ', '新しいホーム']
export const preview = { motion: 'old', cloth: 'old', hair: 'old', skin: 'old' }

type Step = { id: string; title: string; focus: string }
type Picture = { label: string; src: string }
type Movie = Picture & { silhouette?: string }
export type Still = Step & { kind: 'still'; pictures: Picture[] }
export type Clip = Step & { kind: 'clip'; pictures: Movie[] }
export type Scene = Still | Clip | (Step & { kind: 'walk' | 'speed' })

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
const motion: Clip[] = []
const speed: Scene[] = []
const references: (Still | Clip)[] = []
const issues: Clip[] = []

const all: { title: string; question: string; scenes: Scene[] }[] = [
  {
    title: 'ホームを歩く',
    question: '',
    scenes: [{ id: 'walk', kind: 'walk', title: 'ホームを歩く', focus: '' }],
  },
  { title: '光を見比べる', question: '夕方の駅に見えるか', scenes: lighting },
  { title: '動きを見比べる', question: '', scenes: motion },
  { title: '歩く速さ', question: 'どちらの速さが自然か', scenes: speed },
  { title: '見本と見比べる', question: '', scenes: references },
  {
    title: '気になるところ',
    question: 'このままにするか、直すか',
    scenes: issues,
  },
]
export const chapters = all.filter((chapter) => chapter.scenes.length)
