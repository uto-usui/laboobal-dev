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
type Source = {
  file: string
  title: string
  author: string
  href: string
  time: string
  license?: { name: string; href: string; changes: string }
}
export type Still = Step & {
  kind: 'still'
  pictures: Picture[]
  source?: Source
}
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
const local = import.meta.glob<string>(
  '/.work/mitaka-compare/*.{jpg,png,webp,mp4}',
  {
    query: '?url',
    eager: true,
    import: 'default',
  },
)
const references: Still[] = []
function reference(id: string, title: string, focus: string, source: Source) {
  const src = local[`/.work/mitaka-compare/${source.file}`]
  if (!src) return
  references.push({
    id,
    title,
    focus,
    source,
    kind: 'still',
    pictures: [
      { label: title, src },
      { label: versions[1], src: trainAfter },
    ],
  })
}
reference(
  'daylight',
  '越中大門駅の映像',
  '線路側の明るさと、屋根の下の暗さを見比べてください。昼と夕方で影の向きは違いますが、暗いところでも柱や梁の形が見えますか。',
  {
    file: 'etchu-daimon-0m30s5.jpg',
    title: '【UE5】etchū-daimon station - 越中大門駅',
    author: 'Lorenzo Drago（subjectn）',
    href: 'https://www.youtube.com/watch?v=2paNFnw1wRs',
    time: '動画の 0:30.5',
  },
)
reference(
  'platform',
  '三鷹駅の写真',
  '銀色の車体と橙の帯、屋根の裏の配管や梁、床のタイルの汚れを見比べてください。写真は昼の東向きで、3 番線の電車は写真では右、新しいホームでは左に見えます。',
  {
    file: 'mitaka-platform-3-4.jpg',
    title: 'JR East Mitaka Station Platform 3・4, Mitaka City 20240127',
    author: 'Mister0124',
    href: 'https://commons.wikimedia.org/wiki/File:JR_East_Mitaka_Station_Platform_3%E3%83%BB4,_Mitaka_City_20240127.jpg',
    time: '2024-01-27 12:08 撮影',
    license: {
      name: 'CC BY-SA 4.0',
      href: 'https://creativecommons.org/licenses/by-sa/4.0/',
      changes: '上下を切り、縮小した写真です。',
    },
  },
)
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
  {
    title: '見本と見比べる',
    question: '新しいホームは見本に近づいていますか',
    scenes: references,
  },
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
