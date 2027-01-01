import { combineAppearance } from '../../../../../scripts/mitaka-lab/appearance'
import { dress, type File } from './dress'

const files = import.meta.glob<string>(
  ['./**/cloth.bin.gzip', './**/cloth.json'],
  { query: '?url', import: 'default' },
)
// 服のメッシュの名前、布のファイルを置くフォルダ、中に着ている服のメッシュの名前。ファイルが無い服は、骨だけで動かす。
const garments: [string, string, string?][] = [
  ['Outer', '.', 'Inset'],
  ['Jeans', './trousers'],
]

export async function setup() {
  const layers = await Promise.all(
    garments.map(([name, folder, under]) => {
      const pair: (File | undefined)[] = [
        files[`${folder}/cloth.bin.gzip`],
        files[`${folder}/cloth.json`],
      ]
      const [bin, json] = pair
      return bin && json ? dress(name, [bin, json], under) : undefined
    }),
  )
  if (!layers.some(Boolean)) return
  return combineAppearance(...layers)
}
